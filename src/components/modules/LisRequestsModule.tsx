import { Modal } from '../Modal';
import React, { useState } from 'react';
import { zipSync } from 'fflate';
import { useSchool } from '../../context/SchoolContext';
import { supabase } from '../../supabase';
import { LisLearner, LisRequest } from '../../types/school';
import { termOn } from '../../utils/terms';

const TYPES = ['Enrollment with Gap', 'Correction of Learner Details', 'EOSY Status Correction', 'LRN Concern', 'Transfer / School Movement Issue', 'Other LIS Request'];
const STATUSES = ['Submitted', 'Under Review', 'Returned for Correction', 'Forwarded to Division Planning Officer', 'Awaiting Division Decision',
  'Approved by Division Planning Officer', 'Not Approved by Division Planning Officer', 'Completed', 'Rejected'];
const BUCKET = 'lis-documents';
const input = 'w-full rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm font-normal';
const label = 'grid gap-1 text-xs font-bold text-[#0f2748]';
const when = (iso: string) => new Date(iso).toLocaleString();

const DOCS = ['PSA (birth certificate)', 'Report Card', 'Screenshot of the pending request in LIS'];
type Row = LisLearner & { upload?: File; checks: boolean[] };

const fullName = (l: LisLearner) => (l.lastName ? `${l.lastName}, ${[l.firstName, l.middleName, l.extName].filter(Boolean).join(' ')}` : l.name ?? '');
/** LASTNAME,FULL NAME_GRADE LEVEL.pdf */
const fileName = (l: LisLearner, gradeLevel: string) =>
  `${`${l.lastName},${[l.firstName, l.middleName, l.extName].filter(Boolean).join(' ')}_${gradeLevel}`.toUpperCase().replace(/[\\/:*?"<>|]/g, '')}.pdf`;
const usDate = (iso?: string) => (iso ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}` : '');

/** The message the LIS Coordinator pastes when forwarding a request. */
const message = (r: LisRequest, school: string) => [
  'Respectfully sending this request in attachment of PDF Format below student mentioned :',
  ...r.learners.map((l) => [
    '', `LRN ${l.lrn}`, '', 'First name', (l.firstName ?? fullName(l)).toUpperCase(), 'Middle name', (l.middleName ?? '').toUpperCase(), 'Last name', (l.lastName ?? '').toUpperCase(),
    'Ext name', (l.extName ?? '').toUpperCase(), 'Birthdate', '', usDate(l.birthDate), 'Gender', l.gender ?? '', "Mother's", 'Maiden name', (l.motherName ?? '').toUpperCase(),
  ].join('\n')),
  '', '', 'Attachments :', 'Report Card', 'PSA', 'Screenshot of the Request', '',
  'Thank you so much for your assistance.', '', '', 'DEESA M. TORRECAMPO', `LIS Coordinator, ${school}, SHS`,
].join('\n');

async function openFile(path: string, saveAs: string, notify: (m: string, t?: 'warning') => void) {
  const win = window.open('', '_blank'); // opened on the click so the browser does not block it
  const res = await supabase?.storage.from(BUCKET).createSignedUrl(path, 120, { download: saveAs });
  if (res?.data && win) win.location.href = res.data.signedUrl;
  else { win?.close(); notify('Could not open the file. Only the uploader or the admin may view it.', 'warning'); }
}

type StoredFile = { name: string; path: string };
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA');
const filesOf = (r: LisRequest) => [...r.learners.flatMap((l) => (l.file ? [l.file] : [])), ...r.files];

/** The PDF itself when there is only one file, otherwise one ZIP of all of them. */
async function downloadAll(list: StoredFile[], zipName: string, notify: (m: string, t?: 'warning') => void) {
  const files: Record<string, Uint8Array> = {};
  for (const f of list) {
    const res = await supabase?.storage.from(BUCKET).download(f.path);
    if (!res?.data) return notify(`Could not download ${f.name}. Nothing was saved.`, 'warning');
    let name = f.name;
    for (let n = 2; name in files; n += 1) name = f.name.replace(/(\.\w+)$/, ` (${n})$1`);
    files[name] = new Uint8Array(await res.data.arrayBuffer());
  }
  const names = Object.keys(files);
  const single = names.length === 1;
  const blob = new Blob([(single ? files[names[0]] : zipSync(files, { level: 0 })) as BlobPart]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = single ? names[0] : `${zipName}.zip`.replace(/[\\/:*?"<>|]/g, '');
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** teacherId = the adviser filing requests; null = the LIS Coordinator processing all of them. */
export const LisRequestsModule: React.FC<{ teacherId: string | null }> = ({ teacherId }) => {
  const { state, saveLisRequest, deleteLisRequest, notify } = useSchool();
  const sectionId = state.advisers.find((a) => a.teacherId === teacherId)?.sectionId;
  const section = state.sections.find((s) => s.id === sectionId);
  const learners = state.learners.filter((l) => l.sectionId === sectionId).sort((a, b) => a.lastName.localeCompare(b.lastName));
  const currentTerm = `Term ${termOn(state.terms, new Date().toLocaleDateString('en-CA')).slice(1)}`;
  const blank = (): Row => ({ lrn: '', term: currentTerm, lastName: '', firstName: '', checks: [false, false, false] });
  const [suggest, setSuggest] = useState(-1);
  const [type, setType] = useState('');
  const [details, setDetails] = useState('');
  const [rows, setRows] = useState<Row[]>([blank()]);
  const [editing, setEditing] = useState<LisRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [thanks, setThanks] = useState<{ code: string; type: string; count: number } | null>(null);
  const [open, setOpen] = useState('');
  const [filter, setFilter] = useState('');

  const list = (state.lisRequests ?? [])
    .filter((r) => (teacherId ? r.teacherId === teacherId : true) && (!filter || r.status === filter))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const [batch, setBatch] = useState('');
  const [skipped, setSkipped] = useState<string[]>([]);
  // Admin: requests of the same type filed on the same day are downloaded together.
  const withFiles = teacherId ? [] : (state.lisRequests ?? []).filter((r) => filesOf(r).length).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const batches = [...new Set(withFiles.map((r) => `${dayOf(r.createdAt)} · ${r.type}`))];
  const items = withFiles.filter((r) => `${dayOf(r.createdAt)} · ${r.type}` === batch).flatMap((r) => [
    ...r.learners.flatMap((l) => (l.file ? [{ ...l.file, label: `${fullName(l)} (${r.sectionName})` }] : [])),
    ...r.files.map((f) => ({ ...f, label: `${f.name} (${r.sectionName})` })),
  ]);
  const chosen = items.filter((f) => !skipped.includes(f.path));

  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const reset = () => { setType(''); setDetails(''); setRows([blank()]); setEditing(null); };

  const matches = (q: string) => {
    const k = q.trim().toLowerCase();
    return k ? learners.filter((l) => `${l.lastName}, ${l.firstName}`.toLowerCase().includes(k)).slice(0, 6) : [];
  };
  const pick = (i: number, l: (typeof learners)[number]) => {
    setRow(i, { lastName: l.lastName, firstName: l.firstName, middleName: l.middleName || l.middleInitial || '', lrn: l.lrn ?? '', birthDate: l.birthDate ?? '', gender: l.gender });
    setSuggest(-1);
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!section || !teacherId) return;
    if (rows.some((r) => !r.upload && !r.file)) return notify('Upload the combined PDF of every learner.', 'warning');
    if (rows.some((r) => r.upload && (!/\.pdf$/i.test(r.upload.name) || r.upload.size > 10 * 1024 * 1024))) return notify('Each learner needs one PDF file, 10 MB at most.', 'warning');
    if (!supabase) return notify('Uploading needs the online database. Try again online.', 'warning');
    setBusy(true);
    const id = editing?.id ?? crypto.randomUUID();
    const saved: LisLearner[] = [];
    for (const { upload, checks: _checks, ...row } of rows) {
      const learner: LisLearner = { ...row, lastName: row.lastName!.trim(), firstName: row.firstName!.trim() };
      if (upload) {
        const path = `${id}/${crypto.randomUUID()}.pdf`;
        const { error } = await supabase.storage.from(BUCKET).upload(path, upload, { contentType: 'application/pdf' });
        if (error) { setBusy(false); return notify(`Upload failed, request not submitted: ${error.message}`, 'warning'); }
        learner.file = { path, name: fileName(learner, section.gradeLevel) };
      }
      saved.push(learner);
    }
    const now = new Date().toISOString();
    const code = editing?.code ?? `LIS-${id.slice(0, 8).toUpperCase()}`;
    saveLisRequest({
      ...editing,
      id,
      code,
      teacherId,
      adviserName: state.teachers.find((t) => t.id === teacherId)?.name ?? '',
      sectionName: section.name,
      gradeLevel: section.gradeLevel,
      schoolYear: editing?.schoolYear ?? state.meta.schoolYear,
      type,
      details: details.trim(),
      learners: saved,
      files: editing?.files ?? [],
      status: 'Submitted',
      createdAt: editing?.createdAt ?? now,
      history: [...(editing?.history ?? []), { status: 'Submitted', note: editing ? 'Resubmitted by adviser' : '', at: now }],
    });
    setBusy(false);
    reset();
    form.reset();
    setThanks({ code, type, count: saved.length });
    notify(`Thank you! LIS request ${code} was submitted.`, 'success');
  };

  const process = (e: React.FormEvent<HTMLFormElement>, r: LisRequest) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<'status' | 'divisionReference' | 'remarks', string>;
    saveLisRequest({ ...r, ...data, history: [...r.history, { status: data.status, note: data.remarks, at: new Date().toISOString() }] });
    notify(`${r.code} updated.`, 'success');
  };

  const remove = async (r: LisRequest) => {
    if (!window.confirm(`Delete ${r.code} and its attachments? This cannot be undone.`)) return;
    const paths = [...r.files.map((f) => f.path), ...r.learners.flatMap((l) => (l.file ? [l.file.path] : []))];
    if (paths.length && supabase) {
      const { error } = await supabase.storage.from(BUCKET).remove(paths);
      if (error) return notify(`Could not delete the attachments: ${error.message}`, 'warning');
    }
    deleteLisRequest(r.id);
  };

  return (
    <div className="space-y-5">
      <Modal open={thanks !== null} onClose={() => setThanks(null)} title="LIS request submitted">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-3xl font-extrabold text-white">✓</div>
          <p className="text-base font-extrabold text-[#0f2748]">Thank you for submitting your request!</p>
          <p className="break-words text-sm font-bold text-[#0f2748]">{thanks?.code} · {thanks?.type} · {thanks?.count} learner(s)</p>
          <p className="text-sm text-[#5a6a86]">We received it, and it is now with the LIS Coordinator for review. You do not need to send it again. Watch the bell for updates.</p>
          <button type="button" onClick={() => setThanks(null)} className="gp-btn-navy rounded-lg px-6 py-2.5 text-xs font-extrabold">Done</button>
        </div>
      </Modal>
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
          {rows.map((r, i) => (
            <fieldset key={i} className="grid gap-2 rounded-xl border border-[#d9e3f0] p-3 sm:grid-cols-2">
              <div className="flex items-center justify-between sm:col-span-2">
                <b className="text-xs text-[#14308f]">Learner {i + 1}</b>
                <button type="button" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, n) => n !== i))} className="gp-btn-line rounded-full px-3 py-1 text-xs font-bold disabled:opacity-40">Remove learner</button>
              </div>
              <label className={`${label} sm:col-span-2`}>Surname *
                <input required autoComplete="off" className={input} placeholder="Type to search your masterlist" value={r.lastName}
                  onChange={(e) => { setRow(i, { lastName: e.target.value }); setSuggest(i); }} />
                {suggest === i && matches(r.lastName ?? '').map((l) => (
                  <button key={l.id} type="button" onClick={() => pick(i, l)} className="rounded-lg border border-[#d9e3f0] bg-[#f4f7fc] px-3 py-2 text-left">
                    {l.lastName}, {l.firstName} {l.middleName || l.middleInitial}
                  </button>
                ))}
              </label>
              {([['firstName', 'First name *', true], ['middleName', 'Middle name'], ['extName', 'Ext. name'], ['lrn', 'LRN'], ['birthDate', 'Birthdate *', true, 'date'], ['motherName', "Mother's maiden name * (Last, First, Middle)", true]] as [keyof LisLearner & string, string, boolean?, string?][]).map(([key, text, required, kind]) => (
                <label key={key} className={label}>{text}
                  <input type={kind ?? 'text'} required={required} className={input} value={(r[key] as string | undefined) ?? ''} onChange={(e) => setRow(i, { [key]: e.target.value })} />
                </label>
              ))}
              <label className={label}>Gender *
                <select required className={input} value={r.gender ?? ''} onChange={(e) => setRow(i, { gender: e.target.value })}>
                  <option value="">Select</option><option>Male</option><option>Female</option>
                </select>
              </label>
              <label className={label}>Term
                <select className={input} value={r.term} onChange={(e) => setRow(i, { term: e.target.value })}>
                  {['Term 1', 'Term 2', 'Term 3'].map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <div className="grid gap-2 rounded-xl border border-dashed border-[#b08d2e] bg-[#fbf3d5] p-3 text-xs text-[#0f2748] sm:col-span-2">
                <b>Learner credentials · upload as ONE PDF file</b>
                {DOCS.map((doc, d) => (
                  <label key={doc} className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 font-bold">
                    <input type="checkbox" required checked={r.checks[d]} onChange={(e) => setRow(i, { checks: r.checks.map((c, n) => (n === d ? e.target.checked : c)) })} /> {doc}
                  </label>
                ))}
                <label className={label}>Upload the combined PDF * (10 MB max)
                  <input type="file" accept="application/pdf,.pdf" required={!r.file} className={input} onChange={(e) => setRow(i, { upload: e.target.files?.[0] })} />
                </label>
                {r.lastName && r.firstName && <span>Saved as: {fileName(r, section.gradeLevel)}</span>}
              </div>
            </fieldset>
          ))}
          <button type="button" onClick={() => setRows([...rows, blank()])} className="gp-btn-line justify-self-start rounded-full px-3 py-1.5 text-xs font-bold">+ Add learner</button>
          <label className={label}>Request details
            <textarea rows={3} maxLength={3000} className={input} value={details} onChange={(e) => setDetails(e.target.value)} />
          </label>
          <label className="flex items-start gap-2 text-xs text-[#0f2748]"><input type="checkbox" required /> This request is for official school LIS processing and the information is accurate.</label>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="gp-btn-gold rounded-full px-4 py-2 text-xs font-extrabold">{busy ? 'Submitting…' : 'Submit request'}</button>
            {editing && <button type="button" onClick={reset} className="gp-btn-line rounded-full px-4 py-2 text-xs font-extrabold">Cancel</button>}
          </div>
        </form>
      )}

      {!teacherId && batches.length > 0 && (
        <div className="gp-card grid gap-2 p-5 text-xs text-[#0f2748]">
          <h2 className="font-display text-lg font-extrabold">Download credentials</h2>
          <select aria-label="Date and request type" className={input} value={batch} onChange={(e) => { setBatch(e.target.value); setSkipped([]); }}>
            <option value="">Select date and request type</option>
            {batches.map((b) => <option key={b}>{b}</option>)}
          </select>
          {items.length > 0 && (
            <>
              <label className="flex items-center gap-2 font-bold">
                <input type="checkbox" checked={chosen.length === items.length} onChange={(e) => setSkipped(e.target.checked ? [] : items.map((f) => f.path))} /> Select all ({chosen.length}/{items.length})
              </label>
              {items.map((f) => (
                <label key={f.path} className="flex items-center gap-2">
                  <input type="checkbox" checked={!skipped.includes(f.path)} onChange={(e) => setSkipped(e.target.checked ? skipped.filter((x) => x !== f.path) : [...skipped, f.path])} /> {f.label}
                </label>
              ))}
              <button type="button" disabled={!chosen.length} onClick={() => void downloadAll(chosen, `LIS_${batch.replace(' · ', '_')}`, notify)} className="gp-btn-navy justify-self-start rounded-full px-4 py-2 text-xs font-extrabold disabled:opacity-40">
                Download selected
              </button>
            </>
          )}
        </div>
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
                <p>{r.adviserName.toUpperCase()} · {r.gradeLevel} · S.Y. {r.schoolYear} · {when(r.createdAt)}</p>
                <ul className="grid gap-1">{r.learners.map((l, i) => (
                  <li key={i}>{fullName(l)} · LRN {l.lrn || 'none'} · {l.term}
                    {l.file && <button type="button" className="block font-bold text-[#14308f] underline" onClick={() => void openFile(l.file!.path, l.file!.name, notify)}>{l.file.name}</button>}
                  </li>
                ))}</ul>
                {!teacherId && (
                  <button type="button" className="gp-btn-gold justify-self-start rounded-full px-4 py-2 text-xs font-extrabold"
                    onClick={() => void navigator.clipboard.writeText(message(r, state.meta.name)).then(() => notify('Message copied.', 'success'), () => notify('Could not copy on this browser.', 'warning'))}>
                    Copy message
                  </button>
                )}
                <p className="whitespace-pre-wrap">{r.details}</p>
                {!teacherId && (r.files.length > 0 || r.learners.some((l) => l.file)) && (
                  <button type="button" className="gp-btn-navy justify-self-start rounded-full px-4 py-2 text-xs font-extrabold" onClick={() => void downloadAll(filesOf(r), `${r.code}_${r.sectionName}`, notify)}>
                    Download all credentials
                  </button>
                )}
                {r.files.map((f) => <button key={f.path} type="button" className="justify-self-start font-bold text-[#14308f] underline" onClick={() => void openFile(f.path, f.name, notify)}>{f.name}</button>)}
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
                {teacherId && (r.status === 'Submitted' || r.status === 'Returned for Correction') && (
                  <button type="button" onClick={() => void remove(r)} className="gp-btn-line justify-self-start rounded-full px-4 py-2 text-xs font-extrabold">Delete request</button>
                )}
                {teacherId && r.status === 'Returned for Correction' && (
                  <button type="button" className="gp-btn-gold justify-self-start rounded-full px-4 py-2 text-xs font-extrabold"
                    onClick={() => { setEditing(r); setType(r.type); setDetails(r.details); setRows(r.learners.map((l) => ({ ...l, lastName: l.lastName ?? l.name, checks: [true, true, true] }))); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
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
