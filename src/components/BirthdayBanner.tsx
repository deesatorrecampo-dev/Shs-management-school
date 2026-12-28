import React from 'react';
import { Cake, PartyPopper } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';

// Faculty dashboards only. Shows month and day, never the year or age.
export const BirthdayBanner: React.FC = () => {
  const { state } = useSchool();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const month = today.slice(5, 7);
  const day = today.slice(8);
  const celebrants = state.teachers
    .filter((t) => t.birthDate?.slice(5, 7) === month && t.birthDate.slice(8) >= day)
    .sort((a, b) => a.birthDate!.slice(8).localeCompare(b.birthDate!.slice(8)));
  if (!celebrants.length) return null;
  const monthName = new Date(`${today}T00:00:00`).toLocaleDateString('en-US', { month: 'long' });

  return (
    <section aria-label="Teacher birthday celebrants" className="gp-party relative overflow-hidden rounded-3xl p-5 text-white">
      <PartyPopper aria-hidden className="gp-float absolute right-5 top-4 h-10 w-10 text-[#f6dc82]" />
      <h2 className="flex items-center gap-2 pr-14 text-lg font-extrabold text-white">
        <Cake className="h-5 w-5 text-[#f6dc82]" /> {monthName} birthday celebrants
      </h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {celebrants.map((t) => {
          const isToday = t.birthDate!.slice(8) === day;
          return (
            <li key={t.id} className={`flex items-center gap-3 rounded-2xl p-3 ${isToday ? 'bg-[#f6dc82] text-[#0f2748]' : 'bg-white/10'}`}>
              {t.avatarDataUrl ? (
                <img src={t.avatarDataUrl} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-white" />
              ) : (
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-lg font-extrabold text-[#14308f]">{t.name.charAt(0)}</span>
              )}
              <span className="min-w-0 text-sm">
                <strong className="block truncate">{t.name}</strong>
                {isToday ? 'Happy birthday today!' : `${monthName} ${Number(t.birthDate!.slice(8))}`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
