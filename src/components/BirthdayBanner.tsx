import React from 'react';
import { useSchool } from '../context/SchoolContext';

export const BirthdayBanner: React.FC = () => {
  const { state } = useSchool();
  const now = new Date();
  const today = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const names = state.teachers.filter((t) => t.birthDate?.slice(5) === today).map((t) => t.name);
  if (!names.length) return null;
  return (
    <div className="mb-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-[#0f2748]">
      🎂 Happy Birthday, {names.join(', ')}!
    </div>
  );
};
