import React from 'react';
import { useSchool } from '../context/SchoolContext';
import type { Section } from '../types/school';
import { sectionSpecs, specChoices } from '../utils/tracks';

/** Specialization dropdown for one learner of a section. */
export const SpecSelect: React.FC<{ section?: Section; value: string; onChange: (v: string) => void; className?: string; label?: string }> =
  ({ section, value, onChange, className, label = 'Specialization' }) => {
    const { state } = useSchool();
    const choices = specChoices(state.trackConfigs, section);
    const shown = value || (sectionSpecs(section).length === 1 ? choices[0] : '');
    return (
      <select aria-label={label} value={shown} onChange={(e) => onChange(e.target.value)}
        className={className ?? 'w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]'}>
        <option value="">Select specialization...</option>
        {Array.from(new Set([...choices, value].filter(Boolean))).map((s) => <option key={s}>{s}</option>)}
      </select>
    );
  };

/** Checkboxes for the specializations a section offers. */
export const SpecPicker: React.FC<{ options: string[]; value: string[]; onChange: (v: string[]) => void }> = ({ options, value, onChange }) => (
  <fieldset>
    <legend className="mb-1 text-xs font-bold text-[#334b6b]">Specializations (check all in this section)</legend>
    <div className="grid max-h-44 gap-1 overflow-y-auto rounded-xl border border-[#cfdceb] bg-white p-3 sm:grid-cols-2">
      {Array.from(new Set([...options, ...value])).map((s) => (
        <label key={s} className="flex items-start gap-2 text-xs font-semibold text-[#0f2748]">
          <input type="checkbox" className="mt-0.5 accent-[#14308f]" checked={value.includes(s)}
            onChange={(e) => onChange(e.target.checked ? [...value, s] : value.filter((x) => x !== s))} />
          {s}
        </label>
      ))}
    </div>
  </fieldset>
);
