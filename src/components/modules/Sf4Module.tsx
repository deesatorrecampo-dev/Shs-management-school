import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { buildSf4Rows, fillSf4 } from '../../utils/sf4';

const FIELDS = [['position', 'Position title'], ['major', 'Major / specialization'], ['ancillary', 'Ancillary services'], ['residence', 'Residence']] as const;
const input = 'rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm';

export const Sf4Module: React.FC<{ canEditStaff?: boolean }> = ({ canEditStaff = false }) => {
  const { state, setSf4Staff, setSf4Settings, notify } = useSchool();
  const [month, setMonth] = useState(new Date().toLocaleDateString('en-CA').slice(0, 7));
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => buildSf4Rows(state, month), [state, month]);
  const sections = rows.filter((r) => r.sectionId);
  const missing = sections.filter((r) => r.warning);
  const district = state.sf4Settings?.district ?? 'EAST I';
  const deaths = state.sf4Settings?.deaths ?? {};
  const syStart = (state.meta.schoolYearStart ?? '').slice(0, 7);
  const deathsMonth = deaths[month] ?? 0;
  const deathsPrev = Object.entries(deaths).filter(([m]) => m >= syStart && m < month).reduce((s, [, n]) => s + n, 0);

  const download = async () => {
    if (missing.length && !window.confirm(`${missing.length} section(s) have no attendance for this month. Their attendance cells will be blank. Generate anyway?`)) return;
    setBusy(true);
    try {
      const res = await fetch('/templates/sf4_shs.xlsx');
      if (!res.ok) throw new Error(String(res.status));
      const out = fillSf4(new Uint8Array(await res.arrayBuffer()), state, { month, district, deathsPrev, deathsMonth });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([out as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      a.download = `SF4_SHS_${month}.xlsx`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch {
      notify('Could not generate the SF4. Check your connection and try again.', 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="gp-card space-y-3 p-5">
        <h1 className="text-xl font-extrabold text-[#0f2748]">School Form 4 (SF4)</h1>
        <p className="text-sm text-[#506581]">Filled automatically from the attendance that advisers submit and from Learner Status.</p>
        <div className="flex flex-wrap items-end gap-3 text-xs font-bold text-[#0f2748]">
          <label className="grid gap-1">Report month<input type="month" className={input} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
          <label className="grid gap-1">District<input className={input} value={district} onChange={(e) => setSf4Settings({ district: e.target.value })} /></label>
          <label className="grid gap-1">Deaths this month<input type="number" min={0} className={`${input} w-28`} value={deathsMonth} onChange={(e) => setSf4Settings({ deaths: { [month]: Math.max(0, Number(e.target.value)) } })} /></label>
          <button type="button" disabled={busy} onClick={() => void download()} className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold disabled:opacity-50">
            <Download className="h-4 w-4" /> {busy ? 'Generating…' : 'Generate SF4 (Excel)'}
          </button>
        </div>
      </section>

      <section className="gp-card p-5">
        <h2 className="text-base font-extrabold text-[#0f2748]">{sections.length - missing.length} of {sections.length} sections ready</h2>
        <ul className="mt-2 divide-y divide-[#eef2f8]">
          {sections.map((r) => (
            <li key={r.sectionId} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
              <span className="font-bold">{r.section}<span className="font-normal text-[#506581]"> · {r.name || 'no adviser'}</span></span>
              <span className={r.warning ? 'font-bold text-rose-700' : 'font-bold text-emerald-700'}>
                {r.warning ?? `Ready · ${r.registered![0] + r.registered![1]} registered`}
                {state.statusConfirmations?.[`${r.sectionId}|${month}`] ? '' : ' · status not yet confirmed'}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {canEditStaff && <details className="gp-card p-5">
        <summary className="cursor-pointer text-sm font-extrabold text-[#0f2748]">Personnel details (type once, used every month)</summary>
        {rows.filter((r) => r.teacherId).map((r) => (
          <fieldset key={`${r.teacherId}-${r.sectionId ?? ''}`} className="mt-3 grid gap-2 border-t border-[#eef2f8] pt-3 sm:grid-cols-2">
            <legend className="text-sm font-bold text-[#0f2748]">{r.name}</legend>
            {FIELDS.map(([key, label]) => (
              <input key={key} aria-label={`${label} of ${r.name}`} placeholder={r[key] || label} value={state.sf4Staff?.[r.teacherId!]?.[key] ?? ''} onChange={(e) => setSf4Staff(r.teacherId!, key, e.target.value)} className={input} />
            ))}
          </fieldset>
        ))}
      </details>}
    </div>
  );
};
