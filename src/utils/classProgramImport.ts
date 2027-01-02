/** Reads the school's Excel "General Class Program" (one 7-column block per section: Time, Min., Mon–Fri). */

export const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export interface ProgramSlot {
  section: string; // as written in the Excel title, e.g. WASHINGTON
  subject: string; // Excel label, or HOMEROOM
  teachers: string[]; // one label per (co-)teacher
  days: string[];
  start: string; // "07:30 AM"
  end: string;
  async: boolean;
}

const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
const TIME = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/;
// School hours: 7–11 are morning, 12 and 1–6 are afternoon.
const label = (h: number, m: string) => `${String(h).padStart(2, '0')}:${m} ${h >= 7 && h < 12 ? 'AM' : 'PM'}`;

export function parseClassProgram(rows: unknown[][]): ProgramSlot[] {
  const cell = (r: number, c: number) => clean(rows[r]?.[c]);
  const slots = new Map<string, ProgramSlot>();
  const add = (s: Omit<ProgramSlot, 'days'>, day: string) => {
    const key = [s.section, s.subject, s.teachers.join('/'), s.start, s.end, s.async].join('|').toUpperCase();
    const found = slots.get(key);
    if (!found) slots.set(key, { ...s, days: [day] });
    else if (!found.days.includes(day)) found.days.push(day);
  };

  rows.forEach((row, h) => {
    (row ?? []).forEach((_, c) => {
      if (!/^time$/i.test(cell(h, c)) || !/^mon/i.test(cell(h, c + 2))) return;
      const title = cell(h - 2, c) || cell(h - 3, c);
      const section = clean(title.split(/[-–:]/).pop());
      if (!section) return;
      const adviser = clean(cell(h - 1, c).replace(/^adviser\s*:?/i, ''));
      for (let r = h + 1; r < rows.length; r += 1) {
        if (/^(note|prepared|time$)/i.test(cell(r, c))) break;
        const t = cell(r, c).match(TIME);
        if (!t) continue;
        const start = label(Number(t[1]), t[2]);
        const end = label(Number(t[3]), t[4]);
        const teacherRow = !cell(r + 1, c);
        WEEK.forEach((day, i) => {
          const text = cell(r, c + 2 + i);
          if (!text || /break|lunch/i.test(text) || /break|lunch/i.test(cell(r, c + 2))) return;
          if (/^(flag|aral|hrgp|hgp)/i.test(text)) {
            add({ section, subject: 'HOMEROOM', teachers: adviser ? [adviser] : [], start, end, async: false }, day);
            return;
          }
          const async = /async/i.test(text);
          const subject = clean(text.replace(/[.\s]*async\w*/i, ''));
          const who = teacherRow ? cell(r + 1, c + 2 + i) : '';
          add({ section, subject, teachers: who ? who.split('/').map(clean).filter(Boolean) : [], start, end, async }, day);
        });
      }
    });
  });
  return [...slots.values()];
}

const key = (v: string) => v.toUpperCase().replace(/[^A-Z0-9Ñ]/g, '');

// Short names used in the class program → the subject's title.
const ALIASES: Record<string, string[]> = {
  MIL: ['Media and Information Literacy'],
  UCSP: ['Understanding Culture, Society and Politics'],
  PR2: ['Practical Research 2'],
  FIL: ['Filipino sa Piling Larang'],
  FILIPINO: ['Filipino sa Piling Larang'],
  PRINOFMRKTG: ['Principles of Marketing'],
  BUSFINANCE: ['Business Finance'],
  AUTOMOTIVE: ['Automotive Servicing 12', 'AUTO 12'],
  HKFPEIMSMAW: ['TVL Specialization (HK/FP/EIM/SMAW)', 'HK/FP/EIM/SMAW'],
};

export function matchSubject(text: string, subjects: { id: string; code: string; title: string }[]): string {
  if (text === 'HOMEROOM') return 'homeroom';
  const wanted = [text, ...(ALIASES[key(text)] ?? [])].map(key);
  return subjects.find((s) => wanted.includes(key(s.code)) || wanted.some((w) => key(s.title) === w || key(s.title).startsWith(w.length > 8 ? w : '\0')))?.id ?? '';
}

/** What a subject missing from the system is added as. */
export function newSubject(text: string): { code: string; title: string; category: 'Core' | 'Applied' | 'Specialized' } {
  const k = key(text);
  return {
    code: '',
    title: ALIASES[k]?.[0] ?? text,
    category: k === 'MIL' || k === 'UCSP' ? 'Core' : k === 'PR2' || k === 'FIL' || k === 'FILIPINO' ? 'Applied' : 'Specialized',
  };
}

/** Matches a surname (or a unique start of it, e.g. GAY) or a full name. Returns '' when unsure. */
export function matchTeacher(text: string, teachers: { id: string; name: string }[]): string {
  const words = text.toUpperCase().replace(/[^A-ZÑ ]/g, ' ').split(' ').filter((w) => w.length > 2);
  if (!words.length) return '';
  const surname = (name: string) => {
    if (name.includes(',')) return key(name.split(',')[0]);
    const parts = name.trim().split(/\s+/);
    return key(parts[parts.length - 1]);
  };
  const last = words[words.length - 1];
  const exact = teachers.filter((t) => surname(t.name) === last);
  if (exact.length === 1) return exact[0].id;
  const starts = words.length === 1 ? teachers.filter((t) => surname(t.name).startsWith(last)) : [];
  return starts.length === 1 ? starts[0].id : '';
}
