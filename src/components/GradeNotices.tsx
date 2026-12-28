import React from 'react';
import { useSchool } from '../context/SchoolContext';

/** Grade submissions that need this teacher's or adviser's attention in the active term. */
export const GradeNotices: React.FC<{ teacherId: string }> = ({ teacherId }) => {
  const { state, activeTerm, getSubjectById, getSectionName } = useSchool();
  const advisory = state.advisers.find((a) => a.teacherId === teacherId)?.sectionId;
  const term = state.gradeApprovals.filter((g) => g.termId === activeTerm);
  const name = (g: (typeof term)[number]) => `${getSubjectById(g.subjectId)?.title ?? 'Subject'} (${getSectionName(g.sectionId)})`;
  const toReview = term.filter((g) => g.sectionId === advisory && g.status === 'submitted');
  const mine = term.filter((g) => g.teacherId === teacherId && (g.status === 'returned' || g.status === 'approved'));
  if (!toReview.length && !mine.length) return null;
  return (
    <div role="status" className="no-print space-y-1 rounded-2xl border border-[#ead8aa] bg-[#fff9e8] px-4 py-3 text-xs font-bold text-[#7a4a05]">
      {toReview.length > 0 && <p>🔔 {toReview.length} submission(s) waiting for your review: {toReview.map(name).join(', ')}</p>}
      {mine.map((g) => (
        <p key={g.id}>
          {g.status === 'approved' ? '✅ Approved' : '↩️ Returned'}: {name(g)}
          {g.adviserNotes ? ` · “${g.adviserNotes}”` : ''}
        </p>
      ))}
    </div>
  );
};
