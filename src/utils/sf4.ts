import { onePerSection } from './tracks';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { SchoolState, Learner, SF4_MANUAL_KEYS } from '../types/school';
import { monthAttendance } from './monthAttendance';
import { principalName } from './signatories';

/* Modified SF4: computes the figures from adviser attendance, then writes them
   into the official template (public/templates/sf4_shs.xlsx) without restyling it. */

type Pair = [number, number]; // [male, female]
export interface Sf4Row {
  grade: string;
  sectionId?: string;
  teacherId?: string;
  section: string;
  name: string;
  position: string;
  major: string;
  ancillary: string;
  residence: string;
  registered?: Pair;
  daily?: Pair;
  nlpaPrev: Pair; nlpaMonth: Pair;
  dropPrev: Pair; dropMonth: Pair;
  outPrev: Pair; outMonth: Pair;
  inPrev: Pair; inMonth: Pair;
  remarks: string;
  warning?: string;
  manual?: boolean;
}

const sex = (l: Learner) => (l.gender === 'Male' ? 0 : 1);
const zero = (): Pair => [0, 0];
const gradeNo = (g: string) => Number(g.replace(/\D/g, '')) || 99;

/** Only this month is typed by the adviser. Later months are filled from daily attendance. */
export const SF4_MANUAL_MONTH = '2026-12';
export function sf4ManualMonths(state: SchoolState): string[] {
  const months = [SF4_MANUAL_MONTH];
  if (state.meta.sf4Mode !== 'manual') return months;
  // Manual mode: every month from December up to this month can be typed.
  const now = new Date().toLocaleDateString('en-CA').slice(0, 7);
  for (let m = SF4_MANUAL_MONTH; ;) {
    const [y, n] = m.split('-').map(Number);
    m = n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`;
    if (m > now) return months;
    months.push(m);
  }
}

/** Manual months up to this month that still have no typed figures. */
export function sf4Due(state: SchoolState, sectionId: string): string[] {
  const now = new Date().toLocaleDateString('en-CA').slice(0, 7);
  return sf4ManualMonths(state).filter((m) => m <= now && !state.sf4Manual?.[`${sectionId}|${m}`]);
}

export function buildSf4Rows(state: SchoolState, month: string): Sf4Row[] {
  const info = state.sf4Staff ?? {};
  const teacher = (id?: string) => state.teachers.find((t) => t.id === id);

  const person = (id: string | undefined, isAdviser: boolean) => {
    const t = teacher(id);
    const saved = id ? info[id] : undefined;
    const auto = [
      isAdviser ? 'ADVISER' : 'SUBJECT TEACHER',
      t?.gradeLeaderLevel ? `${t.gradeLeaderLevel} Year Leader` : '',
      t?.isShsCoordinator ? 'SHS Coordinator' : '',
      ...(state.adminLoads ?? []).filter((a) => a.teacherId === id).map((a) => a.designation),
    ].filter(Boolean).join(' / ');
    return {
      name: (t?.name ?? '').toUpperCase(),
      position: saved?.position ?? '',
      major: saved?.major || t?.department || '',
      ancillary: saved?.ancillary || auto,
      residence: saved?.residence ?? '',
    };
  };
  const blank = () => ({
    nlpaPrev: zero(), nlpaMonth: zero(), dropPrev: zero(), dropMonth: zero(),
    outPrev: zero(), outMonth: zero(), inPrev: zero(), inMonth: zero(), remarks: '',
  });

  const sectionRows: Sf4Row[] = state.sections.map((sec) => {
    const adviserId = state.advisers.find((a) => a.sectionId === sec.id)?.teacherId;
    const row: Sf4Row = { grade: sec.gradeLevel, sectionId: sec.id, teacherId: adviserId, section: sec.name, ...person(adviserId, true), ...blank() };
    const registered = zero();
    const remarks: string[] = [];
    const data = monthAttendance(state, sec.id, month);
    // The last month the adviser typed before this one. Its totals carry forward.
    const lastMonth = sf4ManualMonths(state).filter((m) => m < month && state.sf4Manual?.[`${sec.id}|${m}`]).pop();
    const since = { nlpaPrev: zero(), dropPrev: zero(), outPrev: zero(), inPrev: zero() };
    data.learners.forEach(({ learner: l, left, joined, nlpa, counted }) => {
      const s = sex(l);
      const who = `${l.lastName}, ${l.firstName.charAt(0)}.`;
      if (counted) registered[s] += 1;
      // Changes recorded in the system after the typed month and before this one.
      const between = (m?: string) => Boolean(lastMonth && m && m > lastMonth && m < month);
      if (left && between(left.month)) since[left.kind === 'dropped' ? 'dropPrev' : 'outPrev'][s] += 1;
      if (between(joined)) since.inPrev[s] += 1;
      if (between(nlpa)) since.nlpaPrev[s] += 1;
      if (left) {
        const dropped = left.kind === 'dropped';
        (left.month < month ? (dropped ? row.dropPrev : row.outPrev) : dropped ? row.dropMonth : row.outMonth)[s] += 1;
        if (left.month === month) remarks.push(`${who} - ${dropped ? 'DO' : 'TO'}${left.reason ? `: ${left.reason}` : ''}`);
      }
      if (joined) {
        (joined < month ? row.inPrev : row.inMonth)[s] += 1;
        if (joined === month) remarks.push(`${who} - TI`);
      }
      if (nlpa) {
        (nlpa < month ? row.nlpaPrev : row.nlpaMonth)[s] += 1;
        if (nlpa === month) remarks.push(`${who} - NLPA`);
      }
    });
    row.registered = registered;
    row.remarks = remarks.join('; ');

    // Manual months wait for the adviser's submission. Once automatic, the daily attendance goes straight in.
    const live = month > SF4_MANUAL_MONTH;
    if (live && !data.submitted && data.days.length) row.warning = 'Live from daily attendance, not yet submitted';
    if ((live || data.submitted) && data.days.length) {
      const total = zero();
      data.days.forEach((d) => data.learners.forEach((l) => { if (data.isPresent(l, d)) total[sex(l.learner)] += 1; }));
      row.daily = [Math.round((total[0] / data.days.length) * 100) / 100, Math.round((total[1] / data.days.length) * 100) / 100];
    } else {
      row.warning = !adviserId ? 'No adviser assigned' : data.submitted ? 'Submitted, but no daily marks' : 'Attendance not submitted';
    }
    // Counts saved in Monthly Enrollment are the registered learners here too.
    const enrolled = state.monthlyEnrollments?.find((m) => m.monthKey === month && m.sectionId === sec.id);
    const byHand = month <= SF4_MANUAL_MONTH && Boolean(enrolled || state.sf4Manual?.[`${sec.id}|${month}`]);
    // No learners left in the class list: typed and carried figures no longer apply, except in the hand-typed month.
    if (!byHand && !state.learners.some((l) => l.sectionId === sec.id)) {
      row.daily = zero();
      row.warning = 'No learners in the class list';
      return row;
    }
    if (enrolled) {
      row.registered = [
        Math.max(0, enrolled.maleEnrolled + enrolled.maleTransferIn - enrolled.maleTransferOut - enrolled.maleDropped),
        Math.max(0, enrolled.femaleEnrolled + enrolled.femaleTransferIn - enrolled.femaleTransferOut - enrolled.femaleDropped),
      ];
      if (month <= SF4_MANUAL_MONTH) {
        const moved = (m: number, f: number, now: Pair): Pair => (m || f ? [m, f] : now);
        row.inMonth = moved(enrolled.maleTransferIn, enrolled.femaleTransferIn, row.inMonth);
        row.outMonth = moved(enrolled.maleTransferOut, enrolled.femaleTransferOut, row.outMonth);
        row.dropMonth = moved(enrolled.maleDropped, enrolled.femaleDropped, row.dropMonth);
      }
    }
    // In manual months, figures typed by the adviser replace the computed ones.
    const typed = month <= SF4_MANUAL_MONTH || state.meta.sf4Mode === 'manual' ? state.sf4Manual?.[`${sec.id}|${month}`] : undefined;
    if (typed) {
      SF4_MANUAL_KEYS.forEach((k) => { row[k] = typed[k]; });
      row.remarks = typed.remarks;
      row.warning = undefined;
      row.manual = true;
    } else if (lastMonth) {
      const last = state.sf4Manual![`${sec.id}|${lastMonth}`];
      ([['nlpaPrev', 'nlpaMonth'], ['dropPrev', 'dropMonth'], ['outPrev', 'outMonth'], ['inPrev', 'inMonth']] as const).forEach(([prev, cur]) => {
        row[prev] = [0, 1].map((i) => last[prev][i] + last[cur][i] + since[prev][i]) as Pair;
      });
    }
    return row;
  });

  const advisers = new Set(onePerSection(state.advisers).map((a) => a.teacherId));
  const others: Sf4Row[] = state.teachers.filter((t) => !advisers.has(t.id)).map((t) => {
    const taught = state.assignments.find((a) => a.teacherId === t.id && a.active);
    const grade = t.gradeLeaderLevel || state.sections.find((s) => s.id === taught?.sectionId)?.gradeLevel || 'Grade 11';
    return { grade, teacherId: t.id, section: '', ...person(t.id, false), ...blank() };
  });

  // All advisory sections first (by grade, then section), then teachers without an advisory class.
  return [...sectionRows, ...others].sort((a, b) =>
    Number(!a.sectionId) - Number(!b.sectionId) || gradeNo(a.grade) - gradeNo(b.grade) || a.section.localeCompare(b.section) || a.name.localeCompare(b.name));
}

/* ---------- writing into the template ---------- */

export const colNo = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
export const colName = (n: number): string => (n > 26 ? colName(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
const COLS = Array.from({ length: 53 }, (_, i) => colName(i + 1)); // A..BA
const esc = (s: string) => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

type Val = string | number | { f: string; v: number | '' } | undefined;
export const cell = (ref: string, style: string, val: Val) => {
  const at = `r="${ref}"${style ? ` s="${style}"` : ''}`;
  if (val === undefined || val === '') return `<c ${at}/>`;
  if (typeof val === 'number') return `<c ${at}><v>${val}</v></c>`;
  if (typeof val === 'string') return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${esc(val)}</t></is></c>`;
  return val.v === '' ? `<c ${at} t="str"><f>${val.f}</f><v></v></c>` : `<c ${at}><f>${val.f}</f><v>${val.v}</v></c>`;
};

export const parseRow = (xml: string) => {
  const styles: Record<string, string> = {};
  const cells: Record<string, string> = {};
  for (const m of xml.matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)) {
    cells[m[1]] = m[0];
    styles[m[1]] = / s="(\d+)"/.exec(m[0])?.[1] ?? '';
  }
  const open = /^<row [^>]*?\/?>/.exec(xml)![0].replace(/\/?>$/, '');
  return { open, styles, cells };
};
export const openRow = (open: string, n: number, height?: number) => {
  let tag = open.replace(/ r="\d+"/, ` r="${n}"`);
  if (height) tag = tag.replace(/ (ht|customHeight)="[^"]*"/g, '') + ` ht="${height}" customHeight="1"`;
  return `${tag}>`;
};

// The movement blocks: previous (M,F,T), month (M,F,T), cumulative (M,F,T).
const BLOCKS: [string, keyof Sf4Row, keyof Sf4Row][] = [
  ['Q', 'nlpaPrev', 'nlpaMonth'], ['Z', 'dropPrev', 'dropMonth'], ['AI', 'outPrev', 'outMonth'], ['AR', 'inPrev', 'inMonth'],
];

function dataRow(row: Sf4Row, n: number, tpl: ReturnType<typeof parseRow>, showGrade: boolean) {
  const v: Record<string, Val> = {
    A: showGrade ? row.grade.toUpperCase() : '', B: row.section, C: row.name, D: row.position, E: row.major, F: row.ancillary, G: row.residence, BA: row.remarks,
  };
  const sum = (a: string, b: string, total: number | '') => ({ f: `${a}${n}+${b}${n}`, v: total });
  if (row.registered) {
    const [m, f] = row.registered;
    v.H = m; v.I = f; v.J = sum('H', 'I', m + f);
  }
  if (row.registered && row.daily) {
    const [m, f] = row.daily;
    const [rm, rf] = row.registered;
    v.K = m; v.L = f; v.M = sum('K', 'L', m + f);
    const pct = (p: string, a: string, b: string, x: number, y: number) => ({ f: `IFERROR(${a}${n}/${b}${n},&quot;&quot;)`, v: y ? x / y : ('' as const) });
    v.N = pct('N', 'K', 'H', m, rm); v.O = pct('O', 'L', 'I', f, rf); v.P = pct('P', 'M', 'J', m + f, rm + rf);
  }
  if (row.sectionId) {
    for (const [start, prevKey, monthKey] of BLOCKS) {
      const s = colNo(start);
      const prev = row[prevKey] as Pair;
      const now = row[monthKey] as Pair;
      const col = (i: number) => colName(s + i);
      if (prev[0] + prev[1]) { v[col(0)] = prev[0]; v[col(1)] = prev[1]; v[col(2)] = sum(col(0), col(1), prev[0] + prev[1]); }
      if (now[0] + now[1]) { v[col(3)] = now[0]; v[col(4)] = now[1]; v[col(5)] = sum(col(3), col(4), now[0] + now[1]); }
      const all: Pair = [prev[0] + now[0], prev[1] + now[1]];
      if (all[0] + all[1]) {
        v[col(6)] = { f: `${col(0)}${n}+${col(3)}${n}`, v: all[0] };
        v[col(7)] = { f: `${col(1)}${n}+${col(4)}${n}`, v: all[1] };
        v[col(8)] = sum(col(6), col(7), all[0] + all[1]);
      }
    }
  }
  const longest = Math.max(row.ancillary.length, row.residence.length, row.major.length, row.remarks.length);
  const height = Math.min(90, Math.max(30.6, Math.ceil(longest / 30) * 14));
  return openRow(tpl.open, n, height) + COLS.map((c) => cell(`${c}${n}`, tpl.styles[c] ?? '', v[c])).join('') + '</row>';
}

export interface Sf4Header {
  month: string; // YYYY-MM
  district: string;
  deathsPrev: number;
  deathsMonth: number;
}

export function fillSf4(template: Uint8Array, state: SchoolState, header: Sf4Header): Uint8Array {
  const files = unzipSync(template);
  const path = 'xl/worksheets/sheet1.xml';
  let xml = strFromU8(files[path]);
  const rows = buildSf4Rows(state, header.month);

  const tplRows = new Map<number, string>();
  for (const m of xml.matchAll(/<row r="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)) tplRows.set(Number(m[1]), m[0]);
  const get = (n: number) => parseRow(tplRows.get(n)!);

  const first = 8;
  const count = Math.max(rows.length, 1);
  // Column A shows each grade once, merged down its block, as in the official form.
  const starts = rows.map((r, i) => i === 0 || rows[i - 1].grade !== r.grade);
  const dataXml = rows.map((r, i) => {
    const tplNo = i === rows.length - 1 ? 19 : starts[i] ? 8 : starts[i + 1] ? 13 : 9;
    return dataRow(r, first + i, get(tplNo), starts[i]);
  });
  if (!dataXml.length) dataXml.push(tplRows.get(8)!);
  const gradeMerges: string[] = [];
  starts.forEach((isStart, i) => {
    if (!isStart) return;
    let end = i;
    while (end + 1 < rows.length && !starts[end + 1]) end += 1;
    if (end > i) gradeMerges.push(`A${first + i}:A${first + end}`);
  });

  // Summary block: one line per grade level, then non-graded and the grand total.
  const grades = [...new Set(['Grade 11', 'Grade 12', ...state.sections.map((s) => s.gradeLevel)])].sort((a, b) => gradeNo(a) - gradeNo(b));
  const last = first + count - 1;
  const titleRow = last + 1;
  const gradeStart = titleRow + 1;
  const nonGraded = gradeStart + grades.length;
  const total = nonGraded + 1;

  const sumCols = COLS.slice(colNo('H') - 1, colNo('AZ'));
  const computed: Record<string, number> = {};
  const rowValue = (r: Sf4Row, c: string): number => {
    const i = colNo(c) - colNo('H');
    if (i < 3) return r.registered ? [r.registered[0], r.registered[1], r.registered[0] + r.registered[1]][i] : 0;
    if (i < 6) return r.daily ? [r.daily[0], r.daily[1], r.daily[0] + r.daily[1]][i - 3] : 0;
    const j = colNo(c) - colNo('Q');
    if (j < 0) return 0;
    const [, p, m] = BLOCKS[Math.floor(j / 9)];
    const prev = r[p] as Pair;
    const now = r[m] as Pair;
    const k = j % 9;
    const set = k < 3 ? prev : k < 6 ? now : [prev[0] + now[0], prev[1] + now[1]];
    return k % 3 === 2 ? set[0] + set[1] : set[k % 3];
  };
  const isPct = (c: string) => ['N', 'O', 'P'].includes(c);
  const pctOf = (c: string, n: number) => {
    const [a, b] = c === 'N' ? ['K', 'H'] : c === 'O' ? ['L', 'I'] : ['M', 'J'];
    return { a, b, f: `IFERROR(${a}${n}/${b}${n},0)` };
  };
  // The template's summary cells beyond P have percent or text formats. Copy each style as a
  // whole number, which keeps its borders and font.
  let styleXml = strFromU8(files['xl/styles.xml']);
  const [, xfList] = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styleXml)!;
  const xfs = xfList.match(/<xf [^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g)!;
  const copies = new Map<string, string>();
  const whole = (style: string) => {
    if (!copies.has(style)) {
      copies.set(style, String(xfs.length));
      const base = xfs[Number(style || 0)].replace(/ applyNumberFormat="[^"]*"/, '').replace(/numFmtId="\d+"/, 'numFmtId="1"');
      xfs.push(base.replace(/^<xf /, '<xf applyNumberFormat="1" '));
    }
    return copies.get(style)!;
  };
  const summaryRow = (tplNo: number, n: number, label: string, value: (c: string) => Val) => {
    const tpl = get(tplNo);
    return openRow(tpl.open, n) + COLS.map((c) => cell(`${c}${n}`, colNo(c) >= colNo('Q') && sumCols.includes(c) ? whole(tpl.styles[c]) : tpl.styles[c] ?? '', c === 'A' ? label : value(c))).join('') + '</row>';
  };
  const summaries = grades.map((g, i) => {
    const n = gradeStart + i;
    const idx = rows.map((r, k) => (r.grade === g && r.sectionId ? k : -1)).filter((k) => k >= 0);
    const range = (c: string) => (idx.length ? `${c}${first + idx[0]}:${c}${first + idx[idx.length - 1]}` : '');
    return summaryRow(i === 0 ? 21 : 22, n, g.toUpperCase(), (c) => {
      if (!sumCols.includes(c)) return undefined;
      if (isPct(c)) {
        const { a, b, f } = pctOf(c, n);
        const den = computed[`${b}${n}`] ?? 0;
        return { f, v: den ? (computed[`${a}${n}`] ?? 0) / den : 0 };
      }
      const value = Math.round(idx.reduce((s, k) => s + rowValue(rows[k], c), 0) * 100) / 100;
      computed[`${c}${n}`] = value;
      return { f: idx.length ? `SUM(${range(c)})` : '0', v: value };
    });
  });
  const zeroRow = summaryRow(23, nonGraded, 'TOTAL FOR  NON-GRADED', (c) => (colNo(c) >= colNo('H') && colNo(c) <= colNo('P') ? 0 : undefined));
  const grand = summaryRow(24, total, 'TOTAL', (c) => {
    if (!sumCols.includes(c)) return undefined;
    if (isPct(c)) {
      const { a, b, f } = pctOf(c, total);
      const den = computed[`${b}${total}`] ?? 0;
      return { f, v: den ? (computed[`${a}${total}`] ?? 0) / den : 0 };
    }
    const value = Math.round(grades.reduce((s, _, i) => s + computed[`${c}${gradeStart + i}`], 0) * 100) / 100;
    computed[`${c}${total}`] = value;
    return { f: `SUM(${c}${gradeStart}:${c}${nonGraded})`, v: value };
  });

  // Signature / mortality rows move down with the table.
  const delta = total - 24;
  const monthName = new Date(`${header.month}-15`).toLocaleDateString('en-US', { month: 'long' }).toUpperCase();
  const fixed: Record<string, Val> = {
    D26: header.deathsPrev, F26: monthName, G26: header.deathsMonth, L26: header.deathsPrev + header.deathsMonth,
    AF26: principalName(state).toUpperCase(),
    D3: Number(state.meta.schoolId) || state.meta.schoolId, H3: state.meta.region, U3: state.meta.division.toUpperCase(), AO3: header.district,
    D4: state.meta.name.toUpperCase(), U4: state.meta.schoolYear,
    AO4: monthName,
  };
  const put = (rowXml: string) => rowXml.replace(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>[\s\S]*?<\/c>)/g, (whole, ref: string, attrs: string) => {
    const old = ref.replace(/\d+/, (d) => String(Number(d) >= 25 + delta ? Number(d) - delta : Number(d)));
    if (!(old in fixed)) return whole;
    // G26 is formatted as a date in the template; use the number style of D26.
    const style = / s="(\d+)"/.exec(old === 'G26' ? tplRows.get(26)!.match(/<c r="D26"[^>]*>/)![0] : attrs)?.[1] ?? '';
    return cell(ref, style, fixed[old]);
  });
  const tail = [...tplRows.keys()].filter((n) => n >= 25).map((n) =>
    put(tplRows.get(n)!.replace(/(<row r="|<c r="[A-Z]+)(\d+)/g, (_, p: string, d: string) => `${p}${Number(d) + delta}`)));
  const head = [...tplRows.keys()].filter((n) => n < first).map((n) => put(tplRows.get(n)!));

  const body = [...head, ...dataXml, summaryRow(20, titleRow, 'SENIORHIGHSCHOOL', () => undefined), ...summaries, zeroRow, grand, ...tail].join('');
  xml = xml.replace(/<sheetData>[\s\S]*<\/sheetData>/, () => `<sheetData>${body}</sheetData>`);

  // Merged cells: keep the header, move the footer, rebuild the summary labels.
  const merges = [...xml.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/g)].flatMap(([, a, r1, b, r2]) => {
    const n = Number(r1);
    if (n < first) return [`${a}${r1}:${b}${r2}`];
    if (n >= 25) return [`${a}${n + delta}:${b}${Number(r2) + delta}`];
    return [];
  });
  merges.push(...gradeMerges, `A${titleRow}:C${titleRow}`, ...grades.map((_, i) => `A${gradeStart + i}:G${gradeStart + i}`), `A${nonGraded}:G${nonGraded}`, `A${total}:G${total}`);
  xml = xml.replace(/<mergeCells[\s\S]*<\/mergeCells>/, `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`)
    .replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:BB${32 + delta}"/>`);

  styleXml = styleXml.replace(/<cellXfs[^>]*>[\s\S]*?<\/cellXfs>/, () => `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>`);
  files['xl/styles.xml'] = strToU8(styleXml);
  files[path] = strToU8(xml);
  // The calculation chain lists the template's old formula cells; Excel rebuilds it.
  delete files['xl/calcChain.xml'];
  for (const p of ['[Content_Types].xml', 'xl/_rels/workbook.xml.rels']) {
    files[p] = strToU8(strFromU8(files[p]).replace(/<(Override|Relationship) [^>]*calcChain[^>]*\/>/g, ''));
  }
  return zipSync(files);
}
