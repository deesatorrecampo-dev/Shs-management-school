import { dailyId } from '../utils/monthAttendance';
import React, { useEffect, useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { formatLearnerFullName } from '../utils/grading';
import { CalendarDays } from 'lucide-react';
import building from '../assets/images/building.jpg';

const Clock: React.FC = () => {
  const [t, setT] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setT(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return <>{t.toLocaleTimeString('en-US', { timeZone: 'Asia/Manila' })}</>;
};

interface Props {
  name: string;
  teacherId?: string; // empty = whole school
  onStudents: () => void;
  onRecords: () => void;
  onAttendance: () => void;
  onSchedule: () => void;
  compact?: boolean; // teachers: no counters, missing requirements or learners per subject
}

/** The greeting banner, shared by the teacher, admin and learner dashboards. */
export const GreetingBanner: React.FC<{ name: string; line?: string }> = ({ name, line }) => {
  const { state } = useSchool();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);
  const tz = 'Asia/Manila';
  const fmt = (o: Intl.DateTimeFormatOptions) => now.toLocaleDateString('en-US', { timeZone: tz, ...o });
  const hour = Number(now.toLocaleString('en-US', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }));
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return (
        <header className="relative overflow-hidden rounded-3xl bg-[#14245a] p-4 text-white shadow-lg sm:p-5">
          <img src={building} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-[#14245a]/90 to-[#1f3a7a]/70" />
          <div className="relative space-y-2">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e8eefb] text-2xl shadow-[0_4px_0_#0b1640] sm:h-14 sm:w-14 sm:text-3xl">
                {hour < 12 ? '🌅' : hour < 18 ? '☀️' : '🌙'}
              </span>
              <h1 className="font-display min-w-0 break-words text-[clamp(1.05rem,5vw,1.875rem)] font-extrabold leading-tight text-white [text-shadow:0_2px_0_#0b1640]">{greeting}, {name}!</h1>
            </div>
            {line && <p className="text-xs font-extrabold text-[#f6dc82] sm:text-sm">{line}</p>}
            <span className="inline-block rounded-full border border-white/35 bg-white/10 px-3 py-1 text-xs font-bold">Academic Year <span className="ml-1 font-extrabold text-[#f6dc82]">{state.meta.schoolYear}</span></span>
            <div className="flex w-fit max-w-full flex-wrap items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[clamp(0.68rem,3.1vw,0.875rem)] font-extrabold text-[#0f2458] shadow-[0_3px_0_rgba(11,22,64,0.55)]">
              <CalendarDays className="h-3.5 w-3.5 shrink-0" />
              <span>{fmt({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · <Clock /></span>
            </div>
          </div>
        </header>
  );
};

export const HomeDashboard: React.FC<Props> = ({ name, teacherId, onStudents, onRecords, onAttendance, onSchedule, compact }) => {
  const { state, getSubjectById, getSectionName } = useSchool();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);
  const tz = 'Asia/Manila';
  const fmt = (o: Intl.DateTimeFormatOptions) => now.toLocaleDateString('en-US', { timeZone: tz, ...o });
  const today = now.toLocaleDateString('en-CA', { timeZone: tz });
  const hour = Number(now.toLocaleString('en-US', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }));
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const mine = state.assignments.filter((a) => !teacherId || a.teacherId === teacherId);
  const ids = new Set(mine.map((a) => a.id));
  const advisory = state.advisers.filter((a) => !teacherId || a.teacherId === teacherId);
  const attendanceIds = new Set([...ids, ...advisory.map((a) => dailyId(a.sectionId))]);
  const sections = new Set(mine.map((a) => a.sectionId));
  const learners = state.learners.filter((l) => (!teacherId || sections.has(l.sectionId)) && (state.learnerStatuses?.[l.id]?.status ?? 'active') === 'active');
  const records = state.assessments.filter((a) => ids.has(a.assignmentId));
  const absent = new Set(state.attendance.filter((r) => attendanceIds.has(r.assignmentId) && r.date === today && r.status === 'A').map((r) => r.learnerId)).size;
  const lacking = state.lackingItems.filter((i) => ids.has(i.assignmentId) && i.status !== 'cleared');
  const lackingLearners = state.learners.filter((l) => lacking.some((i) => i.learnerId === l.id));

  const day = fmt({ weekday: 'short' });
  const range: Record<string, string[]> = { 'Mon–Thu': ['Mon', 'Tue', 'Wed', 'Thu'], 'Tue–Fri': ['Tue', 'Wed', 'Thu', 'Fri'], 'Mon–Fri': ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] };
  const holiday = state.holidays.find((h) => h.date === today && h.noClass);
  const classes = holiday ? [] : state.schedules.filter((s) => (!teacherId || s.teacherId === teacherId) && (s.days ?? range[s.day] ?? [s.day]).includes(day));

  const card = 'gp-card p-5 sm:p-6';
  const heading = 'border-l-4 border-[#d9a21b] pl-3 text-base font-extrabold text-[#0f2748]';
  const stats: [number, string, () => void][] = [
    [learners.length, 'Students', onStudents],
    [records.length, 'Total records', onRecords],
    [records.filter((r) => r.date.startsWith(today.slice(0, 7))).length, 'Records this month', onRecords],
    [absent, 'Absent today', onAttendance],
  ];

  return (
    <div className="space-y-4">
      {compact ? (
        <GreetingBanner name={name} line={classes.length ? `${classes.length} class${classes.length > 1 ? 'es' : ''} today` : 'No class scheduled today'} />
      ) : (
      <header className="gp-faculty-banner relative flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-3xl p-6 text-white sm:p-8">
        <div className="relative min-w-0">
          <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">{greeting}, {name}</h1>
          <p className="mt-1 text-sm font-bold text-[#f6dc82]">{fmt({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
        </div>
        <span className="relative rounded-full bg-white px-4 py-2 text-sm font-extrabold text-[#0f2748]">S.Y. {state.meta.schoolYear}</span>
      </header>
      )}

      {!compact && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([n, label, go], i) => (
          <button key={label} type="button" onClick={go} className={`${card} border-t-4 text-left ${i === 0 || i === 3 ? 'border-t-[#c8952c]' : 'border-t-[#14305a]'}`}>
            <div className="text-4xl font-bold text-[#0f2748]">{n}</div>
            <div className="text-sm text-[#5a6a86]">{label}</div>
            <div className="gp-btn-gold mt-3 inline-block rounded-full px-4 py-1.5 text-xs font-extrabold">View →</div>
          </button>
        ))}
      </div>}

      {!compact && <section className={card}>
        <h3 className={heading}>Today’s classes · {fmt({ weekday: 'long', month: 'long', day: 'numeric' })}</h3>
        {classes.length === 0 ? (
          <p className="text-sm font-bold text-[#0f2748]">{holiday ? `No classes today (${holiday.name})` : 'No class scheduled today'}</p>
        ) : classes.map((s) => (
          <button key={s.id} type="button" onClick={onSchedule} className="mt-1 block text-left text-sm text-[#0f2748]">
            <strong>{s.startTime}–{s.endTime}</strong> · {s.subjectId === 'homeroom' ? 'Homeroom' : getSubjectById(s.subjectId)?.title} · {getSectionName(s.sectionId)}
          </button>
        ))}
      </section>}

      {!compact && <>
      <details className={card}>
        <summary className="cursor-pointer text-base font-bold text-[#0f2748]">⚠ Missing requirements <span className="ml-2 rounded-full bg-[#b45309] px-3 py-0.5 text-xs text-white">{lackingLearners.length} learners</span></summary>
        <ul className="mt-3 max-h-64 divide-y divide-[#eef2f8] overflow-y-auto text-sm">
          {lackingLearners.map((l) => (
            <li key={l.id} className="py-2"><strong>{formatLearnerFullName(l)}</strong> · {lacking.filter((i) => i.learnerId === l.id).map((i) => i.title).join(', ')}</li>
          ))}
        </ul>
      </details>

      <section className={card}>
        <h3 className={heading}>Learners per subject</h3>
        <ul className="mt-2 divide-y divide-[#eef2f8] text-sm text-[#0f2748]">
          {mine.map((a) => (
            <li key={a.id} className="flex justify-between gap-3 py-2">
              <span>{getSubjectById(a.subjectId)?.title} · {getSectionName(a.sectionId)}</span>
              <strong>{learners.filter((l) => l.sectionId === a.sectionId).length}</strong>
            </li>
          ))}
        </ul>
      </section>
      </>}
    </div>
  );
};
