import React, { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { Section } from '../types/school';
import { ATT_MONTHS, attendanceRecord, downloadAttendanceRecord } from '../utils/classForms';

const cell = 'border border-[#9aa8c0] px-2 py-1 text-center';

export const AttendanceRecordSheet: React.FC<{ section: Section }> = ({ section }) => {
  const [open, setOpen] = useState(false);
  const { state, activeTerm, recordGeneratedForm, notify } = useSchool();
  // Built only while shown: it walks every month of the school year.
  const data = useMemo(() => (open ? attendanceRecord(state, section) : undefined), [open, state, section]);

  const print = async () => {
    try {
      await downloadAttendanceRecord(state, section);
      recordGeneratedForm({ formType: 'SF2 Daily Attendance', title: `Attendance Record — ${section.name}`, termId: activeTerm, sectionId: section.id });
    } catch {
      notify('Could not generate the Attendance Record. Check your connection and try again.', 'warning');
    }
  };

  const group = (label: string, rows: ReturnType<typeof attendanceRecord>['male']) => (
    <>
      <tr><td colSpan={13} className="border border-[#9aa8c0] bg-[#d9d9d9] px-2 py-1 font-extrabold">{label}</td></tr>
      {rows.map((r, n) => (
        <tr key={r.learner.id}>
          <td className={cell}>{n + 1}</td>
          <td className={`${cell} whitespace-nowrap text-left font-semibold`}>{r.name}</td>
          {r.present.map((p, i) => <td key={i} className={cell}>{p ?? ''}</td>)}
        </tr>
      ))}
    </>
  );

  return (
    <section className="gp-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div>
          <h2 className="font-display text-base font-extrabold text-[#0f2748]">Attendance Record — {section.name}</h2>
          <p className="text-xs text-[#5a6a86]">Days present per month, June to April. Same numbers as the SF 9.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setOpen((v) => !v)} className="gp-btn-line rounded-full px-3 py-1.5 text-xs font-bold">{open ? 'Hide' : 'View'}</button>
          <button type="button" onClick={() => void print()} className="gp-btn-gold inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold">
            <Printer className="h-3.5 w-3.5" /> A4 PDF
          </button>
        </div>
      </div>
      {data && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs text-[#0f2748]">
            <thead className="bg-[#f1f5fb]">
              <tr><th colSpan={2} className={cell}>LEARNERS’ NAMES</th>{ATT_MONTHS.map((m) => <th key={m} className={cell}>{m}</th>)}</tr>
            </thead>
            <tbody>
              {group('MALE', data.male)}
              {group('FEMALE', data.female)}
              <tr className="font-extrabold">
                <td colSpan={2} className={`${cell} text-left`}>TOTAL NUMBER OF SCHOOL DAYS: {data.totalDays}</td>
                {data.schoolDays.map((d, i) => <td key={i} className={cell}>{d ?? ''}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
