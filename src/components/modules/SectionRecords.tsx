import React, { useState } from 'react';
import { useSchool } from '../../context/SchoolContext';
import { AdviserSchoolFormsModule } from './CoordinationAndFormsModules';
import { AnecdotalRecordsModule, BehaviorMonitoringModule, GuidanceReportsModule } from './MonitoringAndTools';
import { Sf4ManualInput } from './Sf4Module';
import { CMSS_BANDS } from './CmssAdviser';

// Content is built only when opened, so the page stays fast.
const Box: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-xl border border-[#d9e1ec] bg-white">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="no-print flex w-full items-center justify-between gap-2 p-4 text-left text-sm font-extrabold text-[#0f2748]">
        {title}<span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {open && <div className="border-t border-[#e5ecf5] p-3">{children}</div>}
    </section>
  );
};

const Empty = <p className="text-xs text-[#5a6a86]">Nothing yet.</p>;

/** Admin view of what each section's adviser has produced. */
export const SectionRecords: React.FC = () => {
  const { state, getTeacherName } = useSchool();
  const sections = [...state.sections].sort((a, b) => a.gradeLevel.localeCompare(b.gradeLevel) || a.name.localeCompare(b.name));
  const [picked, setPicked] = useState('');
  const section = sections.find((s) => s.id === picked) ?? sections[0];
  if (!section) return <p className="text-sm text-[#5a6a86]">No sections yet.</p>;
  const adviserId = state.advisers.find((a) => a.sectionId === section.id)?.teacherId;
  const forms = (state.generatedForms ?? []).filter((f) => f.sectionId === section.id);
  const sheets = (state.attendanceSubmissions ?? []).filter((s) => s.sectionId === section.id);
  const cmss = (state.cmssEntries ?? []).filter((e) => e.sectionId === section.id && e.status === 'Submitted');
  const lis = (state.lisRequests ?? []).filter((r) => r.sectionName === section.name && r.gradeLevel === section.gradeLevel);
  return (
    <div className="space-y-3">
      <div className="no-print rounded-xl border border-[#d9e1ec] bg-white p-4">
        <label className="text-xs font-extrabold text-[#0f2748]">Section
          <select value={section.id} onChange={(e) => setPicked(e.target.value)} className="mt-1 w-full rounded-lg border border-[#cfdceb] bg-white px-3 py-2 text-sm font-bold">
            {sections.map((s) => <option key={s.id} value={s.id}>{s.gradeLevel} · {s.name}</option>)}
          </select>
        </label>
        <p className="mt-2 text-xs text-[#5a6a86]">Adviser: <b>{adviserId ? getTeacherName(adviserId) : 'None assigned'}</b></p>
      </div>
      <div key={section.id} className="space-y-3">
        <Box title={`Forms generated (${forms.length})`}>
          {forms.length ? <ul className="space-y-1 text-xs">{forms.map((f) => <li key={f.id}><b>{f.title}</b> · {f.formType} · {f.termId}</li>)}</ul> : Empty}
        </Box>
        <Box title="School forms (SF2, SF5 and others)">
          {adviserId ? <AdviserSchoolFormsModule teacherId={adviserId} sectionId={section.id} /> : <p className="text-xs">Assign an adviser to this section first.</p>}
        </Box>
        <Box title={`Submitted attendance (${sheets.length})`}>
          {sheets.length ? <ul className="space-y-1 text-xs">{sheets.map((s) => <li key={s.id}><b>{s.monthKey}</b> · {s.submittedByName} · {s.summary.present} present, {s.summary.absent} absent · {s.status}</li>)}</ul> : Empty}
        </Box>
        <Box title="SF4 typed data"><Sf4ManualInput sectionId={section.id} /></Box>
        <Box title={`CMSS submitted (${cmss.length})`}>
          {cmss.length ? cmss.map((e) => (
            <div key={e.id} className="mb-3 overflow-x-auto text-xs">
              <b>{e.termId} · S.Y. {e.schoolYear}</b>
              <table className="mt-1 w-full min-w-[520px] border-collapse text-center">
                <thead><tr><th className="border p-1 text-left">Subject</th>{CMSS_BANDS.map((b) => <th key={b} className="border p-1">{b} (M/F)</th>)}</tr></thead>
                <tbody>{e.rows.filter((r) => !r.skipped).map((r) => (
                  <tr key={r.subject}><td className="border p-1 text-left">{r.subject}</td>{CMSS_BANDS.map((b, i) => <td key={b} className="border p-1">{r.counts[i * 2]}/{r.counts[i * 2 + 1]}</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          )) : Empty}
        </Box>
        <Box title={`LIS requests (${lis.length})`}>
          {lis.length ? <ul className="space-y-1 text-xs">{lis.map((r) => <li key={r.id}><b>{r.code}</b> · {r.type} · {r.status}</li>)}</ul> : Empty}
        </Box>
        <Box title="Anecdotal records"><AnecdotalRecordsModule sectionId={section.id} /></Box>
        <Box title="Behavior"><BehaviorMonitoringModule sectionId={section.id} /></Box>
        <Box title="Guidance reports"><GuidanceReportsModule sectionId={section.id} /></Box>
      </div>
    </div>
  );
};
