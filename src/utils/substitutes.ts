import type { LeaveRequest, ScheduleEntry, SchoolState, Teacher } from '../types/school';
import { scheduleTerm } from './scheduleTerm';
import { termOn } from './terms';

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const weekday = (date: string) => WEEK[new Date(`${date}T12:00:00`).getDay()];

const onDay = (e: ScheduleEntry, day: string) => {
  if (e.days?.length) return e.days.includes(day);
  const [from, to] = e.day.split(/[–-]/).map((x) => WEEK.indexOf(x.trim().slice(0, 3)));
  const d = WEEK.indexOf(day);
  return to !== undefined && from >= 0 && to >= 0 ? d >= from && d <= to : e.day.includes(day);
};

export const minutes = (t: string) => {
  const m = t.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  return m ? ((Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(m[2]) : 0;
};
const overlap = (a: ScheduleEntry, b: ScheduleEntry) => minutes(a.startTime) < minutes(b.endTime) && minutes(b.startTime) < minutes(a.endTime);

/** The classes that meet on a date, from the term running then. */
export const classesOn = (state: SchoolState, all: ScheduleEntry[], date: string) => {
  const term = termOn(state.terms, date);
  return all.filter((e) => scheduleTerm(state, e) === term && onDay(e, weekday(date))).sort((a, b) => minutes(a.startTime) - minutes(b.startTime));
};

/** Teachers with no class, leave or other substitution at that time. */
export function freeTeachers(state: SchoolState, all: ScheduleEntry[], date: string, slot: ScheduleEntry): Teacher[] {
  const classes = classesOn(state, all, date);
  const leaves = (state.leaveRequests ?? []).filter((r: LeaveRequest) => r.status !== 'cancelled' && r.status !== 'disapproved' && r.dates.includes(date));
  const away = new Set(leaves.map((r) => r.teacherId));
  const busy = new Set(classes.filter((e) => overlap(e, slot)).map((e) => e.teacherId));
  for (const r of leaves.filter((x) => x.status === 'approved')) {
    for (const s of r.substitutes ?? []) {
      const taken = classes.find((e) => e.id === s.scheduleId);
      if (s.date === date && taken && taken.id !== slot.id && overlap(taken, slot)) busy.add(s.teacherId);
    }
  }
  return state.teachers.filter((t) => t.id !== slot.teacherId && !away.has(t.id) && !busy.has(t.id)).sort((a, b) => a.name.localeCompare(b.name));
}
