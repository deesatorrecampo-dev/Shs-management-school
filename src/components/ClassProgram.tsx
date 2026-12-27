// Class Program laid out like the school's Excel "General Class Program".
import React, { useRef, useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { ScheduleEntry, Section } from '../types/school';
import { printA4 } from '../utils/a4';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

const daysOf = (s: ScheduleEntry) => {
  if (s.days?.length) return s.days;
  const raw = s.day.replace('-', '–');
  if (raw === 'Mon–Fri') return DAYS;
  if (raw === 'Mon–Thu') return DAYS.slice(0, 4);
  if (raw === 'Tue–Fri') return DAYS.slice(1);
  return DAYS.filter((d) => raw.includes(d));
};

const minutes = (t: string) => {
  const m = t.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return 0;
  let h = Number(m[1]) % 12;
  if ((m[3] ?? '').toUpperCase() === 'PM' || (!m[3] && Number(m[1]) >= 12)) h += 12;
  return h * 60 + Number(m[2]);
};
const clock = (n: number) => `${Math.floor(n / 60) % 12 || 12}:${String(n % 60).padStart(2, '0')}`;

const BREAKS = [
  { from: 435, to: 450, label: 'FLAG RAISING CEREMONY', pink: false },
  { from: 570, to: 600, label: 'HEALTH BREAK', pink: true },
  { from: 720, to: 780, label: 'LUNCH BREAK', pink: true },
];

const SIGNERS = [
  ['Prepared by', 'MAURITA M. DONASCO', 'Secondary School Principal'],
  ['Reviewed by', 'CYNTHIA V. YAÑEZ', 'East I District, PSDS'],
  ['Verified by', 'ROSALIO R. VITORILLO', 'SGOD Chief'],
  ['Verified by', 'JEAN S. MACASERO', 'CTD Chief'],
  ['Recommending Approval', 'AUDIE S. BORRES', 'Asst. Schools Division Superintendent'],
];

const cell = 'border border-black px-1 py-0.5 text-center align-middle';

export const ClassProgram: React.FC<{ section: Section }> = ({ section }) => {
  const { state, getSubjectById, getTeacherName, updateSchoolMeta } = useSchool();
  const [wholeLevel, setWholeLevel] = useState(false);
  const [editing, setEditing] = useState(false);
  const [signers, setSigners] = useState<string[][]>([]);
  const sheet = useRef<HTMLDivElement>(null);
  const sections = wholeLevel ? state.sections.filter((s) => s.gradeLevel === section.gradeLevel) : [section];
  const signatories = state.meta.classProgramSignatories ?? SIGNERS;

  const subjectName = (id: string) => {
    if (id === 'homeroom') return 'HGP';
    const s = getSubjectById(id);
    return (s && s.title.length <= 24 ? s.title : s?.code ?? 'SUBJECT').toUpperCase();
  };
  const surname = (id: string) => {
    const name = getTeacherName(id);
    const last = name.includes(',') ? name.split(',')[0] : name.replace(/\./g, '. ').trim().split(/\s+/).pop()!;
    return last.toUpperCase();
  };

  const block = (sec: Section) => {
    const entries = state.schedules.filter((s) => s.sectionId === sec.id);
    const bands = new Map<string, { from: number; to: number; label?: string; pink?: boolean }>();
    entries.forEach((e) => {
      const from = minutes(e.startTime);
      const to = minutes(e.endTime);
      bands.set(`${from}-${to}`, { from, to });
    });
    BREAKS.filter((b) => !entries.some((e) => minutes(e.startTime) < b.to && minutes(e.endTime) > b.from)).forEach((b) =>
      bands.set(`${b.from}-${b.to}`, b)
    );
    const adviser = state.advisers.find((a) => a.sectionId === sec.id);
    return (
      <table key={sec.id} className="w-full min-w-[560px] border-collapse self-start text-[11px] font-bold text-black print:min-w-0 print:text-[8px]">
        <thead>
          <tr>
            <th colSpan={7} className={`${cell} text-sm uppercase`}>
              {sec.track}: {sec.specialization ? `${sec.specialization} - ` : ''}{sec.name}
            </th>
          </tr>
          <tr>
            <th colSpan={7} className={`${cell} bg-[#ff33cc] text-sm uppercase`}>
              Adviser: {adviser ? getTeacherName(adviser.teacherId) : ''}
            </th>
          </tr>
          <tr>
            <th className={`${cell} w-[16%]`}>Time</th>
            <th className={`${cell} w-[7%]`}>Min.</th>
            {DAYS.map((d) => <th key={d} className={`${cell} w-[15.4%]`}>{d.toUpperCase()}.</th>)}
          </tr>
        </thead>
        <tbody>
          {[...bands.values()].sort((a, b) => a.from - b.from).map((band) => (
            <tr key={`${band.from}-${band.to}`}>
              <td className={`${cell} whitespace-nowrap`}>{clock(band.from)} - {clock(band.to)}</td>
              <td className={cell}>{band.label ? `.(${band.to - band.from})` : band.to - band.from}</td>
              {band.label ? (
                <td colSpan={5} className={`${cell} ${band.pink ? 'bg-[#ff33cc]' : ''}`}>{band.label}</td>
              ) : (
                DAYS.map((day) => (
                  <td key={day} className={`${cell} h-9`}>
                    {entries
                      .filter((e) => minutes(e.startTime) === band.from && minutes(e.endTime) === band.to && daysOf(e).includes(day))
                      .map((e) => (
                        <div key={e.id}>
                          <div>{subjectName(e.subjectId)}</div>
                          <div className="font-normal">{surname(e.teacherId)}</div>
                        </div>
                      ))}
                  </td>
                ))
              )}
            </tr>
          ))}
          <tr>
            <td colSpan={7} className={`${cell} text-[10px]`}>
              NOTE: ALL SUBJECTS FALL ON FRIDAYS SHALL EMPLOY STRATEGIES FOR CATCH-UP FRIDAYS (TOPICS RELATED TO VALUES,
              PEACE, AND HEALTH SHALL BE INCORPORATED/ INTEGRATED)
            </td>
          </tr>
        </tbody>
      </table>
    );
  };

  const btn = 'gp-btn-line rounded-full px-4 py-2 text-xs font-bold';
  return (
    <div className="space-y-4">
      <div className="no-print gp-card flex flex-wrap items-center gap-2 px-5 py-4">
        <h1 className="mr-auto font-display text-lg font-extrabold text-[#0f2748]">Class Program</h1>
        <button type="button" onClick={() => setWholeLevel(!wholeLevel)} className={btn}>
          {wholeLevel ? 'Show my section only' : `Show all ${section.gradeLevel} sections`}
        </button>
        <button type="button" onClick={() => { setSigners(signatories.map((s) => [...s])); setEditing(!editing); }} className={btn}>
          Edit signatories
        </button>
        <button
          type="button"
          onClick={() => sheet.current && printA4(sheet.current, wholeLevel ? '13in 8.5in' : 'A4 landscape')}
          className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold"
        >
          Print
        </button>
      </div>

      {editing && (
        <div className="no-print gp-card space-y-2 p-4">
          {signers.map((row, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-3">
              {['Label', 'Name', 'Position'].map((label, j) => (
                <input
                  key={label}
                  aria-label={`${label} ${i + 1}`}
                  value={row[j]}
                  onChange={(e) => setSigners(signers.map((r, x) => (x === i ? r.map((v, y) => (y === j ? e.target.value : v)) : r)))}
                  className="rounded-lg border border-[#cfdceb] px-3 py-1.5 text-sm"
                />
              ))}
            </div>
          ))}
          <button type="button" onClick={() => { updateSchoolMeta({ classProgramSignatories: signers }); setEditing(false); }} className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold">
            Save signatories
          </button>
        </div>
      )}

      <div className="gp-card overflow-x-auto bg-white p-4">
        <div ref={sheet} className="bg-white text-black" style={{ fontFamily: 'Arial, Calibri, sans-serif' }}>
          <header className="flex items-center justify-center gap-6 text-center">
            <img src="/assets/logos/deped.png" alt="DepEd" className="h-14 w-14 object-contain" />
            <div className="leading-tight">
              <div className="text-xs">Department of Education</div>
              <div className="text-xs">Division of {state.meta.division.replace(/^Division of /i, '')}</div>
              <div className="text-base font-black">{state.meta.name.toUpperCase()}</div>
              <div className="text-xs">{state.meta.address || 'Sta. Cruz, Lapasan, Cagayan de Oro City'}</div>
              <div className="text-xs font-bold">School ID No. {state.meta.schoolId}</div>
            </div>
            <img src="/assets/logos/school.png" alt="School seal" className="h-14 w-14 object-contain" />
          </header>
          <div className="my-2 text-center font-black leading-snug">
            <div className="text-base">SY {state.meta.schoolYear}</div>
            <div className="text-sm">GENERAL CLASS PROGRAM</div>
            <div className="text-lg">{section.gradeLevel.toUpperCase()} LEVEL</div>
          </div>
          <div className={wholeLevel ? 'grid grid-cols-1 gap-2 xl:grid-cols-2 print:grid-cols-3' : ''}>
            {sections.map(block)}
          </div>
          <div className="mt-5 flex flex-wrap justify-between gap-x-6 gap-y-4 text-xs">
            {signatories.map(([label, name, position], i) => (
              <div key={i} className="text-center">
                <div className="text-left">{label}:</div>
                <div className="mt-6 font-black">{name}</div>
                <div>{position}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
