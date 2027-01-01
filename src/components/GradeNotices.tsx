import React from 'react';
import { useSchool } from '../context/SchoolContext';
import { termName } from '../utils/terms';

/** Grade submissions that need this teacher's or adviser's attention in the active term. */
export const GradeNotices: React.FC<{ teacherId: string }> = ({ teacherId }) => {
  const { state, activeTerm, getSubjectById, getSectionName } = useSchool();
  const advisory = new Set(state.advisers.filter((a) => a.teacherId === teacherId).map((a) => a.sectionId));
  const term = state.gradeApprovals.filter((g) => g.termId === activeTerm);
  const toReview = term.filter((g) => advisory.has(g.sectionId) && g.status === 'submitted');
  const mine = term.filter((g) => g.teacherId === teacherId && (g.status === 'returned' || g.status === 'approved'));
  if (!toReview.length && !mine.length) return null;
  const rows = [
    ...toReview.map((g) => ({ g, key: `review-${g.id}`, label: 'For Your Review', tone: 'border-blue-200 bg-blue-50 text-[#14308f]', note: undefined })),
    ...mine.map((g) => ({
      g,
      key: g.id,
      label: g.status === 'approved' ? 'Approved' : 'Returned for Revision',
      tone: g.status === 'approved' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700',
      note: g.adviserNotes,
    })),
  ];
  return (
    <div role="status" className="no-print overflow-hidden rounded-2xl border border-[#d5deee] bg-white text-xs text-[#0f2748]">
      <div className="border-b border-[#e5ecf5] bg-[#f4f7fc] px-4 py-2 font-extrabold uppercase tracking-wide">
        {termName(activeTerm)} Final Grades · Approval Status
      </div>
      <ul className="divide-y divide-[#eef2f8]">
        {rows.map(({ g, key, label, tone, note }) => (
          <li key={key} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
            <div className="min-w-0">
              <div className="font-bold">{getSubjectById(g.subjectId)?.title ?? 'Subject'}</div>
              <div className="text-[#5a6a86]">
                Section {getSectionName(g.sectionId)}
                {note ? ` · Adviser remarks: ${note}` : ''}
              </div>
            </div>
            <span className={`shrink-0 rounded-full border px-2.5 py-0.5 font-extrabold ${tone}`}>{label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
