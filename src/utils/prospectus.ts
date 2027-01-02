import type { SchoolState, Subject, TermId } from '../types/school';
import { G11_CORE, subjectKey } from './cmssList';

export const GRADES = ['Grade 11', 'Grade 12'] as const;
export type Grade = (typeof GRADES)[number];

const TECH = ['EIM', 'SMAW', 'AUTO', 'FOOD PROCESSING', 'HOUSEKEEPING'];
export const PROGRAMS: Record<Grade, string[]> = {
  'Grade 11': ['ASSH', 'BE', ...TECH],
  'Grade 12': ['GAS', 'ABM', ...TECH],
};

const programName = (grade: Grade, program: string) =>
  TECH.includes(program) ? `${grade === 'Grade 11' ? 'TechPro' : 'TVL'} - ${program}` : `Academic - ${program}`;

interface Row { grade: Grade; programs: string[]; term?: TermId; title: string; category: string; remarks: string }

const ALL_T: TermId[] = ['T1', 'T2', 'T3'];
const DEPED_CORE = 'DepEd Strengthened SHS core, 160 hours for the year';
const ELECTIVE = 'Per DepEd elective list (DO 017, s. 2026); confirm term with the school';
const T2 = 'School Grade 12 class program, Term 2';
const T3 = 'School Grade 12 class program, Term 3';

const row = (grade: Grade, programs: string[], term: TermId | undefined, title: string, category: string, remarks: string): Row =>
  ({ grade, programs, term, title, category, remarks });

const g11 = (program: string, title: string, remarks = ELECTIVE) =>
  row('Grade 11', [program], undefined, title, 'TechPro Elective', remarks);

const g12 = (programs: string[], term: TermId, title: string, category: string) =>
  row('Grade 12', programs, term, title, category, term === 'T2' ? T2 : T3);

const ALL12 = PROGRAMS['Grade 12'];

/** Built-in offerings, by school year. */
const DEFAULTS: Record<string, Row[]> = {
  '2026-2027': [
    ...G11_CORE.flatMap((title) => ALL_T.map((t) => row('Grade 11', PROGRAMS['Grade 11'], t, title, 'Core', DEPED_CORE))),
    g11('EIM', 'Electrical Installation and Maintenance', 'Official elective title needs verification (DO 017, s. 2026, Annex A)'),
    g11('SMAW', 'Manual Metal Arc Welding (NC I and II)'),
    g11('AUTO', 'Driving and Automotive Servicing'),
    g11('FOOD PROCESSING', 'Food Processing (NC II)'),
    g11('HOUSEKEEPING', 'Hotel Operations - Housekeeping Services (NC II)'),

    g12(ALL12, 'T2', 'Media and Information Literacy', 'Core'),
    g12(ALL12, 'T2', 'Understanding Culture, Society and Politics', 'Core'),
    g12(ALL12, 'T2', 'Practical Research 2', 'Applied'),
    g12(ALL12, 'T2', 'Filipino sa Piling Larangan', 'Applied'),
    g12(['ABM'], 'T2', 'Business Finance', 'Specialized'),
    g12(['GAS'], 'T2', 'Principles of Marketing', 'Specialized'),
    g12(['AUTO'], 'T2', 'TVL Specialization (Automotive)', 'Specialized'),
    g12(['EIM', 'SMAW', 'FOOD PROCESSING', 'HOUSEKEEPING'], 'T2', 'TVL Specialization (HK/FP/EIM/SMAW)', 'Specialized'),

    g12(ALL12, 'T3', 'Contemporary Philippine Arts from the Regions', 'Core'),
    g12(ALL12, 'T3', 'Entrepreneurship', 'Applied'),
    g12(ALL12, 'T3', 'Inquiries, Investigations and Immersion', 'Applied'),
    g12(ALL12, 'T3', 'Work Immersion', 'Specialized'),
    g12(['ABM'], 'T3', 'Understanding Culture, Society and Politics', 'Core'),
    g12(['ABM'], 'T3', 'Practical Research 2', 'Applied'),
    g12(['ABM'], 'T3', 'Business Finance', 'Specialized'),
    g12(['ABM', 'GAS'], 'T3', 'Business Ethics and Social Responsibility', 'Specialized'),
    g12(['AUTO'], 'T3', 'TVL Specialization (Automotive)', 'Specialized'),
    g12(['EIM', 'SMAW', 'FOOD PROCESSING', 'HOUSEKEEPING'], 'T3', 'TVL Specialization (HK/FP/EIM/SMAW)', 'Specialized'),
  ],
};

/** The grade level set on the subject, else worked out from its classes or code. */
export const gradeLevelOf = (state: SchoolState, subject: Subject): Grade | undefined => {
  if (subject.gradeLevel) return subject.gradeLevel;
  if (G11_CORE.some((t) => subjectKey(state, t) === subjectKey(state, subject.title))) return 'Grade 11';
  const ids = new Set(state.assignments.filter((a) => a.subjectId === subject.id && a.active !== false).map((a) => a.sectionId));
  const tagged = state.sections.find((s) => ids.has(s.id))?.gradeLevel ?? subject.code.match(/1[12]/)?.[0];
  if (tagged) return /12/.test(tagged) ? 'Grade 12' : 'Grade 11';
  const known = (DEFAULTS[state.meta.schoolYear] ?? []).find((r) => subjectKey(state, r.title) === subjectKey(state, subject.title));
  return known?.grade;
};

export const schoolYearsOf = (state: SchoolState) =>
  [...new Set([state.meta.schoolYear, ...Object.keys(DEFAULTS), ...state.subjects.map((s) => s.schoolYear ?? '')])].filter(Boolean).sort().reverse();

/** Built-in offerings plus the subjects set up in the system, which win over a built-in row. */
const rowsOf = (state: SchoolState, year: string, grade: Grade, program: string): Row[] => {
  const own = state.subjects.filter((s) => s.gradeLevel === grade && s.offeredTo?.includes(program) && (!s.schoolYear || s.schoolYear === year));
  const replaced = new Set(own.map((s) => subjectKey(state, s.title)));
  const elective = TECH.includes(program) ? 'TechPro Elective' : 'Academic Elective';
  return [
    ...(DEFAULTS[year] ?? []).filter((r) => r.grade === grade && r.programs.includes(program) && !replaced.has(subjectKey(state, r.title))),
    ...own.flatMap((s) => (s.terms?.length ? s.terms : [undefined]).map((term) =>
      row(grade, [program], term, s.title, grade === 'Grade 11' && s.category === 'Specialized' ? elective : s.category, 'Set by the school'))),
  ];
};

/** One worksheet per grade level and program, listed term by term. */
export async function downloadProspectus(state: SchoolState, year: string) {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  for (const grade of GRADES) {
    for (const program of PROGRAMS[grade]) {
      const rows = rowsOf(state, year, grade, program);
      const sheet = book.addWorksheet(`${grade.replace('Grade ', 'G')} ${program}`, { pageSetup: { paperSize: 9, fitToPage: true, fitToHeight: 0 } });
      sheet.columns = [{ width: 52 }, { width: 20 }, { width: 70 }];
      [state.meta.schoolName, `Curriculum Prospectus, SY ${year}`, `${grade} | ${programName(grade, program)}`].forEach((text) => {
        const line = sheet.addRow([text]);
        sheet.mergeCells(line.number, 1, line.number, 3);
        line.font = { bold: true, size: 13, color: { argb: 'FF17365D' } };
      });
      for (const term of [...ALL_T, undefined]) {
        const list = rows.filter((r) => r.term === term).sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
        if (!term && !list.length) continue;
        sheet.addRow([]);
        sheet.addRow([term ? `TERM ${term.slice(1)}` : 'TERM NOT YET SET']).font = { bold: true, size: 12 };
        const head = sheet.addRow(['Subject Name', 'Category', 'Remarks']);
        head.eachCell((c) => {
          c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17365D' } };
        });
        const body = list.length ? list.map((r) => [r.title, r.category, r.remarks]) : [['No offerings recorded yet', '', 'Needs verification']];
        body.forEach((values) => (sheet.addRow(values).alignment = { wrapText: true, vertical: 'top' }));
      }
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  link.download = `Prospectus-SY-${year}.xlsx`;
  link.click();
}
