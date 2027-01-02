import React, { useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { dailyId } from '../utils/monthAttendance';
import { scheduleTerm } from '../utils/scheduleTerm';
import { termName } from '../utils/terms';
import { useSubmissionShown } from './SubmissionSync';

/** Who still has no grades, attendance or CMSS, grouped by teacher, with a reminder by private message. */
export const MissingSubmissions: React.FC<{ selfId: string; gradeLevel?: string }> = ({ selfId, gradeLevel }) => {
  const { state, activeTerm, sendFacultyChatMessage, getTeacherName } = useSchool();
  const shown = useSubmissionShown();
  const [sent, setSent] = useState<string[]>([]);
  const last = new Date();
  last.setDate(0); // last day of the previous month
  const month = last.toLocaleDateString('en-CA').slice(0, 7);
  const monthName = last.toLocaleDateString('en-US', { month: 'long' });

  const todo = new Map<string, string[]>();
  const add = (teacherId: string, text: string) => {
    if (state.teachers.some((t) => t.id === teacherId)) todo.set(teacherId, [...(todo.get(teacherId) ?? []), text]);
  };
  const sections = state.sections.filter((s) => (!gradeLevel || s.gradeLevel === gradeLevel) && state.learners.some((l) => l.sectionId === s.id));
  for (const section of sections) {
    const plotted = state.schedules.filter((e) => e.sectionId === section.id && scheduleTerm(state, e) === activeTerm);
    for (const a of state.assignments.filter((x) => x.active && x.sectionId === section.id)) {
      // When the subject is plotted this term, only its plotted teachers owe the grades.
      const slots = plotted.filter((e) => e.subjectId === a.subjectId);
      if (slots.length && !slots.some((e) => e.teacherId === a.teacherId)) continue;
      if (!state.postedGrades.some((g) => g.assignmentId === a.id && g.termId === activeTerm)) {
        add(a.teacherId, `Grades (${termName(activeTerm)}): ${state.subjects.find((s) => s.id === a.subjectId)?.code ?? 'subject'} – ${section.name}`);
      }
    }
    for (const { teacherId } of state.advisers.filter((a) => a.sectionId === section.id)) {
      if (shown('attendance') && !state.attendance.some((r) => r.assignmentId === dailyId(section.id) && r.date.startsWith(month))) {
        add(teacherId, `Attendance (${monthName}): ${section.name}`);
      }
      if (shown('cmss') && !(state.cmssEntries ?? []).some((e) => e.sectionId === section.id && e.termId === activeTerm && e.schoolYear === state.meta.schoolYear && e.status === 'Submitted')) {
        add(teacherId, `CMSS (${termName(activeTerm)}): ${section.name}`);
      }
    }
  }
  const rows = [...todo.entries()].sort((a, b) => getTeacherName(a[0]).localeCompare(getTeacherName(b[0])));

  const remind = (teacherId: string, items: string[]) => {
    sendFacultyChatMessage({ channelType: 'dm', peerKey: [selfId, teacherId].sort().join('::'), text: `Reminder: still missing in the system:\n• ${items.join('\n• ')}` });
    setSent((s) => [...s, teacherId]);
  };

  return (
    <details className="gp-card overflow-hidden">
      <summary className="cursor-pointer px-4 py-3 text-sm font-extrabold text-[#0f2748]">
        Missing submissions · {rows.length} teacher(s)
      </summary>
      {!rows.length && <p className="px-4 pb-3 text-sm text-emerald-800">Nothing is missing.</p>}
      <ul className="max-h-96 divide-y divide-[#eef2f8] overflow-y-auto">
        {rows.map(([teacherId, items]) => (
          <li key={teacherId} className="flex items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1 text-xs text-[#334b6b]">
              <b className="block text-sm text-[#0f2748]">{getTeacherName(teacherId)}</b>
              {items.map((x) => <span key={x} className="block break-words">{x}</span>)}
            </div>
            {teacherId !== selfId && (
              <button type="button" disabled={sent.includes(teacherId)} onClick={() => remind(teacherId, items)} className="shrink-0 rounded-full bg-[#0b47b8] px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50">
                {sent.includes(teacherId) ? 'Sent ✓' : 'Remind'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
};
