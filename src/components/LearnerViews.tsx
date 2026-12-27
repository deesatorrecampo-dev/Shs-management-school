import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { TermId } from '../types/school';

export const TermPills: React.FC<{ gold?: boolean }> = ({ gold }) => {
  const { state, activeTerm, setActiveTerm } = useSchool();
  return (
    <div role="tablist" aria-label="Term" className={gold ? 'flex gap-3' : 'inline-flex rounded-xl bg-[#eef0f6] p-1'}>
      {state.terms.map((t) => {
        const on = t.id === activeTerm;
        const style = gold
          ? `rounded-full px-5 py-2.5 shadow-md ${on ? 'gp-btn-gold' : 'bg-white text-[#506581]'}`
          : `rounded-lg px-4 py-2 ${on ? 'bg-[#0f2748] text-white' : 'text-[#0f2748]'}`;
        return (
          <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => setActiveTerm(t.id as TermId)} className={`text-sm font-bold ${style}`}>
            {t.label}
          </button>
        );
      })}
    </div>
  );
};

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

const useClasses = (sectionId: string, day: string) => {
  const { state, activeTerm, getSubjectById, getTeacherName } = useSchool();
  const at = (t: string) => {
    const [, h, m, p] = t.match(/(\d+):(\d+)\s*([AP]M)?/i) ?? [];
    return ((Number(h) % (p ? 12 : 24)) + (/pm/i.test(p ?? '') ? 12 : 0)) * 60 + Number(m);
  };
  return (state.schedules ?? [])
    .filter((s: any) => s.sectionId === sectionId && (!s.termId || s.termId === activeTerm))
    .filter((s) => s.days?.length ? s.days.includes(day) : s.day === day || (s.day === 'Mon–Thu' && day !== 'Fri') || (s.day === 'Tue–Fri' && day !== 'Mon') || s.day === 'Mon–Fri')
    .sort((a, b) => at(a.startTime) - at(b.startTime))
    .map((s) => ({ id: s.id, time: `${s.startTime} – ${s.endTime}`, room: s.room, title: getSubjectById(s.subjectId)?.title ?? 'Homeroom', teacher: getTeacherName(s.teacherId) }));
};

const ClassList: React.FC<{ rows: ReturnType<typeof useClasses> }> = ({ rows }) => (
  <ul className="mt-3 divide-y divide-[#eef2f8]">
    {rows.map((r) => (
      <li key={r.id} className="py-3">
        <div className="text-base font-bold text-[#0f2748]">{r.title}</div>
        <div className="text-sm text-[#5a6a86]">{r.time} · {r.teacher}{r.room ? ` · ${r.room}` : ''}</div>
      </li>
    ))}
  </ul>
);

export const ClassToday: React.FC<{ sectionId: string; onOpen: () => void }> = ({ sectionId, onOpen }) => {
  const now = new Date();
  const day = now.toLocaleDateString('en-US', { weekday: 'short' });
  const rows = useClasses(sectionId, day);
  const weekend = day === 'Sat' || day === 'Sun';
  return (
    <section className="gp-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold text-[#0f2748]">Class today</h2>
        {weekend && <span className="rounded-full bg-[#fdf3dd] px-3 py-1 text-xs font-bold text-[#7a4a05]">Weekend · no class</span>}
      </div>
      <p className="text-sm text-[#5a6a86]">{now.toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      {rows.length ? <ClassList rows={rows} /> : <p className="mt-2 text-sm text-[#5a6a86]">{weekend ? 'No class today. Enjoy the weekend.' : 'No classes posted for today.'}</p>}
      <button type="button" onClick={onOpen} className="mt-3 text-sm font-bold text-[#1d4f91]">View full schedule ›</button>
    </section>
  );
};

export const WeekSchedule: React.FC<{ sectionId: string }> = ({ sectionId }) => {
  const { activeTerm, getSectionName } = useSchool();
  const today = new Date().toLocaleDateString('en-US', { weekday: 'short' });
  const [day, setDay] = useState(DAYS.includes(today) ? today : 'Mon');
  const rows = useClasses(sectionId, day);
  return (
    <section className="gp-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold text-[#0f2748]">Class schedule</h2>
        <span className="rounded-full bg-[#e9eefb] px-3 py-1 text-xs font-bold text-[#1d4f91]">{getSectionName(sectionId)} · {activeTerm}</span>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2">
        {DAYS.map((d) => (
          <button key={d} type="button" aria-pressed={d === day} onClick={() => setDay(d)} className={`rounded-xl border py-3 text-sm font-bold ${d === day ? 'border-[#0f2748] bg-[#0f2748] text-white' : 'border-[#dde3ee] bg-[#f4f6fa] text-[#334b6b]'}`}>{d}</button>
        ))}
      </div>
      {rows.length ? <ClassList rows={rows} /> : <p className="mt-3 text-sm text-[#5a6a86]">Your teacher has not posted the class schedule for {getSectionName(sectionId)} on this day yet.</p>}
    </section>
  );
};

export const LackingCard: React.FC<{ items: { id: string; termId: string; assignmentId: string; title?: string; status: string }[] }> = ({ items }) => {
  const { state, activeTerm, getSubjectById } = useSchool();
  const rows = items.filter((i) => i.termId === activeTerm && i.status === 'released');
  return (
    <section className="gp-card border-l-4 border-l-[#c2570c] p-5">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold text-[#b45a1f]"><AlertTriangle className="h-5 w-5" /> Lacking activities</h2>
      <TermPills />
      <ul className="mt-3 divide-y divide-[#eef2f8] border-t border-[#dde3ee]">
        {rows.map((i: any) => {
          const a = state.assignments.find((x) => x.id === i.assignmentId);
          return (
            <li key={i.id} className="py-3">
              <div className="font-bold text-[#0f2748]">{a ? getSubjectById(a.subjectId)?.title : 'Subject'}</div>
              <div className="text-sm text-[#5a6a86]">{i.title ?? i.assessmentTitle ?? i.note}</div>
            </li>
          );
        })}
        {!rows.length && <li className="py-3 text-sm text-[#5a6a86]">Nothing lacking for {activeTerm}.</li>}
      </ul>
    </section>
  );
};
