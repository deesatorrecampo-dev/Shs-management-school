import type { ScheduleEntry } from '../types/school';

const minutes = (t: string) => {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  return m ? ((Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(m[2]) : null;
};
const clock = (v: number) => `${String(Math.floor(v / 60) % 12 || 12).padStart(2, '0')}:${String(v % 60).padStart(2, '0')} ${v < 720 ? 'AM' : 'PM'}`;
const BREAKS = [[570, 600], [720, 780]]; // health break and lunch

/**
 * Times of the same length when both the teacher and the section are free on every chosen day.
 * The nearest to the chosen start come first.
 */
export function freeSlots(
  schedules: ScheduleEntry[],
  want: { teacherId: string; sectionId: string; days: string[]; start: string; end: string; skipId?: string },
  daysOf: (e: ScheduleEntry) => string[],
  limit = 6,
): { start: string; end: string }[] {
  const s = minutes(want.start);
  const e = minutes(want.end);
  if (s === null || e === null || e <= s || !want.days.length) return [];
  const length = e - s;
  const busy = schedules
    .filter((x) => x.id !== want.skipId && (x.teacherId === want.teacherId || x.sectionId === want.sectionId) && daysOf(x).some((d) => want.days.includes(d)))
    .map((x) => [minutes(x.startTime) ?? 0, minutes(x.endTime) ?? 0]);
  const taken = [...busy, ...BREAKS];
  const free: number[] = [];
  for (let from = 420; from + length <= 1020; from += 30) {
    if (taken.every(([a, b]) => from + length <= a || from >= b)) free.push(from);
  }
  return free.sort((a, b) => Math.abs(a - s) - Math.abs(b - s)).slice(0, limit).sort((a, b) => a - b)
    .map((from) => ({ start: clock(from), end: clock(from + length) }));
}
