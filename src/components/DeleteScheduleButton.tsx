import React from 'react';
import { Trash2 } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';

/** Deletes a teacher's whole class schedule and posted ITL. A grade leader removes only their own grade's classes. */
export const DeleteScheduleButton: React.FC<{ teacherId: string; actorTeacherId?: string }> = ({ teacherId, actorTeacherId }) => {
  const { state, deleteTeacherSchedule, getTeacherName } = useSchool();
  const actor = state.teachers.find((t) => t.id === actorTeacherId);
  const grade = actor && !actor.isShsCoordinator ? actor.gradeLeaderLevel : undefined;
  const count = state.schedules.filter((s) => s.teacherId === teacherId && (!grade || s.gradeLevel === grade)).length;
  const posted = state.itlPosts.some((p) => p.teacherId === teacherId);
  if (!count && !posted) return null;
  const name = getTeacherName(teacherId);
  return (
    <button type="button" className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
      onClick={() => {
        if (window.confirm(`Delete ${count} ${grade ? `${grade} ` : ''}class schedule slot(s) of ${name}? The posted ITL is removed too when no class is left. This cannot be undone.`)) deleteTeacherSchedule(teacherId, grade);
      }}>
      <Trash2 className="h-3.5 w-3.5" /> Delete schedule &amp; ITL
    </button>
  );
};
