import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Copy, FileSpreadsheet } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import type { ScheduleEntry, TermId } from '../types/school';
import { matchSubject, matchTeacher, newSubject, parseClassProgram, type ProgramSlot } from '../utils/classProgramImport';
import { scheduleTerm } from '../utils/scheduleTerm';
import { termName } from '../utils/terms';
import { Modal } from './Modal';

type NewEntry = Omit<ScheduleEntry, 'id' | 'uploadedBy' | 'updatedAt'>;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const minutes = (t: string) => {
  const m = t.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  return m ? ((Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(m[2]) : 0;
};
const daysOf = (e: { day: string; days?: string[] }) => e.days ?? DAYS.filter((d) => e.day.includes(d));
const clash = (a: NewEntry, b: NewEntry) =>
  minutes(a.startTime) < minutes(b.endTime) && minutes(b.startTime) < minutes(a.endTime) && daysOf(a).some((d) => daysOf(b).includes(d));
const same = (a: NewEntry, b: NewEntry) =>
  a.teacherId === b.teacherId && a.sectionId === b.sectionId && a.subjectId === b.subjectId && clash(a, b);

/** Splits new entries into those safe to add, those already saved, and those that clash with saved classes. */
function sort(entries: NewEntry[], saved: ScheduleEntry[]) {
  const add: NewEntry[] = [];
  const repeated: NewEntry[] = [];
  const blocked: NewEntry[] = [];
  for (const e of entries) {
    if (saved.some((x) => same(e, x))) repeated.push(e);
    else if (saved.some((x) => (x.teacherId === e.teacherId || x.sectionId === e.sectionId) && clash(e, x))) blocked.push(e);
    else add.push(e);
  }
  return { add, repeated, blocked };
}

const pick = 'w-full rounded-lg border bg-white px-2 py-2 text-xs font-bold text-[#0f2748]';
const line = 'rounded-full border border-[#cfdceb] bg-white px-3.5 py-2 text-xs font-extrabold text-[#0b3a8c]';

interface Props { leaderGrade?: string }

/** Upload the Excel class program, or copy another term's schedules into the term shown. */
export const ScheduleImport: React.FC<Props> = ({ leaderGrade }) => {
  const { state, allSchedules, activeTerm, importScheduleEntries, addSubjects, notify } = useSchool();
  const [book, setBook] = useState<{ name: string; sheets: { name: string; slots: ProgramSlot[] }[] } | null>(null);
  const [sheet, setSheet] = useState(0);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [from, setFrom] = useState<TermId | ''>('');

  const sections = state.sections.filter((s) => !leaderGrade || s.gradeLevel === leaderGrade);

  const open = async (file: File) => {
    try {
      const wb = XLSX.read(await file.arrayBuffer());
      const sheets = wb.SheetNames.map((name) => ({
        name,
        slots: parseClassProgram(XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' }) as unknown[][]),
      })).filter((s) => s.slots.length);
      if (!sheets.length) return notify('No class program found. The sheet needs “Time, Min., MON … FRI” headers per section.', 'warning');
      setPicked({});
      setSheet(0);
      setBook({ name: file.name, sheets });
    } catch {
      notify('Could not read that Excel file.', 'warning');
    }
  };

  const slots = book?.sheets[sheet]?.slots ?? [];
  const labels = {
    sec: [...new Set(slots.map((s) => s.section))],
    sub: [...new Set(slots.map((s) => s.subject))].filter((x) => x !== 'HOMEROOM'),
    tch: [...new Set(slots.flatMap((s) => s.teachers))],
  };
  const chosen = (kind: 'sec' | 'sub' | 'tch', text: string) => {
    const typed = picked[`${kind}|${text}`];
    if (typed !== undefined) return typed;
    if (kind === 'sec') return sections.find((s) => s.name.toUpperCase() === text.toUpperCase())?.id ?? '';
    return kind === 'sub' ? matchSubject(text, state.subjects) : matchTeacher(text, state.teachers);
  };

  const preview = useMemo(() => {
    const entries: NewEntry[] = [];
    let unmatched = 0;
    for (const s of slots) {
      const sectionId = chosen('sec', s.section);
      const subjectId = s.subject === 'HOMEROOM' ? 'homeroom' : chosen('sub', s.subject);
      for (const who of s.teachers.length ? s.teachers : ['']) {
        const teacherId = who ? chosen('tch', who) : '';
        const section = sections.find((x) => x.id === sectionId);
        if (!section || !subjectId || !teacherId) { unmatched += 1; continue; }
        entries.push({
          gradeLevel: section.gradeLevel, sectionId, subjectId, teacherId,
          day: s.days.join(', '), days: s.days, startTime: s.start, endTime: s.end,
          room: s.async ? 'Asynchronous' : section.room || 'TBD',
        });
      }
    }
    return { ...sort(entries, state.schedules), unmatched };
  }, [book, sheet, picked, state.schedules, state.subjects, state.teachers, state.sections]);

  const describe = (e: NewEntry) => [
    state.teachers.find((t) => t.id === e.teacherId)?.name,
    state.subjects.find((s) => s.id === e.subjectId)?.title ?? 'Daily / Homeroom',
    state.sections.find((s) => s.id === e.sectionId)?.name,
    `${e.day} ${e.startTime}–${e.endTime}`,
  ].join(' · ');
  // The same teacher in two places at once inside the file itself.
  const doubled = preview.add.filter((a, i) => preview.add.some((b, j) => j > i && a.teacherId === b.teacherId && a.sectionId !== b.sectionId && clash(a, b)));
  const missing = labels.sub.filter((x) => !chosen('sub', x));

  const save = () => {
    if (!preview.add.length) return;
    if (!window.confirm(`Add ${preview.add.length} class schedules to ${termName(activeTerm)}?`)) return;
    importScheduleEntries(preview.add);
    setBook(null);
  };

  const copyTerm = () => {
    if (!from) return;
    const entries: NewEntry[] = allSchedules
      .filter((e) => scheduleTerm(state, e) === from && (!leaderGrade || e.gradeLevel === leaderGrade))
      .map(({ id: _id, uploadedBy: _by, updatedAt: _at, tagged: _tagged, termId: _term, ...rest }) => rest);
    if (!entries.length) return notify(`${termName(from)} has no schedules to copy.`, 'warning');
    const { add, repeated, blocked } = sort(entries, state.schedules);
    if (!add.length) return notify(`Nothing to copy: ${repeated.length} already there, ${blocked.length} in conflict.`, 'info');
    const note = repeated.length || blocked.length ? `\n\nSkipped: ${repeated.length} already there, ${blocked.length} in conflict.` : '';
    if (window.confirm(`Copy ${add.length} class schedules from ${termName(from)} to ${termName(activeTerm)}?${note}`)) importScheduleEntries(add);
  };

  const mapping = (kind: 'sec' | 'sub' | 'tch', title: string, options: { id: string; name: string }[]) => (
    <fieldset className="space-y-2">
      <legend className="text-xs font-extrabold text-[#0a2a6b]">{title}</legend>
      {labels[kind].map((text) => (
        <label key={text} className="grid grid-cols-2 items-center gap-2 text-xs font-semibold text-[#0f2748]">
          <span className="break-words">{text}</span>
          <select className={`${pick} ${chosen(kind, text) ? 'border-[#cfdceb]' : 'border-rose-400 bg-rose-50'}`} value={chosen(kind, text)}
            onChange={(e) => setPicked((p) => ({ ...p, [`${kind}|${text}`]: e.target.value }))}>
            <option value="">Skip (not matched)</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
      ))}
    </fieldset>
  );

  return (
    <div className="flex w-full flex-col items-center gap-2">
      <label className={`${line} inline-flex cursor-pointer items-center gap-2`}>
        <FileSpreadsheet className="h-4 w-4" /> Upload Excel Class Program
        <input type="file" accept=".xlsx,.xls" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void open(f); e.target.value = ''; }} />
      </label>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <select aria-label="Term to copy from" value={from} onChange={(e) => setFrom(e.target.value as TermId)} className="rounded-full border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]">
          <option value="">Copy from…</option>
          {state.terms.filter((t) => t.id !== activeTerm).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <button type="button" disabled={!from || from === activeTerm} onClick={copyTerm} className={`${line} inline-flex items-center gap-2 disabled:opacity-40`}>
          <Copy className="h-4 w-4" /> Copy to {termName(activeTerm)}
        </button>
      </div>

      <Modal open={Boolean(book)} onClose={() => setBook(null)} title="Check before saving" subtitle={`${book?.name ?? ''} → ${termName(activeTerm)}`} maxWidthClass="max-w-2xl">
        <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1 text-left">
          {book && book.sheets.length > 1 && (
            <label className="block text-xs font-extrabold text-[#0a2a6b]">Sheet
              <select className={`${pick} mt-1 border-[#cfdceb]`} value={sheet} onChange={(e) => { setSheet(Number(e.target.value)); setPicked({}); }}>
                {book.sheets.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
              </select>
            </label>
          )}
          {mapping('sec', 'Sections', sections)}
          {mapping('sub', 'Subjects', state.subjects.map((s) => ({ id: s.id, name: s.title })))}
          {missing.length > 0 && (leaderGrade
            ? <p className="text-xs font-bold text-rose-700">Ask the LIS Coordinator to add the missing subjects, or pick a match above.</p>
            : <button type="button" className={line} onClick={() => addSubjects(missing.map((x) => ({ ...newSubject(x), defaultWeights: { WW: 25, PT: 50, QA: 25 } })))}>+ Add {missing.length} missing subject(s)</button>)}
          {mapping('tch', 'Teachers', state.teachers.map((t) => ({ id: t.id, name: t.name })))}

          <div role="status" className="rounded-lg bg-[#f1f5fd] p-3 text-xs font-bold text-[#0a2a6b]">
            <p>{preview.add.length} to add · {preview.repeated.length} already saved · {preview.blocked.length} in conflict · {preview.unmatched} not matched</p>
            {preview.blocked.length > 0 && (
              <ul className="mt-2 space-y-1 font-semibold text-rose-800">{preview.blocked.map((e, i) => <li key={i}>Skipped (conflict): {describe(e)}</li>)}</ul>
            )}
            {doubled.length > 0 && (
              <ul className="mt-2 space-y-1 font-semibold text-amber-800">{doubled.map((e, i) => <li key={i}>Check in Excel, teacher is in two sections: {describe(e)}</li>)}</ul>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={line} onClick={() => setBook(null)}>Cancel</button>
            <button type="button" disabled={!preview.add.length} onClick={save} className="rounded-full bg-[#0b47b8] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-40">Save {preview.add.length} schedules</button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
