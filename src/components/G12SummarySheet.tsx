import React, { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { Section, TermId } from '../types/school';
import { downloadClassSummary, g12Summary } from '../utils/classForms';

const TERMS: TermId[] = ['T1', 'T2', 'T3'];
const cell = 'border border-[#9aa8c0] px-2 py-1.5 text-center';
const head = `${cell} font-extrabold`;

export const G12SummarySheet: React.FC<{ section: Section }> = ({ section }) => {
  const { state, activeTerm, recordGeneratedForm, notify } = useSchool();
  const [term, setTerm] = useState<TermId | undefined>(undefined); // all three terms
  const data = useMemo(() => g12Summary(state, section, term), [state, section, term]);

  const print = async (terms: (TermId | undefined)[]) => {
    try {
      await downloadClassSummary(state, section, terms);
      recordGeneratedForm({ formType: 'Grade Summary', title: `Class Summary — ${section.name}`, termId: activeTerm, sectionId: section.id });
    } catch {
      notify('Could not generate the Class Summary. Check your connection and try again.', 'warning');
    }
  };

  const group = (label: string, rows: typeof data.male, sex: string) => (
    <>
      <tr><td colSpan={6 + data.columns.length} className="border border-[#9aa8c0] bg-[#d9d9d9] px-2 py-1 font-extrabold">{label}</td></tr>
      {rows.map((r, n) => (
        <tr key={r.learner.id}>
          <td className={cell}>{n + 1}</td>
          <td className={`${cell} whitespace-nowrap text-left font-semibold`}>{r.name}</td>
          <td className={cell}>{r.learner.lrn}</td>
          <td className={`${cell} whitespace-nowrap`}>{r.learner.birthDate}</td>
          <td className={cell}>{r.age}</td>
          <td className={cell}>{sex}</td>
          {r.grades.map((g, i) => <td key={i} className={`${cell} ${g !== null && g < 75 ? 'font-bold text-rose-700' : ''}`}>{g ?? ''}</td>)}
        </tr>
      ))}
    </>
  );

  return (
    <section className="gp-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5ecf5] px-5 py-3.5">
        <div>
          <h1 className="font-display text-lg font-extrabold text-[#0f2748]">Class Summary — {data.title}</h1>
          <p className="text-xs text-[#5a6a86]">{section.name} · S.Y. {state.meta.schoolYear}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[undefined, ...TERMS].map((t, i) => (
            <button key={i} type="button" onClick={() => setTerm(t)} className={`${t === term ? 'gp-btn-navy' : 'gp-btn-line'} rounded-full px-3 py-1.5 text-xs font-bold`}>
              {t ? `Term ${i}` : 'All terms'}
            </button>
          ))}
          <button type="button" onClick={() => void print([term])} className="gp-btn-gold inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold">
            <Printer className="h-3.5 w-3.5" /> A4 PDF
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs text-[#0f2748]">
          <thead className="bg-[#f1f5fb]">
            <tr>
              <th rowSpan={3} colSpan={2} className={head}>LEARNERS’ NAMES</th>
              {['LRN', 'Date of Birth', 'Age', 'Sex'].map((s) => <th key={s} rowSpan={3} className={head}>{s}</th>)}
              <th colSpan={data.columns.length} className={head}>Elective Subjects</th>
            </tr>
            <tr>{data.terms.map((t) => <th key={t} colSpan={data.columns.filter((c) => c.term === t).length} className={head}>TERM {t + 1}</th>)}</tr>
            <tr>{data.columns.map((c) => <th key={c.index} className={head}>{c.subject || c.label}</th>)}</tr>
          </thead>
          <tbody>
            {group('MALE', data.male, 'M')}
            {group('FEMALE', data.female, 'F')}
          </tbody>
        </table>
      </div>
    </section>
  );
};
