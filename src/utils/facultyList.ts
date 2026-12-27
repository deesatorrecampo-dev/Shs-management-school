// Reads the pasted faculty names and birthdays.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function toIsoDate(v: string): string {
  const s = v.trim().replace(/\.$/, '');
  let y = 0, m = 0, d = 0, x: RegExpMatchArray | null;
  if ((x = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [m, d, y] = [+x[1], +x[2], +x[3]];
  else if ((x = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [y, m, d] = [+x[1], +x[2], +x[3]];
  else if ((x = s.match(/^([a-z]{3})[a-z]*\.?\s*(\d{1,2})\s*,?\s*(\d{4})$/i)))
    [m, d, y] = [MONTHS.indexOf(x[1].toLowerCase()) + 1, +x[2], +x[3]];
  const t = new Date(Date.UTC(y, m - 1, d));
  if (y < 1900 || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return '';
  return t.toISOString().slice(0, 10);
}

export interface FacultyLine {
  line: number; raw: string; birthday: string; name: string; birthDate: string; department: string; email: string; error: string;
}

const lines = (text: string) => text.replace(/\s+$/, '').split('\n').map((l) => l.trim());

// Line N of the names box goes with line N of the birthdays box.
export function parseFacultyList(names: string, birthdays: string): FacultyLine[] {
  const n = lines(names), b = lines(birthdays);
  return Array.from({ length: Math.max(n.length, b.length) }, (_, line) => {
    const raw = n[line] ?? '', birthday = b[line] ?? '';
    const name = raw.split('\t').map((c) => c.trim()).filter(Boolean).join(', ').replace(/[\s;,.]+$/, (end) =>
      /(^|\s)([a-zñ]|jr|sr)\.$/i.test(raw) ? end.trim() : '');
    const birthDate = birthday ? toIsoDate(birthday) : '';
    const error = !name || !/[a-zñ]/i.test(name)
      ? 'No name'
      : /\d/.test(name)
      ? 'Put the birthday in the other box'
      : birthday && !birthDate
      ? 'Birthday not understood'
      : '';
    return { line, raw, birthday, name, birthDate, department: '', email: '', error };
  }).filter((r) => r.raw || r.birthday);
}
