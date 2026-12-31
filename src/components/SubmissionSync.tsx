import React, { useState } from 'react';
import { Settings } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { sf4Due, sf4ManualMonths } from '../utils/sf4';

const ITEMS = [['dll', 'DLL'], ['attendance', 'Attendance'], ['sf4', 'SF4 manual input (Term 2)'], ['cmss', 'CMSS'], ['lis', 'LIS Requests'], ['medical', 'Medical requests']] as const;
export type SubmissionKey = (typeof ITEMS)[number][0];

/** Which items the admin chose to show under Submissions. Everything is on by default. */
export function useSubmissionShown() {
  const { state } = useSchool();
  return (key: SubmissionKey) => !state.meta.submissionHidden?.includes(key);
}

/** SF4 and CMSS still to be sent. teacherId = one adviser; without it, school-wide counts for the admin. */
export function useSyncedSubmissions(teacherId?: string) {
  const { state, activeTerm } = useSchool();
  const shown = useSubmissionShown();
  const sections = teacherId
    ? state.sections.filter((s) => state.advisers.some((a) => a.sectionId === s.id && a.teacherId === teacherId))
    : state.sections;
  const sf4 = shown('sf4') ? sections.filter((s) => sf4Due(state, s.id).length) : [];
  const cmss = shown('cmss') ? sections.filter((s) => !(state.cmssEntries ?? []).some((e) => e.sectionId === s.id && e.termId === activeTerm
    && e.schoolYear === state.meta.schoolYear && e.status === 'Submitted')) : [];
  const lis = shown('lis') && !teacherId ? (state.lisRequests ?? []).filter((r) => r.status === 'Submitted').length : 0;
  return { sf4, cmss, lis, total: sf4.length + cmss.length + lis };
}

export const SyncedCard: React.FC<{ title: string; detail: string; onOpen: () => void }> = ({ title, detail, onOpen }) => (
  <button type="button" onClick={onOpen} className="gp-card block w-full border-l-4 border-l-amber-500 p-4 text-left">
    <div className="text-base font-extrabold text-[#0f2748]">{title}</div>
    <div className="text-sm text-[#506581]">{detail}</div>
  </button>
);

/** The adviser's SF4 manual input, always listed during the manual months so it never silently disappears. */
export const Sf4StatusCard: React.FC<{ sectionId: string; onOpen: () => void }> = ({ sectionId, onOpen }) => {
  const { state, getSectionName } = useSchool();
  const shown = useSubmissionShown();
  const months = sf4ManualMonths(state);
  const due = sf4Due(state, sectionId);
  const current = months.includes(new Date().toLocaleDateString('en-CA').slice(0, 7));
  if (!shown('sf4') || !months.length || (!current && !due.length)) return null;
  const empty = !state.learners.some((l) => l.sectionId === sectionId);
  const names = due.map((m) => new Date(`${m}-15`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })).join(', ');
  const done = !empty && !due.length;
  return (
    <button type="button" onClick={onOpen} className={`gp-card block w-full border-l-4 p-4 text-left ${done ? 'border-l-emerald-600' : 'border-l-amber-500'}`}>
      <div className="text-base font-extrabold text-[#0f2748]">SF4 manual input · {getSectionName(sectionId)}</div>
      <div className="text-sm text-[#506581]">{empty ? 'No learners in the class list yet' : done ? '✓ Saved up to this month. Tap to view or update.' : `Not yet typed: ${names}`}</div>
    </button>
  );
};

export const SubmissionSettings: React.FC = () => {
  const { state, updateSchoolMeta } = useSchool();
  const shown = useSubmissionShown();
  const [open, setOpen] = useState(false);
  const hidden = state.meta.submissionHidden ?? [];
  return (
    <div className="text-xs text-[#0f2748]">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-bold">
        <Settings className="h-3.5 w-3.5" /> Sync settings
      </button>
      {open && (
        <fieldset className="mt-2 grid gap-2 rounded-xl border border-[#d9e3f0] p-3 sm:grid-cols-2">
          <legend className="px-1 font-extrabold">Show under Submissions (admin and teachers)</legend>
          {ITEMS.map(([key, text]) => (
            <label key={key} className="flex items-center gap-2 font-bold">
              <input type="checkbox" checked={shown(key)} onChange={(e) => updateSchoolMeta({ submissionHidden: e.target.checked ? hidden.filter((x) => x !== key) : [...hidden, key] })} /> {text}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
};
