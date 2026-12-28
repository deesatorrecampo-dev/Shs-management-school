import type { AdviserAssignment, Learner, Section, TrackConfig } from '../types/school';

export const TVL_TRACK: TrackConfig = {
  id: 'trk-tvl',
  name: 'TVL',
  specializations: ['Home Economics (HE)', 'ICT', 'Industrial Arts (IA)', 'Agri-Fishery Arts (AFA)'],
};

/** Saved data from before the TVL track does not have it yet. */
export const ensureTracks = (tracks: TrackConfig[] = []) =>
  tracks.some((t) => t.id === TVL_TRACK.id) ? tracks : [...tracks, TVL_TRACK];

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
