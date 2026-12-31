import React, { useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { Section, Sf4Manual } from '../types/school';

const ROWS: [keyof Sf4Manual, string][] = [
  ['registered', 'Registered learners (end of month)'], ['daily', 'Attendance: daily average'],
  ['nlpaPrev', 'NLPA: previous months'], ['nlpaMonth', 'NLPA: this month'],
  ['dropPrev', 'Dropped out: previous months'], ['dropMonth', 'Dropped out: this month'],
  ['outPrev', 'Transferred out: previous months'], ['outMonth', 'Transferred out: this month'],
  ['inPrev', 'Transferred in: previous months'], ['inMonth', 'Transferred in: this month'],
];

/** The adviser types the SF4 figures of a Term 2 month; the SF4 uses them as they are. */
export const Sf4ManualEntry: React.FC<{ section: Section }> = ({ section }) => {
  const { state, setSf4Manual, notify } = useSchool();
  const t2 = state.terms.find((t) => t.id === 'T2');
  const months: string[] = [];
  if (t2?.startDate && t2.endDate) {
    for (let [y, m] = t2.startDate.split('-').map(Number); `${y}-${String(m).padStart(2, '0')}` <= t2.endDate.slice(0, 7); m === 12 ? (y += 1, m = 1) : (m += 1)) months.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  const [month, setMonth] = useState(months[0] ?? '');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const key = `${section.id}|${month}`;
  const saved = state.sf4Manual?.[key];
  const value = (field: keyof Sf4Manual, i: number) => draft[`${field}${i}`] ?? String((saved?.[field] as number[] | undefined)?.[i] ?? '');
  const remarks = draft.remarks ?? saved?.remarks ?? '';

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const entry = Object.fromEntries(ROWS.map(([f]) => [f, [Number(value(f, 0)) || 0, Number(value(f, 1)) || 0]])) as unknown as Sf4Manual;
    if (entry.daily.some((n, i) => n > entry.registered[i])) return notify('The daily average cannot be higher than the registered learners.', 'warning');
    setSf4Manual(key, { ...entry, remarks: remarks.trim() });
    setDraft({});
    notify('SF4 entry saved.', 'success');
  };

  if (!months.length) return <p className="gp-card p-4 text-sm">Term 2 has no dates yet. Ask the Admin to set them.</p>;
  return (
    <form onSubmit={save} className="gp-card space-y-3 p-4 text-[#0f2748]">
      <h1 className="font-display text-lg font-extrabold">SF4 manual entry · {section.name} · Term 2</h1>
      <select aria-label="Month" value={month} onChange={(e) => { setMonth(e.target.value); setDraft({}); }} className="w-full rounded-lg border border-[#a9b8cf] bg-white px-3 py-2 text-sm sm:w-auto">
        {months.map((m) => <option key={m} value={m}>{new Date(`${m}-15`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}{state.sf4Manual?.[`${section.id}|${m}`] ? ' ✓' : ''}</option>)}
      </select>
      <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-center gap-2 text-xs font-bold">
        <span /><span className="text-center">Male</span><span className="text-center">Female</span>
        {ROWS.map(([field, label]) => (
          <React.Fragment key={field}>
            <span className="break-words">{label}</span>
            {[0, 1].map((i) => (
              <input key={i} type="number" min={0} step={field === 'daily' ? '0.01' : '1'} aria-label={`${label} ${i ? 'female' : 'male'}`}
                required={field === 'registered' || field === 'daily'} value={value(field, i)}
                onChange={(e) => setDraft({ ...draft, [`${field}${i}`]: e.target.value })}
                className="w-full min-w-0 rounded-lg border border-[#a9b8cf] bg-white px-2 py-1.5 text-sm" />
            ))}
          </React.Fragment>
        ))}
      </div>
      <textarea aria-label="Remarks" placeholder="Remarks" rows={2} value={remarks} onChange={(e) => setDraft({ ...draft, remarks: e.target.value })} className="w-full rounded-lg border border-[#a9b8cf] bg-white px-3 py-2 text-sm" />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="gp-btn-gold rounded-full px-4 py-2 text-xs font-extrabold">Save entry</button>
        <button type="button" disabled={!saved && !Object.keys(draft).length} className="gp-btn-line rounded-full px-4 py-2 text-xs font-extrabold disabled:opacity-40"
          onClick={() => { if (saved && !window.confirm('Delete the saved SF4 entry of this month?')) return; if (saved) setSf4Manual(key, null); setDraft({}); }}>
          Clear entry
        </button>
      </div>
    </form>
  );
};
