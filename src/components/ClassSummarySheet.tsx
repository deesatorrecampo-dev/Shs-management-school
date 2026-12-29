import React, { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { Section, TermId } from '../types/school';
import { classSummary, downloadClassSummary, SummaryRow } from '../utils/classForms';

const TERMS: TermId[] = ['T1', 'T2', 'T3'];
const cell = 'border border-[#9aa8c0] px-2 py-1.5 text-center';
const head = `${cell} font-extrabold`;

export const ClassSummarySheet: React.FC<{ section: Section }> = ({ section }) => {
  const { state, activeTerm, recordGeneratedForm, notify } = useSchool();
  const [term, setTerm] = useState<TermId>(activeTerm);
  const data = useMemo(() => classSummary(state, section, term), [state, section, term]);

  const print = async (terms: TermId[]) => {
    try {
      await downloadClassSummary(state, section, terms);
      recordGeneratedForm({ formType: 'Grade Summary', title: `Class Summary — ${section.name} (${terms.join(', ')})`, termId: term, sectionId: section.id });
    } catch {
      notify('Could not generate the Class Summary. Check your connection and try again.', 'warning');
    }
  };

  const group = (label: string, rows: SummaryRow[], sex: string) => (
    <>
      <tr><td colSpan={14} className="border border-[#9aa8c0] bg-[#d9d9d9] px-2 py-1 font-extrabold">{label}</td></tr>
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
          {TERMS.map((t, i) => (
            <button key={t} type="button" onClick={() => setTerm(t)} className={`${t === term ? 'gp-btn-navy' : 'gp-btn-line'} rounded-full px-3 py-1.5 text-xs font-bold`}>
              Term {i + 1}
            </button>
          ))}
          <button type="button" onClick={() => void print([term])} className="gp-btn-gold inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold">
            <Printer className="h-3.5 w-3.5" /> A4 PDF
          </button>
          <button type="button" onClick={() => void print(TERMS)} className="gp-btn-line rounded-full px-3 py-1.5 text-xs font-extrabold">All terms (PDF)</button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs text-[#0f2748]">
          <thead className="bg-[#f1f5fb]">
            <tr>
              <th rowSpan={4} colSpan={2} className={head}>LEARNERS’ NAMES</th>
              {['LRN', 'Date of Birth', 'Age', 'Sex'].map((s) => <th key={s} rowSpan={4} className={head}>{s}</th>)}
              <th colSpan={8} className={head}>Learning Areas</th>
            </tr>
            <tr><th colSpan={7} className={head}>Core Subjects</th><th className={head}>Elective Subjects</th></tr>
            <tr>
              <th colSpan={3} className={head}>Effective Communication and Mabisang Komunikasyon</th>
              {['General Mathematics', 'General Science', 'Life and Career Skills', 'PKLP', data.electiveLabel].map((s) => <th key={s} rowSpan={2} className={head}>{s}</th>)}
            </tr>
            <tr>{['Term Grade', 'Effective Communication', 'Mabisang Komunikasyon'].map((s) => <th key={s} className={head}>{s}</th>)}</tr>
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
