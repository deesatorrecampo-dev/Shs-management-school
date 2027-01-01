import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { buildSf4Rows, fillSf4, sf4ManualMonths } from '../../utils/sf4';
import { Sf4Manual, SF4_MANUAL_KEYS } from '../../types/school';

const FIELDS = [['position', 'Position title'], ['major', 'Major / specialization'], ['ancillary', 'Ancillary services'], ['residence', 'Residence']] as const;
const input = 'rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm';

export const Sf4Module: React.FC<{ canEditStaff?: boolean }> = ({ canEditStaff = false }) => {
  const { state, setSf4Staff, setSf4Settings, notify, updateSchoolMeta } = useSchool();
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
        <p className="text-sm text-[#506581]">{state.meta.sf4Mode === 'manual'
          ? 'Manual: advisers can type any month from December 2026. Typed figures replace the attendance figures.'
          : 'Automatic: January 2027 onwards comes from daily attendance and Learner Status. December 2026 is typed by advisers.'}</p>
        {canEditStaff && <div role="group" aria-label="SF4 mode" className="flex flex-wrap gap-2">
          {([['auto', 'Automatic sync'], ['manual', 'Manual input']] as const).map(([mode, label]) => {
            const on = (state.meta.sf4Mode ?? 'auto') === mode;
            return <button key={mode} type="button" aria-pressed={on} onClick={() => updateSchoolMeta({ sf4Mode: mode })}
              className={`rounded-full border px-4 py-2 text-xs font-extrabold ${on ? 'border-[#0f2748] bg-[#0f2748] text-white' : 'border-[#cfdceb] bg-white text-[#0f2748]'}`}>{label}</button>;
          })}
        </div>}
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
                {r.warning ?? `Ready · ${r.registered![0] + r.registered![1]} registered${r.manual ? ' · typed by adviser' : ''}`}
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

const LINES: [keyof Omit<Sf4Manual, 'remarks'>, string, string][] = [
  ['registered', 'Registered learners', 'As of end of the month'],
  ['daily', 'Daily average attendance', 'Decimals are allowed'],
  ['nlpaPrev', 'No Longer Participating (NLPA)', 'Total as of previous month'],
  ['nlpaMonth', '', 'For this month'],
  ['dropPrev', 'Dropped out', 'Total as of previous month'],
  ['dropMonth', '', 'For this month'],
  ['outPrev', 'Transferred out', 'Total as of previous month'],
  ['outMonth', '', 'For this month'],
  ['inPrev', 'Transferred in', 'Total as of previous month'],
  ['inMonth', '', 'For this month'],
];
type Draft = Record<keyof Omit<Sf4Manual, 'remarks'>, [string, string]>;
const CARRY = [['nlpaPrev', 'nlpaMonth'], ['dropPrev', 'dropMonth'], ['outPrev', 'outMonth'], ['inPrev', 'inMonth']] as const;
const monthLabel = (m: string) => new Date(`${m}-15`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

/** The adviser types the SF4 figures of their own section for the manual months. */
export const Sf4ManualInput: React.FC<{ sectionId: string }> = ({ sectionId }) => {
  const { state, getSectionName } = useSchool();
  const now = new Date().toLocaleDateString('en-CA').slice(0, 7);
  const months = sf4ManualMonths(state).filter((m) => m <= now);
  const [picked, setPicked] = useState('');
  const month = months.includes(picked) ? picked : months.includes(now) ? now : months[months.length - 1];
  if (!month) return <p className="gp-card p-5 text-sm">No months to type yet. Check the Term 2 and Term 3 dates.</p>;
  const saved = state.sf4Manual?.[`${sectionId}|${month}`];

  return (
    <div className="space-y-4">
      <section className="gp-card space-y-3 p-5">
        <h1 className="text-xl font-extrabold text-[#0f2748]">SF4 Input · {getSectionName(sectionId)}</h1>
        <p className="text-sm text-[#506581]">What you save here goes into School Form 4 and Monthly Enrollment.</p>
        <div className="flex flex-wrap gap-2">
          {months.map((m) => (
            <button key={m} type="button" aria-pressed={m === month} onClick={() => setPicked(m)}
              className={`rounded-full border px-3 py-1.5 text-xs font-bold ${m === month ? 'border-[#0f2748] bg-[#0f2748] text-white' : 'border-[#cfdceb] bg-white text-[#0f2748]'}`}>
              {monthLabel(m)}{state.sf4Manual?.[`${sectionId}|${m}`] ? ' ✓' : ''}
            </button>
          ))}
        </div>
      </section>
      {/* A new key reloads the boxes when the month, or the saved copy, changes. */}
      <ManualForm key={`${sectionId}|${month}|${saved ? JSON.stringify(saved) : ''}`} sectionId={sectionId} month={month} />
    </div>
  );
};

const ManualForm: React.FC<{ sectionId: string; month: string }> = ({ sectionId, month }) => {
  const { state, setSf4Manual, notify } = useSchool();
  const key = `${sectionId}|${month}`;
  const saved = state.sf4Manual?.[key];
  const [draft, setDraft] = useState<Draft>(() => {
    const text = (p: [number, number]): [string, string] => [String(p[0]), String(p[1])];
    const blank = Object.fromEntries(SF4_MANUAL_KEYS.map((k) => [k, ['', '']])) as Draft;
    if (saved) SF4_MANUAL_KEYS.forEach((k) => { blank[k] = text(saved[k]); });
    else {
      // Start with the class list count, and carry the totals of the last month typed in.
      const auto = buildSf4Rows(state, month).find((r) => r.sectionId === sectionId);
      if (auto?.registered) blank.registered = text(auto.registered);
      const before = Object.keys(state.sf4Manual ?? {}).filter((k) => k.startsWith(`${sectionId}|`)).map((k) => k.split('|')[1]).filter((m) => m < month).sort().pop();
      const last = before ? state.sf4Manual![`${sectionId}|${before}`] : undefined;
      if (last && auto) CARRY.forEach(([prev]) => { blank[prev] = text(auto[prev]); });
    }
    return blank;
  });
  const [remarks, setRemarks] = useState(saved?.remarks ?? '');
  const num = (v: string) => Math.max(0, Number(v) || 0);
  const pct = (i?: 0 | 1) => {
    const sum = (p: [string, string]) => (i === undefined ? num(p[0]) + num(p[1]) : num(p[i]));
    return sum(draft.registered) ? `${((sum(draft.daily) / sum(draft.registered)) * 100).toFixed(1)}%` : '—';
  };

  const save = () => {
    if (draft.registered.some((v) => v === '') || draft.daily.some((v) => v === '')) {
      notify('Type the registered learners and the daily average for male and female.', 'warning');
      return;
    }
    if ([0, 1].some((i) => num(draft.daily[i]) > num(draft.registered[i]))) {
      notify('The daily average cannot be higher than the registered learners.', 'warning');
      return;
    }
    const value = { remarks: remarks.trim() } as Sf4Manual;
    SF4_MANUAL_KEYS.forEach((k) => {
      const clean = (v: string) => (k === 'daily' ? Math.round(num(v) * 100) / 100 : Math.floor(num(v)));
      value[k] = [clean(draft[k][0]), clean(draft[k][1])];
    });
    setSf4Manual(key, value);
    notify(`SF4 figures for ${monthLabel(month)} saved.`);
  };

  return (
    <section className="gp-card space-y-3 p-4 sm:p-5">
      <table className="w-full table-fixed text-sm text-[#0f2748]">
        <thead>
          <tr className="text-[11px] uppercase text-[#506581]">
            <th className="w-[42%] py-1 text-left">SF4 item</th><th>Male</th><th>Female</th><th className="w-[16%]">Total</th>
          </tr>
        </thead>
        <tbody>
          {LINES.map(([k, title, note], n) => (
            <tr key={k} className="border-t border-[#eef2f8]">
              <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                {title && <span className="block font-bold">{title}</span>}
                <span className="block text-xs text-[#506581]">{note}</span>
              </th>
              {([0, 1] as const).map((i) => (
                <td key={i} className="px-1 align-bottom">
                  <input type="number" min={0} step={k === 'daily' ? '0.01' : '1'} inputMode={k === 'daily' ? 'decimal' : 'numeric'} placeholder="0"
                    aria-label={`${title || LINES[n - 1][1]} ${note}, ${i ? 'female' : 'male'}`} value={draft[k][i]}
                    onChange={(e) => setDraft((d) => ({ ...d, [k]: i ? [d[k][0], e.target.value] : [e.target.value, d[k][1]] }))}
                    className="mb-1.5 w-full min-w-0 rounded-lg border border-[#a9b8cf] bg-white px-1 py-1.5 text-center text-sm" />
                </td>
              ))}
              <td className="text-center align-middle font-extrabold">{Math.round((num(draft[k][0]) + num(draft[k][1])) * 100) / 100}</td>
            </tr>
          ))}
          <tr className="border-t border-[#eef2f8] font-extrabold">
            <th scope="row" className="py-2 text-left">Percentage of attendance</th>
            <td className="text-center text-xs">{pct(0)}</td><td className="text-center text-xs">{pct(1)}</td><td className="text-center text-xs">{pct()}</td>
          </tr>
        </tbody>
      </table>
      <label className="grid gap-1 text-xs font-bold text-[#0f2748]">
        Remarks (name and reason of dropped, transferred or NLPA learners)
        <textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} className={input} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={save} className="gp-btn-gold rounded-full px-5 py-2 text-xs font-extrabold">{saved ? 'Update' : 'Save'}</button>
        {saved && (
          <button type="button" onClick={() => window.confirm(`Remove the typed figures for ${monthLabel(month)}?`) && setSf4Manual(key, null)} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">Remove</button>
        )}
        <span className="text-xs text-[#506581]">{saved ? 'Saved. SF4 uses these figures.' : 'Not saved yet.'}</span>
      </div>
    </section>
  );
};
