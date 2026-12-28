import type { AdviserAssignment, Learner, Section, TrackConfig } from '../types/school';

export const TVL_TRACK: TrackConfig = {
  id: 'trk-tvl',
  name: 'TVL',
  specializations: ['AUTOMOTIVE', 'EIM', 'FP', 'HK', 'SMAW'],
};

const OLD_TVL = 'Home Economics (HE)|ICT|Industrial Arts (IA)|Agri-Fishery Arts (AFA)';

/** Saved data from before the TVL track does not have it yet. */
export const ensureTracks = (tracks: TrackConfig[] = []) =>
  tracks.some((t) => t.id === TVL_TRACK.id)
    ? tracks.map((t) => (t.id === TVL_TRACK.id && t.specializations.join('|') === OLD_TVL ? { ...t, specializations: TVL_TRACK.specializations } : t))
    : [...tracks, TVL_TRACK];

/** Grade 11 (Strengthened SHS): Academic or TechPro. Grade 12: TVL or Academic. */
export const tracksFor = (tracks: TrackConfig[], gradeLevel: string) =>
  (/12/.test(gradeLevel) ? ['trk-tvl', 'trk-academic'] : ['trk-academic', 'trk-techpro'])
    .flatMap((id) => tracks.find((t) => t.id === id) ?? []);

export const sectionSpecs = (s?: Section): string[] =>
  s?.specializations?.length ? s.specializations : s?.specialization ? [s.specialization] : [];

export const sectionSpecLabel = (s?: Section) => sectionSpecs(s).join(' / ');

export const learnerSpec = (l?: Learner, s?: Section) => {
  const specs = sectionSpecs(s);
  return l?.specialization || (specs.length === 1 ? specs[0] : '');
};

/** What a learner of this section can be tagged with. */
export const specChoices = (tracks: TrackConfig[], s?: Section) => {
  const own = sectionSpecs(s);
  return own.length ? own : tracks.find((t) => t.name === s?.track)?.specializations ?? [];
};

/** Both fields are saved; the single one is filled only when the section has just one. */
export const specFields = (specs: string[]) => ({
  specializations: specs,
  specialization: specs.length === 1 ? specs[0] : undefined,
});

/** A section may have several advisers; its attendance sheet is still one. */
export const onePerSection = (advisers: AdviserAssignment[]) =>
  advisers.filter((a, i) => advisers.findIndex((b) => b.sectionId === a.sectionId) === i);

export interface LearnerGroup { label: string; learners: Learner[] }

/** Class record order: specialization A–Z, then Male, then Female, each by name. */
export const groupLearners = (learners: Learner[], sections: Section[]): LearnerGroup[] => {
  const specOf = new Map(learners.map((l) => [l.id, learnerSpec(l, sections.find((s) => s.id === l.sectionId))]));
  const specs = [...new Set(specOf.values())].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b));
  return specs.flatMap((spec) => (['Male', 'Female'] as const).map((gender) => ({
    label: specs.length > 1 ? `${spec || 'No specialization'} · ${gender}` : gender,
    learners: learners.filter((l) => specOf.get(l.id) === spec && l.gender === gender)
      .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName)),
  }))).filter((g) => g.learners.length);
};
