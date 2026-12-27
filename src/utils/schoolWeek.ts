// Week number counted from the Monday of the week the school year starts; stops at the last school week.
export const schoolWeek = (start = '2026-06-08', end = '2027-04-08', today = new Date()) => {
  const monday = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const count = (d: Date) => Math.round((monday(d).getTime() - monday(new Date(`${start}T00:00`)).getTime()) / 604800000) + 1;
  const total = Math.max(1, count(new Date(`${end}T00:00`)));
  return { week: Math.min(total, Math.max(1, count(today))), total };
};
