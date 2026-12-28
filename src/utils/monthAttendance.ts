import { AttendanceStatus, Learner, SchoolState } from '../types/school';

/* One source for SF2 (daily) and SF4 (monthly), so the two forms always agree.
   It reads the adviser's attendance. As on the SF2, a learner with no mark on a class day is present. */

export interface MonthLearner {
  learner: Learner;
  left?: { kind: 'dropped' | 'transferred'; month: string; reason: string };
  joined?: string; // transfer-in month
  nlpa?: string;
  counted: boolean; // part of the registered learners at the end of the month
  marks: Map<string, AttendanceStatus>;
  from: string; // first date that counts for a learner who transferred in this month
}

/** Whole-day attendance of an advisory section is kept apart from subject attendance. */
export const dailyId = (sectionId: string) => `daily-${sectionId}`;

/** The section's monthly submission. Older ones made by the adviser from a subject class still count. */
export function sectionSubmission(state: SchoolState, sectionId: string, month: string) {
  const advisers = state.advisers.filter((a) => a.sectionId === sectionId).map((a) => a.teacherId);
  const list = (state.attendanceSubmissions ?? []).filter((x) => x.sectionId === sectionId && x.monthKey === month);
  return list.find((x) => x.assignmentId === dailyId(sectionId)) ??
    list.find((x) => advisers.includes(x.submittedBy) || advisers.includes(state.assignments.find((a) => a.id === x.assignmentId)?.teacherId ?? ''));
}

export function monthAttendance(state: SchoolState, sectionId: string, month: string) {
  const adviserId = state.advisers.find((a) => a.sectionId === sectionId)?.teacherId;
  const submission = sectionSubmission(state, sectionId, month);
  const roster = state.learners.filter((l) => l.sectionId === sectionId);
  const inSection = new Set(roster.map((l) => l.id));
  const recordsOf = (id: string) => state.attendance.filter((r) => r.assignmentId === id && r.date.startsWith(month) && inSection.has(r.learnerId) && ![0, 6].includes(new Date(`${r.date}T12:00:00`).getDay()));
  // Whole-day marks are the source. Days before the first one come from the adviser's subject class, as before.
  const daily = recordsOf(dailyId(sectionId));
  const firstDaily = state.attendance.filter((r) => r.assignmentId === dailyId(sectionId)).map((r) => r.date).sort()[0];
  const own = state.assignments.filter((a) => a.sectionId === sectionId && a.teacherId === adviserId).map((a) => a.id);
  const ids = submission && submission.assignmentId !== dailyId(sectionId) ? [submission.assignmentId] : own;
  const older = ids.map(recordsOf).sort((a, b) => b.length - a.length)[0] ?? [];
  const records = [...older.filter((r) => !firstDaily || r.date < firstDaily), ...daily];
  const days = [...new Set(records.map((r) => r.date))].sort();

  const learners: MonthLearner[] = roster.flatMap((learner) => {
    const rec = state.learnerStatuses?.[learner.id];
    const move = state.sf4Moves?.[learner.id];
    const leftMonth = rec && rec.status !== 'active' ? rec.effectiveMonth ?? rec.updatedAt.slice(0, 7) : '';
    const joined = move?.transferIn || undefined;
    if (joined && joined > month) return [];
    const left = leftMonth && leftMonth <= month
      ? { kind: rec!.status as 'dropped' | 'transferred', month: leftMonth, reason: rec!.reason === 'Others' ? rec!.reasonDetail || 'Others' : rec!.reason ?? '' }
      : undefined;
    const marks = new Map(records.filter((r) => r.learnerId === learner.id).map((r) => [r.date, r.status] as const));
    const from = joined === month ? [...marks.keys()].sort()[0] ?? '' : '';
    return [{ learner, left, joined, nlpa: move?.nlpa && move.nlpa <= month ? move.nlpa : undefined, counted: !left, marks, from }];
  });

  const isEnrolled = (l: MonthLearner, date: string) => l.counted && date >= l.from;
  const isPresent = (l: MonthLearner, date: string) => isEnrolled(l, date) && !['A', 'E'].includes(l.marks.get(date) ?? 'P');
  const unmarked = days.reduce((n, d) => n + learners.filter((l) => isEnrolled(l, d) && !l.marks.has(d)).length, 0);
  return { adviserId, submitted: Boolean(submission), days, learners, isEnrolled, isPresent, unmarked };
}
