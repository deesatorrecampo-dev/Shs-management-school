import { sectionSpecLabel } from './tracks';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { SchoolState } from '../types/school';
import { MonthLearner, monthAttendance } from './monthAttendance';
import { cell, colName, colNo, openRow, parseRow } from './sf4';
import { termsInMonth } from './terms';
import { formSignatories } from './signatories';

/* Fills the official SF2-SHS template (public/templates/sf2_shs.xlsx) without restyling it. */

// The 25 day columns of the template: five weeks, Monday to Friday.
const SLOTS = ['K', 'M', 'N', 'O', 'S', 'V', 'W', 'Z', 'AA', 'AB', 'AE', 'AH', 'AI', 'AL', 'AN', 'AP', 'AR', 'AS', 'AU', 'AV', 'AW', 'AY', 'BB', 'BD', 'BE'];
const COLS = Array.from({ length: 79 }, (_, i) => colName(i + 1)); // A..CA
type Val = Parameters<typeof cell>[2];
type Row = ReturnType<typeof parseRow>;

/** Class dates of the month placed in the template's Monday-to-Friday slots. */
const calendar = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  const out: { slot: number; date: string; day: number }[] = [];
  let week = 0;
  for (let day = 1; day <= new Date(y, m, 0).getDate(); day++) {
    const dow = new Date(y, m - 1, day).getDay();
    if (dow === 0 || dow === 6) continue;
    if (dow === 1 && out.length) week += 1;
    out.push({ slot: week * 5 + dow - 1, date: `${month}-${String(day).padStart(2, '0')}`, day });
  }
  return out;
};

export function fillSf2(template: Uint8Array, state: SchoolState, sectionId: string, month: string): Uint8Array {
  const files = unzipSync(template);
  const path = 'xl/worksheets/sheet1.xml';
  let xml = strFromU8(files[path]);
  let styleXml = strFromU8(files['xl/styles.xml']);
  const data = monthAttendance(state, sectionId, month);
  const section = state.sections.find((s) => s.id === sectionId)!;
  const dates = calendar(month);
  const classDays = dates.filter((d) => data.days.includes(d.date));

  // Tardy is a half-shaded box: copy the cell's style and add a fill that shades the upper half.
  const list = (tag: string, item: string) => new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(styleXml)![1].match(new RegExp(`<${item}(?: [^>]*?)?(?:/>|>[\\s\\S]*?</${item}>)`, 'g'))!;
  const fills = list('fills', 'fill');
  const xfs = list('cellXfs', 'xf');
  const lateFill = fills.push('<fill><gradientFill degree="90"><stop position="0"><color rgb="FF808080"/></stop><stop position="0.499"><color rgb="FF808080"/></stop><stop position="0.5"><color rgb="FFFFFFFF"/></stop><stop position="1"><color rgb="FFFFFFFF"/></stop></gradientFill></fill>') - 1;
  const lateStyles = new Map<string, string>();
  const late = (style: string) => {
    if (!lateStyles.has(style)) {
      const base = xfs[Number(style || 0)].replace(/ applyFill="[^"]*"/, '').replace(/fillId="\d+"/, `fillId="${lateFill}"`);
      lateStyles.set(style, String(xfs.push(base.replace(/^<xf /, '<xf applyFill="1" ')) - 1));
    }
    return lateStyles.get(style)!;
  };

  const tplRows = new Map<number, string>();
  for (const m of xml.matchAll(/<row r="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)) tplRows.set(Number(m[1]), m[0]);

  /** A template row moved to row n. Cells named in `set` get new values; `blank` empties the rest of the body. */
  const build = (tpl: Row, n: number, set: Record<string, Val>, blank: boolean, styles: Record<string, string> = {}) =>
    openRow(tpl.open, n) + COLS.filter((c) => tpl.cells[c] || set[c] !== undefined).map((c) =>
      c in set || (blank && colNo(c) >= colNo('G'))
        ? cell(`${c}${n}`, styles[c] ?? tpl.styles[c] ?? '', set[c])
        : tpl.cells[c].replace(/ r="[A-Z]+\d+"/, ` r="${c}${n}"`)).join('') + '</row>';
  const get = (n: number) => parseRow(tplRows.get(n)!);

  const sorted = (g: 'Male' | 'Female') => data.learners
    .filter((l) => l.learner.gender === g && !(l.left && l.left.month < month))
    .sort((a, b) => a.learner.lastName.localeCompare(b.learner.lastName) || a.learner.firstName.localeCompare(b.learner.firstName));
  const males = sorted('Male');
  const females = sorted('Female');

  const learnerRow = (tpl: Row, n: number, no: number, l?: MonthLearner) => {
    const set: Record<string, Val> = { A: no };
    const styles: Record<string, string> = {};
    if (l) {
      const x = l.learner;
      set.G = `${x.lastName}, ${x.firstName}${x.middleInitial ? ` ${x.middleInitial}.` : ''}`.toUpperCase();
      let absent = 0;
      let present = 0;
      classDays.forEach(({ slot, date }) => {
        if (!data.isEnrolled(l, date)) return;
        const col = SLOTS[slot];
        if (data.isPresent(l, date)) present += 1; else { absent += 1; set[col] = 'x'; }
        if (l.marks.get(date) === 'L') { styles[col] = late(tpl.styles[col]); set[col] = undefined; }
        // Check mark only where attendance was really recorded as present or late.
        if (data.isPresent(l, date) && l.marks.has(date)) set[col] = '✓';
      });
      if (l.counted) { set.BI = absent; set.BL = present; }
      set.BP = [
        l.left ? `${l.left.kind === 'dropped' ? 'NLS' : 'TRANSFERRED OUT'}${l.left.reason ? `: ${l.left.reason}` : ''}` : '',
        l.joined === month ? 'TRANSFERRED IN' : '',
        l.nlpa === month ? 'NLPA' : '',
      ].filter(Boolean).join('; ');
    }
    return build(tpl, n, set, true, styles);
  };

  const presentOn = (group: MonthLearner[], date: string) => group.filter((l) => data.isPresent(l, date)).length;
  const absentOf = (group: MonthLearner[]) => classDays.reduce((s, d) => s + group.filter((l) => data.isEnrolled(l, d.date) && !data.isPresent(l, d.date)).length, 0);
  const totalRow = (tplNo: number, n: number, group: MonthLearner[]) => {
    const set: Record<string, Val> = {};
    classDays.forEach((d) => { set[SLOTS[d.slot]] = presentOn(group, d.date); });
    set.BI = absentOf(group);
    set.BL = classDays.reduce((s, d) => s + presentOn(group, d.date), 0);
    const tpl = get(tplNo);
    return build(tpl, n, { ...Object.fromEntries(COLS.slice(colNo('K') - 1, colNo('BP') - 1).map((c) => [c, set[c]])) }, false);
  };

  // Rows are added when a section has more learners than the template holds.
  const rows: string[] = [];
  const merges: string[] = [];
  const rowMerges = (n: number) => ['A:F', 'G:J', 'K:L', 'O:R', 'S:U', 'W:Y', 'AB:AD', 'AE:AG', 'AI:AK', 'AL:AM', 'AN:AO', 'AP:AQ', 'AS:AT', 'AW:AX', 'AY:BA', 'BB:BC', 'BE:BH', 'BI:BK', 'BL:BO', 'BP:CA']
    .forEach((p) => { const [a, b] = p.split(':'); merges.push(`${a}${n}:${b}${n}`); });
  let n = 18;
  const block = (group: MonthLearner[], min: number, first: number, last: number) => {
    const count = Math.max(min, group.length);
    for (let i = 0; i < count; i++) {
      rows.push(learnerRow(get(i === count - 1 ? last : i === 0 ? first : first + 1), n, i + 1, group[i]));
      rowMerges(n++);
    }
  };
  block(males, 10, 18, 27);
  rows.push(totalRow(28, n, males)); rowMerges(n++);
  block(females, 9, 29, 37);
  rows.push(totalRow(38, n, females)); rowMerges(n++);
  rows.push(totalRow(39, n, [...males, ...females])); rowMerges(n++);
  const delta = n - 40;

  // Header, summary box and signatures.
  const track = [section.track, sectionSpecLabel(section)].filter((x, i, a) => x && a.indexOf(x) === i).join(' - ');
  const monthLabel = new Date(`${month}-15`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const fixed: Record<string, Val> = {
    I5: state.meta.name, Y5: Number(state.meta.schoolId) || state.meta.schoolId, BH5: state.meta.division, BV5: state.meta.region,
    D7: 'Term', I7: termsInMonth(state.terms, month),
    U8: state.meta.schoolYear, I12: section.name, AN8: section.gradeLevel.replace(/\D/g, ''), BC7: track,
    AD12: /tvl|tech/i.test(section.track) ? sectionSpecLabel(section) : '', BN11: monthLabel,
    BI40: `Month : ${monthLabel.split(' ')[0]}`, BO40: `No. of Days of Classes: ${classDays.length}`,
    BJ76: (state.teachers.find((t) => t.id === data.adviserId)?.name ?? '').toUpperCase(),
    BK80: formSignatories(state, 'SF2').headName.toUpperCase(),
  };

  // Summary columns: male (BU), female (BW), total (BX).
  const all = data.learners;
  const by = (g: 'Male' | 'Female' | null, f: (l: MonthLearner) => boolean) => all.filter((l) => (!g || l.learner.gender === g) && f(l));
  const summary = (row: number, value: (g: 'Male' | 'Female' | null) => number | '') => {
    fixed[`BU${row}`] = value('Male'); fixed[`BW${row}`] = value('Female'); fixed[`BX${row}`] = value(null);
  };
  const enrolled = (g: 'Male' | 'Female' | null) => by(g, (l) => !l.joined).length;
  const registered = (g: 'Male' | 'Female' | null) => by(g, (l) => l.counted).length;
  const ada = (g: 'Male' | 'Female' | null) => (classDays.length ? classDays.reduce((s, d) => s + presentOn(by(g, () => true), d.date), 0) / classDays.length : 0);
  const pct = (a: number, b: number) => (b ? `${Number(((a / b) * 100).toFixed(1))}%` : '');
  const fiveStraight = (l: MonthLearner) => {
    let run = 0;
    return classDays.some((d) => (run = data.isEnrolled(l, d.date) && !data.isPresent(l, d.date) ? run + 1 : 0) >= 5);
  };
  summary(42, enrolled);
  summary(51, registered);
  fixed.BU53 = pct(registered('Male'), enrolled('Male')); fixed.BW53 = pct(registered('Female'), enrolled('Female')); fixed.BX53 = pct(registered(null), enrolled(null));
  summary(55, (g) => (classDays.length ? Math.round(ada(g) * 100) / 100 : ''));
  fixed.BU57 = pct(ada('Male'), registered('Male')); fixed.BW57 = pct(ada('Female'), registered('Female')); fixed.BX57 = pct(ada(null), registered(null));
  summary(58, (g) => by(g, (l) => l.counted && fiveStraight(l)).length);
  summary(61, (g) => by(g, (l) => (l.left?.kind === 'dropped' && l.left.month === month) || l.nlpa === month).length);
  summary(64, (g) => by(g, (l) => l.left?.kind === 'transferred' && l.left.month === month).length);
  summary(67, (g) => by(g, (l) => l.joined === month).length);

  const fixedRows = new Map<number, Record<string, Val>>();
  for (const [ref, val] of Object.entries(fixed)) {
    const [, c, r] = /([A-Z]+)(\d+)/.exec(ref)!;
    fixedRows.set(Number(r), { ...fixedRows.get(Number(r)), [c]: val });
  }
  // Day-of-month numbers above the M T W TH F row.
  const dayNumbers: Record<string, Val> = Object.fromEntries(SLOTS.map((c) => [c, undefined]));
  dates.forEach((d) => { dayNumbers[SLOTS[d.slot]] = d.day; });
  fixedRows.set(16, dayNumbers);

  const head: string[] = [];
  const tail: string[] = [];
  for (const [r] of tplRows) {
    if (r >= 18 && r < 40) continue;
    (r < 18 ? head : tail).push(build(get(r), r < 18 ? r : r + delta, fixedRows.get(r) ?? {}, false));
  }
  xml = xml.replace(/<sheetData>[\s\S]*<\/sheetData>/, () => `<sheetData>${[...head, ...rows, ...tail].join('')}</sheetData>`);

  for (const [, a, r1, b, r2] of xml.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/g)) {
    if (Number(r1) < 18) merges.push(`${a}${r1}:${b}${r2}`);
    else if (Number(r1) >= 40) merges.push(`${a}${Number(r1) + delta}:${b}${Number(r2) + delta}`);
  }
  xml = xml.replace(/<mergeCells[\s\S]*<\/mergeCells>/, `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`)
    .replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:CA${81 + delta}"/>`)
    .replace('topLeftCell="BR1" ', '');

  const put = (tag: string, items: string[]) => { styleXml = styleXml.replace(new RegExp(`<${tag}[^>]*>[\\s\\S]*?</${tag}>`), () => `<${tag} count="${items.length}">${items.join('')}</${tag}>`); };
  put('fills', fills);
  put('cellXfs', xfs);
  files['xl/styles.xml'] = strToU8(styleXml);
  files[path] = strToU8(xml);
  return zipSync(files);
}
