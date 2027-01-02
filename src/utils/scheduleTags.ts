import type { Assignment, ScheduleEntry, SchoolState } from '../types/school';
import { officialSubject } from './ecrWeights';
import { scheduleTerm } from './scheduleTerm';

const known = (s: SchoolState, e: ScheduleEntry) =>
  s.subjects.some((x) => x.id === e.subjectId) && s.sections.some((x) => x.id === e.sectionId) && s.teachers.some((x) => x.id === e.teacherId);

/** Another tagged teacher is plotted for this section and subject in the same term. Other terms do not count. */
const takenThisTerm = (state: SchoolState, e: ScheduleEntry, tags: Assignment[]) =>
  tags.some((a) => a.active && a.teacherId !== e.teacherId && state.schedules.some((x) =>
    x.teacherId === a.teacherId && x.sectionId === e.sectionId && x.subjectId === e.subjectId && scheduleTerm(state, x) === scheduleTerm(state, e)));

/** Entries held back before each term had its own teacher. */
const waiting = (state: SchoolState, e: ScheduleEntry) => {
  const tags = state.assignments.filter((a) => a.sectionId === e.sectionId && a.subjectId === e.subjectId);
  return tags.length > 0 && !tags.some((a) => a.teacherId === e.teacherId) && !takenThisTerm(state, e, tags);
};

/**
 * Removes automatic tags that no longer have any schedule, scores or posted grades,
 * so a deleted schedule leaves nothing behind.
 */
export const dropUnusedTags = (state: SchoolState): Assignment[] => state.assignments.filter((a) =>
  !a.id.startsWith('asgn-auto-')
  || state.schedules.some((e) => e.sectionId === a.sectionId && e.subjectId === a.subjectId && e.teacherId === a.teacherId)
  || state.assessments.some((x) => x.assignmentId === a.id)
  || state.postedGrades.some((x) => x.assignmentId === a.id));

/**
 * Tags the subject and teacher to the section for newly plotted schedules, so they show in the class record and CMSS.
 * Only adds. Never changes or removes an existing tag, and each schedule entry is handled once,
 * so a tag that was removed on purpose does not come back.
 */
export function tagFromSchedules(state: SchoolState): SchoolState {
  const todo = state.schedules.filter((e) => known(state, e) && (!e.tagged || waiting(state, e)));
  if (!todo.length) return state;
  const added: Assignment[] = [];
  for (const e of todo) {
    const tags = [...state.assignments, ...added].filter((a) => a.sectionId === e.sectionId && a.subjectId === e.subjectId);
    if (tags.some((a) => a.teacherId === e.teacherId)) continue;
    // Another teacher is tagged: add this one only as a co-teacher, plotted on the very same time.
    const coTeaching = tags.some((a) => a.active && state.schedules.some((x) => x.teacherId === a.teacherId && x.sectionId === e.sectionId && x.subjectId === e.subjectId && x.day === e.day && x.startTime === e.startTime && x.endTime === e.endTime));
    if (takenThisTerm(state, e, tags) && !coTeaching) continue;
    const subject = state.subjects.find((x) => x.id === e.subjectId)!;
    added.push({
      id: tags.length ? `asgn-auto-${e.sectionId}-${e.subjectId}-${e.teacherId}` : `asgn-auto-${e.sectionId}-${e.subjectId}`,
      sectionId: e.sectionId,
      subjectId: e.subjectId,
      teacherId: e.teacherId,
      schedule: `${e.day} ${e.startTime}–${e.endTime}`,
      weights: officialSubject(subject.title)?.weights ?? subject.defaultWeights ?? { WW: 25, PT: 50, QA: 25 },
      active: true,
      createdAt: new Date().toISOString(),
    });
  }
  const handled = new Set(todo.map((e) => e.id));
  return {
    ...state,
    assignments: [...state.assignments.filter((a) => !added.some((n) => n.id === a.id)), ...added],
    schedules: state.schedules.map((e) => (handled.has(e.id) ? { ...e, tagged: true } : e)),
  };
}

/** Plotted teacher differs from the teacher tagged to that section and subject. */
export function scheduleConflicts(state: SchoolState): ScheduleEntry[] {
  const seen = new Set<string>();
  return state.schedules.filter((e) => {
    const key = `${e.sectionId}|${e.subjectId}|${e.teacherId}|${scheduleTerm(state, e)}`;
    if (seen.has(key) || !known(state, e)) return false;
    seen.add(key);
    const tags = state.assignments.filter((a) => a.active && a.sectionId === e.sectionId && a.subjectId === e.subjectId);
    return !tags.some((a) => a.teacherId === e.teacherId) && takenThisTerm(state, e, tags);
  });
}
