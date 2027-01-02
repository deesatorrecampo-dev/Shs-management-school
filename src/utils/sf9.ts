import { learnerSpec } from './tracks';
import type { jsPDF as JsPDF } from 'jspdf';
import { FormSignatories, Learner, SchoolState, Section, TermId } from '../types/school';
import { monthAttendance } from './monthAttendance';
import { loadImage } from './sf5a';
import { g12Rows, g12Units } from './sf9g12';

/* SF9 Learner's Performance Report, Grade 11 and 12, TechPro and Academic (S.Y. 2026-2027). */

const TERMS: TermId[] = ['T1', 'T2', 'T3'];

export const hasSf9Layout = (section: Section) => /1[12]/.test(section.gradeLevel) && /tech|tvl|academic/i.test(section.track);
export const isSf9Grade12 = (section?: Section) => /12/.test(section?.gradeLevel ?? '');
export const isSf9Academic = (section?: Section) => /academic/i.test(section?.track ?? '');

export type Sf9Slot = 'effcom' | 'mabkom' | 'genmath' | 'gensci' | 'lcs' | 'pklp' | 'elective' | 'elective2' | 'elective3';
export const SF9_SLOTS: { key: Sf9Slot; label: string; match: RegExp }[] = [
  { key: 'effcom', label: 'Effective Communication', match: /effective\s*comm/i },
  { key: 'mabkom', label: 'Mabisang Komunikasyon', match: /mabisang\s*kom/i },
  { key: 'genmath', label: 'General Mathematics', match: /gen(eral|\.)?\s*math/i },
  { key: 'gensci', label: 'General Science', match: /gen(eral|\.)?\s*sci/i },
  { key: 'lcs', label: 'Life and Career Skills', match: /life\s*(and|&)?\s*career/i },
  { key: 'pklp', label: 'Pag-Aaral ng Kasaysayan at Lipunang Pilipino', match: /kasaysayan|pklp/i },
  { key: 'elective', label: 'Elective 1', match: /(?!)/ },
  { key: 'elective2', label: 'Academic Elective 2 (Term 2)', match: /(?!)/ },
  { key: 'elective3', label: 'Academic Elective 3 (Term 3)', match: /(?!)/ },
];

/** Which of the section's subject assignments fills each row: the saved choice, else a match by title. */
export function sf9Mapping(state: SchoolState, sectionId: string): Record<Sf9Slot, string> {
  const list = state.assignments
    .filter((a) => a.sectionId === sectionId && a.active)
    .map((a) => ({ id: a.id, subject: state.subjects.find((s) => s.id === a.subjectId) }));
  const saved = state.meta.sf9Map?.[sectionId] ?? {};
  const out = {} as Record<Sf9Slot, string>;
  for (const slot of SF9_SLOTS) {
    const choice = saved[slot.key];
    if (choice !== undefined && (choice === '' || list.some((x) => x.id === choice))) out[slot.key] = choice;
    else out[slot.key] = list.find((x) => slot.match.test(x.subject?.title ?? ''))?.id ?? '';
  }
  if (saved.elective === undefined || (saved.elective && !list.some((x) => x.id === saved.elective))) {
    const core = SF9_SLOTS.filter((s) => !s.key.startsWith('elective'));
    const others = list.filter((x) => !core.some((s) => s.match.test(x.subject?.title ?? '') || out[s.key] === x.id));
    // Only fill the elective by itself when there is no doubt which one it is.
    const specialized = others.filter((x) => x.subject?.category === 'Specialized');
    out.elective = specialized.length === 1 ? specialized[0].id : others.length === 1 ? others[0].id : '';
  }
  return out;
}

type Grades = (number | null)[];
export interface Sf9Line {
  terms: Grades;
  final: number | null;
}

const mean = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) / values.length);
const line = (terms: Grades): Sf9Line => ({
  terms,
  // A final grade needs all three terms.
  final: terms.every((g) => g !== null) ? mean(terms as number[]) : null,
});

export function buildSf9(state: SchoolState, learner: Learner) {
  const map = sf9Mapping(state, learner.sectionId);
  const grades = (assignmentId: string): Grades => {
    const tag = state.assignments.find((a) => a.id === assignmentId);
    const ids = new Set([assignmentId, ...state.assignments.filter((a) => tag && a.sectionId === tag.sectionId && a.subjectId === tag.subjectId).map((a) => a.id)]);
    return TERMS.map((t) =>
      state.postedGrades.find((p) => ids.has(p.assignmentId) && p.learnerId === learner.id && p.termId === t)?.finalGrade ?? null);
  };

  const effcom = line(grades(map.effcom));
  const mabkom = line(grades(map.mabkom));
  // Two subjects: the combined row is their average once both are posted. One combined subject fills the row itself.
  const communication = map.effcom && map.mabkom && map.effcom !== map.mabkom
    ? line(TERMS.map((_, i) => (effcom.terms[i] !== null && mabkom.terms[i] !== null ? mean([effcom.terms[i]!, mabkom.terms[i]!]) : null)))
    : map.effcom ? effcom : mabkom;

  const rows = {
    communication,
    effcom,
    mabkom,
    genmath: line(grades(map.genmath)),
    gensci: line(grades(map.gensci)),
    lcs: line(grades(map.lcs)),
    pklp: line(grades(map.pklp)),
    elective: line(grades(map.elective)),
    elective2: line(grades(map.elective2)),
    elective3: line(grades(map.elective3)),
  };
  // Academic: one elective per term, so that term's grade is its final grade.
  const academic = isSf9Academic(state.sections.find((s) => s.id === learner.sectionId));
  if (academic) {
    (['elective', 'elective2', 'elective3'] as const).forEach((key, i) => {
      const g = rows[key].terms[i];
      rows[key] = { terms: [null, null, null].map((_, n) => (n === i ? g : null)), final: g };
    });
  }
  const weighted: [Sf9Line, number][] = [
    [rows.communication, 6], [rows.genmath, 6], [rows.gensci, 6], [rows.lcs, 6], [rows.pklp, 6],
    ...(academic ? [[rows.elective, 3], [rows.elective2, 3], [rows.elective3, 3]] as [Sf9Line, number][] : [[rows.elective, 12]] as [Sf9Line, number][]),
  ];
  // Grade 12 has its own rows, all one-term electives.
  const g12 = isSf9Grade12(state.sections.find((s) => s.id === learner.sectionId)) ? g12Rows(state, learner, academic) : undefined;
  const counted: [number | null, number][] = g12
    ? g12.rows.map((r) => [r.grade, g12Units(academic)])
    : weighted.map(([r, u]) => [r.final, u]);
  const units = counted.reduce((n, [, u]) => n + u, 0);
  const complete = counted.every(([g]) => g !== null);
  const average = complete ? Math.round(counted.reduce((n, [g, u]) => n + g! * u, 0) / units) : null;
  const promoted = complete && counted.every(([g]) => g! >= 75);

  const start = Number(/\d{4}/.exec(state.meta.schoolYear)?.[0] ?? new Date().getFullYear());
  const months = [6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4].map((m) => {
    const key = `${m >= 6 ? start : start + 1}-${String(m).padStart(2, '0')}`;
    const data = monthAttendance(state, learner.sectionId, key);
    const me = data.learners.find((x) => x.learner.id === learner.id);
    const days = me ? data.days.filter((d) => data.isEnrolled(me, d)) : [];
    if (!days.length) return null;
    const present = days.filter((d) => data.isPresent(me!, d)).length;
    return { classDays: days.length, present, absent: days.length - present };
  });

  return { map, rows, g12, units, average, promoted, months, academic };
}

export const ageOn = (birthDate?: string, today = new Date()) => {
  if (!birthDate) return '';
  const [y, m, d] = birthDate.split('-').map(Number);
  const had = today.getMonth() + 1 > m || (today.getMonth() + 1 === m && today.getDate() >= d);
  return String(today.getFullYear() - y - (had ? 0 : 1));
};

export async function downloadSf9(state: SchoolState, learners: Learner[], sig: FormSignatories, fileName: string) {
  const { jsPDF } = await import('jspdf');
  const [seal, school] = await Promise.all([loadImage('/assets/logos/kagawaran.png'), loadImage('/assets/logos/school.png')]);
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  learners.forEach((learner, i) => {
    if (i) pdf.addPage();
    drawSf9(pdf, state, learner, sig, { seal, school });
  });
  pdf.save(`SF9_${fileName.replace(/[^\w-]+/g, '_')}.pdf`);
}

/* Coordinates are points, measured from the printed template. */
export function drawSf9(
  pdf: JsPDF,
  state: SchoolState,
  learner: Learner,
  sig: FormSignatories,
  logos: { seal: string | null; school: string | null },
) {
  // The two halves span 33.6 to 743 pt. Centre them so the fold is the middle of the A4 sheet.
  const dx = (pdf.internal.pageSize.getWidth() - (743 - 33.6)) / 2 - 33.6;
  const data = buildSf9(state, learner);
  const section = state.sections.find((s) => s.id === learner.sectionId)!;
  const adviserId = state.advisers.find((a) => a.sectionId === section.id)?.teacherId;
  const adviser = (state.teachers.find((t) => t.id === adviserId)?.name ?? '').toUpperCase();
  const head = sig.headName.toUpperCase();
  const meta = state.meta;

  type Style = 'normal' | 'bold' | 'italic' | 'bolditalic';
  const text = (s: string, x: number, y: number, style: Style = 'normal', align: 'left' | 'center' = 'left', max = 0, size = 7.4) => {
    if (!s) return;
    pdf.setFont('times', style);
    let z = size;
    pdf.setFontSize(z);
    while (max && pdf.getTextWidth(s) > max && z > 4) pdf.setFontSize((z -= 0.2));
    pdf.text(s, x + dx, y + 3.6, { align, baseline: 'middle' });
  };
  const rule = (x1: number, y1: number, x2: number, y2: number, w = 0.4) => {
    pdf.setLineWidth(w);
    pdf.line(x1 + dx, y1, x2 + dx, y2);
  };
  const h = (y: number, x1: number, x2: number) => rule(x1, y, x2, y);
  const v = (x: number, y1: number, y2: number) => rule(x, y1, x, y2);

  /* Page frames */
  for (const [a, b] of [[33.6, 369.8], [405.6, 743]]) {
    pdf.setLineWidth(1);
    pdf.rect(a + dx, 27, b - a, 548.8);
  }

  /* ---------- Left: header ---------- */
  if (logos.seal) pdf.addImage(logos.seal, 'PNG', 45 + dx, 45, 59, 59, 'seal', 'FAST');
  if (logos.school) pdf.addImage(logos.school, 'PNG', 296 + dx, 45, 59, 59, 'school', 'FAST');
  const centre = 201.8;
  const district = state.sf4Settings?.district ?? '';
  const head1: [string, number, Style][] = [
    ['Republic of the Philippines', 46.6, 'normal'],
    ['Department of Education', 55.5, 'normal'],
    [meta.region || 'REGION', 73.5, 'normal'],
    [`SCHOOLS DIVISION OF ${(meta.division || '_____').toUpperCase()}`, 82.4, 'bold'],
    [district ? `${district} District` : 'District', 91.4, 'normal'],
    [meta.address || 'Municipality/City, Province', 100.4, 'normal'],
    [meta.name.toUpperCase(), 112.7, 'bold'],
    ["LEARNER'S PERFORMANCE REPORT", 122.5, 'bold'],
    [`School Year ${meta.schoolYear}`, 131.5, 'normal'],
  ];
  head1.forEach(([s, y, style]) => text(s, centre, y, style, 'center', 180));

  const name = `${learner.lastName}, ${learner.firstName}${learner.middleName ? ` ${learner.middleName}` : learner.middleInitial ? ` ${learner.middleInitial}.` : ''}`.toUpperCase();
  text('Name:', 46.6, 149.5); text(name, 82, 149, 'bold', 'left', 136); h(156.8, 80.3, 220);
  text('Age:', 224, 149.5); text(ageOn(learner.birthDate), 263.5, 149, 'bold', 'center'); h(156.8, 249, 277.9);
  text('Sex:', 278.5, 149.5); text(learner.gender, 333.5, 149, 'bold', 'center'); h(156.8, 309.5, 357.5);
  text('LRN:', 46.6, 158.4); text(learner.lrn, 82, 158, 'bold'); h(165.8, 80.3, 164.1);
  text('Grade:', 224, 158.4); text(section.gradeLevel.replace(/grade\s*/i, ''), 263.5, 158, 'bold', 'center'); h(165.8, 249, 277.9);
  text('Section:', 278.5, 158.4); text(section.name, 333.5, 158, 'bold', 'center', 46); h(165.8, 309.5, 357.5);
  const spec = learnerSpec(learner, section);
  const track = `${data.academic ? 'Academic' : 'TechPro'}${spec ? ` - ${spec}` : ''}`;
  text('Track (SHS only):', 46.6, 167.4); text(track, 108, 167, 'bold', 'left', 248); h(174.7, 106.1, 357.5);

  text('Dear Parents,', 46.6, 185.3);
  text("This Performance Report presents your child's progress and achievement", 80.9, 194.3);
  text('in the different learning areas.', 46.6, 203.3);
  text('The school welcomes you to reach out should you wish to know more about your', 80.9, 212.2, 'normal', 'left', 276);
  text("child's learning and performance.", 46.6, 221.2);

  text(head, 119.5, 238, 'bold', 'center', 145); h(246.5, 46, 193.1); text('School Head', 119.5, 248.1, 'normal', 'center');
  text(adviser, 288.8, 238, 'bold', 'center', 135); h(246.5, 220, 357.5); text('Adviser', 288.8, 248.1, 'normal', 'center');

  // Grade 12: one row per elective, shaded in the terms where it is not offered.
  function drawG12Table(list: NonNullable<typeof data.g12>['rows']) {
    const rowH = data.academic ? 13 : 16;
    const blank = data.academic ? 0 : 2; // the TechPro template keeps two empty rows
    const top = 313.3;
    const end = top + (list.length + blank) * rowH;
    const cols = [164.1, 193.1, 220, 249, 277.9, 309.5];
    text('LEARNING PROGRESS AND ACHIEVEMENT', 201.8, 262.6, 'bold', 'center');
    [270, 299, top, end, end + 14.6].forEach((y) => h(y, 45.8, 357.7));
    h(284.5, 163.9, 249.2);
    v(46, 270, end + 14.6); v(357.5, 270, end + 14.6);
    [164.1, 249, 277.9, 309.5].forEach((x) => v(x, 270, 299.2));
    [193.1, 220].forEach((x) => v(x, 284.3, 299.2));
    [249, 277.9, 309.5].forEach((x) => v(x, end, end + 14.6));
    text('Learning Areas', 105, 282.6, 'bold', 'center');
    text('TERM', 206.6, 275.4, 'bold', 'center');
    TERMS.forEach((t, i) => text(t, [178.6, 206.5, 234.5][i], 289.9, 'bold', 'center'));
    text('Units', 263.5, 282.6, 'bold', 'center');
    text('Final', 293.7, 277.7, 'bold', 'center'); text('Grade', 293.7, 287.7, 'bold', 'center');
    text('Remarks', 333.5, 282.6, 'bold', 'center');
    text('Elective Subjects', 46.6, 303, 'bolditalic');

    for (let i = 0; i < list.length + blank; i++) {
      const y = top + i * rowH;
      h(y + rowH, 45.8, 357.7);
      cols.forEach((x) => v(x, y, y + rowH));
      const row = list[i];
      if (!row) continue;
      const mid = y + rowH / 2 - 3.6;
      pdf.setFillColor(185, 185, 185);
      [[164.1, 29], [193.1, 26.9], [220, 29]].forEach(([x, w], n) => { if (n !== row.term) pdf.rect(x + dx + 0.5, y + 0.5, w - 1, rowH - 1, 'F'); });
      text(row.subject || row.label, 46.6, mid, 'normal', 'left', 114);
      text(String(g12Units(data.academic)), 263.5, mid, 'normal', 'center');
      if (row.grade === null) continue;
      text(String(row.grade), [178.6, 206.5, 234.5][row.term], mid, 'normal', 'center');
      text(String(row.grade), 293.7, mid, 'bold', 'center');
      text(row.grade >= 75 ? 'Passed' : 'Failed', 333.5, mid, 'normal', 'center');
    }
    const y = end + 3.4;
    text('General Average', 213.8, y, 'bolditalic', 'center', 0, 8.6);
    text(String(data.units), 263.5, y, 'bold', 'center');
    if (data.average !== null) {
      text(String(data.average), 293.7, y, 'bold', 'center');
      text(data.average >= 75 ? 'Passed' : 'Failed', 333.5, y, 'bold', 'center');
    }
  }

  if (data.g12) {
    drawG12Table(data.g12.rows);
  } else {
    /* ---------- Left: grades ---------- */
    text('LEARNING PROGRESS AND ACHIEVEMENT', 201.8, 262.6, 'bold', 'center');
    [270, 299, 313.5, 331.5, 346, 360.5, 375.1, 389.6, 404.1, 422.5, 437, 451.5, 466.1].forEach((y) => h(y, 45.8, 357.7));
    h(284.5, 163.9, 249.2);
    v(46, 270, 466.3); v(357.5, 270, 466.3);
    [164.1, 249, 277.9, 309.5].forEach((x) => v(x, 270, 299.2));
    [193.1, 220].forEach((x) => v(x, 284.3, 299.2));
    [164.1, 193.1, 220, 249, 277.9, 309.5].forEach((x) => { v(x, 313.3, 422.7); if (x < 249) v(x, 436.8, 451.7); });
    [249, 277.9, 309.5].forEach((x) => v(x, 436.8, 466.3));

    text('Learning Areas', 105, 282.6, 'bold', 'center');
    text('TERM', 206.6, 275.4, 'bold', 'center');
    TERMS.forEach((t, i) => text(t, [178.6, 206.5, 234.5][i], 289.9, 'bold', 'center'));
    text('Units', 263.5, 282.6, 'bold', 'center');
    text('Final', 293.7, 277.7, 'bold', 'center'); text('Grade', 293.7, 287.7, 'bold', 'center');
    text('Remarks', 333.5, 282.6, 'bold', 'center');
    text('Core Subjects', 46.6, 304.5, 'bolditalic');
    text('Elective Subjects', 46.6, 428, 'bolditalic');

    const grade = (r: Sf9Line, y: number, units?: number) => {
      r.terms.forEach((g, i) => text(g === null ? '' : String(g), [178.6, 206.5, 234.5][i], y, 'normal', 'center'));
      if (units === undefined) return; // sub-rows show term grades only
      text(String(units), 263.5, y, 'normal', 'center');
      if (r.final === null) return;
      text(String(r.final), 293.7, y, 'bold', 'center');
      text(r.final >= 75 ? 'Passed' : 'Failed', 333.5, y, 'normal', 'center');
    };
    const { rows } = data;
    text('Effective Communication', 46.6, 315.7); text('/Mabisang Komunikasyon', 46.6, 324.9);
    grade(rows.communication, 320.3, 6);
    text('Effective Communication', 60, 336.6, 'italic'); grade(rows.effcom, 336.6);
    text('Mabisang Komunikasyon', 60, 351.1, 'italic'); grade(rows.mabkom, 351.1);
    text('General Mathematics', 46.6, 365.6); grade(rows.genmath, 365.6, 6);
    text('General Science', 46.6, 380.1); grade(rows.gensci, 380.1, 6);
    text('Life and Career Skills', 46.6, 394.6); grade(rows.lcs, 394.6, 6);
    text('Pag-Aaral ng Kasaysayan at', 46.6, 406.5); text('Lipunang Pilipino', 46.6, 415.6);
    grade(rows.pklp, 411.1, 6);
    const electiveTitle = (slot: 'elective' | 'elective2' | 'elective3', fallback: string) => {
      const id = state.assignments.find((x) => x.id === data.map[slot])?.subjectId;
      return state.subjects.find((s) => s.id === id)?.title ?? fallback;
    };
    let extra = 0;
    if (data.academic) {
      extra = 29;
      [480.7, 495.3].forEach((y) => h(y, 45.8, 357.7));
      v(46, 466, 495.5); v(357.5, 466, 495.5);
      [164.1, 193.1, 220, 249].forEach((x) => v(x, 451.5, 480.7));
      [249, 277.9, 309.5].forEach((x) => v(x, 466, 495.3));
      (['elective', 'elective2', 'elective3'] as const).forEach((slot, i) => {
        const y = 442.1 + i * 14.6;
        // Shade the terms in which this elective is not offered.
        pdf.setFillColor(185, 185, 185);
        [[164.1, 29], [193.1, 26.9], [220, 29]].forEach(([x, w], n) => { if (n !== i) pdf.rect(x + dx + 0.5, y - 5.1, w - 1, 13.6, 'F'); });
        text(electiveTitle(slot, `Academic Elective ${i + 1}`), 46.6, y, 'normal', 'left', 114);
        grade(rows[slot], y, 3);
      });
    } else {
      text(electiveTitle('elective', 'TechPro Elective 1'), 46.6, 442.1, 'normal', 'left', 114);
      grade(rows.elective, 442.1, 12);
    }

    text('General Average', 213.8, 456.7 + extra, 'bolditalic', 'center', 0, 8.6);
    text(String(data.units), 263.5, 456.9 + extra, 'bold', 'center');
    if (data.average !== null) {
      text(String(data.average), 293.7, 456.9 + extra, 'bold', 'center');
      text(data.average >= 75 ? 'Passed' : 'Failed', 333.5, 456.9 + extra, 'bold', 'center');
    }
  }

  text('PERFORMANCE DESCRIPTORS', 46.6, 505.7, 'bold');
  text('Grading Scale', 122.2, 514.6, 'bold', 'center'); text('Descriptors', 192, 514.6, 'bold', 'center'); text('Remarks', 279.3, 514.6, 'bold', 'center');
  [['90-100', 'Advancing', 'Passed'], ['80-89', 'Benchmarking', 'Passed'], ['75-79', 'Connecting', 'Passed'], ['65-74', 'Developing', 'Failed'], ['0-64', 'Emerging', 'Failed']]
    .forEach((r, i) => r.forEach((s, n) => text(s, [122.2, 192, 279.3][n], 523.7 + i * 8.95, 'normal', 'center')));

  /* ---------- Right: attendance ---------- */
  const xs = [418, 464.4, 485, 505.5, 526.1, 546.7, 567.2, 587.8, 608.4, 628.9, 649.5, 670.1, 690.7, 730.7];
  [44.9, 53.9, 71.8, 89.8, 107.7].forEach((y) => h(y, 417.8, 730.9));
  xs.forEach((x) => v(x, 44.7, 107.9));
  const mid = (i: number) => (xs[i] + xs[i + 1]) / 2;
  ['Month', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'Total'].forEach((m, i) => text(m, mid(i), 45.8, 'bold', 'center'));
  [['No. of Class', 'Days'], ['No. of Days', 'Present'], ['No. of Days', 'Absent']].forEach((label, i) => {
    text(label[0], mid(0), 55.4 + i * 18, 'bold', 'center'); text(label[1], mid(0), 64.4 + i * 18, 'bold', 'center');
  });
  (['classDays', 'present', 'absent'] as const).forEach((key, row) => {
    const y = 60 + row * 18;
    data.months.forEach((m, i) => text(m ? String(m[key]) : '', mid(i + 1), y, 'normal', 'center'));
    if (data.months.some(Boolean)) text(String(data.months.reduce((n, m) => n + (m?.[key] ?? 0), 0)), mid(12), y, 'bold', 'center');
  });

  /* ---------- Right: comments, signatures, certificates ---------- */
  text("TEACHER'S COMMENTS / REMARKS", 574.4, 122.5, 'bold', 'center');
  [129.9, 165.8, 201.6, 237.5].forEach((y) => h(y, 417.8, 730.9));
  v(418, 129.7, 237.7); v(730.7, 129.7, 237.7);
  TERMS.forEach((t, i) => {
    const y = [133.6, 169.4, 205.3][i];
    text(`Term ${i + 1}`, 418.8, y, 'bold');
    const comment = learner.sf9Comments?.[t]?.trim();
    if (!comment) return;
    pdf.setFont('times', 'normal'); pdf.setFontSize(7.4);
    (pdf.splitTextToSize(comment, 304) as string[]).slice(0, 3).forEach((l, n) => text(l, 422, y + 9 + n * 8, 'normal'));
  });

  text("PARENT/S GUARDIAN'S SIGNATURE", 574.4, 249.1, 'bold', 'center');
  [270, 284.5, 299].forEach((y, i) => { text(`Term ${i + 1}`, 479.6, y - 7.4, 'bold'); h(y, 505.5, 690.7); });

  text('CERTIFICATE OF TRANSFER', 574.4, 320.7, 'bold', 'center');
  text('This is to certify that the above-named learner has satisfactorily completed the requirements', 418.6, 334.4, 'normal', 'left', 311);
  text('for the grade level indicated.', 418.6, 343.5);
  text('Admitted to Grade:', 418.6, 382.3); h(389.6, 485, 526.1);
  text('Eligible for Admission to Grade:', 418.6, 396.8); h(404.1, 526.1, 608.4);
  if (data.promoted) {
    text(data.g12 ? '12' : '11', 505.5, 382, 'bold', 'center');
    if (!data.g12) text('12', 567, 396.5, 'bold', 'center');
  }
  text(adviser, 659.2, 414.5, 'bold', 'center', 140); h(422.5, 587.8, 730.7); text('Adviser', 659.2, 425.4, 'normal', 'center');
  text('Approved:', 418.6, 429.7);
  text(head, 492.6, 458, 'bold', 'center', 145); h(466.1, 418, 567.2); text('School  Head', 492.6, 473.3, 'normal', 'center');

  text('CANCELLATION OF ELIGIBILITY TO TRANSFER', 574.4, 497.7, 'bold', 'center');
  text('Admitted in:', 418.6, 514.7); h(522, 464.4, 587.8);
  text('Date:', 588.4, 514.7); h(522, 608.4, 690.7);
  text(head, 492.6, 541, 'bold', 'center', 145); h(548.9, 418, 567.2); text('School Head', 492.6, 550.6, 'normal', 'center');
}
