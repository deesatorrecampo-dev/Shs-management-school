import React, { useRef, useState } from 'react';
import { CalendarDays, CheckCircle2, FileText, Send, Save, X } from 'lucide-react';
import type { ScheduleEntry, SchoolState } from '../types/school';
import { useSchool } from '../context/SchoolContext';

type Time = [string, string, string]; // hour, minute, AM/PM
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const to24 = ([h, m, ap]: Time) => !h ? '' : `${String((Number(h) % 12) + (ap === 'PM' ? 12 : 0)).padStart(2, '0')}:${m.padStart(2, '0')}`;
const from24 = (v: string): Time => {
  const [h, m] = v.split(':').map(Number);
  return [String(h % 12 || 12).padStart(2, '0'), String(m).padStart(2, '0'), h < 12 ? 'AM' : 'PM'];
};
const field = 'mt-1 w-full rounded-lg border border-[#cfdceb] bg-white px-3 py-2 text-sm font-semibold text-[#0f2748]';
const blue = 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#0b47b8] px-4 py-2.5 text-sm font-extrabold text-white disabled:opacity-40';
const white = 'inline-flex items-center justify-center gap-2 rounded-lg border border-[#cfdceb] bg-white px-4 py-2.5 text-sm font-extrabold text-[#0b3a8c]';

const Step: React.FC<{ n: number; title: string; children: React.ReactNode }> = ({ n, title, children }) => (
  <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border-2 border-[#cbd9f5] bg-white shadow-md">
    <h3 className="flex items-center gap-3 bg-[#0a2a6b] px-3 py-2.5 text-base font-extrabold text-white">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#fcd34d] text-[#0a2a6b]">{n}</span>{title}
    </h3>
    <div className="flex flex-1 flex-col gap-3 p-4">{children}</div>
  </section>
);

interface Props {
  state: SchoolState;
  teacherId: string; onTeacher: (id: string) => void; search: React.ReactNode;
  weeklyHours: number;
  sectionId: string; onSection: (id: string) => void;
  subjectId: string; onSubject: (id: string) => void;
  days: string[]; onDay: (d: string) => void;
  start: Time; onStart: (t: Time) => void;
  end: Time; onEnd: (t: Time) => void;
  room: string; onRoom: (r: string) => void;
  ready: boolean; // section, subject, day and time are all filled in
  editing: boolean; override: React.ReactNode;
  conflicts: { id: string; kind: string; teacher: string; subject: string; section: string; when: string }[];
  suggestions: { start: string; end: string }[]; // free times of the same length
  onSuggestion: (slot: { start: string; end: string }) => void;
  onSave: (e: React.FormEvent) => void; onCancel: () => void;
  onEdit: (s: ScheduleEntry) => void; onDelete: (id: string) => void;
  posted: boolean; onPreview: () => void; onPost: () => void;
  below: React.ReactNode; // designations, shown under Build Schedule
  extras: React.ReactNode; // CSV, designation and delete actions of the scheduler
}

/** The guided schedule-to-ITL flow. All data and actions come from the existing scheduler. */
export const ScheduleFlow: React.FC<Props> = (p) => {
  const { activeTerm, setActiveTerm } = useSchool();
  const [everyone, setEveryone] = useState(false);
  const [openId, setOpenId] = useState(''); // teacher whose classes are shown in the all-teachers view
  const build = useRef<HTMLDivElement>(null);
  const teacher = p.state.teachers.find((t) => t.id === p.teacherId);
  // Position title as entered in SF4, else the one on the teacher record.
  const title = (id: string) => p.state.sf4Staff?.[id]?.position?.trim() || p.state.teachers.find((t) => t.id === id)?.position || '';
  const subject = (id: string) => p.state.subjects.find((s) => s.id === id)?.title ?? 'Daily / Homeroom';
  const section = (id: string) => p.state.sections.find((s) => s.id === id)?.name ?? '—';
  const rows = p.state.schedules.filter((s) => everyone || s.teacherId === p.teacherId);
  const isPosted = (id: string) => p.state.itlPosts.some((x) => x.teacherId === id && x.status === 'posted');
  // One block per teacher, so the name is written once above that teacher's classes.
  const order = (s: ScheduleEntry) => {
    const [, h = '0', m = '0', ap = 'AM'] = s.startTime.match(/(\d+):(\d+)\s*(AM|PM)?/i) ?? [];
    return DAYS.indexOf((s.days?.[0] ?? s.day).slice(0, 3)) * 10000 + ((Number(h) % 12) + (ap.toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(m);
  };
  const byTime = [...rows].sort((a, b) => order(a) - order(b));
  const groups = everyone
    ? [...p.state.teachers].sort((a, b) => a.name.localeCompare(b.name))
      .map((t) => ({ id: t.id, name: t.name, list: byTime.filter((s) => s.teacherId === t.id) }))
      .filter((g) => g.list.length)
    : [{ id: p.teacherId, name: '', list: rows }];
  const heads = ['Day', 'Time', 'Subject', 'Section', 'Room', ...(everyone ? [] : ['Status']), ''];
  const status = p.posted ? 'Posted' : 'Draft';
  const touch = <T,>(fn: (v: T) => void) => fn;

  return (
    <div id="schedule-flow" className="no-print grid scroll-mt-24 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]">
      <Step n={1} title="Select Teacher">
        <label className="text-xs font-extrabold text-[#0a2a6b]">Term
          <select value={activeTerm} onChange={(e) => setActiveTerm(e.target.value as typeof activeTerm)} className={field}>
            {p.state.terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        {p.search}
        <select aria-label="Select a teacher" value={p.teacherId} onChange={(e) => touch(p.onTeacher)(e.target.value)} className={field}>
          {p.state.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}{title(t.id) ? ` — ${title(t.id)}` : ''}</option>)}
        </select>
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#f1f5fd] p-3">
          {teacher?.avatarDataUrl
            ? <img src={teacher.avatarDataUrl} alt="" className="h-20 w-20 rounded-full object-cover" />
            : <span className="grid h-20 w-20 place-items-center rounded-full bg-[#dbe6fb] text-2xl font-black text-[#0a2a6b]">{teacher?.name.charAt(0)}</span>}
          <div className="min-w-0 flex-1 break-words"><b className="block text-[#0a2a6b]">{teacher?.name}</b><span className="text-xs text-[#5a6a86]">{title(p.teacherId)}</span></div>
          <div className="w-full rounded-lg bg-[#dbe6fb] px-3 py-2 text-center text-[#0a2a6b]">
            <span className="block text-[11px] font-bold">Current Load</span>
            <b className="text-xl">{p.weeklyHours.toFixed(2)}</b> <span className="text-xs">hrs/week</span>
          </div>
        </div>
      </Step>

      <div ref={build} className="grid min-w-0 content-start gap-4">
        <Step n={2} title="Build Schedule">
          <form onSubmit={p.onSave} className="grid gap-3 text-xs font-extrabold text-[#0a2a6b] sm:grid-cols-2">
            <label>Section<select className={field} value={p.sectionId} onChange={(e) => touch(p.onSection)(e.target.value)}>
              <option value="" disabled>Select section</option>
              {p.state.sections.map((s) => <option key={s.id} value={s.id}>{s.gradeLevel} – {s.name}</option>)}</select></label>
            <label>Subject<select className={field} value={p.subjectId} onChange={(e) => touch(p.onSubject)(e.target.value)}>
              <option value="" disabled>Select subject</option>
              <option value="homeroom">Daily / Homeroom</option>
              {p.state.subjects.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
            <fieldset><legend>Day</legend><div className="mt-1 flex gap-1">
              {DAYS.map((d) => <button key={d} type="button" aria-pressed={p.days.includes(d)} onClick={() => touch(p.onDay)(d)}
                className={`flex-1 rounded-lg border py-2 ${p.days.includes(d) ? 'border-[#0a2a6b] bg-[#0a2a6b] text-white' : 'border-[#cfdceb]'}`}>{d}</button>)}
            </div></fieldset>
            <div className="grid grid-cols-2 gap-2">
              <label>Start<input type="time" required className={field} value={to24(p.start)} onChange={(e) => e.target.value && touch(p.onStart)(from24(e.target.value))} /></label>
              <label>End<input type="time" required className={field} value={to24(p.end)} onChange={(e) => e.target.value && touch(p.onEnd)(from24(e.target.value))} /></label>
            </div>
            <label>Room<input className={field} value={p.room} onChange={(e) => p.onRoom(e.target.value)} /></label>
            {/* Conflicts are checked as you type and listed right under Room. */}
            <div role="status" className={`rounded-lg border p-3 sm:col-span-2 ${p.conflicts.length ? 'border-rose-300 bg-rose-50 text-rose-800' : p.ready ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-[#cfdceb] bg-[#f1f5fd] text-[#5a6a86]'}`}>
              <p className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 shrink-0" />{p.conflicts.length ? `${p.conflicts.length} schedule conflict(s) found:` : p.ready ? 'No schedule conflict. You can save this schedule.' : 'Choose section, subject, day and time.'}
              </p>
              {p.conflicts.length > 0 && (
                <ul className="mt-2 space-y-2">
                  {p.conflicts.map((c) => (
                    <li key={c.id} className="rounded-md bg-white p-2 font-semibold break-words">
                      <b className="block">{c.kind}</b>
                      <span className="block">Teacher: {c.teacher}</span>
                      <span className="block">Subject: {c.subject} · {c.section}</span>
                      <span className="block">Time: {c.when}</span>
                    </li>
                  ))}
                </ul>
              )}
              {p.conflicts.length > 0 && (
                <div className="mt-2 text-[#0a2a6b]">
                  <p>{p.suggestions.length ? 'Free for both teacher and section (tap to use):' : 'No free time of this length on all the chosen days.'}</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {p.suggestions.map((s) => (
                      <button key={s.start} type="button" onClick={() => p.onSuggestion(s)} className="rounded-full border border-emerald-400 bg-white px-3 py-2 font-bold text-emerald-800">{s.start}–{s.end}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="sm:col-span-2">{p.override}</div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button type="button" className={white} onClick={p.onCancel}><X className="h-4 w-4" /> Cancel</button>
              <button type="submit" className={blue}><Save className="h-4 w-4" /> {p.editing ? 'Update' : 'Save'} Schedule</button>
            </div>
          </form>
        </Step>
        {p.below}
      </div>

      <Step n={3} title="Generate & Post ITL">
        <CalendarDays className="mx-auto h-16 w-16 text-[#0b47b8]" />
        <p className="text-center text-sm font-bold text-[#0a2a6b]">ITL status: {status}</p>
        <button type="button" className={white} onClick={p.onPreview}><FileText className="h-4 w-4" /> Generate ITL / Print / Download</button>
        <button type="button" className={blue} disabled={!p.state.schedules.some((s) => s.teacherId === p.teacherId)}
          onClick={() => window.confirm(`Post and send the ITL to ${teacher?.name}?`) && p.onPost()}><Send className="h-4 w-4" /> Post &amp; Send</button>
        {p.extras}
      </Step>

      <div className="grid min-w-0 lg:col-span-3">
        <Step n={4} title={everyone ? 'All Teachers’ Schedule' : 'Teacher’s Schedule'}>
          <label className="flex items-center gap-2 text-xs font-bold text-[#0a2a6b]"><input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} /> Show all teachers</label>
          <div className="max-h-96 overflow-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <thead><tr className="bg-[#0a2a6b] text-white">{heads.map((h) => <th key={h} className="px-2 py-2">{h}</th>)}</tr></thead>
              {groups.map((g) => (
              <tbody key={g.id}>
                {everyone && (
                  <tr className="bg-[#dbe6fb] text-[#0a2a6b]">
                    <th colSpan={heads.length} className="text-left font-extrabold">
                      <button type="button" aria-expanded={openId === g.id} onClick={() => setOpenId(openId === g.id ? '' : g.id)} className="w-full px-2 py-2 text-left font-extrabold">
                        {openId === g.id ? '▾' : '▸'} {g.name} · {isPosted(g.id) ? 'Posted' : 'Draft'} · {g.list.length} classes
                      </button>
                    </th>
                  </tr>
                )}
                {(!everyone || openId === g.id) && g.list.map((s) => (
                  <tr key={s.id} className="border-b border-[#dbe4f3] text-[#0f2748]">
                    <td className="px-2 py-2 font-bold">{s.days?.join(', ') ?? s.day}</td>
                    <td className="px-2 py-2">{s.startTime}–{s.endTime}</td>
                    <td className="px-2 py-2">{subject(s.subjectId)}</td>
                    <td className="px-2 py-2">{section(s.sectionId)}</td>
                    <td className="px-2 py-2">{s.room}</td>
                    {!everyone && <td className="px-2 py-2">{status}</td>}
                    <td className="whitespace-nowrap px-2 py-2">
                        <button type="button" className="mr-2 font-bold text-[#0b47b8]" onClick={() => { p.onTeacher(s.teacherId); p.onEdit(s); setTimeout(() => build.current?.scrollIntoView({ behavior: 'smooth' }), 100); }}>Edit</button>
                        <button type="button" className="font-bold text-rose-700" onClick={() => window.confirm('Delete this class schedule?') && p.onDelete(s.id)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
              ))}
            </table>
            {!rows.length && <p className="p-4 text-center text-sm text-[#5a6a86]">No schedule yet.</p>}
          </div>
        </Step>
      </div>
    </div>
  );
};
