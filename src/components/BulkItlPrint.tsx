import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import { downloadA4Pages } from '../utils/a4';
import { useSchool } from '../context/SchoolContext';
import { principalName } from '../utils/signatories';
import { ItlSheet, computeTeacherItlMinutes } from './modules/TeachingModules';


/** Prints the official ITL form of every selected teacher, one page each. */
export const BulkItlPrint: React.FC<{ teacherIds: string[] }> = ({ teacherIds }) => {
  const { state, activeTerm, setActiveTerm, getSectionName, getSubjectById, notify } = useSchool();
  const [printing, setPrinting] = useState(false);

  const sheets = useRef<HTMLDivElement>(null);
  // Teachers with no class in the chosen term would only give a blank form.
  const loaded = teacherIds.filter((id) => state.schedules.some((s) => s.teacherId === id));

  useEffect(() => {
    if (!printing || !sheets.current) return;
    void downloadA4Pages(Array.from(sheets.current.children) as HTMLElement[], `ITL-${activeTerm}-${state.meta.schoolYear}.pdf`)
      .catch(() => notify('Could not create the PDF. Try fewer teachers at a time.', 'warning'))
      .finally(() => setPrinting(false));
  }, [printing]);

  const page = (teacherId: string) => {
    const teacher = state.teachers.find((t) => t.id === teacherId);
    const classes = state.schedules.filter((s) => s.teacherId === teacherId);
    const mins = computeTeacherItlMinutes(classes);
    const parts = [
      ...state.advisers.filter((a) => a.teacherId === teacherId).map((a) => `Adviser (${getSectionName(a.sectionId)})`),
      ...state.adminLoads.filter((a) => a.teacherId === teacherId).map((a) => a.designation),
    ];
    const ancillary = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? '';
    const typed = (row: string, fallback: string) => state.itlMinutes?.[`${teacherId}|${row}`] ?? fallback;
    const rowMin = mins.slots.map((s, i) => (s.isPink ? '' : typed(s.id, String(mins.perSlot[i] || ''))));
    const ancMin = ancillary ? typed('ancillary', '300') : '';
    const total = [...rowMin, ancMin].reduce((sum, v) => sum + (Number(v) || 0), 0);
    const grades = [...new Set(classes.map((s) => s.gradeLevel?.toUpperCase()).filter(Boolean))].join(' / ')
      || teacher?.gradeLeaderLevel?.toUpperCase() || 'SHS';

    return (
      <div key={teacherId} className="print-surface space-y-3 bg-white p-2 text-black">
        <ItlSheet
          schoolName={state.meta.name} schoolId={state.meta.schoolId} schoolYear={state.meta.schoolYear}
          teacherName={teacher?.name} gradeLevels={grades} mins={mins} classes={classes} minutes={typed}
          ancillary={ancillary} total={total} principal={principalName(state)}
          getSubjectShort={(id) => (id === 'homeroom' ? 'Homeroom' : getSubjectById(id)?.title ?? id)} getSectionName={getSectionName}
        />
      </div>
    );
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <select aria-label="Term to print" value={activeTerm} onChange={(e) => setActiveTerm(e.target.value as typeof activeTerm)} className="rounded-full border border-[#cfdceb] bg-white px-3 py-1 text-[11px] font-bold text-[#0f2748]">
        {state.terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      <button type="button" disabled={!loaded.length || printing} onClick={() => setPrinting(true)} className="inline-flex items-center gap-1 rounded-full bg-[#0b47b8] px-3 py-1 text-[11px] font-extrabold text-white disabled:opacity-40">
        <Printer className="h-3.5 w-3.5" /> {printing ? 'Making PDF…' : `Download ITL PDF (${loaded.length})`}
      </button>
      {printing && createPortal(<div ref={sheets} aria-hidden style={{ position: 'fixed', left: -10000, top: 0, width: 780 }}>{loaded.map(page)}</div>, document.body)}
    </span>
  );
};
