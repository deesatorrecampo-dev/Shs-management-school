import type { SchoolState, TermId } from '../types/school';

const BANDS = ['90–100', '85–89', '80–84', '75–79', '74 & below'];
const NAVY = 'FF17365D';
const fill = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });
const line = { style: 'thin' as const, color: { argb: 'FFD9E1EC' } };
const az = (a: string, b: string) => a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'base', numeric: true });
const key = (s: string) => s.trim().toLowerCase();

/** One sheet per grade level: sections A to Z, one column group per subject. */
export async function buildCmssXlsx(state: SchoolState, term: TermId, teacher: (id: string) => string, logo?: ArrayBuffer) {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  const logoId = logo ? book.addImage({ buffer: logo as never, extension: 'png' }) : undefined;
  const entries = (state.cmssEntries ?? []).filter((e) => e.termId === term && e.schoolYear === state.meta.schoolYear && e.status === 'Submitted');
  const termName = `Term ${term.slice(1)}`;

  for (const grade of [...new Set(state.sections.map((s) => s.gradeLevel))].sort(az)) {
    const sections = state.sections.filter((s) => s.gradeLevel === grade).sort((a, b) => az(a.name, b.name)).map((s) => {
      const entry = entries.find((e) => e.sectionId === s.id);
      const names = [
        ...(state.cmssSubjects?.find((x) => x.id === s.id)?.subjects ?? []),
        ...state.assignments.filter((a) => a.sectionId === s.id && a.active !== false).map((a) => state.subjects.find((x) => x.id === a.subjectId)?.title ?? ''),
        ...(entry?.rows.map((r) => r.subject) ?? []),
      ].filter(Boolean);
      const majors = s.specializations?.length ? s.specializations : s.specialization ? [s.specialization] : [];
      // No major set on the section: list its specialized (elective) subjects instead.
      const electives = state.subjects.filter((x) => x.category === 'Specialized' && names.some((n) => key(n) === key(x.title))).map((x) => x.title);
      const adviser = state.advisers.find((a) => a.sectionId === s.id)?.teacherId ?? entry?.adviserId;
      return { s, entry, names, major: (majors.length ? majors : electives).sort(az).join(', '), adviser: adviser ? teacher(adviser) : '' };
    });
    const subjects = [...new Map(sections.flatMap((x) => x.names).map((n) => [key(n), n.trim()])).values()].sort(az);
    const sheet = book.addWorksheet(grade.replace(/[\\/?*:[\]]/g, ''), { views: [{ state: 'frozen', xSplit: 4, ySplit: 9 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '7:9' } });
    [16, 26, 34, 30, 34].forEach((w, i) => { sheet.getColumn(i + 1).width = w; });
    const LEFT = 5;
    if (logoId !== undefined) sheet.addImage(logoId, { tl: { col: 0.15, row: 0.2 }, ext: { width: 78, height: 78 } });
    ([[state.meta.name.toUpperCase(), 16], ['SENIOR HIGH SCHOOL · CURRICULUM & ENROLLMENT MONITORING SYSTEM', 10], ['CMSS PERFORMANCE SUMMARY BY SECTION AND SUBJECT', 15],
      [`${state.meta.schoolYear} · ${termName} · ${grade}`, 11], [`Generated ${new Date().toLocaleString('en-US')} · Blank = not yet encoded; 0 = saved zero.`, 9]] as [string, number][])
      .forEach(([text, size], i) => {
        const c = sheet.getCell(i + 1, 2);
        c.value = text;
        c.font = { bold: i < 4, italic: i === 4, size, color: { argb: i === 4 ? 'FF5A6A86' : NAVY } };
      });

    const head = (row: number, col: number, toRow: number, toCol: number, text: string, bg = NAVY) => {
      if (row !== toRow || col !== toCol) sheet.mergeCells(row, col, toRow, toCol);
      const c = sheet.getCell(row, col);
      c.value = text;
      c.fill = fill(bg);
      c.font = { bold: true, size: 10, color: { argb: bg === NAVY ? 'FFFFFFFF' : NAVY } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = { top: line, bottom: line, left: line, right: line };
    };
    ['GRADE LEVEL', 'SECTION', 'STRAND', 'NAME OF ADVISER', 'MAJOR / ELECTIVE'].forEach((t, i) => head(7, i + 1, 9, i + 1, t));
    subjects.forEach((subject, n) => {
      const start = LEFT + 1 + n * 18;
      const code = state.subjects.find((x) => key(x.title) === key(subject))?.code;
      head(7, start, 7, start + 17, `${code ? `${code} · ` : ''}${subject}`.toUpperCase());
      [...BANDS, 'SUBJECT TOTAL'].forEach((band, b) => {
        head(8, start + b * 3, 8, start + b * 3 + 2, band, b < 5 ? 'FFFFE699' : NAVY);
        ['M', 'F', 'T'].forEach((t, k) => { head(9, start + b * 3 + k, 9, start + b * 3 + k, t, b < 5 ? 'FFFFF2CC' : NAVY); sheet.getColumn(start + b * 3 + k).width = 6; });
      });
    });
    sheet.getRow(7).height = 30;

    sections.forEach(({ s, entry, major, adviser }, i) => {
      const r = 10 + i;
      const values: (string | number | { formula: string; result: number })[] = [grade, s.name, s.track, adviser, major];
      subjects.forEach((subject, n) => {
        const found = entry?.rows.find((x) => key(x.subject) === key(subject) && !x.skipped);
        if (!found) { values.push(...Array<string>(18).fill('')); return; }
        const at = (offset: number) => sheet.getColumn(LEFT + 1 + n * 18 + offset).letter + r;
        BANDS.forEach((_, b) => {
          const [m, f] = [found.counts[b * 2] ?? 0, found.counts[b * 2 + 1] ?? 0];
          values.push(m, f, { formula: `${at(b * 3)}+${at(b * 3 + 1)}`, result: m + f });
        });
        const sum = (g: number) => BANDS.reduce((t, _, b) => t + (found.counts[b * 2 + g] ?? 0), 0);
        [0, 1, 2].forEach((g) => values.push({ formula: [0, 1, 2, 3, 4].map((b) => at(b * 3 + g)).join('+'), result: g < 2 ? sum(g) : sum(0) + sum(1) }));
      });
      const row = sheet.getRow(r);
      values.forEach((v, c) => {
        const cell = row.getCell(c + 1);
        cell.value = v === '' ? null : v;
        cell.font = { size: 10, color: { argb: NAVY } };
        cell.alignment = { vertical: 'middle', horizontal: c < LEFT ? 'left' : 'center', wrapText: true };
        cell.border = { bottom: line, right: line };
        if (i % 2) cell.fill = fill('FFF3F6FB');
      });
      row.height = 30;
    });
    sheet.autoFilter = { from: { row: 9, column: 1 }, to: { row: 9 + sections.length, column: LEFT + subjects.length * 18 } };
  }
  return book.xlsx.writeBuffer();
}

export async function exportCmssXlsx(state: SchoolState, term: TermId, teacher: (id: string) => string) {
  const logo = await fetch('/assets/logos/school.png').then((r) => (r.ok ? r.arrayBuffer() : undefined)).catch(() => undefined);
  const data = await buildCmssXlsx(state, term, teacher, logo);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  link.download = `${state.meta.name}_CMSS_Term_${term.slice(1)}_${state.meta.schoolYear}.xlsx`.replace(/[^\w.-]+/g, '_');
  link.click();
  URL.revokeObjectURL(link.href);
}
