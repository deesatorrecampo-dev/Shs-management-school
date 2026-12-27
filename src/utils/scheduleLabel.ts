import { ScheduleEntry } from '../types/school';

// The Scheduler is the only source of class times.
export const scheduleLabel = (
  schedules: ScheduleEntry[],
  a: { sectionId: string; subjectId: string; teacherId: string }
) =>
  schedules
    .filter((s) => s.sectionId === a.sectionId && s.subjectId === a.subjectId && s.teacherId === a.teacherId)
    .map((s) => `${s.days?.length ? s.days.join('/') : s.day} ${s.startTime}–${s.endTime}`)
    .join('; ') || 'Not yet set in Scheduler';
