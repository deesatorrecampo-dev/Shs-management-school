// Week number counted from the Monday of the week the school year starts; stops at the last school week.
export const schoolWeek = (start = '2026-06-08', end = '2027-04-08', today = new Date()) => {
  const monday = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const count = (d: Date) => Math.round((monday(d).getTime() - monday(new Date(`${start}T00:00`)).getTime()) / 604800000) + 1;
  const total = Math.max(1, count(new Date(`${end}T00:00`)));
  return { week: Math.min(total, Math.max(1, count(today))), total };
};

// Mon–Fri dates of a school week, with the holidays and DepEd calendar breaks that fall on them.
export const weekInfo = (
  week: number,
  start = '2026-06-08',
  holidays: { name: string; date: string; endDate?: string; noClass?: boolean }[] = [],
  calendar: { title: string; startDate: string; endDate: string; kind: string }[] = []
) => {
  const first = new Date(`${start}T00:00`);
  first.setDate(first.getDate() - ((first.getDay() + 6) % 7) + (week - 1) * 7);
  const days = [0, 1, 2, 3, 4].map((i) => {
    const d = new Date(first);
    d.setDate(d.getDate() + i);
    return d.toLocaleDateString('en-CA');
  });
  const hits = (from: string, to = from) => days.filter((d) => d >= from && d <= to);
  const off = new Set<string>();
  const remarks: string[] = [];
  for (const h of holidays) {
    const found = hits(h.date, h.endDate);
    if (!found.length) continue;
    if (h.noClass !== false) found.forEach((d) => off.add(d));
    remarks.push(`${h.noClass !== false ? 'Holiday' : 'Event'}: ${h.name}`);
  }
  for (const c of calendar) {
    const found = hits(c.startDate, c.endDate);
    if (!found.length || c.kind === 'instructional') continue;
    if (c.kind === 'break') found.forEach((d) => off.add(d));
    remarks.push(`${c.kind === 'break' ? 'Break' : 'End of term'}: ${c.title}`);
  }
  const short = (iso: string) => new Date(`${iso}T00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
  return {
    range: `${short(days[0])} – ${short(days[4])}`,
    remarks: remarks.join('; '),
    noClasses: off.size === 5,
  };
};
