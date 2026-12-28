import { TermId, TermInfo } from '../types/school';

/** DepEd three-term calendar, S.Y. 2026-2027 (DepEd Order No. 9, s. 2026). */
export const DEPED_TERMS_2026: Record<TermId, { startDate: string; endDate: string }> = {
  T1: { startDate: '2026-06-08', endDate: '2026-09-15' },
  T2: { startDate: '2026-09-16', endDate: '2026-12-18' },
  T3: { startDate: '2027-01-04', endDate: '2027-04-08' },
};

// The dates the app first shipped with. Saved data that still has all of them was never set by the school.
const OLD: Record<TermId, string> = { T1: '2026-08-03|2026-10-16', T2: '2026-10-19|2027-01-22', T3: '2027-01-25|2027-04-30' };
export const hasUnsetTermDates = (terms: TermInfo[]) => terms.every((t) => OLD[t.id] === `${t.startDate}|${t.endDate}`);

/** The term running on a date; during a break, the term that last started. */
export const termOn = (terms: TermInfo[], iso: string): TermId =>
  [...terms].sort((a, b) => a.startDate.localeCompare(b.startDate)).filter((t) => t.startDate <= iso).pop()?.id ?? 'T1';

/** Labels of the terms that fall inside a month (two when one ends and the next begins). */
export const termsInMonth = (terms: TermInfo[], month: string) =>
  terms.filter((t) => t.startDate <= `${month}-31` && t.endDate >= `${month}-01`).map((t) => t.label).join(' / ');

/** 'T2' -> 'Term 2', for messages people read. */
export const termName = (termId: string) => termId.replace(/^T(?=\d)/, 'Term ');
