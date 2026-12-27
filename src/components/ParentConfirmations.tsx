import React, { useEffect, useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { supabase } from '../supabase';

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const when = (d?: string) => (d ? new Date(d).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');

export const ParentProofs: React.FC<{ sectionId?: string }> = ({ sectionId }) => {
  const { state, activeTerm, notify, getSectionName } = useSchool();
  const [term, setTerm] = useState<string>(activeTerm);
  const [sec, setSec] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState('Loading…');
  const [shown, setShown] = useState<any[]>([]);

  useEffect(() => {
    setMsg('Loading…');
    void supabase?.from('parent_confirmations').select('learner_id, term_id, guardian_name, relation, confirmed_at').eq('term_id', term)
      .then(({ data, error }) => { setRows(data ?? []); setMsg(error ? 'Could not load the confirmations.' : ''); });
  }, [term]);

  const gone = state.learnerStatuses ?? {};
  const list = state.learners
    .filter((l) => !gone[l.id] && (sectionId ? l.sectionId === sectionId : !sec || l.sectionId === sec))
    .map((l) => ({ l, name: `${l.lastName}, ${l.firstName}`, r: rows.find((x) => x.learner_id === l.id) }))
    .filter((x) => (!status || (status === 'yes') === !!x.r) && x.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const done = list.filter((x) => x.r);
  const pending = list.filter((x) => !x.r);

  const copy = async (v: string[]) => {
    try { await navigator.clipboard.writeText(v.join('\n')); notify('Copied.'); } catch { notify('Could not copy.', 'warning'); }
  };
  // Pictures are fetched only when someone asks to see or print them.
  const pictures = async (items: typeof done) => {
    const { data, error } = await supabase!.from('parent_confirmations').select('learner_id, photo, signature')
      .eq('term_id', term).in('learner_id', items.map((x) => x.l.id));
    if (error || !data) { notify('Could not load the pictures.', 'warning'); return []; }
    return items.map((x) => ({ ...x, ...data.find((d) => d.learner_id === x.l.id) }));
  };
  const print = async () => {
    const w = window.open('', '_blank');
    if (!w) return notify('Allow pop-ups to print.', 'warning');
    const all = await pictures(done);
    w.document.write(`<title>Parent Confirmations ${esc(term)}</title><body style="font-family:sans-serif"><h2>Parent Confirmations (${esc(term)})</h2>` +
      all.map((x: any) => `<div style="break-inside:avoid;border-top:1px solid #ccc;padding:8px 0"><img src="${esc(x.photo)}" height="90"> <img src="${esc(x.signature)}" height="60"><br><b>${esc(x.name)}</b> · ${esc(x.r.guardian_name)} (${esc(x.r.relation)}) · ${esc(when(x.r.confirmed_at))}</div>`).join(''));
    w.document.close();
    w.onload = () => w.print();
    window.setTimeout(() => w.print(), 600);
  };
  const csv = () => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const data = [['Learner', 'Section', 'Status', 'Parent / Guardian', 'Relation', 'Date'], ...list.map((x) => [x.name, getSectionName(x.l.sectionId), x.r ? 'Confirmed' : 'Pending', x.r?.guardian_name, x.r?.relation, x.r ? when(x.r.confirmed_at) : ''])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + data.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = `parent-confirmations-${term}.csv`;
    a.click();
  };

  const sel = 'mt-1 block w-full rounded-lg border border-[#a9b8cf] bg-white px-3 py-2 text-sm text-[#0f2748]';
  const btn = 'gp-btn-line rounded-full px-4 py-2 text-xs font-bold disabled:opacity-40';
  const lab = 'text-xs font-bold uppercase text-[#506581]';
  return (
    <section className="gp-card space-y-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0f2748]">Parent Confirmations</h2>
          <p className="text-sm text-[#506581]">Parents who confirmed they have seen their child’s grade report.</p>
        </div>
        <button type="button" onClick={csv} className={btn}>CSV</button>
      </div>
      <div className="grid gap-2 sm:grid-cols-4">
        <label className={lab}>Term<select className={sel} value={term} onChange={(e) => setTerm(e.target.value)}>{state.terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
        <label className={lab}>Section<select className={sel} value={sectionId ?? sec} disabled={!!sectionId} onChange={(e) => setSec(e.target.value)}><option value="">All sections</option>{state.sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className={lab}>Status<select className={sel} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option><option value="yes">Confirmed</option><option value="no">Pending</option></select></label>
        <label className={lab}>Search<input type="search" className={sel} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search learner" /></label>
      </div>
      <p className="text-sm text-[#0f2748]"><strong>{done.length}</strong> of <strong>{list.length}</strong> confirmed · <strong>{pending.length}</strong> not yet confirmed</p>
      {msg && <p role="status" className="text-sm text-[#506581]">{msg}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void copy(pending.map((x) => x.name))} className="gp-btn-gold rounded-full px-4 py-2 text-xs font-bold">Copy not yet confirmed</button>
        <button type="button" onClick={() => void copy(done.map((x) => x.r.guardian_name))} className={btn}>Copy parent names</button>
        <button type="button" onClick={() => void copy(done.map((x) => `${x.r.guardian_name} - ${x.name}`))} className={btn}>Parent + learner</button>
        <button type="button" onClick={() => void copy(list.map((x) => `${x.name} - ${x.r ? 'Confirmed' : 'Pending'}`))} className={btn}>Copy both</button>
        <button type="button" disabled={!done.length} onClick={() => void pictures(done).then(setShown)} className="gp-btn-navy rounded-full px-4 py-2 text-xs font-bold disabled:opacity-40">View all confirmed</button>
        <button type="button" disabled={!done.length} onClick={() => void print()} className={btn}>Print all confirmed</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead><tr className="bg-[#f1f5fb] text-xs uppercase">{['Learner', 'Section', 'Status', 'Parent / Guardian', 'Date', ''].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr></thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.l.id} className="border-t border-[#eef2f8]">
                <td className="px-3 py-3 font-bold">{x.name}</td>
                <td className="px-3">{getSectionName(x.l.sectionId)}</td>
                <td className={`px-3 font-bold ${x.r ? 'text-emerald-700' : 'text-amber-700'}`}>{x.r ? '✓ Confirmed' : 'Pending'}</td>
                <td className="px-3">{x.r ? `${x.r.guardian_name} (${x.r.relation})` : '—'}</td>
                <td className="px-3">{when(x.r?.confirmed_at)}</td>
                <td className="px-3">{x.r && <button type="button" onClick={() => void pictures([x]).then(setShown)} className={btn}>View</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length > 0 && (
        <div role="dialog" aria-label="Confirmation pictures" className="fixed inset-0 z-[70] overflow-auto bg-black/85 p-4">
          <div className="mx-auto max-w-lg space-y-3">
            <button type="button" onClick={() => setShown([])} className="sticky top-2 w-full rounded-full bg-white py-3 text-sm font-bold text-[#0f2748]">Close</button>
            {shown.map((x) => (
              <div key={x.l.id} className="rounded-2xl bg-white p-3 text-sm">
                <img src={x.photo} alt="Parent" className="w-full rounded-xl" />
                <img src={x.signature} alt="Signature" className="mx-auto h-24 object-contain" />
                <strong>{x.name}</strong><br />{x.r.guardian_name} ({x.r.relation}) · {when(x.r.confirmed_at)}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
