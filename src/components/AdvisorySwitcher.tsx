import React from 'react';
import { useAdvisory } from '../utils/useAdvisory';

/** Shown only when the adviser handles more than one section. */
export const AdvisorySwitcher: React.FC<{ teacherId: string }> = ({ teacherId }) => {
  const { sections, section, select } = useAdvisory(teacherId);
  if (sections.length < 2) return null;
  return (
    <label className="no-print mb-4 flex flex-wrap items-center gap-2 text-sm font-extrabold text-[#0f2748]">
      Advisory section
      <select
        value={section?.id}
        onChange={(e) => select(e.target.value)}
        className="rounded-xl border border-[#cfdceb] bg-white px-3.5 py-2 text-sm font-bold text-[#0f2748] focus:border-[#14308f] focus:outline-none"
      >
        {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
  );
};
