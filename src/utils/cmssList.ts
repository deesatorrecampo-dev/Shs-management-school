import type { SchoolState, Section } from '../types/school';

// Grade 11 core subjects. They run all three terms, so no one has to encode them.
export const G11_CORE = ['Effective Communication', 'General Mathematics', 'General Science', 'Life and Career Skills', 'Mabisang Komunikasyon', 'Pag-aaral ng Kasaysayan at Lipunang Pilipino'];

// Short names the school uses for the same subject.
const ALIASES: Record<string, string> = {
  mil: 'mediaandinformationliteracy',
  ucsp: 'understandingculturesocietyandpolitics',
  pr1: 'practicalresearch1',
  pr2: 'practicalresearch2',
  busfinance: 'businessfinance',
  prinofmrktg: 'principlesofmarketing',
  prinofmarketing: 'principlesofmarketing',
};

const plain = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9ñ]/g, '');

/** Two spellings of one subject give the same key: a subject code, a short name or the full title. */
export const subjectKey = (state: SchoolState, name: string) => {
  const byCode = state.subjects.find((s) => plain(s.code) === plain(name));
  const key = plain(byCode?.title ?? name);
  return ALIASES[key] ?? key;
};

/** Each subject once. Later spellings win, so pass the official ones last. */
export const uniqueSubjects = (state: SchoolState, names: string[]) =>
  [...new Map(names.map((n) => n.trim()).filter(Boolean).map((n) => [subjectKey(state, n), n])).values()]
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }));

/** True when the subject was deleted from this section's CMSS. Class records are not touched. */
export const isRemoved = (state: SchoolState, sectionId: string, name: string) =>
  (state.cmssSubjects?.find((x) => x.id === sectionId)?.removed ?? []).some((r) => subjectKey(state, r) === subjectKey(state, name));

/** Subjects of a section's CMSS: Grade 11 core, typed list, then tagged classes, less the deleted ones. */
export const cmssSubjectsOf = (state: SchoolState, section: Section) =>
  uniqueSubjects(state, [
    ...(/11/.test(section.gradeLevel) ? G11_CORE : []),
    ...(state.cmssSubjects?.find((x) => x.id === section.id)?.subjects ?? []),
    ...state.assignments.filter((a) => a.sectionId === section.id && a.active !== false).map((a) => state.subjects.find((x) => x.id === a.subjectId)?.title ?? ''),
  ]).filter((n) => !isRemoved(state, section.id, n));
