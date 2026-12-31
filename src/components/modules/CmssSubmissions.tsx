import React, { useState } from 'react';
import { useSchool } from '../../context/SchoolContext';
import type { CmssEntry, TermId } from '../../types/school';
import { CMSS_BANDS } from './CmssAdviser';
import { exportCmssPdf } from '../../utils/cmssPdf';
import { exportCmssXlsx } from '../../utils/cmssXlsx';

/** Admin view of what the advisers submitted. */
export const CmssSubmissions: React.FC = () => {
  const { state, activeTerm, getTeacherName, notify, saveCmss } = useSchool();
  const [editId, setEditId] = useState('');
  const [draft, setDraft] = useState<CmssEntry['rows']>([]);
  const [term, setTerm] = useState<TermId>(activeTerm);
  const done = (state.cmssEntries ?? []).filter((e) => e.termId === term && e.schoolYear === state.meta.schoolYear && e.status === 'Submitted');
  const waiting = state.sections.filter((s) => !done.some((e) => e.sectionId === s.id));
  const rows = done
    .flatMap((e) => e.rows.filter((r) => !r.skipped).map((r) => ({ ...r, grade: e.gradeLevel, section: e.sectionName, adviser: getTeacherName(e.adviserId) })))
    .sort((a, b) => a.grade.localeCompare(b.grade) || a.section.localeCompare(b.section));
  const totals = Array.from({ length: 10 }, (_, i) => rows.reduce((s, r) => s + (r.counts[i] ?? 0), 0));
  const sum = (list: number[]) => list.reduce((s, n) => s + n, 0);
  // Admin can open and correct any adviser's saved inputs, drafts included.
  const entries = (state.cmssEntries ?? [])
    .filter((e) => e.termId === term && e.schoolYear === state.meta.schoolYear)
    .sort((a, b) => a.gradeLevel.localeCompare(b.gradeLevel) || a.sectionName.localeCompare(b.sectionName));
  const editing = entries.find((e) => e.id === editId);

  const download = () => {
    const q = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
    const head = ['Grade', 'Section', 'Subject', 'Adviser', ...CMSS_BANDS.flatMap((b) => [`${b} M`, `${b} F`]), 'Total'];
    const body = rows.map((r) => [r.grade, r.section, r.subject, r.adviser, ...r.counts, sum(r.counts)]);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...body].map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' }));
    link.download = `CMSS-advisers-${term}-${state.meta.schoolYear}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const first = 'sticky left-0 w-32 min-w-32 break-words sm:w-auto sm:min-w-56';
  const cell = 'border border-[#d9e1ec] px-2 py-1.5 text-center';
  const control = 'rounded-lg border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]';
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#d9e1ec] bg-white p-4">
        <h2 className="text-base font-extrabold text-[#0f2748]">Adviser CMSS submissions · {term} · {done.length} of {state.sections.length} sections</h2>
        <div className="no-print mt-3 flex flex-wrap gap-2">
          <select aria-label="Term" value={term} onChange={(e) => setTerm(e.target.value as TermId)} className={control}>
            {(['T1', 'T2', 'T3'] as TermId[]).map((t) => <option key={t}>{t}</option>)}
          </select>
          <button type="button" className={control}
            onClick={() => void exportCmssPdf(state, getTeacherName).then((ok) => { if (!ok) notify('No CMSS results to export yet.', 'warning'); }, () => notify('Could not create the PDF.', 'warning'))}>
            Export all results (PDF)
          </button>
          <button type="button" className={control} disabled={!state.sections.length}
            onClick={() => void exportCmssXlsx(state, term, getTeacherName).catch(() => notify('Could not create the Excel file.', 'warning'))}>
            Export Excel (per grade)
          </button>
          <button type="button" onClick={download} disabled={!rows.length} className={`${control} disabled:opacity-50`}>Download CSV</button>
          <button type="button" onClick={() => window.print()} disabled={!rows.length} className={`${control} disabled:opacity-50`}>Print</button>
        </div>
        {waiting.length > 0 && <p className="mt-3 text-xs text-amber-900"><b>Not yet submitted:</b> {waiting.map((s) => s.name).join(', ')}</p>}
      </div>
      {entries.length > 0 && (
        <div className="no-print space-y-3 rounded-xl border border-[#d9e1ec] bg-white p-4 text-xs text-[#0f2748]">
          <label className="grid gap-1 font-bold">View / edit adviser inputs
            <select value={editing ? editId : ''} className={control}
              onChange={(e) => { setEditId(e.target.value); setDraft(entries.find((x) => x.id === e.target.value)?.rows.map((r) => ({ ...r, counts: [...r.counts] })) ?? []); }}>
              <option value="">Select a section</option>
              {entries.map((e) => <option key={e.id} value={e.id}>{e.gradeLevel} {e.sectionName} · {getTeacherName(e.adviserId)} · {e.status}</option>)}
            </select>
          </label>
          {editing && (
            <>
              {draft.map((r, i) => (
                <fieldset key={r.subject} className="rounded-lg border border-[#d9e1ec] p-2">
                  <legend className="px-1 font-extrabold">{r.subject}{r.skipped ? ' (not offered this term)' : ''}</legend>
                  {!r.skipped && (
                    <div className="grid gap-2 sm:grid-cols-5">
                      {CMSS_BANDS.map((band, b) => (
                        <div key={band} className="grid grid-cols-[1fr_1fr] gap-1">
                          <b className="col-span-2">{band}</b>
                          {[0, 1].map((g) => (
                            <label key={g} className="font-bold text-[#5a6a86]">{g ? 'F' : 'M'}
                              <input type="number" min={0} inputMode="numeric" value={r.counts[b * 2 + g] || ''} placeholder="0" aria-label={`${r.subject} ${band} ${g ? 'female' : 'male'}`}
                                onChange={(e) => setDraft(draft.map((x, j) => (j === i ? { ...x, counts: x.counts.map((n, k) => (k === b * 2 + g ? Math.max(0, Math.floor(Number(e.target.value) || 0)) : n)) } : x)))}
                                className="w-full min-w-0 rounded-lg border border-[#cfdceb] px-1 py-1.5 text-center text-sm text-[#0f2748]" />
                            </label>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </fieldset>
              ))}
              <button type="button" className="gp-btn-navy rounded-full px-5 py-2 font-extrabold"
                onClick={() => { saveCmss({ ...editing, rows: draft, updatedAt: new Date().toISOString() }); notify(`CMSS of ${editing.sectionName} updated.`, 'success'); }}>
                Save changes
              </button>
            </>
          )}
        </div>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[#d9e1ec] bg-white">
          <table className="w-full min-w-[560px] sm:min-w-[860px] border-collapse text-xs text-[#0f2748]">
            <thead className="bg-[#14305a] text-white">
              <tr>
                <th rowSpan={2} className={`${cell} ${first} bg-[#14305a] text-left`}>Section / Subject</th>
                {CMSS_BANDS.map((b) => <th key={b} colSpan={2} className={cell}>{b}</th>)}
                <th rowSpan={2} className={cell}>Total</th>
              </tr>
              <tr>{CMSS_BANDS.map((b) => <React.Fragment key={b}><th className={cell}>M</th><th className={cell}>F</th></React.Fragment>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="even:bg-[#f7f9fc]">
                  <td className={`${cell} ${first} bg-white text-left`}><b>{r.grade} · {r.section}</b><br />{r.subject} · {r.adviser}</td>
                  {r.counts.map((n, k) => <td key={k} className={cell}>{n}</td>)}
                  <td className={cell}>{sum(r.counts)}</td>
                </tr>
              ))}
              <tr className="bg-[#eef2f8] font-extrabold">
                <td className={`${cell} ${first} bg-[#eef2f8] text-left`}>Total entries</td>
                {totals.map((n, k) => <td key={k} className={cell}>{n}</td>)}
                <td className={cell}>{sum(totals)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
