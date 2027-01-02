import type { ItlPostRecord, ScheduleEntry, SchoolState, TermId } from '../types/school';
import { termOn } from './terms';

/** The term a class belongs to. Classes saved before terms were tracked go to the term they were last edited in. */
export const scheduleTerm = (state: SchoolState, e: ScheduleEntry): TermId =>
  e.termId ?? termOn(state.terms, new Date(e.updatedAt || Date.now()).toLocaleDateString('en-CA'));

/** The term an ITL was posted for. Older posts have none, so their posting date decides. */
export const itlTerm = (state: SchoolState, p: ItlPostRecord): TermId =>
  p.termId ?? termOn(state.terms, new Date(p.postedAt || Date.now()).toLocaleDateString('en-CA'));
