import { dailyId } from '../utils/monthAttendance';
import React, { useEffect, useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { formatLearnerFullName } from '../utils/grading';
import building from '../assets/images/lnhs_school_building_1797933889434.jpg';

interface Props {
  name: string;
  teacherId?: string; // empty = whole school
  onStudents: () => void;
  onRecords: () => void;
  onOpenRecord?: (assignmentId: string) => void;
  onAttendance: () => void;
  onSchedule: () => void;
}

export const HomeDashboard: React.FC<Props> = ({ name, teacherId, onStudents, onRecords, onOpenRecord, onAttendance, onSchedule }) => {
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
      {onOpenRecord && mine.some((a) => a.active) && (
        <section className="rounded-2xl bg-[#12305c] p-4">
          <h2 className="mb-3 text-lg font-bold text-white">Class Record</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {mine.filter((a) => a.active).map((a) => (
              <button key={a.id} type="button" onClick={() => onOpenRecord(a.id)} className="rounded-xl bg-white px-4 py-3 text-left hover:bg-[#eef4ff]">
                <div className="text-sm font-bold text-[#0f2748]">{getSubjectById(a.subjectId)?.title ?? 'Subject'}</div>
                <div className="text-xs text-[#5a6a86]">{getSectionName(a.sectionId)} · Open →</div>
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="overflow-hidden rounded-3xl bg-cover bg-center text-white" style={{ backgroundImage: `linear-gradient(90deg, rgba(12,30,66,.95), rgba(12,30,66,.7)), url(${building})` }}>
        <div className="flex flex-wrap items-end justify-between gap-3 p-5">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#e6c45c]">{state.meta.name} · Senior High School</div>
            <h1 className="text-3xl font-extrabold">Dashboard</h1>
          </div>
          <div className="flex divide-x divide-white/25 rounded-xl border border-white/25">
            {[['Teacher', name], ['School year', state.meta.schoolYear]].map(([k, v]) => (
              <div key={k} className="px-4 py-2"><div className="text-[10px] font-bold uppercase text-white/60">{k}</div><div className="text-sm font-bold">{v}</div></div>
            ))}
          </div>
        </div>
        <div className="mx-3 mb-3 rounded-xl border border-l-8 border-[#c8952c] bg-gradient-to-r from-[#0f2a5c] to-[#1d4a9e] p-5">
          <h2 className="text-2xl font-bold sm:text-3xl">{greeting}, <span className="inline-block rounded-full bg-[#f6c84c] px-4 py-1 text-[#2b1d03]">{name}</span></h2>
          <p className="mt-2 text-sm text-white/85">{fmt({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · Philippine Time</p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([n, label, go], i) => (
          <button key={label} type="button" onClick={go} className={`${card} border-t-4 text-left ${i === 0 || i === 3 ? 'border-t-[#c8952c]' : 'border-t-[#14305a]'}`}>
            <div className="text-4xl font-bold text-[#0f2748]">{n}</div>
            <div className="text-sm text-[#5a6a86]">{label}</div>
            <div className="gp-btn-gold mt-3 inline-block rounded-full px-4 py-1.5 text-xs font-extrabold">View →</div>
          </button>
        ))}
      </div>

      <section className={card}>
        <h3 className={heading}>Today’s classes · {fmt({ weekday: 'long', month: 'long', day: 'numeric' })}</h3>
        {classes.length === 0 ? (
          <p className="text-sm font-bold text-[#0f2748]">{holiday ? `No classes today (${holiday.name})` : 'No class scheduled today'}</p>
        ) : classes.map((s) => (
          <button key={s.id} type="button" onClick={onSchedule} className="mt-1 block text-left text-sm text-[#0f2748]">
            <strong>{s.startTime}–{s.endTime}</strong> · {s.subjectId === 'homeroom' ? 'Homeroom' : getSubjectById(s.subjectId)?.title} · {getSectionName(s.sectionId)}
          </button>
        ))}
      </section>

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
    </div>
  );
};
