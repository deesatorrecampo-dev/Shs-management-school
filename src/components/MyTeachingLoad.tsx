import React from 'react';
import { CalendarDays, FileSpreadsheet, Printer, UserSquare } from 'lucide-react';
import type { SchoolState } from '../types/school';

export interface LoadRow { day: string; time: string; subject: string; section: string; room: string; hours: number }

const DAY_NAMES: Record<string, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
const TINTS = ['bg-[#d6e4fb]', 'bg-[#dcf2dc]', 'bg-[#fdefc3]'];
const HEAD = ['Day', 'Time', 'Subject', 'Section', 'Room', 'Hours'];
const pick = 'rounded-lg border border-[#cfdceb] bg-white px-3 py-2 text-sm font-bold text-[#0a1f4d]';
const btn = 'inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-extrabold text-white';
const PRINT_CSS = '@media print{body.print-load *{visibility:hidden}body.print-load #my-load,body.print-load #my-load *{visibility:visible}body.print-load #my-load{position:absolute;left:0;top:0;width:100%}body.print-load .load-hide{display:none}}';

/** The teacher's own Individual Teaching Load. Rows arrive already sorted by day, then time. */
export const MyTeachingLoad: React.FC<{ state: SchoolState; teacherId: string; term: string; rows: LoadRow[]; onOfficialItl: () => void }> = ({ state, teacherId, term, rows, onOfficialItl }) => {
  const teacher = state.teachers.find((t) => t.id === teacherId);
  const total = rows.reduce((s, r) => s + r.hours, 0);
  const days = [...new Set(rows.map((r) => r.day))];
  const termName = `Term ${term.replace('T', '')}`;

  const print = () => {
    document.body.classList.add('print-load');
    window.print();
    document.body.classList.remove('print-load');
  };
  const excel = async () => {
    const { default: ExcelJS } = await import('exceljs');
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('Teaching Load');
    [14, 22, 40, 22, 14, 10].forEach((w, i) => { sheet.getColumn(i + 1).width = w; });
    sheet.addRow(['Individual Teaching Load']).font = { bold: true, size: 16 };
    sheet.addRow([teacher?.name ?? '', '', `${state.meta.schoolYear} · ${termName}`]);
    sheet.addRow([]);
    const head = sheet.addRow(HEAD);
    head.eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0A2A6B' } }; });
    rows.forEach((r) => sheet.addRow([DAY_NAMES[r.day], r.time, r.subject, r.section, r.room, r.hours]).getCell(6).numFmt = '0.00');
    sheet.addRow(['', '', '', '', 'Total', total]).font = { bold: true };
    const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
    const a = document.createElement('a');
    a.href = url;
    a.download = `Teaching_Load_${teacher?.name ?? 'teacher'}.xlsx`.replace(/[^\w.-]+/g, '_');
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div id="my-load" className="space-y-3 text-[#0a1f4d]">
      <style>{PRINT_CSS}</style>
      <div className="flex items-center gap-4 rounded-xl border border-[#dbe4f3] bg-white p-4">
        <span className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-[#0b47b8] text-white"><UserSquare className="h-12 w-12" /></span>
        <div><h2 className="text-2xl font-black sm:text-4xl">Individual Teaching Load</h2><p className="text-sm">View your assigned subjects, schedule, and teaching load.</p></div>
      </div>
      <div className="grid items-center gap-4 rounded-xl bg-[#d6e4fb] p-4 md:grid-cols-[1.4fr_1fr_1fr] md:divide-x md:divide-[#0b3a8c]/40">
        <div className="flex items-center gap-4">
          {teacher?.avatarDataUrl
            ? <img src={teacher.avatarDataUrl} alt="" className="h-28 w-28 rounded-full object-cover" />
            : <span className="grid h-28 w-28 place-items-center rounded-full bg-[#0b47b8] text-4xl font-black text-white">{teacher?.name.charAt(0)}</span>}
          <div className="min-w-0"><b className="block text-xl">{teacher?.name}</b><span className="font-bold text-[#0b47b8]">Teacher</span></div>
        </div>
        <div className="md:pl-6"><span className="text-sm font-bold">Total Load</span><b className="block text-3xl">{total.toFixed(2)} hrs</b><span className="text-sm font-bold">per week</span></div>
        <div className="flex items-center gap-3 md:pl-6"><CalendarDays className="h-12 w-12 text-[#0b3a8c]" /><div><span className="block text-sm font-bold">School Year</span><span className={pick}>{state.meta.schoolYear}</span></div></div>
      </div>
      <div className="load-hide flex flex-wrap items-center gap-3 rounded-xl border border-[#dbe4f3] bg-white p-3 text-sm font-extrabold">
        School Year: <span className={pick}>{state.meta.schoolYear}</span>
        Semester/Term: <span className={pick}>{termName}</span>
        <span className="flex flex-wrap gap-2 sm:ml-auto">
          <button type="button" onClick={print} className={`${btn} bg-[#0b47b8]`}><Printer className="h-5 w-5" /> Print Schedule</button>
          <button type="button" onClick={() => void excel()} className={`${btn} bg-[#1e8a3b]`}><FileSpreadsheet className="h-5 w-5" /> Export to Excel</button>
        </span>
      </div>
      <div className="overflow-hidden rounded-xl border border-[#dbe4f3] bg-white">
        {/* Phones get one card per class so nothing is cut off. */}
        <div className="sm:hidden print:hidden">
          {days.map((d, n) => (
            <div key={d}>
              <div className={`${TINTS[n % 3]} px-3 py-2 font-black`}>{DAY_NAMES[d]}</div>
              {rows.filter((r) => r.day === d).map((r, i) => (
                <div key={i} className="border-b border-[#dbe4f3] px-3 py-2">
                  <b className="block text-base">{r.subject}</b>
                  <span className="block text-sm font-bold">{r.time} · {r.hours.toFixed(2)} hrs</span>
                  <span className="block text-sm">{r.section} · Room {r.room}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <table className="hidden w-full border-collapse text-sm sm:table print:table">
          <thead><tr className="bg-[#0a2a6b] text-white">{HEAD.map((h) => <th key={h} className="border-r border-white/20 px-3 py-3">{h}</th>)}</tr></thead>
          <tbody>
            {days.map((d, n) => rows.filter((r) => r.day === d).map((r, i, list) => (
              <tr key={`${d}-${i}`} className="border-b border-[#dbe4f3] font-bold">
                {i === 0 && <th rowSpan={list.length} className={`${TINTS[n % 3]} px-3 py-2 text-center`}>{DAY_NAMES[d]}</th>}
                <td className="whitespace-nowrap border-r border-[#dbe4f3] px-3 py-2">{r.time}</td>
                <td className="border-r border-[#dbe4f3] px-3 py-2">{r.subject}</td>
                <td className="border-r border-[#dbe4f3] px-3 py-2 text-center">{r.section}</td>
                <td className="border-r border-[#dbe4f3] px-3 py-2 text-center">{r.room}</td>
                <td className="px-3 py-2 text-center">{r.hours.toFixed(2)}</td>
              </tr>
            )))}
          </tbody>
        </table>
        {!rows.length && <p className="p-6 text-center text-sm">No classes are plotted for you yet.</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#d6e4fb] p-4 font-extrabold">
        <span className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-[#0a2a6b] text-xl text-white">Σ</span>Total Teaching Load: <b className="text-xl">{total.toFixed(2)} Hours</b></span>
        <span className="text-sm italic">As of: {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
      </div>
      <button type="button" onClick={onOfficialItl} className={`load-hide w-full bg-[#0a2a6b] sm:w-auto ${btn}`}><Printer className="h-5 w-5" /> Generate ITL (official form)</button>
    </div>
  );
};
