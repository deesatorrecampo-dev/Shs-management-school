import { jsPDF } from 'jspdf';
import type { SchoolState, TermId } from '../types/school';
import { isRemoved } from './cmssList';

const BANDS = ['90–100', '85–89', '80–84', '75–79', 'Below 75'];
const MINS = [90, 85, 80, 75, 0];
const TERMS: TermId[] = ['T1', 'T2', 'T3'];
interface Row { name: string; counts: number[]; mean?: string }

const image = (src: string) => fetch(src).then(async (r) => {
  if (!r.ok) return null;
  const blob = await r.blob();
  return new Promise<string>((done) => { const reader = new FileReader(); reader.onload = () => done(String(reader.result)); reader.readAsDataURL(blob); });
}).catch(() => null);

/** What the advisers submitted for one term. */
const submitted = (state: SchoolState, term: TermId, teacher: (id: string) => string): Row[] =>
  (state.cmssEntries ?? [])
    .filter((e) => e.termId === term && e.schoolYear === state.meta.schoolYear && e.status === 'Submitted')
    .flatMap((e) => e.rows.filter((r) => !r.skipped && !isRemoved(state, e.sectionId, r.subject)).map((r) => ({ name: `${e.gradeLevel} ${e.sectionName} · ${r.subject} · ${teacher(e.adviserId)}`, counts: r.counts })));

/** Counts from the final grades that subject teachers posted for one term. */
const posted = (state: SchoolState, term: TermId, teacher: (id: string) => string): Row[] => {
  const female = new Map(state.learners.map((l) => [l.id, String(l.gender).toLowerCase().startsWith('f') ? 1 : 0]));
  return state.assignments.flatMap((a) => {
    const section = state.sections.find((s) => s.id === a.sectionId);
    const grades = state.postedGrades.filter((p) => p.assignmentId === a.id && p.termId === term && female.has(p.learnerId));
    if (!section || !grades.length) return [];
    const counts = Array<number>(10).fill(0);
    grades.forEach((p) => { counts[MINS.findIndex((m) => p.finalGrade >= m) * 2 + female.get(p.learnerId)!] += 1; });
    return [{
      name: `${section.gradeLevel} ${section.name} · ${state.subjects.find((s) => s.id === a.subjectId)?.title ?? 'Subject'} · ${teacher(a.teacherId)}`,
      counts, mean: (grades.reduce((s, p) => s + p.finalGrade, 0) / grades.length).toFixed(2),
    }];
  });
};

/** All CMSS results of the school year in one PDF with the school-form header. False when there is nothing yet. */
export async function exportCmssPdf(state: SchoolState, teacher: (id: string) => string): Promise<boolean> {
  const parts = TERMS.flatMap((t) => [
    { title: `${t} · CMSS SUBMITTED BY ADVISERS`, rows: submitted(state, t, teacher), mean: false },
    { title: `${t} · SUMMARY OF POSTED GRADES`, rows: posted(state, t, teacher), mean: true },
  ]).filter((p) => p.rows.length);
  if (!parts.length) return false;

  const [deped, school] = await Promise.all([image('/assets/logos/deped.png'), image('/assets/logos/school.png')]);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const logo = (data: string | null, x: number) => {
    if (!data) return;
    const p = pdf.getImageProperties(data);
    const scale = Math.min(34 / p.width, 22 / p.height);
    pdf.addImage(data, 'PNG', x - (p.width * scale) / 2, 8, p.width * scale, p.height * scale);
  };
  const widths = [115, ...Array<number>(10).fill(12), 17, 17];
  let y = 0;
  const cells = (values: (string | number)[][], bold: boolean) => {
    const height = Math.max(...values.map((v) => v.length)) * 3.6 + 2.4;
    let x = 10;
    pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(8);
    values.forEach((v, i) => {
      pdf.rect(x, y, widths[i], height);
      pdf.text(v.map(String), i ? x + widths[i] / 2 : x + 1.5, y + 4, { align: i ? 'center' : 'left' });
      x += widths[i];
    });
    y += height;
  };
  const tableHead = (title: string, mean: boolean) => {
    pdf.setFont('helvetica', 'bold').setFontSize(10).text(title, 10, y);
    y += 3;
    cells([['Section · Subject · Teacher'], ...BANDS.flatMap((b) => [[b.replace('Below ', '<'), 'M'], [b.replace('Below ', '<'), 'F']]), ['Total'], ...(mean ? [['Mean']] : [])], true);
  };

  parts.forEach((part, n) => {
    if (n) pdf.addPage();
    logo(deped, 45);
    logo(school, 252);
    const lines: [string, boolean][] = [
      ['Republic of the Philippines', false], ['Department of Education', true], [state.meta.region || 'REGION', false],
      [`SCHOOLS DIVISION OF ${(state.meta.division || '_____').toUpperCase()}`, true], [state.meta.name.toUpperCase(), true],
      [`School ID: ${state.meta.schoolId || '_____'}${state.meta.address ? ` · ${state.meta.address}` : ''}`, false],
      ['CURRICULUM MANAGEMENT SUPPORT SYSTEM (CMSS) RESULTS', true], [`School Year ${state.meta.schoolYear}`, false],
    ];
    lines.forEach(([text, bold], i) => pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(10).text(text, 148.5, 11 + i * 4.6, { align: 'center' }));
    y = 52;
    tableHead(part.title, part.mean);
    const total = Array<number>(10).fill(0);
    const sum = (list: number[]) => list.reduce((s, v) => s + v, 0);
    [...part.rows].sort((a, b) => a.name.localeCompare(b.name)).forEach((r) => {
      pdf.setFont('helvetica', 'normal').setFontSize(8);
      const name = pdf.splitTextToSize(r.name, widths[0] - 3) as string[];
      if (y + name.length * 3.6 + 2.4 > 198) { pdf.addPage(); y = 14; tableHead(part.title, part.mean); }
      r.counts.forEach((v, i) => { total[i] += v; });
      cells([name, ...r.counts.map((v) => [v]), [sum(r.counts)], ...(part.mean ? [[r.mean ?? '']] : [])], false);
    });
    if (y > 190) { pdf.addPage(); y = 14; tableHead(part.title, part.mean); }
    cells([['TOTAL'], ...total.map((v) => [v]), [sum(total)], ...(part.mean ? [['']] : [])], true);
  });
  pdf.save(`CMSS_Results_${state.meta.schoolYear}.pdf`);
  return true;
}
