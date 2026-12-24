import React from 'react';

interface SchoolCrestProps {
  className?: string;
}

export const SchoolCrest: React.FC<SchoolCrestProps> = ({ className = 'h-9 w-9' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M32 4L54 12V31C54 45.2 44.3 55.6 32 60C19.7 55.6 10 45.2 10 31V12L32 4Z"
      fill="#10284a"
      stroke="#f4b72f"
      strokeWidth="2.5"
    />
    <path
      d="M32 10L48 16V30.5C48 41.2 40.9 49.4 32 53C23.1 49.4 16 41.2 16 30.5V16L32 10Z"
      fill="#193761"
    />
    {/* Open book emblem */}
    <path
      d="M21 28.5C24.5 27 28.5 27.6 32 30C35.5 27.6 39.5 27 43 28.5V41C39.5 39.6 35.5 40.1 32 42.5C28.5 40.1 24.5 39.6 21 41V28.5Z"
      fill="#ffffff"
    />
    <path d="M32 30V42.5" stroke="#10284a" strokeWidth="1.5" />
    {/* Rising gold chevron / star accent */}
    <path
      d="M32 17L34.1 21.4L39 22L35.4 25.3L36.3 30L32 27.6L27.7 30L28.6 25.3L25 22L29.9 21.4L32 17Z"
      fill="#f4b72f"
      transform="translate(0 -1.5) scale(0.88)"
      style={{ transformOrigin: '32px 22px' }}
    />
  </svg>
);
