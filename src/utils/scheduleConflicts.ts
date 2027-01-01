import { ScheduleEntry, Section, Subject, Teacher } from '../types/school';

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const DEFAULT_WEEKLY_TEACHING_TARGET_HRS = 18; // Display benchmark for load bar; preserves existing SY*40 formula
export const SCHOOL_YEAR_WEEKS = 40;

/** Expand a schedule entry's day string or days[] array into canonical weekday tokens. */
export function getEntryDays(entry: Pick<ScheduleEntry, 'day' | 'days'>): string[] {
  if (entry.days && entry.days.length > 0) return entry.days;
  const raw = (entry.day || '').replace('-', '–');
  if (raw === 'Mon–Fri') return [...WEEKDAYS];
  if (raw === 'Mon–Thu') return ['Mon', 'Tue', 'Wed', 'Thu'];
  if (raw === 'Tue–Fri') return ['Tue', 'Wed', 'Thu', 'Fri'];
  const matched = WEEKDAYS.filter((d) => raw.includes(d));
  return matched.length > 0 ? matched : raw ? [raw] : [];
}

/** Parse "08:30 AM", "13:15", or "1:00 PM" into minutes since midnight. Returns null if invalid. */
export function parseTimeToMinutes(time: string): number | null {
  if (!time) return null;
  const m = time.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ap = (m[3] || '').toUpperCase();
  if (Number.isNaN(h) || Number.isNaN(min) || min < 0 || min > 59) return null;
  if (ap === 'AM') {
    h = h % 12;
  } else if (ap === 'PM') {
    h = (h % 12) + 12;
  } else if (h > 23) {
    return null;
  }
  return h * 60 + min;
}

/** Convert 24-hour "HH:MM" (from HTML time input) to "hh:mm AM/PM". */
export function format24To12(time24: string): string {
  const mins = parseTimeToMinutes(time24);
  if (mins === null) return time24;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const ap = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`;
}

/** Convert "hh:mm AM/PM" to 24-hour "HH:MM" for HTML time inputs. */
export function format12To24(time12: string): string {
  const mins = parseTimeToMinutes(time12);
  if (mins === null) return '07:30';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** True iff two time ranges strictly overlap (back-to-back like 08:00-09:00 and 09:00-10:00 are ALLOWED). */
export function timesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  const a1 = parseTimeToMinutes(startA);
  const a2 = parseTimeToMinutes(endA);
  const b1 = parseTimeToMinutes(startB);
  const b2 = parseTimeToMinutes(endB);
  if (a1 === null || a2 === null || b1 === null || b2 === null) return false;
  return a1 < b2 && b1 < a2;
}

/** Duration in hours per day for a schedule block. */
export function blockDurationHours(startTime: string, endTime: string): number {
  const s = parseTimeToMinutes(startTime);
  const e = parseTimeToMinutes(endTime);
  if (s === null || e === null || e <= s) return 0;
  return (e - s) / 60;
}

/** Hours per week for a single schedule entry. */
export function entryWeeklyHours(entry: Pick<ScheduleEntry, 'startTime' | 'endTime' | 'day' | 'days'>): number {
  return blockDurationHours(entry.startTime, entry.endTime) * getEntryDays(entry).length;
}

/** Deduplicated teacher workload totals using existing SY*40 rule. */
export function computeTeacherWorkload(
  entries: ScheduleEntry[],
  teacherId: string,
  adminSyHours = 0
): {
  weeklyHours: number;
  teachingSyHours: number;
  adminSyHours: number;
  totalSyHours: number;
  draftCount: number;
  approvedCount: number;
} {
  const seen = new Set<string>();
  let weeklyHours = 0;
  let draftCount = 0;
  let approvedCount = 0;
  for (const e of entries) {
    if (e.teacherId !== teacherId || seen.has(e.id)) continue;
    seen.add(e.id);
    weeklyHours += entryWeeklyHours(e);
    if (e.status === 'draft') draftCount += 1;
    else approvedCount += 1;
  }
  const teachingSyHours = weeklyHours * SCHOOL_YEAR_WEEKS;
  return {
    weeklyHours,
    teachingSyHours,
    adminSyHours,
    totalSyHours: teachingSyHours + adminSyHours,
    draftCount,
    approvedCount,
  };
}

export type ConflictType = 'Teacher Conflict' | 'Section Conflict' | 'Room Conflict';

export interface ScheduleConflict {
  type: ConflictType;
  existingEntry: ScheduleEntry;
  overlappingDays: string[];
  teacherName: string;
  sectionName: string;
  subjectTitle: string;
  timeRange: string;
  room: string;
  message: string;
}

/**
 * Checks Teacher, Section, and Room conflicts against all existing schedule entries.
 * Back-to-back schedules (end === next start) are explicitly allowed.
 */
export function detectScheduleConflicts(
  candidate: {
    id?: string;
    teacherId: string;
    sectionId: string;
    subjectId: string;
    days: string[];
    startTime: string;
    endTime: string;
    room: string;
  },
  existing: ScheduleEntry[],
  lookups: {
    teachers: Teacher[];
    sections: Section[];
    subjects: Subject[];
  }
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const normRoom = (candidate.room || '').trim().toLowerCase();
  const candDays = new Set(candidate.days);

  const teacherNameOf = (id: string) => {
    const t = lookups.teachers.find((x) => x.id === id);
    return t ? t.fullName : id;
  };
  const sectionNameOf = (id: string) => {
    const s = lookups.sections.find((x) => x.id === id);
    return s ? `${s.gradeLevel} - ${s.name}` : id;
  };
  const subjectTitleOf = (id: string) => {
    if (id === 'homeroom') return 'Homeroom Guidance';
    const sub = lookups.subjects.find((x) => x.id === id);
    return sub ? sub.title : id;
  };

  for (const e of existing) {
    if (candidate.id && e.id === candidate.id) continue;
    const overlapDays = getEntryDays(e).filter((d) => candDays.has(d));
    if (overlapDays.length === 0) continue;
    if (!timesOverlap(candidate.startTime, candidate.endTime, e.startTime, e.endTime)) continue;

    const tName = teacherNameOf(e.teacherId);
    const sName = sectionNameOf(e.sectionId);
    const subName = subjectTitleOf(e.subjectId);
    const dayStr = overlapDays.join(', ');
    const timeRange = `${e.startTime} – ${e.endTime}`;
    const roomStr = e.room || 'Unassigned';

    if (candidate.teacherId && e.teacherId === candidate.teacherId) {
      conflicts.push({
        type: 'Teacher Conflict',
        existingEntry: e,
        overlappingDays: overlapDays,
        teacherName: tName,
        sectionName: sName,
        subjectTitle: subName,
        timeRange,
        room: roomStr,
        message: `Teacher Conflict: ${tName} is already assigned to ${subName} (${sName}) on ${dayStr} at ${timeRange} in ${roomStr}.`,
      });
    }
    if (candidate.sectionId && e.sectionId === candidate.sectionId) {
      conflicts.push({
        type: 'Section Conflict',
        existingEntry: e,
        overlappingDays: overlapDays,
        teacherName: tName,
        sectionName: sName,
        subjectTitle: subName,
        timeRange,
        room: roomStr,
        message: `Section Conflict: ${sName} already has ${subName} with ${tName} on ${dayStr} at ${timeRange} in ${roomStr}.`,
      });
    }
    if (normRoom && (e.room || '').trim().toLowerCase() === normRoom) {
      conflicts.push({
        type: 'Room Conflict',
        existingEntry: e,
        overlappingDays: overlapDays,
        teacherName: tName,
        sectionName: sName,
        subjectTitle: subName,
        timeRange,
        room: roomStr,
        message: `Room Conflict: ${roomStr} is already used by ${sName} (${subName}, ${tName}) on ${dayStr} at ${timeRange}.`,
      });
    }
  }

  return conflicts;
}
