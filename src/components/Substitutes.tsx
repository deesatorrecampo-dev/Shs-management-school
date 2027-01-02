import React from 'react';
import { useSchool } from '../context/SchoolContext';
import type { LeaveRequest } from '../types/school';
import { classesOn, freeTeachers, weekday } from '../utils/substitutes';

const nice = (d: string) => `${weekday(d)}, ${new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
const subjectOf = (subjects: { id: string; title: string }[], id: string) => subjects.find((s) => s.id === id)?.title ?? 'Daily / Homeroom';

/** For an approved leave: every class left behind, with the teachers who are free to take it. */
export const SubstitutePanel: React.FC<{ request: LeaveRequest }> = ({ request }) => {
  const { state, allSchedules, saveLeaveRequest, getSectionName } = useSchool();
  const chosen = request.substitutes ?? [];
  const assign = (date: string, scheduleId: string, teacherId: string) => {
    const rest = chosen.filter((s) => !(s.date === date && s.scheduleId === scheduleId));
    saveLeaveRequest({ ...request, substitutes: teacherId ? [...rest, { date, scheduleId, teacherId }] : rest });
  };
  return (
    <div className="space-y-2 rounded-xl border border-[#cfdceb] bg-white p-3">
      <h3 className="text-xs font-extrabold uppercase text-[#14305f]">Substitute teachers</h3>
      {request.dates.map((date) => {
        const classes = classesOn(state, allSchedules, date).filter((e) => e.teacherId === request.teacherId);
        return (
          <div key={date}>
            <div className="text-xs font-extrabold text-[#0f2748]">{nice(date)}</div>
            {!classes.length && <p className="text-xs text-[#5a6a86]">No class scheduled.</p>}
            {classes.map((e) => {
              const now = chosen.find((s) => s.date === date && s.scheduleId === e.id)?.teacherId ?? '';
              const free = freeTeachers(state, allSchedules, date, e);
              return (
                <label key={e.id} className="mt-1 block rounded-lg bg-[#f5f8fd] p-2 text-xs text-[#334b6b]">
                  <span className="block font-bold">{e.startTime}–{e.endTime} · {subjectOf(state.subjects, e.subjectId)} · {getSectionName(e.sectionId)}</span>
                  <select value={now} onChange={(ev) => assign(date, e.id, ev.target.value)} className="mt-1 w-full rounded-lg border border-[#cfdceb] bg-white px-2 py-2 text-xs font-bold text-[#0f2748]">
                    <option value="">{free.length ? `Choose a substitute (${free.length} free)` : 'No teacher is free'}</option>
                    {now && !free.some((t) => t.id === now) && <option value={now}>{state.teachers.find((t) => t.id === now)?.name} (no longer free)</option>}
                    {free.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

/** Classes this teacher was asked to cover, from today on. */
export function useMySubstitutions(teacherId: string | null) {
  const { state, allSchedules } = useSchool();
  const today = new Date().toLocaleDateString('en-CA');
  return (state.leaveRequests ?? [])
    .filter((r) => r.status === 'approved')
    .flatMap((r) => (r.substitutes ?? []).map((s) => ({ ...s, absent: r.teacherId, entry: allSchedules.find((e) => e.id === s.scheduleId) })))
    .filter((s) => s.teacherId === teacherId && s.date >= today && s.entry)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export const MySubstitutions: React.FC<{ teacherId: string }> = ({ teacherId }) => {
  const { state, getSectionName, getTeacherName } = useSchool();
  const list = useMySubstitutions(teacherId);
  if (!list.length) return null;
  return (
    <section className="gp-card overflow-hidden border-2 border-amber-400">
      <h2 className="bg-amber-100 px-5 py-3 text-sm font-extrabold uppercase text-amber-900">Your substitute classes · {list.length}</h2>
      <ul className="divide-y divide-[#eef2f8]">
        {list.map((s) => (
          <li key={`${s.date}-${s.scheduleId}`} className="px-5 py-3 text-xs text-[#334b6b]">
            <b className="block text-sm text-[#0f2748]">{nice(s.date)} · {s.entry!.startTime}–{s.entry!.endTime}</b>
            {subjectOf(state.subjects, s.entry!.subjectId)} · {getSectionName(s.entry!.sectionId)} · for {getTeacherName(s.absent)}
          </li>
        ))}
      </ul>
    </section>
  );
};
