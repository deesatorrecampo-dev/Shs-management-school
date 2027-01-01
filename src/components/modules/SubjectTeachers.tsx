import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { SubjectOptions } from '../Extras';
import { SelectionBar, useSelection } from '../Selection';
import { scheduleLabel } from '../../utils/scheduleLabel';

/** Subjects and subject teachers of each section. For the Grade Leader; advisers set up learners only. */
export const SubjectTeachers: React.FC<{ gradeLevel: string }> = ({ gradeLevel }) => {
  const { state, getSubjectById, getTeacherName, addAssignment, removeAssignments, notify } = useSchool();
  const sections = state.sections.filter((s) => s.gradeLevel === gradeLevel);
  const [sectionId, setSectionId] = useState('');
  const [subjectId, setSubjectId] = useState(state.subjects[0]?.id ?? '');
  const [teacherId, setTeacherId] = useState(state.teachers[0]?.id ?? '');
  const section = sections.find((s) => s.id === sectionId) ?? sections[0];
  // Co-teachers share one row, so a subject is listed only once.
  const tags = state.assignments.filter((a) => a.sectionId === section?.id && a.active);
  const pick = useSelection(tags.map((a) => a.id));
  if (!section) return null;

  const groups = [...tags.reduce((map, a) => map.set(a.subjectId, [...(map.get(a.subjectId) ?? []), a]), new Map<string, typeof tags>())];

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = state.subjects.find((s) => s.id === subjectId);
    const res = addAssignment({ sectionId: section.id, subjectId, teacherId, schedule: '', weights: subject?.defaultWeights ?? { WW: 25, PT: 50, QA: 25 } });
    if (!res.ok) notify(res.error ?? 'Could not assign subject teacher.', 'warning');
  };

  const control = 'w-full min-w-0 rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]';
  return (
    <details className="no-print gp-card p-5">
      <summary className="cursor-pointer font-display text-base font-extrabold text-[#0f2748]">Subjects &amp; Subject Teachers · {gradeLevel}</summary>
      <div className="mt-4 space-y-4">
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <select aria-label="Section" value={section.id} onChange={(e) => setSectionId(e.target.value)} className={control}>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select aria-label="Subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className={control}>
            <SubjectOptions subjects={state.subjects} />
          </select>
          <select aria-label="Teacher" value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className={control}>
            {state.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <button type="submit" className="gp-btn-navy rounded-xl px-5 py-2 text-xs font-extrabold">Add</button>
        </form>
        <SelectionBar pick={pick} total={tags.length} onDelete={removeAssignments}
          confirmText={(n) => `Remove ${n} subject teacher(s) of ${section.name}? The classes also leave the teachers' schedules. Saved scores are kept.`} />
        <div className="divide-y divide-[#eef2f8]">
          {groups.map(([id, list]) => {
            const sub = getSubjectById(id);
            return (
              <div key={id} className="space-y-1.5 py-2.5 text-xs">
                <div className="font-extrabold text-[#0f2748]">{sub?.code} — {sub?.title}</div>
                <div className="text-[11px] text-[#5a6a86]">{[...new Set(list.map((a) => scheduleLabel(state.schedules, a)))].join('; ')}</div>
                <ul className="flex flex-wrap gap-1.5">
                  {list.map((a) => (
                    <li key={a.id} className="inline-flex items-center gap-1 rounded-full bg-[#eef4ff] py-1 pl-3 pr-1 text-[11px] font-bold text-[#0f2748]">
                      <input type="checkbox" className="h-3.5 w-3.5 accent-[#14308f]" checked={pick.has(a.id)} onChange={() => pick.toggle(a.id)} aria-label={`Select ${getTeacherName(a.teacherId)} for ${sub?.title}`} />
                      {getTeacherName(a.teacherId)}
                      <button type="button" aria-label={`Remove ${getTeacherName(a.teacherId)} from ${sub?.title}`}
                        onClick={() => window.confirm(`Remove ${getTeacherName(a.teacherId)} from ${sub?.title} of ${section.name}? The class also leaves the teacher's schedule.`) && removeAssignments([a.id])}
                        className="rounded-full p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {!groups.length && <p className="py-4 text-center text-xs text-[#5a6a86]">No subjects yet. Plot the schedule or add one above.</p>}
        </div>
      </div>
    </details>
  );
};
