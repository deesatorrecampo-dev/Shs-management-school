import React, { useRef, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { downloadA4, printA4 } from '../utils/a4';
import { tracksFor } from '../utils/tracks';

export interface LisRow { grade: string; track: string; strand: string; male: number; female: number }

const cell = 'border border-black px-1.5 py-1.5';
const num = `${cell} text-center`;
const sum = (rows: LisRow[]) => {
  const male = rows.reduce((n, r) => n + r.male, 0);
  const female = rows.reduce((n, r) => n + r.female, 0);
  return { male, female, total: male + female };
};

/** Printable per track and strand enrollment, in the school's LIS report layout. */
export const LisEnrollmentReport: React.FC<{ rows: LisRow[]; grades: string[]; monthLabel: string; asOf: string; term: string }> =
  ({ rows, grades, monthLabel, asOf, term }) => {
    const { state, updateSchoolMeta } = useSchool();
    const paper = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [name, setName] = useState(state.meta.lisPreparedBy?.[0] ?? 'DEESA M. TORRECAMPO');
    const [title, setTitle] = useState(state.meta.lisPreparedBy?.[1] ?? 'LIS COORDINATOR, SHS');

    // Every strand set up for the track is listed, even with zero learners.
    const tables = grades.map((grade) => {
      const mine = rows.filter((r) => r.grade === grade);
      const configured = tracksFor(state.trackConfigs, grade);
      // Academic is printed first, as in the school's report.
      const names = [...new Set([...configured.map((t) => t.name), ...mine.map((r) => r.track)])]
        .sort((a, b) => Number(b === 'Academic') - Number(a === 'Academic'));
      const tracks = names.map((track) => {
        const strands = [...new Set([
          ...(configured.find((t) => t.name === track)?.specializations ?? []),
          ...mine.filter((r) => r.track === track).map((r) => r.strand),
        ])].map((strand) => ({ strand, ...sum(mine.filter((r) => r.track === track && r.strand === strand)) }));
        return { track, strands, ...sum(mine.filter((r) => r.track === track)) };
      });
      return { grade, tracks, ...sum(mine) };
    });
    const grand = sum(rows.filter((r) => grades.includes(r.grade)));
    const logo = (file: string, alt: string) => <img src={`/assets/logos/${file}.png`} alt={alt} className="h-20 w-auto object-contain" />;
    const input = 'rounded-lg border border-[#cfdceb] bg-white px-3 py-1.5 text-xs font-bold text-[#0f2748]';
    const save = () => updateSchoolMeta({ lisPreparedBy: [name.trim(), title.trim()] });

    return (
      <div className="gp-card space-y-3 p-4">
        <div className="no-print flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-sm font-extrabold text-[#0f2748]">LIS Enrollment Report (per track and strand) · Total: {sum(rows.filter((r) => grades.includes(r.grade))).total}</h2>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">{open ? 'Collapse' : 'Expand'}</button>
          {open && <>
          <input aria-label="Prepared by" className={input} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name !== state.meta.lisPreparedBy?.[0] && save()} />
          <input aria-label="Position" className={input} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => title !== state.meta.lisPreparedBy?.[1] && save()} />
          <button type="button" onClick={() => paper.current && printA4(paper.current)} className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"><Printer className="h-3.5 w-3.5" /> Print report</button>
          <button type="button" onClick={() => paper.current && void downloadA4(paper.current, `LIS_Enrollment_${monthLabel.replace(/\s+/g, '_')}.pdf`)} className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"><Download className="h-3.5 w-3.5" /> PDF</button>
          </>}
        </div>
        <div className={open ? 'overflow-x-auto' : 'hidden'}>
          <div ref={paper} className="mx-auto w-full min-w-[680px] max-w-[780px] bg-white p-4 text-[12px] text-black">
            <div className="flex items-center justify-between gap-3 border-b border-black pb-2">
              {logo('kagawaran', 'Department of Education seal')}
              <div className="text-center font-serif font-bold">
                <img src="/assets/logos/deped.png" alt="DepEd" className="mx-auto h-12 w-auto object-contain" />
                <div>{state.meta.region}</div>
                <div>{/division/i.test(state.meta.division) ? state.meta.division : `Schools Division of ${state.meta.division}`}</div>
                <div className="uppercase">{state.meta.name}</div>
                <div>{state.meta.address}</div>
                <div className="text-base">SENIOR HIGH</div>
              </div>
              {logo('school', 'School logo')}
            </div>
            <div className="my-3 text-center">
              <div className="text-lg font-bold">LIS Enrollment Report</div>
              <div className="italic">As of {asOf}</div>
              <div className="italic">SY {state.meta.schoolYear}{term ? `, ${term}` : ''}</div>
            </div>
            <div className={`grid items-start gap-4 ${grades.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {tables.map((t) => (
                <table key={t.grade} className="w-full border-collapse">
                  <thead>
                    <tr><th colSpan={5} className={`${cell} font-serif text-base uppercase`}>{t.grade}</th></tr>
                    <tr><th className={cell} /><th className={cell}>Strand</th><th className={cell}>Male</th><th className={cell}>Female</th><th className={cell}>Total</th></tr>
                  </thead>
                  <tbody>
                    {t.tracks.map((tr) => (tr.strands.length ? tr.strands : [{ strand: '—', male: 0, female: 0, total: 0 }]).map((s, i, list) => (
                      <tr key={`${tr.track}-${s.strand}`}>
                        {i === 0 && (
                          <th rowSpan={list.length} className={`${cell} w-7 text-center align-middle text-[10px] leading-tight ${tr.track === 'Academic' ? 'bg-[#163a63] text-white' : 'bg-[#ffc000] text-black'}`}>
                            {[...`${tr.track} TRACK`.toUpperCase()].map((c, n) => <span key={n} className="block min-h-[0.6em]">{c.trim()}</span>)}
                          </th>
                        )}
                        <td className={cell}>{s.strand}</td><td className={num}>{s.male}</td><td className={num}>{s.female}</td><td className={num}>{s.total}</td>
                      </tr>
                    )))}
                    <tr className="bg-[#fbe4d5]">
                      <td className={cell} /><td className={`${cell} text-center`}>Grand Total</td><td className={num}>{t.male}</td><td className={num}>{t.female}</td><td className={`${num} font-bold`}>{t.total}</td>
                    </tr>
                  </tbody>
                </table>
              ))}
            </div>
            <div className="mt-4 rounded-3xl border border-[#163a63] p-4 font-serif">
              <div className="text-center text-base font-bold text-red-600">Enrollment Report per strand</div>
              <div className={`mt-2 grid gap-4 ${grades.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {tables.map((t) => (
                  <div key={t.grade}>
                    <div className="mb-1 text-center text-base font-bold">{t.grade}</div>
                    {t.tracks.map((tr) => (
                      <div key={tr.track}>{tr.track}: [ Male: {tr.male}, Female: {tr.female} ] = <strong className="underline">{tr.total}</strong></div>
                    ))}
                  </div>
                ))}
              </div>
              <div className="mt-3 text-center text-base font-bold underline">GRAND TOTAL : {grand.total}</div>
            </div>
            <div className="mt-6 break-inside-avoid font-serif">
              <div>Prepared By:</div>
              <div className="mt-6 ml-16 w-64 text-center"><div className="font-bold uppercase">{name}</div><div className="uppercase">{title}</div></div>
            </div>
          </div>
        </div>
      </div>
    );
  };
