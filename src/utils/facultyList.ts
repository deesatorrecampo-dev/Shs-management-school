// Reads pasted lines such as "Dela Cruz, Juan . 05/12/1990" (or Excel columns).
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DATE = /(\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{4}-\d{1,2}-\d{1,2}|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*\d{1,2}\s*,?\s*\d{4})\s*\.?$/i;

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

const cleanName = (s: string) =>
  s.replace(/[\s;|,–-]+$/, '')
    .replace(/\s+\.$/, '') // "Juan . 05/12/1990"
    .replace(/([a-zñ]{3,})\.$/i, '$1')
    .replace(/[\s;|,–-]+$/, '')
    .trim();

export interface FacultyLine {
  line: number; raw: string; name: string; birthDate: string; department: string; email: string; error: string;
}

export function parseFacultyList(text: string): FacultyLine[] {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((raw, line) => {
    let name = '', birthday = '', department = '', email = '';
    const cells = raw.split(raw.includes('\t') ? '\t' : ';').map((c) => c.trim());
    if (cells.length > 1) {
      let at = cells.findIndex((c, i) => i > 0 && (toIsoDate(c) !== '' || /\d/.test(c)));
      if (at < 0) at = cells[0].includes(',') || cells.length < 2 ? 1 : 2;
      name = cells.slice(0, at).filter(Boolean).join(', ');
      [birthday = '', department = '', email = ''] = cells.slice(at);
    } else {
      const found = raw.match(DATE);
      name = found ? raw.slice(0, found.index) : raw;
      birthday = found?.[1] ?? '';
    }
    name = cleanName(name);
    const birthDate = birthday ? toIsoDate(birthday) : '';
    const error = !name || !/[a-zñ]/i.test(name)
      ? 'No name'
      : (birthday && !birthDate) || /\d/.test(name)
      ? 'Birthday not understood'
      : '';
    return { line, raw, name, birthDate, department, email, error };
  });
}
