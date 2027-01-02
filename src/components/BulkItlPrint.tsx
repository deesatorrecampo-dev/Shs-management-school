import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { principalName } from '../utils/signatories';
import { ITL_DAYS, computeTeacherItlMinutes, slotMatchesEntry } from './modules/TeachingModules';

const CSS = '#bulk-itl{display:none}@media print{body.print-bulk>*:not(#bulk-itl){display:none!important}body.print-bulk #bulk-itl{display:block}body.print-bulk #bulk-itl *{visibility:visible!important}.bulk-page{break-after:page}}';
const cell = 'border border-black px-1 py-1 text-center align-middle';

/** Prints the official ITL form of every selected teacher, one page each. */
export const BulkItlPrint: React.FC<{ teacherIds: string[] }> = ({ teacherIds }) => {
  const { state, activeTerm, setActiveTerm, getSectionName, getSubjectById } = useSchool();
  const [printing, setPrinting] = useState(false);

  const print = () => {
    setPrinting(true);
    setTimeout(() => {
      document.body.classList.add('print-bulk');
      window.print();
      document.body.classList.remove('print-bulk');
      setPrinting(false);
    }, 150);
  };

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
    const grades = [...new Set(classes.map((s) => s.gradeLevel?.toUpperCase()).filter(Boolean))].join(' & ');

    return (
      <div key={teacherId} className="bulk-page bg-white p-2 text-[11px] text-black">
        <div className="text-center leading-snug">
          <div className="text-sm font-extrabold uppercase">{state.meta.name}</div>
          <div>Sta. Cruz, Lapasan, Cagayan de Oro City</div>
          <div className="font-bold">School ID No. {state.meta.schoolId || '304118'}</div>
          <div className="mt-2 font-bold">SY {state.meta.schoolYear} · {state.terms.find((t) => t.id === activeTerm)?.label}</div>
          <div className="text-sm font-extrabold uppercase">Individual Teaching Load</div>
        </div>
        <div className="py-1 font-extrabold">Teacher: <span className="text-sm">{teacher?.name}</span></div>
        <table className="w-full border-collapse border-2 border-black">
          <thead>
            <tr><th colSpan={7} className="border border-black bg-[#ff2ea6] px-3 py-1 text-left uppercase">Grade level: {grades}</th><th rowSpan={2} className={`${cell} w-20`}>No. of Minutes</th></tr>
            <tr><th className={`${cell} w-24`}>Time</th><th className={`${cell} w-12`}>Min.</th>{ITL_DAYS.map((d) => <th key={d} className={`${cell} uppercase`}>{d}.</th>)}</tr>
          </thead>
          <tbody>
            {mins.slots.map((slot, i) => (
              <tr key={slot.id}>
                <td className={cell}>{slot.label}</td>
                <td className={cell}>{slot.minLabel}</td>
                {slot.fixedBanner
                  ? <td colSpan={5} className={`${cell} font-extrabold ${slot.isPink ? 'bg-[#ff2ea6]' : ''}`}>{slot.fixedBanner}</td>
                  : ITL_DAYS.map((day) => (
                    <td key={day} className={cell}>
                      {classes.filter((c) => !c.isOverride && slotMatchesEntry(slot, day, c)).map((c) => (
                        <div key={c.id}><b>{c.subjectId === 'homeroom' ? 'Homeroom' : getSubjectById(c.subjectId)?.code}</b><div>{getSectionName(c.sectionId)}</div></div>
                      ))}
                    </td>
                  ))}
                <td className={`${cell} font-bold`}>{rowMin[i]}</td>
              </tr>
            ))}
            <tr><td colSpan={2} className={`${cell} font-extrabold`}>ANCILLARY:</td><td colSpan={5} className={`${cell} font-bold`}>{ancillary}</td><td className={`${cell} font-bold`}>{ancMin}</td></tr>
            <tr className="bg-[#ff2ea6] font-extrabold"><td colSpan={7} className="border border-black px-3 py-1.5 text-right uppercase">Grand total</td><td className={cell}>{total}</td></tr>
          </tbody>
        </table>
        <div className="pt-4 font-bold">Prepared by:</div>
        <div className="mx-auto mt-6 w-72 text-center"><div className="border-b border-black font-bold uppercase">{teacher?.name}</div><i>Signature over printed Name of Teacher</i></div>
        <div className="pt-4 font-bold">Attested by</div>
        <div className="mx-auto mt-6 w-72 text-center"><div className="border-b border-black font-bold uppercase">{principalName(state)}</div><i>Secondary School Principal</i></div>
      </div>
    );
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <select aria-label="Term to print" value={activeTerm} onChange={(e) => setActiveTerm(e.target.value as typeof activeTerm)} className="rounded-full border border-[#cfdceb] bg-white px-3 py-1 text-[11px] font-bold text-[#0f2748]">
        {state.terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      <button type="button" disabled={!teacherIds.length} onClick={print} className="inline-flex items-center gap-1 rounded-full bg-[#0b47b8] px-3 py-1 text-[11px] font-extrabold text-white disabled:opacity-40">
        <Printer className="h-3.5 w-3.5" /> Print ITL ({teacherIds.length})
      </button>
      {printing && createPortal(<div id="bulk-itl"><style>{CSS}</style>{teacherIds.map(page)}</div>, document.body)}
    </span>
  );
};
