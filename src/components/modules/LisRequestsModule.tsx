import React, { useState } from 'react';
import { useSchool } from '../../context/SchoolContext';
import { supabase } from '../../supabase';
import { LisRequest } from '../../types/school';

const TYPES = ['Enrollment with Gap', 'Correction of Learner Details', 'EOSY Status Correction', 'LRN Concern', 'Transfer / School Movement Issue', 'Other LIS Request'];
const STATUSES = ['Submitted', 'Under Review', 'Returned for Correction', 'Forwarded to Division Planning Officer', 'Awaiting Division Decision',
  'Approved by Division Planning Officer', 'Not Approved by Division Planning Officer', 'Completed', 'Rejected'];
const BUCKET = 'lis-documents';
const input = 'w-full rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm font-normal';
const label = 'grid gap-1 text-xs font-bold text-[#0f2748]';
const when = (iso: string) => new Date(iso).toLocaleString();

interface Row { name: string; lrn: string; term: string }
const blank = (): Row => ({ name: '', lrn: '', term: 'Term 1' });

async function openFile(path: string, notify: (m: string, t?: 'warning') => void) {
  const win = window.open('', '_blank'); // opened on the click so the browser does not block it
  const res = await supabase?.storage.from(BUCKET).createSignedUrl(path, 120);
  if (res?.data && win) win.location.href = res.data.signedUrl;
  else { win?.close(); notify('Could not open the file. Only the uploader or the admin may view it.', 'warning'); }
}

/** teacherId = the adviser filing requests; null = the LIS Coordinator processing all of them. */
export const LisRequestsModule: React.FC<{ teacherId: string | null }> = ({ teacherId }) => {
  const { state, saveLisRequest, deleteLisRequest, notify } = useSchool();
  const sectionId = state.advisers.find((a) => a.teacherId === teacherId)?.sectionId;
  const section = state.sections.find((s) => s.id === sectionId);
  const learners = state.learners.filter((l) => l.sectionId === sectionId).sort((a, b) => a.lastName.localeCompare(b.lastName));
  const [type, setType] = useState('');
  const [details, setDetails] = useState('');
  const [rows, setRows] = useState<Row[]>([blank()]);
  const [files, setFiles] = useState<File[]>([]);
  const [editing, setEditing] = useState<LisRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState('');
  const [filter, setFilter] = useState('');

  const list = (state.lisRequests ?? [])
    .filter((r) => (teacherId ? r.teacherId === teacherId : true) && (!filter || r.status === filter))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const reset = () => { setType(''); setDetails(''); setRows([blank()]); setFiles([]); setEditing(null); };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!section || !teacherId) return;
    if (rows.some((r) => !r.name.trim())) return notify('Enter the name of every learner.', 'warning');
    if (files.some((f) => !/\.(pdf|jpe?g|png)$/i.test(f.name) || f.size > 10 * 1024 * 1024)) return notify('Attachments must be PDF, JPG or PNG, 10 MB each at most.', 'warning');
    if (files.length && !supabase) return notify('Attachments need the online database. Remove the files or try again online.', 'warning');
    setBusy(true);
    const id = editing?.id ?? crypto.randomUUID();
    const uploaded = [...(editing?.files ?? [])];
    for (const f of files) {
      const path = `${id}/${crypto.randomUUID()}_${f.name.replace(/[^\w.-]+/g, '_')}`;
      const { error } = await supabase!.storage.from(BUCKET).upload(path, f, { contentType: f.type });
      if (error) { setBusy(false); return notify(`Upload failed, request not submitted: ${error.message}`, 'warning'); }
      uploaded.push({ name: f.name, path });
    }
    const now = new Date().toISOString();
    saveLisRequest({
      ...editing,
      id,
      code: editing?.code ?? `LIS-${id.slice(0, 8).toUpperCase()}`,
      teacherId,
      adviserName: state.teachers.find((t) => t.id === teacherId)?.name ?? '',
      sectionName: section.name,
      gradeLevel: section.gradeLevel,
      schoolYear: editing?.schoolYear ?? state.meta.schoolYear,
      type,
      details: details.trim(),
      learners: rows.map((r) => ({ ...r, name: r.name.trim() })),
      files: uploaded,
      status: 'Submitted',
      createdAt: editing?.createdAt ?? now,
      history: [...(editing?.history ?? []), { status: 'Submitted', note: editing ? 'Resubmitted by adviser' : '', at: now }],
    });
    setBusy(false);
    reset();
    form.reset();
    notify('LIS request submitted.', 'success');
  };

  const process = (e: React.FormEvent<HTMLFormElement>, r: LisRequest) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<'status' | 'divisionReference' | 'remarks', string>;
    saveLisRequest({ ...r, ...data, history: [...r.history, { status: data.status, note: data.remarks, at: new Date().toISOString() }] });
    notify(`${r.code} updated.`, 'success');
  };

  const remove = async (r: LisRequest) => {
    if (!window.confirm(`Delete ${r.code} and its attachments? This cannot be undone.`)) return;
    if (r.files.length && supabase) {
      const { error } = await supabase.storage.from(BUCKET).remove(r.files.map((f) => f.path));
      if (error) return notify(`Could not delete the attachments: ${error.message}`, 'warning');
    }
    deleteLisRequest(r.id);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">LIS Requests</h1>
        <p className="mt-0.5 text-sm text-[#5a6a86]">{teacherId ? `${section?.name ?? 'No advisory section'} · S.Y. ${state.meta.schoolYear}` : 'Requests filed by class advisers'}</p>
      </div>

      {teacherId && section && (
        <form onSubmit={(e) => void submit(e)} className="gp-card grid gap-3 p-5">
          <h2 className="font-display text-lg font-extrabold text-[#0f2748]">{editing ? `Resubmit ${editing.code}` : 'New request'}</h2>
          <label className={label}>Type of LIS request
            <select required className={input} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">Select request type</option>
              {TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <datalist id="lis-learners">{learners.map((l) => <option key={l.id} value={`${l.lastName}, ${l.firstName}`} />)}</datalist>
          {rows.map((r, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]">
              <input required list="lis-learners" placeholder="Learner (Last, First)" className={input} value={r.name}
                onChange={(e) => {
                  const hit = learners.find((l) => `${l.lastName}, ${l.firstName}` === e.target.value);
                  setRow(i, { name: e.target.value, ...(hit ? { lrn: hit.lrn } : {}) });
                }} />
              <input placeholder="LRN (if any)" className={input} value={r.lrn} onChange={(e) => setRow(i, { lrn: e.target.value })} />
              <select className={input} value={r.term} onChange={(e) => setRow(i, { term: e.target.value })}>
                {['Term 1', 'Term 2', 'Term 3'].map((t) => <option key={t}>{t}</option>)}
              </select>
              <button type="button" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, n) => n !== i))} className="gp-btn-line rounded-full px-3 py-1.5 text-xs font-bold disabled:opacity-40">Remove</button>
            </div>
          ))}
          <button type="button" onClick={() => setRows([...rows, blank()])} className="gp-btn-line justify-self-start rounded-full px-3 py-1.5 text-xs font-bold">+ Add learner</button>
          <label className={label}>Request details
            <textarea required rows={3} maxLength={3000} className={input} value={details} onChange={(e) => setDetails(e.target.value)} />
          </label>
          <label className={label}>Supporting documents (PDF, JPG, PNG; 10 MB each)
            <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" className={input} onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
          </label>
          <label className="flex items-start gap-2 text-xs text-[#0f2748]"><input type="checkbox" required /> This request is for official school LIS processing and the information is accurate.</label>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="gp-btn-gold rounded-full px-4 py-2 text-xs font-extrabold">{busy ? 'Submitting…' : 'Submit request'}</button>
            {editing && <button type="button" onClick={reset} className="gp-btn-line rounded-full px-4 py-2 text-xs font-extrabold">Cancel</button>}
          </div>
        </form>
      )}

      <div className="gp-card grid gap-2 p-5">
        <select aria-label="Filter by status" className={input} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        {!list.length && <p className="text-sm text-[#5a6a86]">No requests.</p>}
        {list.map((r) => (
          <div key={r.id} className="rounded-xl border border-[#d9e3f0] p-3 text-xs text-[#0f2748]">
            <button type="button" onClick={() => setOpen(open === r.id ? '' : r.id)} className="flex w-full flex-wrap items-center justify-between gap-2 text-left font-bold">
              <span>{r.code} · {r.type} · {r.sectionName} ({r.learners.length})</span>
              <span className="rounded-full bg-[#eef3fb] px-2.5 py-0.5">{r.status}</span>
            </button>
            {open === r.id && (
              <div className="mt-3 grid gap-2">
                <p>{r.adviserName} · {r.gradeLevel} · S.Y. {r.schoolYear} · {when(r.createdAt)}</p>
                <ul>{r.learners.map((l, i) => <li key={i}>{l.name} · LRN {l.lrn || 'none'} · {l.term}</li>)}</ul>
                <p className="whitespace-pre-wrap">{r.details}</p>
                {r.files.map((f) => <button key={f.path} type="button" className="justify-self-start font-bold text-[#14308f] underline" onClick={() => void openFile(f.path, notify)}>{f.name}</button>)}
                {r.remarks && <p><b>Coordinator remarks:</b> {r.remarks}</p>}
                {r.divisionReference && <p><b>Division reference:</b> {r.divisionReference}</p>}
                <ul className="text-[#5a6a86]">{r.history.map((h, i) => <li key={i}>{when(h.at)} · {h.status}{h.note ? `: ${h.note}` : ''}</li>)}</ul>
                {!teacherId && (
                  <form onSubmit={(e) => process(e, r)} className="grid gap-2">
                    <label className={label}>Status<select name="status" defaultValue={r.status} className={input}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
                    <label className={label}>Division reference number<input name="divisionReference" defaultValue={r.divisionReference} className={input} /></label>
                    <label className={label}>Remarks to the adviser<textarea name="remarks" defaultValue={r.remarks} rows={2} className={input} /></label>
                    <div className="flex gap-2">
                      <button type="submit" className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold">Save update</button>
                      <button type="button" onClick={() => void remove(r)} className="gp-btn-line rounded-full px-4 py-2 text-xs font-extrabold">Delete</button>
                    </div>
                  </form>
                )}
                {teacherId && r.status === 'Returned for Correction' && (
                  <button type="button" className="gp-btn-gold justify-self-start rounded-full px-4 py-2 text-xs font-extrabold"
                    onClick={() => { setEditing(r); setType(r.type); setDetails(r.details); setRows(r.learners); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                    Edit and resubmit
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
