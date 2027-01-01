import type { SchoolState } from '../types/school';

/** Hides the picked class tags and removes their slots from the teachers' schedules. Saved scores stay. */
export function untag(state: SchoolState, ids: Set<string>): SchoolState {
  const key = (x: { sectionId: string; subjectId: string; teacherId: string }) => `${x.sectionId}|${x.subjectId}|${x.teacherId}`;
  const gone = new Set(state.assignments.filter((a) => ids.has(a.id)).map(key));
  const schedules = state.schedules.filter((e) => !gone.has(key(e)));
  // A teacher with no class left also loses the posted ITL.
  const cleared = new Set(
    state.schedules.filter((e) => gone.has(key(e)) && !schedules.some((x) => x.teacherId === e.teacherId)).map((e) => e.teacherId)
  );
  return {
    ...state,
    assignments: state.assignments.map((a) => (ids.has(a.id) ? { ...a, active: false } : a)),
    schedules,
    itlPosts: state.itlPosts.filter((p) => !cleared.has(p.teacherId)),
    itlMinutes: Object.fromEntries(Object.entries(state.itlMinutes ?? {}).filter(([k]) => !cleared.has(k.split('|')[0]))),
  };
}
