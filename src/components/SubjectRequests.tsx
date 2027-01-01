import React from 'react';
import { useSchool } from '../context/SchoolContext';

/** Subjects that grade leaders asked the LIS Coordinator to create. */
export const SubjectRequests: React.FC = () => {
  const { state, resolveSubjectRequest } = useSchool();
  const list = state.subjectRequests ?? [];
  if (!list.length) return null;
  return (
    <div className="gp-card space-y-2 p-4 text-xs text-[#0f2748]">
      <h2 className="text-sm font-extrabold">Subject requests from grade leaders ({list.length})</h2>
      {list.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5ecf5] pt-2">
          <span className="min-w-0 break-words"><b>{r.title}</b> · {r.gradeLevel} · {r.requestedBy} · {new Date(r.at).toLocaleDateString()}</span>
          <button type="button" className="gp-btn-line rounded-full px-3 py-1.5 font-bold" onClick={() => resolveSubjectRequest(r.id)}>Done</button>
        </div>
      ))}
    </div>
  );
};
