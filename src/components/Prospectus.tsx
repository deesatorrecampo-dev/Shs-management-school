import { G12Prospectus } from './G12Prospectus';
import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { downloadProspectus, Grade, GRADES, PROGRAMS, schoolYearsOf } from '../utils/prospectus';
import type { Subject, TermId } from '../types/school';

const field = 'mt-1 w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm font-semibold text-[#0f2748]';
const label = 'block text-xs font-bold text-[#334b6b]';

export type Offering = Pick<Subject, 'gradeLevel' | 'offeredTo' | 'terms' | 'schoolYear' | 'hours' | 'prerequisite'>;

const flip = <T,>(list: T[] = [], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/** Grade level, tracks, terms and school year of a subject. */
export const OfferingFields: React.FC<{ value: Offering; onChange: (v: Offering) => void }> = ({ value, onChange }) => (
  <div className="space-y-3 rounded-xl border border-[#e5ecf5] bg-[#f7faff] p-3 text-left">
    <label className={label}>Grade level
      <select className={field} value={value.gradeLevel ?? ''} onChange={(e) => onChange({ ...value, gradeLevel: (e.target.value || undefined) as Grade | undefined, offeredTo: [] })}>
        <option value="">Choose grade level</option>
        {GRADES.map((g) => <option key={g}>{g}</option>)}
      </select>
    </label>
    {value.gradeLevel && (
      <div className={label}>Offered to
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-2">
          {PROGRAMS[value.gradeLevel].map((p) => (
            <label key={p} className="flex items-center gap-1.5">
              <input type="checkbox" className="h-4 w-4 accent-[#14308f]" checked={!!value.offeredTo?.includes(p)} onChange={() => onChange({ ...value, offeredTo: flip(value.offeredTo, p) })} />{p}
            </label>
          ))}
        </div>
      </div>
    )}
    <div className={label}>Term offered
      <div className="mt-1 flex flex-wrap gap-4">
        {(['T1', 'T2', 'T3'] as TermId[]).map((t) => (
          <label key={t} className="flex items-center gap-1.5">
            <input type="checkbox" className="h-4 w-4 accent-[#14308f]" checked={!!value.terms?.includes(t)} onChange={() => onChange({ ...value, terms: flip(value.terms, t).sort() })} />Term {t.slice(1)}
          </label>
        ))}
      </div>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <label className={label}>Required hours
        <input type="number" min={0} inputMode="numeric" className={field} value={value.hours ?? ''} placeholder="e.g. 80" onChange={(e) => onChange({ ...value, hours: e.target.value ? Math.max(0, Number(e.target.value)) : undefined })} />
      </label>
      <label className={label}>Pre-requisite
        <input className={field} value={value.prerequisite ?? ''} placeholder="e.g. None" onChange={(e) => onChange({ ...value, prerequisite: e.target.value || undefined })} />
      </label>
    </div>
    <label className={label}>School year (blank = every year)
      <input className={field} value={value.schoolYear ?? ''} placeholder="e.g. 2026-2027" onChange={(e) => onChange({ ...value, schoolYear: e.target.value.trim() || undefined })} />
    </label>
  </div>
);

export const ProspectusDownload: React.FC = () => {
  const { state, notify } = useSchool();
  const [year, setYear] = useState(state.meta.schoolYear);
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e5ecf5] px-5 py-4">
      <label className={label}>Prospectus: per term subject offerings
        <select className={field} value={year} onChange={(e) => setYear(e.target.value)}>
          {schoolYearsOf(state).map((y) => <option key={y} value={y}>SY {y}</option>)}
        </select>
      </label>
      <button type="button" className="gp-btn-navy inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold"
        onClick={() => downloadProspectus(state, year).catch(() => notify('The prospectus could not be created. Please try again.', 'warning'))}>
        <Download className="h-4 w-4" /> Download prospectus
      </button>
      <G12Prospectus grade="Grade 11" />
      <G12Prospectus grade="Grade 12" />
    </div>
  );
};
