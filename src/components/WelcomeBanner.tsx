import React, { useEffect, useState } from 'react';
import { BookOpen, CalendarDays, ClipboardList, GraduationCap, Moon, Pencil, Sun } from 'lucide-react';
import { getPhilippineTimeInfo } from '../utils/grading';

interface WelcomeBannerProps {
  name: string;
  eyebrow?: string;
  subtitle?: string;
  schoolYear?: string;
  actions?: React.ReactNode;
  showClock?: boolean;
  decorative?: boolean;
}

export const WelcomeBanner: React.FC<WelcomeBannerProps> = ({
  name,
  subtitle,
  schoolYear = '2026–2027',
  actions,
  showClock = true,
  decorative,
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const ph = getPhilippineTimeInfo(now);

  return (
    <section className="gp-banner no-print relative overflow-hidden px-6 py-6 text-white sm:px-8 sm:py-7">
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-4 hidden w-72 md:block">
        <GraduationCap className="gp-float absolute left-6 top-6 h-14 w-14 text-[#f0c849]" />
        <BookOpen className="gp-float absolute left-32 top-10 h-14 w-14 text-white" />
        <ClipboardList className="gp-float absolute right-6 top-3 h-14 w-14 text-white" />
        <Pencil className="gp-float absolute bottom-6 left-24 h-12 w-12 text-[#f0c849]" />
        <span className="gp-float absolute bottom-3 left-0 rounded-2xl bg-white/15 px-4 py-3 text-2xl font-extrabold">A+</span>
        <span className="gp-float absolute bottom-6 right-4 rounded-2xl bg-white/15 px-5 py-3 text-2xl font-extrabold">π</span>
      </div>
      <div className="relative">
        <div className="flex items-center gap-4">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white text-[#d9a21b]">
          {ph.greeting === 'Good evening' ? <Moon className="h-8 w-8" /> : <Sun className="h-8 w-8" />}
        </span>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-[32px] sm:leading-tight">
          {ph.greeting}, {name}!
        </h1>
        </div>
        {subtitle && <p className="mt-1 text-sm font-bold text-[#f6dc82]">{subtitle}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {showClock && (
            <>
              {(<span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm whitespace-nowrap">
                Academic Year <strong className="font-extrabold text-[#f6dc82]">{schoolYear}</strong>
              </span>)}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-[#0f2748] shadow-sm whitespace-nowrap">
                <CalendarDays className="h-4 w-4" />{ph.dateLabel} · {ph.timeLabel}
              </span>
            </>
          )}
          {actions}
        </div>
      </div>
    </section>
  );
};
