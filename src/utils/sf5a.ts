import { sectionSpecLabel } from './tracks';
import type { jsPDF as JsPDF } from 'jspdf';
import { FormSignatories, Learner, SchoolState, TermId } from '../types/school';

/* SF5A-SHS: End of Semester and School Year Status of Learners, drawn as a 3-page A4 landscape PDF. */

export type Sf5Semester = 'First Semester' | 'Second Semester';
export interface Sf5Options {
  semester: Sf5Semester;
  firstTerms: TermId[];
  secondTerms: TermId[];
}

type Status = boolean | null; // true = complete, false = incomplete, null = grades still missing
export interface Sf5Row {
  learner: Learner;
  back: string[];
  semester: Status;
  first: Status;
  second: Status;
  year: Status;
}

export function buildSf5a(state: SchoolState, sectionId: string, opt: Sf5Options) {
  const assignments = state.assignments.filter((a) => a.sectionId === sectionId && a.active);
  const title = (subjectId: string) => state.subjects.find((s) => s.id === subjectId)?.title ?? subjectId;
  const order: TermId[] = ['T1', 'T2', 'T3'];
  const current = opt.semester === 'First Semester' ? opt.firstTerms : opt.secondTerms;
  const lastTerm = Math.max(...current.map((t) => order.indexOf(t)));

  // Learners no longer in school are not listed.
  const learners = state.learners.filter((l) => {
    if (l.sectionId !== sectionId) return false;
    const s = state.learnerStatuses?.[l.id];
    return !s || s.status === 'active' || order.indexOf(s.effectiveTerm) > lastTerm;
  });

  const ungraded = new Set<string>();
  const evaluate = (learnerId: string, terms: TermId[], report: boolean) => {
    const back: string[] = [];
    let graded = 0;
    let missing = false;
    for (const a of assignments) {
      const posted = state.postedGrades.filter((p) => p.assignmentId === a.id && terms.includes(p.termId));
      const due = [...new Set(posted.map((p) => p.termId))];
      if (!due.length) {
        if (report) ungraded.add(title(a.subjectId));
        continue;
      }
      const mine = posted.filter((p) => p.learnerId === learnerId);
      if (due.some((t) => !mine.some((p) => p.termId === t))) {
        missing = true;
        continue;
      }
      graded += 1;
      const average = Math.round(mine.reduce((sum, p) => sum + p.finalGrade, 0) / mine.length);
      if (average < 75) back.push(title(a.subjectId));
    }
    const status: Status = back.length ? false : missing || !graded ? null : true;
    return { back, status };
  };

  const rows: Sf5Row[] = learners.map((learner) => {
    const first = evaluate(learner.id, opt.firstTerms, opt.semester === 'First Semester');
    const second = opt.semester === 'Second Semester' ? evaluate(learner.id, opt.secondTerms, true) : { back: [], status: null };
    const now = opt.semester === 'First Semester' ? first : second;
    const year: Status =
      opt.semester === 'First Semester' ? null
        : first.status === false || second.status === false ? false
          : first.status && second.status ? true : null;
    return { learner, back: now.back, semester: now.status, first: first.status, second: second.status, year };
  });

  const group = (g: Learner['gender']) =>
    rows.filter((r) => r.learner.gender === g)
      .sort((a, b) => a.learner.lastName.localeCompare(b.learner.lastName) || a.learner.firstName.localeCompare(b.learner.firstName));

  return {
    males: group('Male'),
    females: group('Female'),
    pending: rows.filter((r) => r.semester === null).length,
    ungraded: [...ungraded],
  };
}

export async function loadImage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function downloadSf5a(state: SchoolState, sectionId: string, opt: Sf5Options, sig: FormSignatories) {
  const { jsPDF } = await import('jspdf');
  const [seal, deped] = await Promise.all([loadImage('/assets/logos/kagawaran.png'), loadImage('/assets/logos/deped.png')]);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  drawSf5a(pdf, state, sectionId, opt, sig, { seal, deped });
  const name = state.sections.find((s) => s.id === sectionId)!.name.replace(/[^\w-]+/g, '_');
  pdf.save(`SF5A_${name}_${opt.semester.replace(' ', '_')}.pdf`);
}

/* All positions below are in layout units of the reference form: 1115 units = 297 mm. */
export function drawSf5a(
  pdf: JsPDF,
  state: SchoolState,
  sectionId: string,
  opt: Sf5Options,
  sig: FormSignatories,
  logos: { seal: string | null; deped: string | null },
) {
  const data = buildSf5a(state, sectionId, opt);
  const section = state.sections.find((s) => s.id === sectionId)!;
  const adviserId = state.advisers.find((a) => a.sectionId === sectionId)?.teacherId;
  const adviser = state.teachers.find((t) => t.id === adviserId)?.name ?? '';

  const K = 297 / 1115;
  const X = (x: number) => (x - 5) * K;
  const Y = (y: number) => (y - 318) * K;
  let pages = 1;
  const goto = (p: number) => {
    while (pages < p) { pdf.addPage(); pages += 1; }
    pdf.setPage(p);
  };

  type Style = 'normal' | 'bold' | 'italic' | 'bolditalic';
  const font = (size: number, style: Style = 'normal') => {
    pdf.setFont('helvetica', style);
    pdf.setFontSize(size * K * 2.8346);
  };
  const widthOf = (s: string) => pdf.getTextWidth(s) / K;
  const text = (s: string, x: number, y: number, size: number, style: Style = 'normal', align: 'left' | 'center' | 'right' = 'left', max = 0) => {
    font(size, style);
    let z = size;
    while (max && widthOf(s) > max && z > 4) font((z -= 0.25), style);
    pdf.text(s, X(x), Y(y), { align, baseline: 'middle' });
  };
  const line = (x1: number, y1: number, x2: number, y2: number, w = 2) => {
    pdf.setLineWidth(w * K);
    pdf.line(X(x1), Y(y1), X(x2), Y(y2));
  };
  const box = (x1: number, y1: number, x2: number, y2: number, fill?: [number, number, number]) => {
    pdf.setLineWidth(2 * K);
    if (fill) pdf.setFillColor(...fill);
    pdf.rect(X(x1), Y(y1), (x2 - x1) * K, (y2 - y1) * K, fill ? 'FD' : 'S');
  };
  const wrap = (s: string, size: number, width: number, style: Style = 'normal'): string[] => {
    font(size, style);
    return pdf.splitTextToSize(s, width * K);
  };
  /** Wrapped text centred in a cell, shrunk until it fits. */
  const cellText = (s: string, x1: number, y1: number, x2: number, y2: number, size: number, style: Style = 'normal', align: 'left' | 'center' = 'center') => {
    if (!s) return;
    let z = size;
    let lines = wrap(s, z, x2 - x1 - 4, style);
    while (lines.length * z * 1.15 > y2 - y1 - 2 && z > 4) lines = wrap(s, (z -= 0.25), x2 - x1 - 4, style);
    const top = (y1 + y2) / 2 - ((lines.length - 1) * z * 1.15) / 2;
    lines.forEach((l, i) => text(l, align === 'left' ? x1 + 3 : (x1 + x2) / 2, top + i * z * 1.15, z, style, align));
  };

  /* ---------- Header ---------- */
  if (logos.seal) pdf.addImage(logos.seal, 'PNG', X(33), Y(341), 75 * K, 75 * K, 'seal', 'FAST');
  if (logos.deped) pdf.addImage(logos.deped, 'PNG', X(903), Y(343), 120 * K, 61 * K, 'deped', 'FAST');
  text('School Form 5A End of Semester and School Year Status of Learners for', 510, 367, 20, 'normal', 'center');
  text('Senior High School (SF5-SHS)', 510, 394, 20, 'normal', 'center');

  const field = (label: string, value: string, labelEnd: number, x1: number, x2: number, y: number) => {
    text(label, labelEnd, y + 14, 12, 'normal', 'right');
    box(x1, y, x2, y + 28);
    text(value, x1 + 3, y + 14, 12, 'bold', 'left', x2 - x1 - 6);
  };
  const track = /tvl/i.test(section.track) ? 'Technical-Vocational-Livelihood Track' : section.track;
  field('School Name', state.meta.name, 140, 142, 350, 421);
  field('School ID', state.meta.schoolId, 435, 437, 511, 421);
  field('District', state.sf4Settings?.district ?? '', 605, 607, 686, 421);
  field('Division', state.meta.division, 756, 757, 864, 421);
  field('Region', state.meta.region, 936, 938, 1028, 421);
  field('Semester', opt.semester, 140, 142, 350, 454);
  field('School Year', state.meta.schoolYear, 435, 437, 511, 454);
  field('Grade Level', section.gradeLevel, 605, 607, 686, 454);
  field('Section', section.name, 755, 757, 1028, 454);
  field('Track and Strand', track, 140, 142, 511, 487);
  field('Course (only for TVL)', /tvl|tech/i.test(section.track) ? sectionSpecLabel(section) : '', 682, 694, 1028, 487);

  /* ---------- Learner table (flows onto as many pages as needed) ---------- */
  const cols = [25, 58, 153, 343, 482, 607, 720];
  const H = 26.4;
  let page = 1;
  let y = 528;
  const headers = [
    ['NO'], ['LRN'], ["LEARNER'S NAME", '(Last Name, First Name, Middle Name)'],
    ['BACK SUBJECTS (List Down', 'Subjects where learner obtain', 'a rating below 75%)'],
    ['END OF SEMESTER', 'STATUS', '(Complete/Incomplete)'],
    ['END OF SCHOOL YEAR', 'STATUS(Regular/Irregul', 'ar)'],
  ];
  headers.forEach((lines, i) => {
    box(cols[i], y, cols[i + 1], y + 110);
    lines.forEach((l, n) => text(l, (cols[i] + cols[i + 1]) / 2, y + 55 + (n - (lines.length - 1) / 2) * 12, 9, 'bold', 'center', cols[i + 1] - cols[i] - 4));
  });
  y += 110;

  const next = (values: string[], kind: 'learner' | 'group' | 'total') => {
    if (y + H > 1082) { page += 1; y = 341; }
    goto(page);
    for (let i = kind === 'total' ? 1 : 0; i < 6; i++) {
      box(cols[i], y, cols[i + 1], y + H, kind === 'total' && i > 2 ? [204, 204, 255] : undefined);
      const style: Style = kind !== 'learner' ? 'bold' : i === 1 ? 'italic' : 'normal';
      const left = i === 2 || (i === 3 && kind === 'learner');
      cellText(values[i] ?? '', cols[i], y, cols[i + 1], y + H, kind === 'total' ? 11 : 9, style, left ? 'left' : 'center');
    }
    y += H;
  };

  let no = 0;
  const learnerRow = (r: Sf5Row) => {
    const l = r.learner;
    next([
      String(++no),
      l.lrn,
      `${l.lastName},${l.firstName}, ${l.middleName || (l.middleInitial ? `${l.middleInitial}.` : '-')}`.toUpperCase(),
      r.back.join(', '),
      r.semester === null ? '' : r.semester ? 'Completer' : 'Incomplete',
      r.year === null ? '' : r.year ? 'Regular' : 'Irregular',
    ], 'learner');
  };
  next(['', 'MALE'], 'group');
  data.males.forEach(learnerRow);
  next(['', String(data.males.length), '<=== TOTAL MALE'], 'total');
  next(['', 'FEMALE'], 'group');
  data.females.forEach(learnerRow);
  next(['', String(data.females.length), '<=== TOTAL FEMALE'], 'total');
  next(['', String(data.males.length + data.females.length), '<=== COMBINED'], 'total');

  /* ---------- Right-hand column ---------- */
  goto(1);
  const side = [742, 835, 899, 964, 1030];
  const summary = (top: number, title: string, size: number, labels: [string, string], key: 'first' | 'second' | 'year', filled: boolean) => {
    const h = 26.4;
    box(742, top, 1030, top + h);
    text(title, 886, top + h / 2, size, 'bold', 'center');
    const count = (rows: Sf5Row[], want: boolean | 'all') => rows.filter((r) => (want === 'all' ? r[key] !== null : r[key] === want)).length;
    const lines: [string, boolean | 'all' | null][] = [['STATUS', null], [labels[0], true], [labels[1], false], ['TOTAL', 'all']];
    lines.forEach(([label, want], n) => {
      const t = top + h * (n + 1);
      const values = want === null
        ? ['Male', 'Female', 'Total']
        : filled
          ? [data.males, data.females, [...data.males, ...data.females]].map((g) => String(count(g, want)))
          : ['', '', ''];
      [label, ...values].forEach((v, i) => {
        box(side[i], t, side[i + 1], t + h);
        text(v, (side[i] + side[i + 1]) / 2, t + h / 2, i === 0 ? 9 : 7, 'bold', 'center');
      });
    });
  };
  summary(528, 'Summary Table 1st Sem', 9, ['Complete', 'Incomplete'], 'first', true);
  summary(678, 'Summary Table 2nd Sem', 9, ['Complete', 'Incomplete'], 'second', opt.semester === 'Second Semester');
  summary(831, 'Summary Table(End of School Year Only)', 8, ['Regular', 'Irregular'], 'year', opt.semester === 'Second Semester');

  /** Justified paragraph; returns its lines so a paragraph can continue on the next page. */
  const justified = (lines: string[], x: number, top: number, width: number, size: number, step: number, lastIsEnd = true) => {
    lines.forEach((l, i) => {
      const words = l.split(' ').filter(Boolean);
      font(size);
      if ((lastIsEnd && i === lines.length - 1) || words.length < 2) return text(l, x, top + i * step, size);
      const gap = (width - words.reduce((s, w) => s + widthOf(w), 0)) / (words.length - 1);
      let at = x;
      words.forEach((w) => { text(w, at, top + i * step, size); at += widthOf(w) + gap; });
    });
  };
  justified(wrap('GUIDELINES: This form shall be accomplished after each semester in a school year, leaving the End of School Year Status Column and Summary Table for End of School Year Status blank/unfilled at the end of the 1st Semester. These data elements shall be filled up only after the 2nd semester or at the end of the School Year.', 8.8, 286), 743, 976, 286, 8.8, 12);

  const indicators = wrap('INDICATORS: End of Semester Status: Complete - number of learners who completed/satisfied the requirements in all subject areas (with grade of at least 75%) Incomplete - number of learners who did not meet expectations in one or more subject areas, regardless of number of subjects failed (with grade less than 75%) End of Program Status: Regular - number of learners who completed/satisfied requirements in all subject areas both in the 1st and 2nd semester Irregular - number of learners who were not able to satisfy/complete requirements in one or both semesters', 9.3, 286);
  justified(indicators.slice(0, 1), 743, 1062, 286, 9.3, 13.4, false);
  goto(2);
  justified(indicators.slice(1), 743, 356, 286, 9.3, 13.4);

  text('Note: Do not include learners who are No Longer in School', 743, 509, 9, 'normal', 'left', 286);
  text('Instructions:', 743, 527, 10, 'bold');
  let at = 546;
  [
    '1. The SCC shall conduct checking in their own school, no swapping of SCC from one school to another is permitted.',
    '2. The name of SCC members shall be printed and put their signature on top (additional space may be added)',
    '3. The school head is accountable and liable for any wrongful entry on the forms (Deped Order 4, 2014 par.5) therefore, the DCC is not required to put their names and signatures in SF 5',
    '4. Only LIS generated SF5 shall be recognized (DO 11, 2018, page 7)',
    '5. This form shall be submitted to the DCC together with the accomplished SFCR1 - SCC- (Deped Order 11, 2018, page 11)',
  ].forEach((item) => {
    wrap(item, 9.3, 288).forEach((l) => { text(l, 743, at, 9.3); at += 13; });
  });

  const signLine = (lineY: number, name: string, captions: string[], nameStyle: Style = 'normal') => {
    if (name) text(name, 886, lineY - 9, 11, nameStyle, 'center', 286);
    line(742, lineY, 1030, lineY);
    captions.forEach((c, i) => text(c, 886, lineY + 8 + i * 11.5, 9, 'italic', 'center'));
  };
  text('PREPARED BY:', 743, 784, 10);
  text(adviser.toUpperCase(), 743, 800, 9, 'italic', 'left', 286);
  line(742, 812, 1030, 812);
  text('Class Adviser', 886, 820, 9, 'italic', 'center');
  text('(Name and Signature)', 886, 832, 9, 'italic', 'center');
  text('CERTIFIED CORRECT & SUBMITTED BY:', 743, 862, 10);
  signLine(911, sig.headName.toUpperCase(), [sig.headTitle, '(Name and Signature)']);
  text('REVIEWED BY: SCC Members', 743, 952, 10);
  signLine(1000, sig.reviewers[0].toUpperCase(), ['Signature over Printed Name']);
  goto(3);
  signLine(343, sig.reviewers[1].toUpperCase(), ['Signature over Printed Name']);
  signLine(415, sig.reviewers[2].toUpperCase(), ['Signature over Printed Name']);
  signLine(487, sig.coChair.toUpperCase(), ['Generated thru LIS (SCC CO-Chair)']);
}
