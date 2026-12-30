import React, { useState } from 'react';
import { useSchool } from '../../context/SchoolContext';
import type { CmssEntry, Section, TermId } from '../../types/school';

export const CMSS_BANDS = ['90–100', '85–89', '80–84', '75–79', 'Below 75'];
type Line = CmssEntry['rows'][number];

/** Manual end-of-term CMSS entry by the class adviser. */
export const CmssAdviser: React.FC<{ teacherId: string; section: Section }> = ({ teacherId, section }) => {
  const { state, activeTerm, saveCmss, getSubjectById } = useSchool();
  const [term, setTerm] = useState<TermId>(activeTerm);
  const id = `${section.id}|${term}|${state.meta.schoolYear}`;
  const saved = (state.cmssEntries ?? []).find((e) => e.id === id);
  const blank = (subject: string): Line => ({ subject, counts: Array(10).fill(0) });
  const subjects = [...new Set(state.assignments.filter((a) => a.sectionId === section.id).map((a) => getSubjectById(a.subjectId)?.title ?? '').filter(Boolean))];
  const [drafts, setDrafts] = useState<Record<string, Line[]>>({});
  const [message, setMessage] = useState('');
  const rows = drafts[id] ?? saved?.rows ?? (subjects.length ? subjects.map(blank) : [blank('')]);
  const change = (next: Line[]) => { setDrafts((d) => ({ ...d, [id]: next })); setMessage(''); };
  const edit = (i: number, patch: Partial<Line>) => change(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = (status: CmssEntry['status']) => {
    const filled = rows.filter((r) => r.subject.trim() && r.counts.some((n) => n > 0));
    if (status === 'Submitted' && !filled.length) return setMessage('Enter at least one subject with learner counts.');
    if (status === 'Submitted' && !window.confirm(`Submit the ${term} CMSS of ${section.name} to the School Admin?`)) return;
    saveCmss({
      id, sectionId: section.id, sectionName: section.name, gradeLevel: section.gradeLevel,
      termId: term, schoolYear: state.meta.schoolYear, adviserId: teacherId,
      rows: rows.filter((r) => r.subject.trim()), status, updatedAt: new Date().toISOString(),
    });
    setDrafts((d) => { const { [id]: _, ...rest } = d; return rest; });
    setMessage(status === 'Submitted' ? 'Submitted to the School Admin.' : 'Draft saved. It is not yet submitted.');
  };

  const control = 'rounded-lg border border-[#cfdceb] bg-white px-3 py-2 text-sm font-bold text-[#0f2748]';
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#d9e1ec] bg-white p-4">
        <h2 className="text-base font-extrabold text-[#0f2748]">CMSS · {section.gradeLevel} {section.name} · S.Y. {state.meta.schoolYear}</h2>
        <p className="mt-1 text-xs text-[#5a6a86]">Type the number of male (M) and female (F) learners in each rating range. Submit at the end of every term.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select aria-label="Term" value={term} onChange={(e) => { setTerm(e.target.value as TermId); setMessage(''); }} className={control}>
            {(['T1', 'T2', 'T3'] as TermId[]).map((t) => <option key={t}>{t}</option>)}
          </select>
          <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${saved?.status === 'Submitted' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
            {saved?.status === 'Submitted' ? 'Submitted' : saved ? 'Draft' : 'Not yet submitted'}
          </span>
        </div>
      </div>
      {rows.map((r, i) => (
        <div key={`${id}-${i}`} className="rounded-xl border border-[#d9e1ec] bg-white p-3">
          <div className="flex gap-2">
            <input aria-label="Subject" placeholder="Subject" value={r.subject} onChange={(e) => edit(i, { subject: e.target.value })} className={`${control} min-w-0 flex-1`} />
            <button type="button" onClick={() => window.confirm('Remove this subject?') && change(rows.filter((_, j) => j !== i))} className="rounded-lg px-3 text-xs font-bold text-rose-700">Remove</button>
          </div>
          <div className="mt-3 grid grid-cols-5 gap-1.5">
            {CMSS_BANDS.map((band, b) => (
              <div key={band} className="space-y-1 text-center">
                <div className="text-[10px] font-extrabold text-[#14305a] sm:text-xs">{band}</div>
                {[0, 1].map((g) => (
                  <label key={g} className="block text-[10px] font-bold text-[#5a6a86]">
                    {g ? 'F' : 'M'}
                    <input type="number" inputMode="numeric" min={0} value={r.counts[b * 2 + g] || ''} placeholder="0" aria-label={`${r.subject} ${band} ${g ? 'female' : 'male'}`}
                      onChange={(e) => edit(i, { counts: r.counts.map((n, k) => (k === b * 2 + g ? Math.max(0, Math.floor(Number(e.target.value) || 0)) : n)) })}
                      className="w-full rounded-lg border border-[#cfdceb] px-1 py-1.5 text-center text-base text-[#0f2748]" />
                  </label>
                ))}
              </div>
            ))}
          </div>
          <div className="mt-2 text-right text-xs font-extrabold text-[#0f2748]">Total learners: {r.counts.reduce((s, n) => s + n, 0)}</div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => change([...rows, blank('')])} className="gp-btn-line rounded-lg px-4 py-2.5 text-xs font-extrabold">+ Add subject</button>
        <button type="button" onClick={() => save('Draft')} disabled={saved?.status === 'Submitted'} className="gp-btn-line rounded-lg px-4 py-2.5 text-xs font-extrabold disabled:opacity-50">Save draft</button>
        <button type="button" onClick={() => save('Submitted')} className="gp-btn-navy rounded-lg px-5 py-2.5 text-xs font-extrabold">{saved?.status === 'Submitted' ? 'Resubmit' : 'Submit to Admin'}</button>
      </div>
      {message && <p role="status" className="text-sm font-bold text-[#14305a]">{message}</p>}
    </div>
  );
};
