import type { AdviserAssignment, Learner, Section, TrackConfig } from '../types/school';

export const TVL_TRACK: TrackConfig = {
  id: 'trk-tvl',
  name: 'TVL',
  gradeLevel: 'Grade 12',
  specializations: ['AUTOMOTIVE', 'EIM', 'FP', 'HK', 'SMAW'],
};

const OLD_TVL = 'Home Economics (HE)|ICT|Industrial Arts (IA)|Agri-Fishery Arts (AFA)';

/**
 * Data saved before tracks were split by grade level: Academic is copied to Grade 12.
 * Once every track has a grade level nothing is added back, so deleted tracks stay deleted.
 */
export const ensureTracks = (tracks: TrackConfig[] = []): TrackConfig[] => {
  if (tracks.every((t) => t.gradeLevel)) return tracks;
  const old = tracks.some((t) => t.id === TVL_TRACK.id) ? tracks : [...tracks, TVL_TRACK];
  return old.flatMap((t) => {
    if (t.id === TVL_TRACK.id) {
      const specializations = t.specializations.join('|') === OLD_TVL ? TVL_TRACK.specializations : t.specializations;
      return [{ ...t, gradeLevel: 'Grade 12', specializations }];
    }
    if (t.id === 'trk-academic' && !t.gradeLevel && !old.some((x) => x.id === 'trk-academic-12'))
      return [{ ...t, gradeLevel: 'Grade 11' }, { ...t, id: 'trk-academic-12', gradeLevel: 'Grade 12' }];
    return [{ ...t, gradeLevel: t.gradeLevel ?? 'Grade 11' }];
  });
};

export const gradeOf = (gradeLevel: string) => (/12/.test(gradeLevel) ? 'Grade 12' : 'Grade 11');

export const tracksFor = (tracks: TrackConfig[], gradeLevel: string) =>
  tracks.filter((t) => t.gradeLevel === gradeOf(gradeLevel));

export const trackOf = (tracks: TrackConfig[], s?: { gradeLevel: string; track: string }) =>
  s ? tracksFor(tracks, s.gradeLevel).find((t) => t.name === s.track) : undefined;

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
  return own.length ? own : trackOf(tracks, s)?.specializations ?? [];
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
