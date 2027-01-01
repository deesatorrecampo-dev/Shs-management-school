import React, { useState } from 'react';
import { useSchool } from '../../context/SchoolContext';
import { TermId } from '../../types/school';
import { DEPED_TERMS_2026, termOn } from '../../utils/terms';

const show = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });

/** Term 1 to 3 dates on the school calendar. Only the admin can change them. */
export const TermCalendar: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const { state, updateTermConfig, notify } = useSchool();
  const [drafts, setDrafts] = useState<Partial<Record<TermId, { startDate: string; endDate: string }>>>({});
  const today = new Date().toLocaleDateString('en-CA');
  const current = termOn(state.terms, today);
  const value = (id: TermId) => drafts[id] ?? state.terms.find((t) => t.id === id)!;

  const save = () => {
    const all = state.terms.map((t) => ({ id: t.id, startDate: value(t.id).startDate, endDate: value(t.id).endDate }));
    if (all.some((t, i) => !t.startDate || !t.endDate || t.startDate > t.endDate || (i > 0 && t.startDate <= all[i - 1].endDate))) {
      notify('Check the dates. Each term must end after it starts, and terms cannot overlap.', 'warning');
      return;
    }
    all.filter((t) => drafts[t.id]).forEach((t) => updateTermConfig(t.id, { startDate: t.startDate, endDate: t.endDate }));
    setDrafts({});
  };

  return (
    <section className="gp-card p-5">
      <h2 className="text-base font-extrabold text-[#0f2748]">School terms, S.Y. {state.meta.schoolYear}</h2>
      <ul className="mt-2 divide-y divide-[#eef2f8]">
        {state.terms.map((t) => (
          <li key={t.id} className="grid grid-cols-2 items-center gap-2 py-2 text-sm sm:flex sm:flex-wrap">
            <span className="col-span-2 font-bold sm:w-32 text-[#0f2748]">{t.label}{t.id === current && <span className="ml-1 rounded-full bg-emerald-100 px-2 text-[10px] text-emerald-800">Now</span>}</span>
            {canEdit ? (['startDate', 'endDate'] as const).map((k) => (
              <input key={k} type="date" aria-label={`${t.label} ${k === 'startDate' ? 'start' : 'end'} date`} value={value(t.id)[k]}
                onChange={(e) => setDrafts({ ...drafts, [t.id]: { startDate: value(t.id).startDate, endDate: value(t.id).endDate, [k]: e.target.value } })}
                className="w-full min-w-0 rounded-lg border border-[#a9b8cf] bg-white px-2 py-1.5 text-xs sm:w-auto" />
            )) : <span className="col-span-2 text-[#506581]">{show(t.startDate)} to {show(t.endDate)}</span>}
          </li>
        ))}
      </ul>
      {canEdit && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={!Object.keys(drafts).length} onClick={save} className="gp-btn-navy rounded-full px-4 py-2 text-xs font-bold disabled:opacity-40">Save term dates</button>
          <button type="button" onClick={() => setDrafts({ ...DEPED_TERMS_2026 })} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">Fill DepEd 2026–2027 dates</button>
        </div>
      )}
    </section>
  );
};
