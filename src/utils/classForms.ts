/* Class Summary and Attendance Record, laid out like the "UPDATED G11 Academic School Form 9" workbook. */
import type { jsPDF as JsPDF } from 'jspdf';
import { Learner, SchoolState, Section, TermId } from '../types/school';
import { monthAttendance } from './monthAttendance';
import { loadImage } from './sf5a';
import { ageOn, buildSf9, isSf9Academic, isSf9Grade12 } from './sf9';
import { g12Labels, g12Rows } from './sf9g12';

const TERM_TITLE: Record<TermId, string> = { T1: 'FIRST TERM', T2: 'SECOND TERM', T3: 'THIRD TERM' };

/** Learners still in the section, by name. */
const activeLearners = (state: SchoolState, sectionId: string) =>
  state.learners
    .filter((l) => {
      const s = state.learnerStatuses?.[l.id];
      return l.sectionId === sectionId && (!s || s.status === 'active');
    })
    .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));

const fullName = (l: Learner) =>
  `${l.lastName}, ${l.firstName}${l.middleName ? ` ${l.middleName}` : l.middleInitial ? ` ${l.middleInitial}.` : ''}`.toUpperCase();

const adviserName = (state: SchoolState, sectionId: string) => {
  const id = state.advisers.find((a) => a.sectionId === sectionId)?.teacherId;
  return (state.teachers.find((t) => t.id === id)?.name ?? '').toUpperCase();
};

export interface SummaryRow {
  learner: Learner;
  name: string;
  age: string;
  /** Term grade (EffCom and MabKom), EffCom, MabKom, Gen Math, Gen Sci, LCS, PKLP, Elective */
  grades: (number | null)[];
}

export function classSummary(state: SchoolState, section: Section, term: TermId) {
  const i = (['T1', 'T2', 'T3'] as TermId[]).indexOf(term);
  // Academic takes a new elective each term; TechPro has one elective all year.
  const academic = isSf9Academic(section);
  const elective = academic ? (['elective', 'elective2', 'elective3'] as const)[i] : 'elective';
  const rows = (gender: Learner['gender']): SummaryRow[] =>
    activeLearners(state, section.id).filter((l) => l.gender === gender).map((learner) => {
      const r = buildSf9(state, learner).rows;
      return {
        learner,
        name: fullName(learner),
        age: ageOn(learner.birthDate),
        grades: [r.communication, r.effcom, r.mabkom, r.genmath, r.gensci, r.lcs, r.pklp, r[elective]].map((x) => x.terms[i]),
      };
    });
  return { male: rows('Male'), female: rows('Female'), title: TERM_TITLE[term], electiveLabel: academic ? `Academic Elective ${i + 1}` : 'TechPro Elective 1' };
}

/** Grade 12: one sheet for the three terms. Pick one term to show only its columns. */
export function g12Summary(state: SchoolState, section: Section, term?: TermId) {
  const academic = isSf9Academic(section);
  const picked = term ? [(['T1', 'T2', 'T3'] as TermId[]).indexOf(term)] : [0, 1, 2];
  const all = activeLearners(state, section.id).map((learner) => ({ learner, rows: g12Rows(state, learner, academic).rows }));
  const columns = g12Labels(academic).flatMap((labels, t) => labels.map((label) => ({ label, term: t }))).map((c, index) => {
    // Name the subject when the whole class has the same one in this column.
    const subjects = new Set(all.map((x) => x.rows[index].subject).filter(Boolean));
    return { ...c, index, subject: subjects.size === 1 ? [...subjects][0] : '' };
  }).filter((c) => picked.includes(c.term));
  const rows = (gender: Learner['gender']) =>
    all.filter((x) => x.learner.gender === gender).map((x) => ({
      learner: x.learner,
      name: fullName(x.learner),
      age: ageOn(x.learner.birthDate),
      grades: columns.map((c) => x.rows[c.index].grade),
    }));
  return { male: rows('Male'), female: rows('Female'), columns, terms: picked, title: term ? TERM_TITLE[term] : '1st to 3rd TERM' };
}

export const ATT_MONTHS = ['JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC', 'JAN', 'FEB', 'MAR', 'APR'];

/** Days present per month, from the same source as the SF9. Blank where no attendance is marked. */
export function attendanceRecord(state: SchoolState, section: Section) {
  const start = Number(/\d{4}/.exec(state.meta.schoolYear)?.[0] ?? new Date().getFullYear());
  const months = [6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4].map((m) =>
    monthAttendance(state, section.id, `${m >= 6 ? start : start + 1}-${String(m).padStart(2, '0')}`));
  const rows = (gender: Learner['gender']) =>
    activeLearners(state, section.id).filter((l) => l.gender === gender).map((learner) => ({
      learner,
      name: fullName(learner),
      present: months.map((data) => {
        const me = data.learners.find((x) => x.learner.id === learner.id);
        const days = me ? data.days.filter((d) => data.isEnrolled(me, d)) : [];
        return days.length ? days.filter((d) => data.isPresent(me!, d)).length : null;
      }),
    }));
  const schoolDays = months.map((m) => m.days.length || null);
  return { male: rows('Male'), female: rows('Female'), schoolDays, totalDays: schoolDays.reduce<number>((n, d) => n + (d ?? 0), 0) };
}

/* ---------- PDF ---------- */

type Logos = { seal: string | null; deped: string | null };

const cell = (pdf: JsPDF, s: string, x: number, y: number, w: number, h: number, opt: { bold?: boolean; left?: boolean; size?: number; fill?: number } = {}) => {
  if (opt.fill !== undefined) pdf.setFillColor(opt.fill, opt.fill, opt.fill);
  pdf.setLineWidth(0.4);
  pdf.rect(x, y, w, h, opt.fill !== undefined ? 'FD' : 'S');
  if (!s) return;
  pdf.setFont('helvetica', opt.bold ? 'bold' : 'normal');
  let size = opt.size ?? 7;
  pdf.setFontSize(size);
  let lines = s.split('\n');
  while (size > 3.5 && lines.some((l) => pdf.getTextWidth(l) > w - 3)) pdf.setFontSize((size -= 0.2));
  const step = size * 1.1;
  lines = lines.slice(0, Math.max(1, Math.floor(h / step)));
  lines.forEach((l, n) => pdf.text(l, opt.left ? x + 2 : x + w / 2, y + h / 2 + (n - (lines.length - 1) / 2) * step, { align: opt.left ? 'left' : 'center', baseline: 'middle' }));
};

const header = (pdf: JsPDF, state: SchoolState, title: string, logos: Logos, width: number) => {
  if (logos.seal) pdf.addImage(logos.seal, 'PNG', 30, 18, 44, 44, 'seal', 'FAST');
  if (logos.deped) {
    const p = pdf.getImageProperties(logos.deped);
    const w = width < 700 ? 50 : 66; // narrower on portrait, clear of the SCHOOL YEAR box
    pdf.addImage(logos.deped, 'PNG', width - 30 - w, 22, w, (w * p.height) / p.width, 'deped', 'FAST');
  }
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13);
  pdf.text(title, width / 2, 32, { align: 'center' });
  const field = (label: string, value: string, x: number, y: number, w: number) => {
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(7);
    pdf.text(label, x - 3, y + 7.5, { align: 'right' });
    cell(pdf, value, x, y, w, 11);
  };
  const m = state.meta;
  field('REGION', m.region ?? '', width * 0.2, 41, width * 0.2);
  field('DIVISION', m.division ?? '', width * 0.49, 41, width * 0.2);
  field('SCHOOL NAME', m.name, width * 0.2, 54, width * 0.2);
  field('SCHOOL ID', m.schoolId ?? '', width * 0.49, 54, width * 0.14);
  field('SCHOOL YEAR', m.schoolYear, width * 0.74, 54, width * 0.12);
};

/** A4 landscape, one term per page. Rows shrink so the whole class stays on the page. */
export function drawClassSummary(pdf: JsPDF, state: SchoolState, section: Section, term: TermId | undefined, logos: Logos) {
  if (isSf9Grade12(section)) return drawG12Summary(pdf, state, section, term, logos);
  if (!term) return;
  const data = classSummary(state, section, term);
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  header(pdf, state, 'CLASS SUMMARY', logos, W);

  // #, name, LRN, birth date, age, sex, eight grade columns
  const widths = [18, 160, 72, 56, 24, 22, 52, 56, 56, 52, 50, 52, 44, 68];
  const scale = (W - 48) / widths.reduce((a, b) => a + b, 0);
  const w = widths.map((n) => n * scale);
  const x = w.reduce<number[]>((acc, n) => [...acc, acc[acc.length - 1] + n], [24]);
  const span = (a: number, b: number) => x[b] - x[a];
  let y = 70;

  cell(pdf, data.title, x[0], y, span(0, 2), 24, { bold: true, size: 11 });
  cell(pdf, 'GRADE LEVEL', x[2], y, span(2, 3), 12, { bold: true, left: true });
  cell(pdf, section.gradeLevel, x[3], y, span(3, 8), 12);
  cell(pdf, 'SECTION', x[8], y, span(8, 10), 12, { bold: true, left: true });
  cell(pdf, section.name, x[10], y, span(10, 14), 12);
  cell(pdf, 'TRACK', x[2], y + 12, span(2, 3), 12, { bold: true, left: true });
  cell(pdf, section.track, x[3], y + 12, span(3, 8), 12);
  cell(pdf, 'ADVISER', x[8], y + 12, span(8, 10), 12, { bold: true, left: true });
  cell(pdf, adviserName(state, section.id), x[10], y + 12, span(10, 14), 12);
  y += 24;

  cell(pdf, "LEARNERS' NAMES", x[0], y, span(0, 2), 50, { bold: true, size: 8 });
  ['LRN', 'Date of Birth', 'Age', 'Sex'].forEach((s, i) => cell(pdf, s, x[i + 2], y, w[i + 2], 50, { bold: true }));
  cell(pdf, 'Learning Areas', x[6], y, span(6, 14), 11, { bold: true });
  cell(pdf, 'Core Subjects', x[6], y + 11, span(6, 13), 11, { bold: true });
  cell(pdf, 'Elective Subjects', x[13], y + 11, w[13], 11, { bold: true });
  cell(pdf, 'Effective Communication and Mabisang Komunikasyon', x[6], y + 22, span(6, 9), 12, { bold: true });
  ['Term Grade', 'Effective\nCommunication', 'Mabisang\nKomunikasyon'].forEach((s, i) => cell(pdf, s, x[6 + i], y + 34, w[6 + i], 16, { bold: true, size: 6 }));
  ['General\nMathematics', 'General\nScience', 'Life and Career\nSkills', 'PKLP', data.electiveLabel.replace(' Elective', '\nElective')]
    .forEach((s, i) => cell(pdf, s, x[9 + i], y + 22, w[9 + i], 28, { bold: true, size: 6.5 }));
  y += 50;

  const count = data.male.length + data.female.length;
  // Below about 8pt a row is hard to read, so a very large class continues on a second page.
  const rowH = Math.max(8, Math.min(13, (H - 24 - y) / Math.max(1, count + 2)));
  const room = () => { if (y + rowH > H - 18) { pdf.addPage(); y = 30; } };
  const group = (label: string, rows: SummaryRow[], sex: string) => {
    room();
    cell(pdf, label, x[0], y, span(0, 14), rowH, { bold: true, left: true, fill: 215 });
    y += rowH;
    rows.forEach((r, n) => {
      room();
      [String(n + 1), r.name, r.learner.lrn, r.learner.birthDate ?? '', r.age, sex, ...r.grades.map((g) => (g === null ? '' : String(g)))]
        .forEach((s, i) => cell(pdf, s, x[i], y, w[i], rowH, { left: i === 1, size: Math.min(7, rowH - 2) }));
      y += rowH;
    });
  };
  group('MALE', data.male, 'M');
  group('FEMALE', data.female, 'F');
}

function drawG12Summary(pdf: JsPDF, state: SchoolState, section: Section, term: TermId | undefined, logos: Logos) {
  const data = g12Summary(state, section, term);
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  header(pdf, state, 'CLASS SUMMARY', logos, W);

  const n = data.columns.length;
  // Few columns get wider ones so the sheet still fills the page.
  const gradeW = Math.max(36, Math.min(130, 420 / n));
  const widths = [18, 150, 68, 52, 22, 20, ...data.columns.map(() => gradeW)];
  const scale = (W - 48) / widths.reduce((a, b) => a + b, 0);
  const w = widths.map((v) => v * scale);
  const x = w.reduce<number[]>((acc, v) => [...acc, acc[acc.length - 1] + v], [24]);
  const end = x.length - 1;
  const span = (a: number, b: number) => x[b] - x[a];
  let y = 70;

  cell(pdf, data.title, x[0], y, span(0, 2), 24, { bold: true, size: 11 });
  cell(pdf, 'GRADE LEVEL', x[2], y, span(2, 3), 12, { bold: true, left: true });
  cell(pdf, section.gradeLevel, x[3], y, span(3, 6), 12);
  cell(pdf, 'TRACK', x[2], y + 12, span(2, 3), 12, { bold: true, left: true });
  cell(pdf, section.track, x[3], y + 12, span(3, 6), 12);
  const mid = x[6] + 60;
  cell(pdf, 'SECTION', x[6], y, mid - x[6], 12, { bold: true, left: true });
  cell(pdf, section.name, mid, y, x[end] - mid, 12);
  cell(pdf, 'ADVISER', x[6], y + 12, mid - x[6], 12, { bold: true, left: true });
  cell(pdf, adviserName(state, section.id), mid, y + 12, x[end] - mid, 12);
  y += 24;

  cell(pdf, "LEARNERS' NAMES", x[0], y, span(0, 2), 60, { bold: true, size: 8 });
  ['LRN', 'Date of Birth', 'Age', 'Sex'].forEach((s, i) => cell(pdf, s, x[i + 2], y, w[i + 2], 60, { bold: true }));
  cell(pdf, 'Learning Areas', x[6], y, span(6, end), 11, { bold: true });
  cell(pdf, 'Elective Subjects', x[6], y + 11, span(6, end), 11, { bold: true });
  data.terms.forEach((t) => {
    const own = data.columns.map((c, i) => ({ c, i })).filter((o) => o.c.term === t);
    cell(pdf, `TERM ${t + 1}`, x[6 + own[0].i], y + 22, span(6 + own[0].i, 7 + own[own.length - 1].i), 11, { bold: true });
  });
  data.columns.forEach((c, i) => {
    // Wrap long subject titles onto up to four lines.
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(5.6);
    const title = (pdf.splitTextToSize(c.subject || c.label, w[6 + i] - 4) as string[]).join('\n');
    cell(pdf, title, x[6 + i], y + 33, w[6 + i], 27, { bold: true, size: 5.6 });
  });
  y += 60;

  const count = data.male.length + data.female.length;
  const rowH = Math.max(8, Math.min(13, (H - 24 - y) / Math.max(1, count + 2)));
  const room = () => { if (y + rowH > H - 18) { pdf.addPage(); y = 30; } };
  const group = (label: string, rows: typeof data.male, sex: string) => {
    room();
    cell(pdf, label, x[0], y, span(0, end), rowH, { bold: true, left: true, fill: 215 });
    y += rowH;
    rows.forEach((r, k) => {
      room();
      [String(k + 1), r.name, r.learner.lrn, r.learner.birthDate ?? '', r.age, sex, ...r.grades.map((g) => (g === null ? '' : String(g)))]
        .forEach((s, i) => cell(pdf, s, x[i], y, w[i], rowH, { left: i === 1, size: Math.min(7, rowH - 2) }));
      y += rowH;
    });
  };
  group('MALE', data.male, 'M');
  group('FEMALE', data.female, 'F');
}

/** A4 portrait. Rows shrink so the whole class stays on one page when it can. */
export function drawAttendanceRecord(pdf: JsPDF, state: SchoolState, section: Section, logos: Logos) {
  const data = attendanceRecord(state, section);
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  header(pdf, state, 'ATTENDANCE RECORD', logos, W);

  const widths = [18, 172, ...ATT_MONTHS.map(() => 32)];
  const scale = (W - 48) / widths.reduce((a, b) => a + b, 0);
  const w = widths.map((n) => n * scale);
  const x = w.reduce<number[]>((acc, n) => [...acc, acc[acc.length - 1] + n], [24]);
  const span = (a: number, b: number) => x[b] - x[a];
  let y = 72;

  const head = () => {
    cell(pdf, "LEARNERS' NAMES", x[0], y, span(0, 2), 36, { bold: true, size: 9 });
    cell(pdf, 'GRADE LEVEL', x[2], y, span(2, 4), 12, { bold: true, left: true });
    cell(pdf, section.gradeLevel, x[4], y, span(4, 7), 12);
    cell(pdf, 'ADVISER', x[7], y, span(7, 9), 24, { bold: true });
    cell(pdf, adviserName(state, section.id), x[9], y, span(9, 13), 24);
    cell(pdf, 'SECTION', x[2], y + 12, span(2, 4), 12, { bold: true, left: true });
    cell(pdf, section.name, x[4], y + 12, span(4, 7), 12);
    ATT_MONTHS.forEach((m, i) => cell(pdf, m, x[i + 2], y + 24, w[i + 2], 12, { bold: true }));
    y += 36;
  };
  head();

  const count = data.male.length + data.female.length;
  const rowH = Math.max(9, Math.min(13, (H - 62 - y) / Math.max(1, count + 2)));
  const room = () => { if (y + rowH > H - 18) { pdf.addPage(); y = 24; head(); } };
  const group = (label: string, rows: (typeof data)['male']) => {
    room();
    cell(pdf, label, x[0], y, span(0, 13), rowH, { bold: true, left: true, fill: 215 });
    y += rowH;
    rows.forEach((r, n) => {
      room();
      [String(n + 1), r.name, ...r.present.map((p) => (p === null ? '' : String(p)))]
        .forEach((s, i) => cell(pdf, s, x[i], y, w[i], rowH, { left: i === 1, size: Math.min(7, rowH - 2) }));
      y += rowH;
    });
  };
  group('MALE', data.male);
  group('FEMALE', data.female);

  if (y + 34 > H - 18) { pdf.addPage(); y = 24; }
  y += 6;
  cell(pdf, 'TOTAL NUMBER OF SCHOOL DAYS', x[0], y, x[2] - x[0] - 34, 26, { bold: true });
  cell(pdf, 'TOTAL', x[2] - 34, y, 34, 13, { bold: true });
  cell(pdf, data.totalDays ? String(data.totalDays) : '', x[2] - 34, y + 13, 34, 13, { bold: true });
  ATT_MONTHS.forEach((m, i) => {
    cell(pdf, m, x[i + 2], y, w[i + 2], 13, { bold: true });
    cell(pdf, data.schoolDays[i] === null ? '' : String(data.schoolDays[i]), x[i + 2], y + 13, w[i + 2], 13);
  });
}

const logos = async (): Promise<Logos> => {
  const [seal, deped] = await Promise.all([loadImage('/assets/logos/kagawaran.png'), loadImage('/assets/logos/deped.png')]);
  return { seal, deped };
};
const safe = (s: string) => s.replace(/[^\w-]+/g, '_');

/** An undefined entry is the Grade 12 sheet with all three terms. */
export async function downloadClassSummary(state: SchoolState, section: Section, terms: (TermId | undefined)[]) {
  const [{ jsPDF }, images] = await Promise.all([import('jspdf'), logos()]);
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  terms.forEach((term, i) => {
    if (i) pdf.addPage();
    drawClassSummary(pdf, state, section, term, images);
  });
  pdf.save(`Class_Summary_${safe(section.name)}_${terms.map((t) => t ?? 'T1-T3').join('-')}.pdf`);
}

export async function downloadAttendanceRecord(state: SchoolState, section: Section) {
  const [{ jsPDF }, images] = await Promise.all([import('jspdf'), logos()]);
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  drawAttendanceRecord(pdf, state, section, images);
  pdf.save(`Attendance_Record_${safe(section.name)}.pdf`);
}
