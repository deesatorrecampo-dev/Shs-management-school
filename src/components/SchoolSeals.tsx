import React, { useState } from 'react';
import { SchoolCrest } from './SchoolCrest';

interface SchoolSealsProps {
  order?: 'header' | 'welcome';
  size?: 'sm' | 'md' | 'lg';
  onDark?: boolean;
  className?: string;
}

const SEAL_PATHS = {
  deped: '/assets/logos/deped.png',
  division: '/assets/logos/division.png',
  school: '/assets/logos/school.png',
};

export const SchoolSeals: React.FC<SchoolSealsProps> = ({
  order = 'header',
  size = 'md',
  onDark = false,
  className = '',
}) => {
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const sequence: Array<keyof typeof SEAL_PATHS> =
    order === 'welcome' ? ['deped', 'school', 'division'] : ['deped', 'division', 'school'];

  const dim =
    size === 'lg'
      ? 'h-20 w-20 sm:h-24 sm:w-24'
      : size === 'sm'
      ? 'h-8 w-8'
      : 'h-9 w-9 sm:h-10 sm:w-10';

  const depedDim =
    size === 'lg'
      ? 'h-16 w-auto sm:h-20 object-contain'
      : size === 'sm'
      ? 'h-8 w-8 rounded-full object-contain'
      : 'h-9 w-9 sm:h-10 sm:w-10 rounded-full object-contain';

  const labels: Record<keyof typeof SEAL_PATHS, string> = {
    deped: 'Department of Education Seal',
    division: 'Schools Division Seal',
    school: 'Lapasan National High School Seal',
  };

  return (
    <div className={`inline-flex items-center ${order === 'welcome' ? 'gap-5 sm:gap-7' : 'gap-2'} ${className}`}>
      {sequence.map((key, idx) => (
        <React.Fragment key={key}>
          {idx === 1 && order === 'welcome' && (
            <span
              className={`h-12 w-px ${onDark ? 'bg-[#e8b93a]/55' : 'bg-[#d5deee]'}`}
              aria-hidden="true"
            />
          )}
          {key === 'deped' && order === 'welcome' && onDark ? (
            failed[key] ? (
              <SchoolCrest className={dim} />
            ) : (
              <img
                src={SEAL_PATHS[key]}
                alt={labels[key]}
                onError={() => setFailed((prev) => ({ ...prev, [key]: true }))}
                style={{
                  filter:
                    'drop-shadow(1.5px 0 0 #fff) drop-shadow(-1.5px 0 0 #fff) drop-shadow(0 1.5px 0 #fff) drop-shadow(0 -1.5px 0 #fff) drop-shadow(0 6px 14px rgba(0,0,0,0.45))',
                }}
                className={depedDim}
              />
            )
          ) : key === 'deped' ? (
            <span
              className={`inline-flex items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-1 ${
                onDark ? 'ring-white/30' : 'ring-[#d5deee]'
              }`}
            >
              {failed[key] ? (
                <SchoolCrest className={dim} />
              ) : (
                <img
                  src={SEAL_PATHS[key]}
                  alt={labels[key]}
                  onError={() => setFailed((prev) => ({ ...prev, [key]: true }))}
                  className={depedDim}
                />
              )}
            </span>
          ) : failed[key] ? (
            <SchoolCrest className={dim} />
          ) : (
            <img
              src={SEAL_PATHS[key]}
              alt={labels[key]}
              onError={() => setFailed((prev) => ({ ...prev, [key]: true }))}
              className={`${dim} rounded-full object-contain ${
                onDark ? 'drop-shadow-[0_6px_18px_rgba(0,0,0,0.5)]' : ''
              }`}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );
};
