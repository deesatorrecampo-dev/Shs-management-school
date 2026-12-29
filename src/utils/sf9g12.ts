/* Grade 12 SF9 and Class Summary rows, from the "UPDATED G12 School Form 9" workbooks (S.Y. 2026-2027).
   Every subject is a one-term elective, placed by the term it has class work or posted grades in. */
import { Learner, SchoolState, TermId } from '../types/school';

const TERMS: TermId[] = ['T1', 'T2', 'T3'];

export interface G12Row {
  term: number; // 0, 1, 2
  label: string; // row name on the printed template
  subject: string; // empty until a subject is found for this row
  grade: number | null;
}

/** Rows per term: Academic has four electives a term (3 units each), TechPro has one (12 units). */
export const g12Labels = (academic: boolean): string[][] =>
  academic
    ? TERMS.map((_, t) => [0, 1, 2, 3].map((n) => `Academic Elective ${4 + t * 4 + n}`))
    : [['TechPro Elective 2'], ['TechPro Elective 3'], ['Work Immersion for TechPro Track']];

export const g12Units = (academic: boolean) => (academic ? 3 : 12);

export function g12Rows(state: SchoolState, learner: Learner, academic: boolean) {
  const title = (subjectId: string) => state.subjects.find((s) => s.id === subjectId)?.title ?? 'Subject';
  const immersion = (s: string) => Number(/immersion/i.test(s));
  const assignments = state.assignments.filter((a) => a.sectionId === learner.sectionId && a.active);
  let leftOut = 0;
  const rows: G12Row[] = g12Labels(academic).flatMap((labels, t) => {
    const term = TERMS[t];
    const list = assignments
      .filter((a) =>
        state.postedGrades.some((p) => p.assignmentId === a.id && p.termId === term) ||
        state.assessments.some((x) => x.assignmentId === a.id && x.termId === term))
      .map((a) => ({
        subject: title(a.subjectId),
        grade: state.postedGrades.find((p) => p.assignmentId === a.id && p.termId === term && p.learnerId === learner.id)?.finalGrade ?? null,
      }))
      // Work Immersion goes last in Terms 1 and 2, first in Term 3 where the TechPro card expects it.
      .sort((a, b) => (t === 2 && !academic ? -1 : 1) * (immersion(a.subject) - immersion(b.subject)) || a.subject.localeCompare(b.subject, undefined, { numeric: true }));
    // More subjects than rows means the class is split into electives: keep the ones this learner was graded in.
    const own = list.length > labels.length ? list.filter((x) => x.grade !== null) : list;
    leftOut += Math.max(0, own.length - labels.length);
    return labels.map((label, n) => ({ term: t, label, subject: own[n]?.subject ?? '', grade: own[n]?.grade ?? null }));
  });
  return { rows, leftOut };
}
