import React, { useEffect, useState } from 'react';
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
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-4 hidden w-64 sm:block">
        {['📓', '✏️', '🎓'].map((e, n) => (
          <span key={e} className="gp-float absolute text-5xl" style={{ right: n * 80, top: `${18 + (n % 2) * 36}%`, animationDelay: `${n * -1.6}s` }}>{e}</span>
        ))}
      </div>
      <div className="relative">
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-[32px] sm:leading-tight">
          {ph.greeting}, {name}!
        </h1>
        {subtitle && <p className="mt-1 text-sm font-bold text-[#f6dc82]">{subtitle}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {showClock && (
            <>
              {decorative !== false && (<span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm whitespace-nowrap">
                Academic Year <strong className="font-extrabold text-[#f6dc82]">{schoolYear}</strong>
              </span>)}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-[#0f2748] shadow-sm whitespace-nowrap">
                {ph.dateLabel}, {ph.timeLabel}
              </span>
            </>
          )}
          {actions}
        </div>
      </div>
    </section>
  );
};
