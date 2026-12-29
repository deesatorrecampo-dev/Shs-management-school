import { schoolWeek, weekInfo } from '../utils/schoolWeek';
import React from 'react';
import { useSchool } from '../context/SchoolContext';
import { Announcement } from '../types/school';

export const DLL_LABEL = {
  submitted: 'Submitted',
  reviewed: 'Submitted',
  returned: 'Not yet submitted',
  none: 'Not yet submitted',
} as const;

export const AnnouncementSpotlight: React.FC<{ audience: 'faculty' | 'learner'; sectionIds?: string[] }> = ({ audience, sectionIds = [] }) => {
  const { state } = useSchool();
  const today = new Date().toLocaleDateString('en-CA');
  const list = (state.announcements ?? [])
    .filter((a: Announcement) => !a.untilDate || a.untilDate >= today)
    .filter((a) =>
      a.audience === 'everyone' ||
      (a.audience === 'section' && Boolean(a.sectionId && sectionIds.includes(a.sectionId))) ||
      (audience === 'learner' ? a.audience === 'all_learners' : a.audience !== 'section'))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 2);
  if (list.length === 0) return null;
  return (
    <section aria-label="Announcements" className="rounded-xl border-2 border-[#d9a21b] bg-[#fff6d6] p-4">
      <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0f2748]">
        <span aria-hidden="true">📢</span> Announcements
      </h2>
      {list.map((a) => (
        <article key={a.id} className="mt-2 border-t border-[#ecd489] pt-2">
          <h3 className="text-sm font-bold text-[#0f2748]">{a.title}</h3>
          <p className="whitespace-pre-line text-sm text-[#334b6b]">{a.body}</p>
        </article>
      ))}
    </section>
  );
};

/** True when this week's DLL still needs to be submitted. */
export const useDllPending = (teacherId: string) => {
  const { state, activeTerm } = useSchool();
  const week = schoolWeek(state.meta.schoolYearStart, state.meta.schoolYearEnd).week;
  const sub = state.dllSubmissions?.find((d) => d.teacherId === teacherId && d.termId === activeTerm && d.weekNumber === week);
  if (sub) return sub.status === 'returned';
  return !weekInfo(week, state.meta.schoolYearStart, state.holidays, state.depEdCalendar).noClasses;
};

export const DllStatusCard: React.FC<{ teacherId: string; onOpen: () => void }> = ({ teacherId, onOpen }) => {
  const { state, activeTerm } = useSchool();
  const week = schoolWeek(state.meta.schoolYearStart, state.meta.schoolYearEnd).week;
  const sub = state.dllSubmissions?.find((d) => d.teacherId === teacherId && d.termId === activeTerm && d.weekNumber === week);
  const info = weekInfo(week, state.meta.schoolYearStart, state.holidays, state.depEdCalendar);
  const tone = info.noClasses && !sub ? 'border-l-amber-500' : !sub || sub.status === 'returned' ? 'border-l-rose-600' : sub.status === 'reviewed' || sub.status === 'submitted' ? 'border-l-emerald-600' : 'border-l-blue-600';
  return (
    <button type="button" onClick={onOpen} className={`gp-card block w-full border-l-4 p-4 text-left ${tone}`}>
      <div className="text-sm text-[#506581]">DLL hard copy, {activeTerm} Week {week} ({info.range})</div>
      <div className="text-base font-extrabold text-[#0f2748]">{info.noClasses && !sub ? 'No DLL needed (no classes)' : DLL_LABEL[sub?.status ?? 'none']}</div>
    </button>
  );
};

export const ReceivedGradesCard: React.FC<{ sectionId: string; onOpen: () => void }> = ({ sectionId, onOpen }) => {
  const { state, activeTerm, getSubjectById, getTeacherName } = useSchool();
  const waiting = state.gradeApprovals.filter((g) => g.sectionId === sectionId && g.termId === activeTerm && g.status === 'submitted');
  if (waiting.length === 0) return null;
  return (
    <section className="gp-card border-l-4 border-l-[#d9a21b] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#0f2748]">Grades received from subject teachers ({waiting.length})</h2>
        <button type="button" onClick={onOpen} className="gp-btn-navy rounded-lg px-4 py-2 text-xs font-bold">Review grades</button>
      </div>
      <ul className="mt-2 text-sm text-[#334b6b]">
        {waiting.map((g) => {
          const a = state.assignments.find((x) => x.id === g.assignmentId);
          return <li key={g.id}>{a ? `${getSubjectById(a.subjectId)?.title}, ${getTeacherName(a.teacherId)}` : 'Subject grades'}</li>;
        })}
      </ul>
    </section>
  );
};
