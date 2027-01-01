import { CATALOG_GROUPS, officialCatalog, officialSubject } from '../../utils/ecrWeights';
import { SubjectRequests } from '../SubjectRequests';
import { principalName } from '../../utils/signatories';
import { useSelection } from '../Selection';
import { TrackManager } from '../TrackManager';
import { SpecPicker, SpecSelect } from '../SpecControls';
import { learnerSpec, sectionSpecLabel, specChoices, specFields, tracksFor } from '../../utils/tracks';
import { todayIso as currentDate } from '../../utils/today';
import { BulkFaculty, BulkLearners, SubjectOptions } from '../Extras';
import { schoolWeek } from '../../utils/schoolWeek';
import { BulkLrn } from '../BulkLrn';
import { SubjectActions, SectionActions } from '../ClassSetupActions';
import { scheduleLabel } from '../../utils/scheduleLabel';
import { FacultyLoginControls, BulkFacultyLogins, DeleteFacultyButton, removeFacultyLogin } from '../FacultyLoginControls';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileSpreadsheet,
  KeyRound,
  Layers,
  List,
  Lock,
  Monitor,
  PenLine,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { Modal } from '../Modal';
import { SchoolSeals } from '../SchoolSeals';
import {
  ActivityLog,
  GradingMode,
  LabInventoryItem,
  Role,
  Subject,
  TeacherPermissions,
  TermId,
} from '../../types/school';
import {
  downloadCsv,
  formatDateTime,
  formatLearnerFullName,
} from '../../utils/grading';

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function getLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Component weights: DO 015 s. 2026 for Grade 11 (Strengthened SHS); DO 8 s. 2015 for Grade 12. */
const WEIGHT_GROUPS: [Subject['category'], string, number, number, number][] = [
  ['Core', 'G11 Core subject', 20, 50, 30], ['Core', 'G12 Core subject', 25, 50, 25],
  ['Applied', 'G12 Academic track: applied', 25, 45, 30],
  ['Specialized', 'G11 Academic elective', 20, 50, 30], ['Specialized', 'G11 TechPro elective', 15, 65, 20],
  ['Specialized', 'G11 Arts, Sports, Health elective', 20, 60, 20], ['Specialized', 'G11 Field exposure, Arts apprenticeship', 15, 70, 15],
  ['Specialized', 'G11 Research, Design and Innovation', 40, 60, 0], ['Specialized', 'G11 Work Immersion', 20, 80, 0],
  ['Specialized', 'G12 Academic track: specialized', 25, 45, 30], ['Specialized', 'G12 Work Immersion, Research (Academic)', 35, 40, 25],
  ['Specialized', 'G12 TVL, Sports, Arts and Design', 20, 60, 20],
];

function formatRoleLabel(role: Role): string {
  if (role === 'admin') return 'Admin';
  if (role === 'adviser') return 'Adviser';
  if (role === 'learner') return 'Learner';
  return 'Teacher';
}

/* ============================================================
   1. CLASS SETUP MODULE (Sub-tabs: Tagging, Subjects, Sections, Advisers, Grade Leaders)
   ============================================================ */
export type SetupSubTab = 'tagging' | 'subjects' | 'sections' | 'advisers' | 'leaders';

export const ClassSetupModule: React.FC<{ initialSubTab?: SetupSubTab }> = ({ initialSubTab }) => {
  const {
    state,
    addAssignment,
    reassignTeacher,
    removeAssignment,
    addTeacher,
    addSubject,
    addSubjects,
    syncSubjectWeights,
    addSection,
    addSectionAdviser,
    removeSectionAdviser,
    setTeacherGradeLeader,
    setTeacherShsCoordinator,
    getEffectivePermissions,
    updateTeacherPermissions,
    getTeacherName,
    getSectionName,
    getSubjectById,
    notify,
  } = useSchool();

  const [subTab, setSubTab] = useState<SetupSubTab>(initialSubTab ?? 'tagging');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  // Tag Teacher modal
  const [showTagModal, setShowTagModal] = useState(false);
  const [tagSectionId, setTagSectionId] = useState(state.sections[0]?.id ?? '');
  const [tagSubjectId, setTagSubjectId] = useState(state.subjects[0]?.id ?? '');
  const [tagTeacherId, setTagTeacherId] = useState(state.teachers[0]?.id ?? '');
  const [tagWW, setTagWW] = useState(25);
  const [tagPT, setTagPT] = useState(50);
  const [tagQA, setTagQA] = useState(25);
  const [tagErr, setTagErr] = useState('');

  // Add Teacher modal
  const [showTeacherModal, setShowTeacherModal] = useState(false);
  const [tName, setTName] = useState('');
  const [tEmpId, setTEmpId] = useState('');
  const [tDept, setTDept] = useState('Senior High School');
  const [tEmail, setTEmail] = useState('');
  const [tLeader, setTLeader] = useState('');
  const [tErr, setTErr] = useState('');

  // Bulk add: one category and weight group for many subjects
  const [showBulk, setShowBulk] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkCat, setBulkCat] = useState<Subject['category']>('Core');
  const [bulkGroup, setBulkGroup] = useState('G11 Core subject');
  const [bulkSkipped, setBulkSkipped] = useState<string[]>([]);

  const saveBulk = () => {
    const [, , WW, PT, QA] = WEIGHT_GROUPS.find((g) => g[0] === bulkCat && g[1] === bulkGroup)!;
    const items = bulkText.split('\n').map((line) => {
      const cut = line.indexOf('|');
      return { code: cut < 0 ? '' : line.slice(0, cut), title: line.slice(cut + 1), category: bulkCat, gradeLevel: gradeValue(sGrade), units: sUnits.trim() || undefined, defaultWeights: { WW, PT, QA } };
    }).filter((x) => x.title.trim());
    const res = addSubjects(items);
    setBulkSkipped(res.skipped);
    if (!res.skipped.length && res.added) { setBulkText(''); setShowBulk(false); }
  };

  const [sGrade, setSGrade] = useState('');
  const [sUnits, setSUnits] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [catalogPick, setCatalogPick] = useState('');
  const gradeValue = (g: string) => (g || undefined) as Subject['gradeLevel'];
  const shownSubjects = state.subjects
    .filter((x) => !gradeFilter || !x.gradeLevel || x.gradeLevel === gradeFilter)
    .sort((a, b) => ['Core', 'Applied', 'Specialized'].indexOf(a.category) - ['Core', 'Applied', 'Specialized'].indexOf(b.category) || a.title.localeCompare(b.title));

  const loadCatalog = (group: (typeof CATALOG_GROUPS)[number]) => {
    const have = new Set(state.subjects.map((x) => x.title.toLowerCase().replace(/[^a-z0-9]/g, '')));
    const missing = officialCatalog(group).filter((t) => !have.has(t.toLowerCase().replace(/[^a-z0-9]/g, '')));
    if (!missing.length) { notify(`All ${group} subjects are already in the list.`, 'info'); return; }
    if (!window.confirm(`Add ${missing.length} ${group} subject(s) with their official DepEd weights?`)) return;
    addSubjects(missing.map((title) => ({
      code: '', title, category: group === CATALOG_GROUPS[0] ? 'Core' : 'Specialized',
      gradeLevel: group === CATALOG_GROUPS[0] ? 'Grade 11' : undefined, defaultWeights: officialSubject(title)!.weights,
    })));
  };

  // Add Subject modal
  const [showSubModal, setShowSubModal] = useState(false);
  const [sCode, setSCode] = useState('');
  const [sTitle, setSTitle] = useState('');
  const [sCat, setSCat] = useState<Subject['category']>('Core');
  const [sWW, setSWW] = useState(25);
  const [sPT, setSPT] = useState(50);
  const [sQA, setSQA] = useState(25);
  const [sErr, setSErr] = useState('');

  // Add Section modal
  const [showSecModal, setShowSecModal] = useState(false);
  const [secName, setSecName] = useState('');
  const [secGrade, setSecGrade] = useState('Grade 11');
  const [secTrack, setSecTrack] = useState('Academic');
  const [secSpecs, setSecSpecs] = useState<string[]>([]);
  const [secRoom, setSecRoom] = useState('');
  const gradeTracks = tracksFor(state.trackConfigs, secGrade);
  const secTrackConfig = gradeTracks.find((t) => t.name === secTrack) ?? gradeTracks[0];
  const [secErr, setSecErr] = useState('');


  const gradeLevels = useMemo(() => {
    const base = new Set(['Grade 11', 'Grade 12']);
    state.sections.forEach((s) => base.add(s.gradeLevel));
    return Array.from(base).sort();
  }, [state.sections]);

  const filteredAssignments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.assignments.filter((a) => {
      if (!a.active) return false;
      if (!q) return true;
      const t = getTeacherName(a.teacherId).toLowerCase();
      const s = getSectionName(a.sectionId).toLowerCase();
      const sub = getSubjectById(a.subjectId);
      return (
        t.includes(q) ||
        s.includes(q) ||
        (sub?.code.toLowerCase().includes(q) ?? false) ||
        (sub?.title.toLowerCase().includes(q) ?? false)
      );
    });
  }, [state.assignments, search, getTeacherName, getSectionName, getSubjectById]);

  const openTagModal = () => {
    const sub = getSubjectById(tagSubjectId || state.subjects[0]?.id || '');
    if (sub) {
      setTagWW(sub.defaultWeights.WW);
      setTagPT(sub.defaultWeights.PT);
      setTagQA(sub.defaultWeights.QA);
    }
    setTagErr('');
    setShowTagModal(true);
  };

  const handleSaveTag = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addAssignment({
      sectionId: tagSectionId,
      subjectId: tagSubjectId,
      teacherId: tagTeacherId,
      schedule: '',
      weights: { WW: Number(tagWW), PT: Number(tagPT), QA: Number(tagQA) },
    });
    if (!res.ok) {
      setTagErr(res.error ?? 'Could not tag teacher.');
      return;
    }
    setShowTagModal(false);
  };

  const handleSaveTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addTeacher({
      name: tName,
      employeeId: '',
              birthDate: tEmpId,
      department: tDept,
      email: tEmail,
      gradeLeaderLevel: tLeader || undefined,
    });
    if (!res.ok) {
      setTErr(res.error ?? 'Could not add teacher.');
      return;
    }
    setTName('');
    setTEmpId('');
    setTEmail('');
    setTLeader('');
    setTErr('');
    setShowTeacherModal(false);
  };

  const handleSaveSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addSubject({
      code: sCode,
      title: sTitle,
      category: sCat,
      gradeLevel: gradeValue(sGrade),
      units: sUnits.trim() || undefined,
      defaultWeights: { WW: Number(sWW), PT: Number(sPT), QA: Number(sQA) },
    });
    if (!res.ok) {
      setSErr(res.error ?? 'Could not create subject.');
      return;
    }
    setSCode('');
    setSTitle('');
    setSErr('');
    setShowSubModal(false);
  };

  const handleSaveSection = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addSection({
      name: secName,
      gradeLevel: secGrade,
      track: secTrackConfig?.name ?? '',
      ...specFields(secSpecs),
      room: secRoom || 'TBD',
    });
    if (!res.ok) {
      setSecErr(res.error ?? 'Could not create section.');
      return;
    }
    setSecName('');
    setSecRoom('');
    setSecErr('');
    setShowSecModal(false);
  };

  const tabs: Array<{ id: SetupSubTab; label: string; count: number }> = [
    { id: 'tagging', label: 'Teacher Tagging', count: state.assignments.filter((a) => a.active).length },
    { id: 'subjects', label: 'Subjects Creation', count: state.subjects.length },
    { id: 'sections', label: 'Sections', count: state.sections.length },
    { id: 'advisers', label: 'Section Advisers', count: state.advisers.length },
    { id: 'leaders', label: 'Grade Leaders', count: state.teachers.filter((t) => Boolean(t.gradeLeaderLevel)).length },
  ];

  return (
    <div className="gp-fit space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">Class Setup</h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Manage teacher tagging, subject creation, sections, section advisers, and grade leaders from one hub.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'tagging' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setTErr('');
                  setShowTeacherModal(true);
                }}
                className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add Faculty
              </button>
              <button
                type="button"
                onClick={openTagModal}
                className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Tag Teacher
              </button>
            </>
          )}
          {subTab === 'subjects' && <SubjectRequests />}
          {subTab === 'subjects' && (
            <>
              <button type="button" onClick={() => { setBulkSkipped([]); setShowBulk(true); }} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap">
                Bulk Add Subjects
              </button>
              <button type="button" className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap"
                onClick={() => {
                  if (!window.confirm('Set every active class record to its subject\'s weights? Custom weights are replaced and computed grades can change. Posted grades stay.')) return;
                  const n = syncSubjectWeights();
                  notify(n ? `Updated the weights of ${n} class record(s).` : 'All class records already match.', 'success');
                }}>
                Sync weights to class records
              </button>
            </>
          )}
          {subTab === 'subjects' && (
            <button
              type="button"
              onClick={() => {
                setSErr('');
                setShowSubModal(true);
              }}
              className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Subject
            </button>
          )}
          {subTab === 'sections' && (
            <button
              type="button"
              onClick={() => {
                setSecErr('');
                setShowSecModal(true);
              }}
              className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Section
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#d9e3f0] bg-[#eef3fa] p-1.5">
        {tabs.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition-all whitespace-nowrap ${
                active
                  ? 'bg-[#0f2748] text-white shadow-sm'
                  : 'text-[#4d6282] hover:bg-white/60 hover:text-[#0f2748]'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                  active ? 'bg-[#e8b93a] text-[#0f2748]' : 'bg-white text-[#5a6a86]'
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* TEACHER TAGGING */}
      {subTab === 'tagging' && (
        <section className="gp-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5ecf5] px-5 py-3.5">
            <div className="text-sm font-extrabold text-[#0f2748]">
              Subject &amp; Section Teacher Assignments
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#73849f]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter teacher, section, subject..."
                className="w-full rounded-full border border-[#d5deee] bg-[#f8fafd] py-1.5 pr-3 pl-8 text-xs text-[#0f2748] focus:border-[#14308f] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-xs font-extrabold text-[#1b2f52]">
                  <th className="px-5 py-3">Section</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Weights</th>
                  <th className="px-5 py-3">Assigned Teacher (Reassign inline)</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f8]">
                {filteredAssignments.map((asgn) => {
                  const sub = getSubjectById(asgn.subjectId);
                  return (
                    <tr key={asgn.id} className="hover:bg-[#f7faff]">
                      <td className="px-5 py-3 font-bold text-[#0f2748]">
                        {getSectionName(asgn.sectionId)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-extrabold text-[#14308f]">
                          {sub?.code}
                        </div>
                        <div className="text-xs text-[#5a6a86]">{sub?.title}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#334b6b]">{scheduleLabel(state.schedules, asgn)}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#5a6a86] tabular-nums">
                        {asgn.weights.WW}/{asgn.weights.PT}/{asgn.weights.QA}
                      </td>
                      <td className="px-5 py-3">
                        <select
                          aria-label={`Teacher for ${getSectionName(asgn.sectionId)} ${sub?.code}`}
                          value={asgn.teacherId}
                          onChange={(e) => reassignTeacher(asgn.id, e.target.value)}
                          className="w-full max-w-[240px] rounded-xl border border-[#cfdceb] bg-white px-3 py-1.5 text-xs font-bold text-[#0f2748] focus:border-[#14308f] focus:outline-none"
                        >
                          {state.teachers.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                              {t.gradeLeaderLevel ? ` (${t.gradeLeaderLevel} Leader)` : ''}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button type="button"
                          onClick={() => window.confirm(`Remove ${sub?.code} from ${getSectionName(asgn.sectionId)}? Saved scores are kept.`) && removeAssignment(asgn.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50">
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SUBJECTS CREATION */}
      {subTab === 'subjects' && (
        <section className="gp-card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 p-3 text-xs font-bold text-[#0f2748]">
            <select aria-label="Filter by grade level" value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)} className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2">
              <option value="">Grade 11 and 12</option><option>Grade 11</option><option>Grade 12</option>
            </select>
            <select aria-label="Add ready-made DepEd subjects" value={catalogPick} className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2"
              onChange={(e) => { if (e.target.value) loadCatalog(e.target.value as (typeof CATALOG_GROUPS)[number]); setCatalogPick(''); }}>
              <option value="">Add ready-made DepEd subjects…</option>
              {CATALOG_GROUPS.map((g) => <option key={g} value={g}>{`${g} (${officialCatalog(g).length})`}</option>)}
            </select>
            <span className="ml-auto">Total: {shownSubjects.length} subject(s)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-xs font-extrabold text-[#1b2f52]">
                  <th className="px-3 py-3">No.</th>
                  <th className="px-5 py-3">Code</th>
                  <th className="px-4 py-3">Subject Title</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-3 py-3">Grade</th>
                  <th className="px-3 py-3">Units</th>
                  <th className="px-3 py-3">Terms</th>
                  <th className="px-4 py-3">Default Weights (WW / PT / QA)</th>
                  <th className="px-5 py-3 text-right">Tagged Classes</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f8]">
                {shownSubjects.map((sub, index) => {
                  const classCount = state.assignments.filter(
                    (a) => a.subjectId === sub.id && a.active
                  ).length;
                  return (
                    <tr key={sub.id} className="hover:bg-[#f7faff]">
                      <td className="px-3 py-3 text-xs font-bold text-[#5a6a86]">{index + 1}</td>
                      <td className="px-5 py-3 font-mono text-xs font-extrabold text-[#14308f]">
                        {sub.code}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#0f2748]">{sub.title}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-[#eef4ff] px-2.5 py-0.5 text-[11px] font-bold text-[#14308f]">
                          {sub.category}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs">{sub.gradeLevel ?? '11 & 12'}</td>
                      <td className="px-3 py-3 text-xs">{sub.units || '—'}</td>
                      <td className="px-3 py-3 text-xs">{officialSubject(sub.title)?.terms ?? '—'}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[#334b6b] tabular-nums">
                        {sub.defaultWeights.WW}% / {sub.defaultWeights.PT}% /{' '}
                        {sub.defaultWeights.QA}%
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-bold text-[#0f2748] tabular-nums">
                        {classCount}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <SubjectActions subject={sub} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SECTIONS + CONFIGURABLE TRACKS & SPECIALIZATIONS */}
      {subTab === 'sections' && (
        <div className="space-y-5">
          <TrackManager />

          {[...new Set(state.sections.map((s) => s.gradeLevel))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((level) => {
            const inLevel = state.sections.filter((s) => s.gradeLevel === level).sort((a, b) => a.name.localeCompare(b.name));
            const total = state.learners.filter((l) => inLevel.some((s) => s.id === l.sectionId)).length;
            return (
          <details key={level} className="gp-card group overflow-hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
              <span className="font-display text-base font-extrabold text-[#0f2748]">{level}</span>
              <span className="flex items-center gap-2 text-xs font-bold text-[#5a6a86]">
                {inLevel.length} section{inLevel.length === 1 ? '' : 's'} · {total} learners
                <span aria-hidden="true" className="text-base transition-transform group-open:rotate-180">▾</span>
              </span>
            </summary>
          <div className="grid gap-4 border-t border-[#eef2f8] p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
            {inLevel.map((sec) => {
              const count = state.learners.filter((l) => l.sectionId === sec.id).length;
              const subjCount = state.assignments.filter(
                (a) => a.sectionId === sec.id && a.active
              ).length;
              return (
                <div key={sec.id} className="gp-card p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#14308f]">
                        {sec.gradeLevel}
                      </div>
                      <h3 className="font-display text-lg font-extrabold text-[#0f2748]">
                        {sec.name}
                      </h3>
                      <div className="text-xs text-[#5a6a86]">
                        <strong>{sec.track}</strong>
                        {sectionSpecLabel(sec) ? ` · ${sectionSpecLabel(sec)}` : ''}
                      </div>
                    </div>
                    <span className="rounded-full bg-[#eef4ff] px-2.5 py-1 font-mono text-[11px] font-bold text-[#14308f]">
                      {sec.room}
                    </span>
                  </div>
                  {count > 0 && (
                    <ul className="mt-3 space-y-1 text-xs">
                      {[...specChoices(state.trackConfigs, sec).slice().sort(), ''].map((spec) => {
                        const mine = state.learners.filter((l) => l.sectionId === sec.id && learnerSpec(l, sec) === spec);
                        const male = mine.filter((l) => l.gender === 'Male').length;
                        return mine.length ? (
                          <li key={spec} className="flex justify-between gap-2 rounded-lg bg-[#f4f7fc] px-2.5 py-1 font-bold text-[#0f2748]">
                            <span>{spec || 'No specialization'}</span>
                            <span className="shrink-0 font-mono">M {male} · F {mine.length - male} · {mine.length}</span>
                          </li>
                        ) : null;
                      })}
                    </ul>
                  )}
                  <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#eef2f8] pt-3 text-xs">
                    <div>
                      <span className="text-[#5a6a86]">Learners:</span>{' '}
                      <strong className="font-mono text-[#0f2748]">{count}</strong>
                    </div>
                    <div>
                      <span className="text-[#5a6a86]">Subjects:</span>{' '}
                      <strong className="font-mono text-[#0f2748]">{subjCount}</strong>
                    </div>
                    <div className="col-span-2 truncate">
                      <span className="text-[#5a6a86]">Adviser:</span>{' '}
                      <strong className="text-[#0f2748]">
                        {state.advisers.filter((a) => a.sectionId === sec.id).map((a) => getTeacherName(a.teacherId).toUpperCase()).join(', ') || 'Unassigned'}
                      </strong>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end"><SectionActions section={sec} /></div>
                </div>
              );
            })}
          </div>
          </details>
            );
          })}
        </div>
      )}

      {/* SECTION ADVISERS */}
      {subTab === 'advisers' && (
        <section className="gp-card overflow-hidden">
          <div className="border-b border-[#e5ecf5] bg-[#f8fbff] px-5 py-3.5 text-xs text-[#334b6b]">
            <strong>Note:</strong> Each section adviser automatically gets access to their advisory section&apos;s consolidated grade summary and <strong>auto-generated learner username/password credentials</strong>. Non-adviser subject teachers cannot view learner login credentials.
          </div>
          <div className="divide-y divide-[#eef2f8]">
            {state.sections.map((sec) => {
              const adv = state.advisers.find((a) => a.sectionId === sec.id);
              const learnerCount = state.learners.filter((l) => l.sectionId === sec.id).length;
              return (
                <div
                  key={sec.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div>
                    <div className="font-display text-base font-extrabold text-[#0f2748]">
                      {sec.name}
                    </div>
                    <div className="text-xs text-[#5a6a86]">
                      {sec.gradeLevel} · {sec.track} · {learnerCount} learners
                    </div>
                  </div>
                  <div className="w-full max-w-[280px] space-y-1.5">
                    {state.advisers.filter((a) => a.sectionId === sec.id).map((a) => (
                      <div key={a.teacherId} className="flex items-center justify-between gap-2 rounded-xl bg-[#eef4ff] px-3 py-1.5 text-xs font-bold text-[#0f2748]">
                        {getTeacherName(a.teacherId).toUpperCase()}
                        <button type="button" onClick={() => removeSectionAdviser(sec.id, a.teacherId)} aria-label={`Remove adviser ${getTeacherName(a.teacherId)}`} className="text-rose-700">✕</button>
                      </div>
                    ))}
                    <select
                      aria-label={`Add adviser for ${sec.name}`}
                      value=""
                      onChange={(e) => {
                        if (e.target.value) addSectionAdviser(sec.id, e.target.value);
                      }}
                      className="w-full rounded-xl border border-[#cfdceb] bg-white px-3.5 py-2 text-sm font-bold text-[#0f2748] focus:border-[#14308f] focus:outline-none"
                    >
                      <option value="">+ Add adviser...</option>
                      {state.teachers.filter((t) => !state.advisers.some((a) => a.sectionId === sec.id && a.teacherId === t.id)).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name.toUpperCase()} ({t.employeeId})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* GRADE LEADERS & SHS COORDINATOR (Multi-Role Tagging) */}
      {subTab === 'leaders' && (
        <div className="space-y-4">
          <section className="gp-card overflow-hidden">
            <div className="border-b border-[#e5ecf5] bg-[#fff9e8] px-5 py-3.5 text-xs text-[#6e4606]">
              <strong>Multi-Role Faculty Tagging:</strong> One teacher can hold <strong>Subject Teacher</strong>, <strong>Section Adviser</strong>, <strong>Grade Leader (G11 / G12)</strong>, and <strong>SHS Coordinator</strong> roles at the same time. Grade Leaders can post ITLs and track monthly enrollment for their assigned grade level (Grade 12 also unlocks <strong>JDVP / OJT Monitoring</strong>). SHS Coordinators oversee both Grade 11 and Grade 12.
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-[10.5px] font-extrabold uppercase text-[#1b2f52]">
                  <tr>
                    <th className="px-5 py-3">Faculty Member</th>
                    <th className="px-4 py-3">Active Roles</th>
                    <th className="px-4 py-3">Grade Leader Tag</th>
                    <th className="px-5 py-3 text-center">SHS Coordinator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2f8]">
                  {state.teachers.map((t) => {
                    const classCount = state.assignments.filter(
                      (a) => a.teacherId === t.id && a.active
                    ).length;
                    const advised = state.advisers.filter((a) => a.teacherId === t.id).map((a) => getSectionName(a.sectionId)).join(', ');
                    return (
                      <tr key={t.id} className="hover:bg-[#f8fbff]">
                        <td className="px-5 py-3.5">
                          <div className="font-bold text-[#0f2748]">{t.name}</div>
                          <div className="text-[11px] text-[#5a6a86]">
                            {t.employeeId} · {t.department}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            {classCount > 0 && (
                              <span className="rounded-full bg-[#eef3fa] px-2 py-0.5 text-[10.5px] font-extrabold text-[#14308f]">
                                Subject Teacher ({classCount})
                              </span>
                            )}
                            {advised && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-700">
                                Adviser: {advised}
                              </span>
                            )}
                            {t.gradeLeaderLevel && (
                              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10.5px] font-extrabold text-[#0f2748]">
                                {t.gradeLeaderLevel} Leader
                              </span>
                            )}
                            {t.isShsCoordinator && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-900">
                                SHS Coordinator
                              </span>
                            )}
                            {classCount === 0 && !advised && !t.gradeLeaderLevel && !t.isShsCoordinator && (
                              <span className="italic text-slate-400">No roles assigned</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <select
                            aria-label={`Grade leader for ${t.name}`}
                            value={t.gradeLeaderLevel ?? ''}
                            onChange={(e) => setTeacherGradeLeader(t.id, e.target.value)}
                            className="rounded-xl border border-[#cfdceb] bg-white px-3 py-1.5 text-xs font-bold text-[#0f2748]"
                          >
                            <option value="">None</option>
                            <option value="Grade 11">Grade 11 Leader</option>
                            <option value="Grade 12">Grade 12 Leader (JDVP/OJT)</option>
                          </select>
                        </td>
                        <td className="px-5 py-3.5 text-center">
                          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#d5deee] bg-white px-3 py-1.5 text-[11px] font-bold text-[#0f2748] hover:bg-[#f4f8ff]">
                            <input
                              type="checkbox"
                              checked={Boolean(t.isShsCoordinator)}
                              onChange={(e) => setTeacherShsCoordinator(t.id, e.target.checked)}
                              className="h-4 w-4 accent-[#14308f]"
                            />
                            <span>{t.isShsCoordinator ? 'Tagged' : 'Assign'}</span>
                          </label>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Full Admin Teacher Access Permissions Matrix */}
          <section className="gp-card overflow-hidden">
            <div className="border-b border-[#e5ecf5] bg-[#f6f9fe] px-5 py-3.5">
              <div className="font-display text-sm font-extrabold text-[#0f2748]">
                Teacher Access Permissions (Full Admin Control)
              </div>
              <p className="text-[11px] text-[#5a6a86]">
                Toggle exact module permissions for every teacher account. Changes take effect immediately on their sidebar and toolbars.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-[11px]">
                <thead className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-[10px] font-extrabold uppercase text-[#1b2f52]">
                  <tr>
                    <th className="px-4 py-3">Faculty Member</th>
                    <th className="px-2 py-3 text-center">Attendance</th>
                    <th className="px-2 py-3 text-center">Excel Import</th>
                    <th className="px-2 py-3 text-center">Sync Lacking</th>
                    <th className="px-2 py-3 text-center">Learner Release</th>
                    <th className="px-2 py-3 text-center">Plot Sched</th>
                    <th className="px-2 py-3 text-center">Post ITLs</th>
                    <th className="px-2 py-3 text-center">Enrollment</th>
                    <th className="px-3 py-3 text-center">JDVP/OJT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2f8]">
                  {state.teachers.map((t) => {
                    const p = getEffectivePermissions(t.id);
                    const cols: Array<keyof TeacherPermissions> = [
                      'canEditAttendance',
                      'canImportExcel',
                      'canSyncLacking',
                      'canControlLearnerRelease',
                      'canPlotSchedule',
                      'canPostItl',
                      'canViewEnrollment',
                      'canViewJdvp',
                    ];
                    return (
                      <tr key={`perm-${t.id}`} className="hover:bg-[#f8fbff]">
                        <td className="px-4 py-3">
                          <div className="font-bold text-[#0f2748]">{t.name}</div>
                          <div className="text-[10.5px] text-[#5a6a86]">{t.employeeId}</div>
                        </td>
                        {cols.map((key) => (
                          <td key={key} className="px-2 py-3 text-center">
                            <input
                              type="checkbox"
                              aria-label={`${t.name} ${key}`}
                              checked={Boolean(p[key])}
                              onChange={(e) =>
                                updateTeacherPermissions(t.id, { [key]: e.target.checked })
                              }
                              className="h-4 w-4 cursor-pointer accent-[#14308f]"
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Tag Teacher Modal */}
      <Modal
        open={showTagModal}
        title="Tag Subject Teacher"
        subtitle="Connect a teacher to a section and subject with DepEd component weights."
        onClose={() => setShowTagModal(false)}
      >
        <form onSubmit={handleSaveTag} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Section</label>
              <select
                value={tagSectionId}
                onChange={(e) => setTagSectionId(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              >
                {state.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Subject</label>
              <select
                value={tagSubjectId}
                onChange={(e) => {
                  const id = e.target.value;
                  setTagSubjectId(id);
                  const sub = getSubjectById(id);
                  if (sub) {
                    setTagWW(sub.defaultWeights.WW);
                    setTagPT(sub.defaultWeights.PT);
                    setTagQA(sub.defaultWeights.QA);
                  }
                }}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              >
                <SubjectOptions subjects={state.subjects} />
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Teacher</label>
            <select
              value={tagTeacherId}
              onChange={(e) => setTagTeacherId(e.target.value)}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
            >
              {state.teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.employeeId})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1d4f91]">WW (%)</label>
              <input
                type="number"
                value={tagWW}
                onChange={(e) => setTagWW(Number(e.target.value))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm text-[#0f2748]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1b6b3a]">PT (%)</label>
              <input
                type="number"
                value={tagPT}
                onChange={(e) => setTagPT(Number(e.target.value))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm text-[#0f2748]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#5b3a9a]">QA (%)</label>
              <input
                type="number"
                value={tagQA}
                onChange={(e) => setTagQA(Number(e.target.value))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm text-[#0f2748]"
              />
            </div>
          </div>
          {tagErr && <p className="text-xs font-bold text-rose-700">{tagErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowTagModal(false)}
              className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold"
            >
              Save Tagging
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Faculty Modal */}
      <Modal
        open={showTeacherModal}
        title="Add Faculty Profile"
        onClose={() => setShowTeacherModal(false)}
      >
        <form onSubmit={handleSaveTeacher} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Full Name</label>
              <input
                type="text"
                required
                value={tName}
                onChange={(e) => setTName(e.target.value)}
                placeholder="e.g. Maria Clara Reyes"
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Birthday</label>
              <input type="date" required value={tEmpId} onChange={(e) => setTEmpId(e.target.value)} className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Department</label>
              <input
                type="text"
                value={tDept}
                onChange={(e) => setTDept(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Grade Leader</label>
              <select
                value={tLeader}
                onChange={(e) => setTLeader(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              >
                <option value="">None</option>
                {gradeLevels.map((g) => (
                  <option key={g} value={g}>
                    {g} Leader
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">School Email</label>
            <input
              type="email"
              value={tEmail}
              onChange={(e) => setTEmail(e.target.value)}
              placeholder="teacher@lnhs.edu.ph"
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
            />
          </div>
          {tErr && <p className="text-xs font-bold text-rose-700">{tErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowTeacherModal(false)}
              className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold"
            >
              Add Faculty
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={showBulk} title="Bulk add subjects" onClose={() => setShowBulk(false)}>
        <div className="space-y-3 text-sm text-[#0f2748]">
          <label className="block text-xs font-bold">Category
            <select value={bulkCat} className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              onChange={(e) => { const c = e.target.value as Subject['category']; setBulkCat(c); setBulkGroup(WEIGHT_GROUPS.find((g) => g[0] === c)![1]); }}>
              <option value="Core">Core</option><option value="Applied">Applied</option><option value="Specialized">Specialized</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-bold">Grade level
              <select value={sGrade} onChange={(e) => setSGrade(e.target.value)} className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm">
                <option value="">Grade 11 and 12</option><option>Grade 11</option><option>Grade 12</option>
              </select>
            </label>
            <label className="block text-xs font-bold">Units
              <input value={sUnits} onChange={(e) => setSUnits(e.target.value)} className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm" />
            </label>
          </div>
          <label className="block text-xs font-bold">DepEd weight group (WW/PT/TA)
            <select value={bulkGroup} onChange={(e) => setBulkGroup(e.target.value)} className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm">
              {WEIGHT_GROUPS.filter((g) => g[0] === bulkCat).map(([, name, ww, pt, qa]) => <option key={name} value={name}>{`${name} (${ww}/${pt}/${qa})`}</option>)}
            </select>
          </label>
          <label className="block text-xs font-bold">One subject per line. Add a code with CODE | Title, or type the title only.
            <textarea rows={8} value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={'STAT-11 | Statistics and Probability\nEarth Science'} className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm" />
          </label>
          <p className="text-xs text-[#5a6a86]">A title on the official DepEd list always takes its DepEd weights.</p>
          {bulkSkipped.length > 0 && <p role="alert" className="text-xs font-bold text-amber-800">Skipped: {bulkSkipped.join('; ')}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowBulk(false)} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">Close</button>
            <button type="button" onClick={saveBulk} className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold">Add subjects</button>
          </div>
        </div>
      </Modal>

      {/* Add Subject Modal */}
      <Modal
        open={showSubModal}
        title="Create Subject"
        onClose={() => setShowSubModal(false)}
      >
        <form onSubmit={handleSaveSubject} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Subject Code</label>
              <input
                type="text"
                required
                value={sCode}
                onChange={(e) => setSCode(e.target.value)}
                placeholder="e.g. STAT-11"
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm text-[#0f2748]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Category</label>
              <select
                value={sCat}
                onChange={(e) => {
                  const category = e.target.value as Subject['category'];
                  setSCat(category);
                  const [, , ww, pt, qa] = WEIGHT_GROUPS.find((g) => g[0] === category)!;
                  setSWW(ww);
                  setSPT(pt);
                  setSQA(qa);
                }}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              >
                <option value="Core">Core</option>
                <option value="Applied">Applied</option>
                <option value="Specialized">Specialized</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Subject Title</label>
            <input
              type="text"
              required
              value={sTitle}
              onChange={(e) => setSTitle(e.target.value)}
              placeholder="e.g. Statistics and Probability"
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-bold text-[#334b6b]">Grade level
              <select value={sGrade} onChange={(e) => setSGrade(e.target.value)} className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm">
                <option value="">Grade 11 and 12</option><option>Grade 11</option><option>Grade 12</option>
              </select>
            </label>
            <label className="block text-xs font-bold text-[#334b6b]">Units
              <input value={sUnits} onChange={(e) => setSUnits(e.target.value)} className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm" />
            </label>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">DepEd weight group</label>
            <select
              aria-label="DepEd weight group"
              value={WEIGHT_GROUPS.find((g) => g[0] === sCat && g[2] === sWW && g[3] === sPT && g[4] === sQA)?.[1] ?? ''}
              onChange={(e) => {
                const hit = WEIGHT_GROUPS.find((g) => g[0] === sCat && g[1] === e.target.value);
                if (!hit) return;
                setSWW(hit[2]);
                setSPT(hit[3]);
                setSQA(hit[4]);
              }}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
            >
              <option value="">Custom weights</option>
              {WEIGHT_GROUPS.filter((g) => g[0] === sCat).map(([, name, ww, pt, qa]) => (
                <option key={name} value={name}>{`${name} (${ww}/${pt}/${qa})`}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1d4f91]">WW (%)</label>
              <input
                type="number"
                value={sWW}
                onChange={(e) => setSWW(Number(e.target.value))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm text-[#0f2748]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1b6b3a]">PT (%)</label>
              <input
                type="number"
                value={sPT}
                onChange={(e) => setSPT(Number(e.target.value))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm text-[#0f2748]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#5b3a9a]">QA (%)</label>
              <input
                type="number"
                value={sQA}
                onChange={(e) => setSQA(Number(e.target.value))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm text-[#0f2748]"
              />
            </div>
          </div>
          {sErr && <p className="text-xs font-bold text-rose-700">{sErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowSubModal(false)}
              className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold"
            >
              Create Subject
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Section Modal */}
      <Modal
        open={showSecModal}
        title="Add Section"
        onClose={() => setShowSecModal(false)}
      >
        <form onSubmit={handleSaveSection} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Section Name</label>
              <input
                type="text"
                required
                value={secName}
                onChange={(e) => setSecName(e.target.value)}
                placeholder="e.g. Grade 12 – Rizal"
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Grade Level</label>
              <select
                value={secGrade}
                onChange={(e) => {
                  setSecGrade(e.target.value);
                  setSecSpecs([]);
                }}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              >
                <option value="Grade 11">Grade 11</option>
                <option value="Grade 12">Grade 12</option>
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Track</label>
              <select
                value={secTrackConfig?.name ?? ''}
                onChange={(e) => {
                  setSecTrack(e.target.value);
                  setSecSpecs([]);
                }}
                className="w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm font-semibold text-[#0f2748]"
              >
                {gradeTracks.map((tr) => (
                  <option key={tr.id} value={tr.name}>
                    {tr.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <SpecPicker options={secTrackConfig?.specializations ?? []} value={secSpecs} onChange={setSecSpecs} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Room</label>
            <input
              type="text"
              value={secRoom}
              onChange={(e) => setSecRoom(e.target.value)}
              placeholder="Bldg B · Rm 205"
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
            />
          </div>
          {secErr && <p className="text-xs font-bold text-rose-700">{secErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowSecModal(false)}
              className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold"
            >
              Add Section
            </button>
          </div>
        </form>
      </Modal>
      {subTab === 'tagging' && <BulkLrn sections={state.sections} />}

    </div>
  );
};

/* ============================================================
   2. ACTIVITY LOGS WITH CALENDAR VIEW (Categorized per user name)
   ============================================================ */
export const ActivityLogsCalendarModule: React.FC = () => {
  const { state } = useSchool();
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');

  // Default to the latest month that has logs (or Dec 2026)
  const initialDate = useMemo(() => {
    const first = state.activityLogs[0]?.timestamp;
    if (first) return getLocalDateKey(first);
    return currentDate();
  }, [state.activityLogs]);

  const [monthCursor, setMonthCursor] = useState(() => {
    const [y, m] = initialDate.split('-').map(Number);
    return { year: y || 2026, month: (m || 12) - 1 };
  });
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);

  // List filters
  const [search, setSearch] = useState('');
  const [actorFilter, setActorFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const logsByDate = useMemo(() => {
    const map = new Map<string, ActivityLog[]>();
    state.activityLogs.forEach((log) => {
      const key = getLocalDateKey(log.timestamp);
      const list = map.get(key) ?? [];
      list.push(log);
      map.set(key, list);
    });
    return map;
  }, [state.activityLogs]);

  const selectedLogs = useMemo(() => {
    return (logsByDate.get(selectedDate) ?? []).sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp)
    );
  }, [logsByDate, selectedDate]);

  // Group selected date's logs by user name (actorName)
  const groupedByUser = useMemo(() => {
    const groups = new Map<
      string,
      { actorName: string; actorRole: Role; logs: ActivityLog[] }
    >();
    selectedLogs.forEach((log) => {
      const key = log.actorName;
      if (!groups.has(key)) {
        groups.set(key, { actorName: log.actorName, actorRole: log.actorRole, logs: [] });
      }
      groups.get(key)!.logs.push(log);
    });
    return Array.from(groups.values()).sort((a, b) => b.logs.length - a.logs.length);
  }, [selectedLogs]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(monthCursor.year, monthCursor.month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(monthCursor.year, monthCursor.month + 1, 0).getDate();
    const cells: Array<{ dateKey: string; day: number } | null> = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(monthCursor.month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({ dateKey: `${monthCursor.year}-${mStr}-${dStr}`, day: d });
    }
    return cells;
  }, [monthCursor]);

  const monthLabel = new Date(monthCursor.year, monthCursor.month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const actorOptions = useMemo(() => {
    return Array.from(new Set(state.activityLogs.map((l) => l.actorName))).sort();
  }, [state.activityLogs]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.activityLogs.filter((l) => {
      if (actorFilter !== 'all' && l.actorName !== actorFilter) return false;
      if (categoryFilter !== 'all' && l.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        l.actorName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
      );
    });
  }, [state.activityLogs, search, actorFilter, categoryFilter]);

  const prevMonth = () => {
    setMonthCursor((prev) =>
      prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }
    );
  };

  const nextMonth = () => {
    setMonthCursor((prev) =>
      prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Activity Logs
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            See how many users accessed the system per day and click any date to inspect activities categorized by user name.
          </p>
        </div>
        <div className="inline-flex rounded-full border border-[#d9e3f0] bg-[#eef3fa] p-1">
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition-all ${
              viewMode === 'calendar'
                ? 'bg-[#0f2748] text-white shadow-sm'
                : 'text-[#4d6282] hover:text-[#0f2748]'
            }`}
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            Calendar View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition-all ${
              viewMode === 'list'
                ? 'bg-[#0f2748] text-white shadow-sm'
                : 'text-[#4d6282] hover:text-[#0f2748]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            List / Search
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Monthly Calendar Grid */}
          <section className="gp-card overflow-hidden lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#e5ecf5] bg-gradient-to-r from-[#f8fbff] to-white px-5 py-3.5">
              <button
                type="button"
                onClick={prevMonth}
                className="rounded-lg border border-[#d5deee] bg-white p-1.5 text-[#0f2748] hover:bg-[#eef4ff]"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="font-display text-base font-extrabold text-[#0f2748]">
                {monthLabel}
              </div>
              <button
                type="button"
                onClick={nextMonth}
                className="rounded-lg border border-[#d5deee] bg-white p-1.5 text-[#0f2748] hover:bg-[#eef4ff]"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4">
              <div className="mb-2 grid grid-cols-7 text-center text-[11px] font-extrabold uppercase tracking-wide text-[#5a6a86]">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {calendarCells.map((cell, i) => {
                  if (!cell) return <div key={`empty-${i}`} className="h-20 rounded-xl bg-slate-50/60" />;
                  const dayLogs = logsByDate.get(cell.dateKey) ?? [];
                  const uniqueUsers = new Set(dayLogs.map((l) => l.actorId)).size;
                  const isSelected = cell.dateKey === selectedDate;
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => setSelectedDate(cell.dateKey)}
                      className={`flex h-20 flex-col items-start justify-between rounded-xl border p-2 text-left transition-all ${
                        isSelected
                          ? 'border-[#0f2748] bg-[#eef4ff] ring-2 ring-[#e8b93a]'
                          : dayLogs.length > 0
                          ? 'border-[#c8daf5] bg-white hover:border-[#14308f]'
                          : 'border-[#eef2f8] bg-[#fafcff] text-slate-400 hover:bg-white'
                      }`}
                    >
                      <span
                        className={`font-mono text-xs font-extrabold ${
                          isSelected
                            ? 'text-[#0f2748]'
                            : dayLogs.length > 0
                            ? 'text-[#14308f]'
                            : 'text-slate-400'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {dayLogs.length > 0 && (
                        <div className="w-full space-y-0.5">
                          <div className="truncate rounded bg-[#0f2748] px-1.5 py-0.5 text-[9.5px] font-bold text-[#fae28c]">
                            {uniqueUsers} {uniqueUsers === 1 ? 'user' : 'users'}
                          </div>
                          <div className="truncate rounded bg-[#e8f0fe] px-1.5 py-0.5 text-[9.5px] font-bold text-[#14308f]">
                            {dayLogs.length} {dayLogs.length === 1 ? 'act' : 'acts'}
                          </div>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Selected Date Categorized by User Name */}
          <section className="gp-card overflow-hidden lg:col-span-5">
            <div className="border-b border-[#e5ecf5] bg-[#0f2748] px-5 py-4 text-white">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#fae28c]">
                Activity Breakdown
              </div>
              <div className="mt-0.5 font-display text-lg font-extrabold">{selectedDate}</div>
              <div className="mt-1 text-xs text-blue-100/85">
                {groupedByUser.length} unique {groupedByUser.length === 1 ? 'user' : 'users'} ·{' '}
                {selectedLogs.length} total {selectedLogs.length === 1 ? 'activity' : 'activities'}
              </div>
            </div>

            <div className="max-h-[460px] divide-y divide-[#eef2f8] overflow-y-auto">
              {groupedByUser.length === 0 ? (
                <div className="px-5 py-12 text-center text-sm text-[#5a6a86]">
                  <Activity className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                  No user activities logged on {selectedDate}.
                </div>
              ) : (
                groupedByUser.map((group) => (
                  <div key={group.actorName} className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#eef4ff] text-xs font-extrabold text-[#14308f]">
                          {getInitials(group.actorName)}
                        </div>
                        <div>
                          <div className="text-sm font-extrabold text-[#0f2748]">
                            {group.actorName}
                          </div>
                          <span className="rounded-full bg-[#f1f5fb] px-2 py-0.5 text-[10px] font-bold uppercase text-[#4d6282]">
                            {formatRoleLabel(group.actorRole)}
                          </span>
                        </div>
                      </div>
                      <span className="rounded-full bg-[#fff3cc] px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-[#7a4a05]">
                        {group.logs.length} {group.logs.length === 1 ? 'entry' : 'entries'}
                      </span>
                    </div>

                    <ul className="mt-3 space-y-2 border-l-2 border-[#d9e3f0] pl-3.5">
                      {group.logs.map((log) => (
                        <li key={log.id} className="text-xs">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-bold text-[#14308f]">{log.action}</span>
                            <span className="font-mono text-[10px] text-[#5a6a86] tabular-nums">
                              {new Date(log.timestamp).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[#4d6282]">{log.details}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : (
        <section className="gp-card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-[#e5ecf5] bg-[#f8fbff] px-5 py-3.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#73849f]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search action, user, or details..."
                className="w-full rounded-full border border-[#d5deee] bg-white py-1.5 pr-3 pl-8 text-xs text-[#0f2748]"
              />
            </div>
            <select
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="rounded-full border border-[#d5deee] bg-white px-3 py-1.5 text-xs font-bold text-[#0f2748]"
            >
              <option value="all">All Users</option>
              {actorOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-full border border-[#d5deee] bg-white px-3 py-1.5 text-xs font-bold text-[#0f2748]"
            >
              <option value="all">All Categories</option>
              <option value="assignment">Assignment</option>
              <option value="grading">Grading</option>
              <option value="posting">Posting</option>
              <option value="term_lock">Term Lock</option>
              <option value="adviser">Adviser</option>
              <option value="learner">Learner</option>
              <option value="schedule">Schedule</option>
              <option value="monitoring">Monitoring</option>
              <option value="report">Reports</option>
              <option value="settings">Settings</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] font-extrabold text-[#1b2f52]">
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-4 py-3">User Name</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-5 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f8]">
                {filteredList.map((log) => (
                  <tr key={log.id} className="hover:bg-[#f7faff]">
                    <td className="px-5 py-2.5 font-mono text-[11px] text-[#5a6a86] whitespace-nowrap">
                      {formatDateTime(log.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-[#0f2748] whitespace-nowrap">
                      {log.actorName}
                    </td>
                    <td className="px-4 py-2.5 uppercase text-[10px] font-bold text-[#5a6a86]">
                      {formatRoleLabel(log.actorRole)}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-[#14308f] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-5 py-2.5 text-[#334b6b]">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

/* ============================================================
   3. ID GENERATOR MODULE
   ============================================================ */
export const IdGeneratorModule: React.FC = () => {
  const { state, getSectionName, recordGeneratedForm, notify } = useSchool();
  const [target, setTarget] = useState<'students' | 'teachers'>('students');
  const [sectionFilter, setSectionFilter] = useState('all');

  const students = useMemo(() => {
    return state.learners.filter(
      (l) => sectionFilter === 'all' || l.sectionId === sectionFilter
    );
  }, [state.learners, sectionFilter]);

  const handlePrint = () => {
    recordGeneratedForm({
      formType: 'ID Cards',
      title:
        target === 'students'
          ? `Student ID Sheet (${
              sectionFilter === 'all' ? 'All Sections' : getSectionName(sectionFilter)
            })`
          : 'Faculty ID Sheet',
      sectionId: sectionFilter !== 'all' ? sectionFilter : undefined,
    });
    notify('ID Sheet logged to Generated Forms.');
    window.print();
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">ID Generator</h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Generate crisp printable school ID cards with official seals and signatories.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-[#d9e3f0] bg-[#eef3fa] p-1">
            <button
              type="button"
              onClick={() => setTarget('students')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
                target === 'students' ? 'bg-[#0f2748] text-white' : 'text-[#4d6282]'
              }`}
            >
              Student IDs
            </button>
            <button
              type="button"
              onClick={() => setTarget('teachers')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
                target === 'teachers' ? 'bg-[#0f2748] text-white' : 'text-[#4d6282]'
              }`}
            >
              Faculty IDs
            </button>
          </div>
          {target === 'students' && (
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="rounded-full border border-[#cfdceb] bg-white px-3.5 py-2 text-xs font-bold text-[#0f2748]"
            >
              <option value="all">All Sections</option>
              {state.sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handlePrint}
            className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
          >
            <Printer className="h-3.5 w-3.5" />
            Print ID Sheet
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {target === 'students'
          ? students.map((l) => (
              <div
                key={l.id}
                className="print-break-inside-avoid overflow-hidden rounded-2xl border-2 border-[#0f2748] bg-white shadow-sm"
              >
                <div className="bg-gradient-to-r from-[#0f2748] to-[#1e3e72] px-4 py-3 text-center text-white">
                  <SchoolSeals order="header" size="sm" onDark className="justify-center" />
                  <div className="mt-1.5 font-display text-xs font-extrabold tracking-wide">
                    {state.meta.name}
                  </div>
                  <div className="text-[10px] text-[#fae28c]">S.Y. {state.meta.schoolYear}</div>
                </div>
                <div className="p-4 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#e8b93a] bg-[#eef4ff] font-display text-xl font-extrabold text-[#0f2748]">
                    {getInitials(`${l.firstName} ${l.lastName}`)}
                  </div>
                  <div className="mt-2.5 font-display text-sm font-extrabold text-[#0f2748]">
                    {formatLearnerFullName(l)}
{state.learnerStatuses?.[l.id] && state.learnerStatuses[l.id].status !== 'active' && (
  <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-800">
    {state.learnerStatuses[l.id].status === 'dropped' ? 'Dropped' : 'Transferred out'}
  </span>
)}
                  </div>
                  <div className="text-[11px] font-bold text-[#14308f]">
                    {getSectionName(l.sectionId)}
                  </div>
                  <div className="mt-2 space-y-0.5 rounded-xl bg-[#f5f8fd] p-2 font-mono text-[10.5px] text-[#334b6b]">
                    <div>LRN: {l.lrn}</div>
                    <div>User: {l.portalUsername}</div>
                  </div>
                  <div className="mt-2.5 border-t border-dotted border-slate-300 pt-2 text-[10px] text-[#5a6a86]">
                    Emergency: {l.guardianName} ({l.guardianContact})
                  </div>
                  <div className="mt-2 text-[10px] font-bold text-[#0f2748]">
                    {principalName(state)} · Principal
                  </div>
                </div>
              </div>
            ))
          : state.teachers.map((t) => (
              <div
                key={t.id}
                className="print-break-inside-avoid overflow-hidden rounded-2xl border-2 border-[#0f2748] bg-white shadow-sm"
              >
                <div className="bg-gradient-to-r from-[#0f2748] to-[#1e3e72] px-4 py-3 text-center text-white">
                  <SchoolSeals order="header" size="sm" onDark className="justify-center" />
                  <div className="mt-1.5 font-display text-xs font-extrabold tracking-wide">
                    {state.meta.name}
                  </div>
                  <div className="text-[10px] text-[#fae28c]">FACULTY ID · S.Y. {state.meta.schoolYear}</div>
                </div>
                <div className="p-4 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#14308f] bg-[#fff9e8] font-display text-xl font-extrabold text-[#0f2748]">
                    {getInitials(t.name)}
                  </div>
                  <div className="mt-2.5 font-display text-sm font-extrabold text-[#0f2748]">
                    {t.name}
                  </div>
                  <div className="text-[11px] font-bold text-[#14308f]">{t.department}</div>
                  {t.gradeLeaderLevel && (
                    <span className="mt-1 inline-block rounded-full bg-[#fff3cc] px-2 py-0.5 text-[10px] font-extrabold text-[#7a4a05]">
                      {t.gradeLeaderLevel} Leader
                    </span>
                  )}
                  <div className="mt-2 space-y-0.5 rounded-xl bg-[#f5f8fd] p-2 font-mono text-[10.5px] text-[#334b6b]">
                    <div>ID: {t.employeeId}</div>
                    <div>{t.email}</div>
                  </div>
                  <div className="mt-2.5 text-[10px] font-bold text-[#0f2748]">
                    {principalName(state)} · Principal
                  </div>
                </div>
              </div>
            ))}
      </div>
    </div>
  );
};

/* ============================================================
   4. COM LAB INVENTORY MODULE
   ============================================================ */
export const ComLabInventoryModule: React.FC = () => {
  const {
    state,
    addLabInventoryItem,
    updateLabInventoryItem,
    deleteLabInventoryItem,
    recordGeneratedForm,
    notify,
  } = useSchool();
  const [roomFilter, setRoomFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState<Omit<LabInventoryItem, 'id'>>({
    assetTag: '',
    name: '',
    category: 'Desktop',
    labRoom: 'ComLab 1',
    quantity: 1,
    workingCount: 1,
    status: 'Operational',
    remarks: '',
    lastChecked: new Date().toISOString().slice(0, 10),
  });

  const rooms = useMemo(
    () => Array.from(new Set(state.labInventory.map((i) => i.labRoom))).sort(),
    [state.labInventory]
  );

  const filtered = state.labInventory.filter(
    (i) => roomFilter === 'all' || i.labRoom === roomFilter
  );

  const totals = useMemo(() => {
    const total = state.labInventory.reduce((s, i) => s + i.quantity, 0);
    const working = state.labInventory.reduce((s, i) => s + i.workingCount, 0);
    const repair = state.labInventory.filter((i) => i.status === 'For Repair').length;
    return { total, working, repair };
  }, [state.labInventory]);

  const handleExport = () => {
    downloadCsv(
      'LNHS_ComLab_Inventory.csv',
      ['Asset Tag', 'Name', 'Category', 'Room', 'Quantity', 'Working', 'Status', 'Remarks', 'Last Checked'],
      filtered.map((i) => [
        i.assetTag,
        i.name,
        i.category,
        i.labRoom,
        i.quantity,
        i.workingCount,
        i.status,
        i.remarks,
        i.lastChecked,
      ])
    );
    recordGeneratedForm({
      formType: 'Lab Inventory',
      title: `Com Lab Inventory Export (${roomFilter === 'all' ? 'All Labs' : roomFilter})`,
    });
    notify('Lab inventory CSV exported.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Com Lab Inventory
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Track laboratory computers, peripherals, network gear, and repair status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            className="rounded-full border border-[#cfdceb] bg-white px-3.5 py-2 text-xs font-bold text-[#0f2748]"
          >
            <option value="all">All Rooms</option>
            {rooms.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleExport}
            className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Item
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="gp-card p-5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[#5a6a86]">
            Total Units
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-[#0f2748]">
            {totals.total}
          </div>
        </div>
        <div className="gp-card p-5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[#5a6a86]">
            Working Units
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-700">
            {totals.working}
          </div>
        </div>
        <div className="gp-card p-5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[#5a6a86]">
            Entries For Repair
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-[#c2570c]">
            {totals.repair}
          </div>
        </div>
      </div>

      <section className="gp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-xs font-extrabold text-[#1b2f52]">
                <th className="px-5 py-3">Asset Tag</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Room</th>
                <th className="px-4 py-3 text-right">Working / Qty</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f8]">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-[#f7faff]">
                  <td className="px-5 py-3 font-mono text-xs font-bold text-[#14308f]">
                    {item.assetTag}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0f2748]">{item.name}</div>
                    <div className="text-xs text-[#5a6a86]">
                      {item.category} · {item.remarks || 'No remarks'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-[#334b6b]">
                    {item.labRoom}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                    {item.workingCount} / {item.quantity}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={item.status}
                      onChange={(e) =>
                        updateLabInventoryItem(item.id, {
                          status: e.target.value as LabInventoryItem['status'],
                          lastChecked: new Date().toISOString().slice(0, 10),
                        })
                      }
                      className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                        item.status === 'Operational'
                          ? 'bg-emerald-50 text-emerald-700'
                          : item.status === 'For Repair'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      <option value="Operational">Operational</option>
                      <option value="For Repair">For Repair</option>
                      <option value="Condemned">Condemned</option>
                    </select>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => deleteLabInventoryItem(item.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Delete ${item.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={showAdd} title="Add Lab Inventory Item" onClose={() => setShowAdd(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addLabInventoryItem(form);
            setShowAdd(false);
          }}
          className="space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Asset Tag</label>
              <input
                required
                value={form.assetTag}
                onChange={(e) => setForm({ ...form, assetTag: e.target.value })}
                placeholder="LNHS-CL1-005"
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Room</label>
              <input
                required
                value={form.labRoom}
                onChange={(e) => setForm({ ...form, labRoom: e.target.value })}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Item Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. UPS Battery Backup"
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Category</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as LabInventoryItem['category'] })
                }
                className="w-full rounded-xl border border-[#cfdceb] px-2.5 py-2 text-xs"
              >
                {['Desktop', 'Laptop', 'Peripheral', 'Network', 'Furniture', 'Software'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Qty</label>
              <input
                type="number"
                min={1}
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Working</label>
              <input
                type="number"
                min={0}
                value={form.workingCount}
                onChange={(e) => setForm({ ...form, workingCount: Number(e.target.value) })}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Remarks</label>
            <input
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold"
            >
              Save Item
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

/* ============================================================
   5. REPORTS & EXPORT MODULE (With Generated Forms History)
   ============================================================ */
export const ReportsExportModule: React.FC = () => {
  const {
    state,
    activeTerm,
    getSectionName,
    getSubjectById,
    getTeacherName,
    recordGeneratedForm,
    importBackupJson,
    resetDemoData,
    notify,
  } = useSchool();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const exportGradeSummary = () => {
    const headers = ['Term', 'Section', 'LRN', 'Learner', 'Subject', 'Teacher', 'Initial', 'Final', 'Posted At'];
    const rows = state.postedGrades
      .filter((pg) => pg.termId === activeTerm)
      .map((pg) => {
        const asgn = state.assignments.find((a) => a.id === pg.assignmentId);
        const learner = state.learners.find((l) => l.id === pg.learnerId);
        const sub = asgn ? getSubjectById(asgn.subjectId) : undefined;
        return [
          pg.termId,
          asgn ? getSectionName(asgn.sectionId) : '',
          learner?.lrn ?? '',
          learner ? formatLearnerFullName(learner) : '',
          sub?.code ?? '',
          asgn ? getTeacherName(asgn.teacherId) : '',
          pg.initialGrade.toFixed(2),
          pg.finalGrade,
          formatDateTime(pg.postedAt),
        ];
      });
    downloadCsv(`LNHS_Grade_Summary_${activeTerm}.csv`, headers, rows);
    recordGeneratedForm({
      formType: 'Grade Summary',
      title: `${activeTerm} Consolidated Grade Summary CSV`,
      termId: activeTerm,
    });
    notify(`Exported ${activeTerm} Grade Summary.`);
  };

  const exportSchedules = () => {
    downloadCsv(
      'LNHS_Class_Schedules.csv',
      ['Grade Level', 'Section', 'Subject', 'Teacher', 'Day', 'Start Time', 'End Time', 'Room'],
      state.schedules.map((s) => [
        s.gradeLevel,
        getSectionName(s.sectionId),
        getSubjectById(s.subjectId)?.code ?? '',
        getTeacherName(s.teacherId),
        s.day,
        s.startTime,
        s.endTime,
        s.room,
      ])
    );
    recordGeneratedForm({
      formType: 'Class Schedule',
      title: 'Master Class Schedule Export CSV',
    });
    notify('Exported Class Schedule CSV.');
  };

  const exportCredentials = () => {
    downloadCsv(
      'LNHS_Learner_Credentials_ADMIN_ONLY.csv',
      ['Section', 'LRN', 'Learner Name', 'Portal Username', 'Portal Password', 'Guardian'],
      state.learners.map((l) => [
        getSectionName(l.sectionId),
        l.lrn,
        formatLearnerFullName(l),
        l.portalUsername,
        l.portalPin,
        l.guardianName,
      ])
    );
    recordGeneratedForm({
      formType: 'Learner Credentials',
      title: 'School-Wide Learner Credentials Directory',
    });
    notify('Exported Learner Credentials CSV.');
  };

  const exportBackupJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GradePoint_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    recordGeneratedForm({
      formType: 'School Backup',
      title: `Full JSON School Backup (${state.meta.schoolYear})`,
    });
    try { localStorage.setItem('gp_last_backup', String(Date.now())); } catch { /* storage blocked */ }
    notify('JSON backup downloaded.');
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importBackupJson(String(reader.result ?? ''));
      if (!res.ok) notify(res.error ?? 'Could not restore backup.', 'error');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
          Reports &amp; Export
        </h1>
        <p className="mt-0.5 text-sm text-[#5a6a86]">
          Generate official CSV reports, manage full school backups, and inspect every generated form record.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="gp-card flex flex-col justify-between p-5">
          <div>
            <FileSpreadsheet className="h-6 w-6 text-[#14308f]" />
            <h3 className="mt-2 font-display text-base font-extrabold text-[#0f2748]">
              {activeTerm} Grade Summary
            </h3>
            <p className="mt-1 text-xs text-[#5a6a86]">
              Consolidated CSV of all posted grades for {activeTerm}.
            </p>
          </div>
          <button
            type="button"
            onClick={exportGradeSummary}
            className="gp-btn-navy mt-4 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
          >
            <Download className="h-3.5 w-3.5" />
            Export Grades CSV
          </button>
        </div>

        <div className="gp-card flex flex-col justify-between p-5">
          <div>
            <CalendarIcon className="h-6 w-6 text-emerald-700" />
            <h3 className="mt-2 font-display text-base font-extrabold text-[#0f2748]">
              Master Class Schedule
            </h3>
            <p className="mt-1 text-xs text-[#5a6a86]">
              Export all grade-level uploaded schedules synced to teachers.
            </p>
          </div>
          <button
            type="button"
            onClick={exportSchedules}
            className="gp-btn-line mt-4 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
          >
            <Download className="h-3.5 w-3.5" />
            Export Schedule CSV
          </button>
        </div>

        <div className="gp-card flex flex-col justify-between p-5">
          <div>
            <KeyRound className="h-6 w-6 text-amber-700" />
            <h3 className="mt-2 font-display text-base font-extrabold text-[#0f2748]">
              Learner Credentials
            </h3>
            <p className="mt-1 text-xs text-[#5a6a86]">
              Admin-only export of auto-generated usernames &amp; passwords.
            </p>
          </div>
          <button
            type="button"
            onClick={exportCredentials}
            className="gp-btn-line mt-4 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
          >
            <Download className="h-3.5 w-3.5" />
            Export Accounts CSV
          </button>
        </div>
      </div>

      {/* Backup & Restore */}
      <section className="gp-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="font-display text-base font-extrabold text-[#0f2748]">
            Backup, Restore &amp; Demo Reset
          </h2>
          <p className="text-xs text-[#5a6a86]">
            Download a complete JSON snapshot of all records or restore a previous backup.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportBackupJson}
            className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
          >
            <Download className="h-3.5 w-3.5" />
            Download JSON Backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleRestoreFile}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
          >
            <Upload className="h-3.5 w-3.5" />
            Restore JSON
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo
          </button>
        </div>
      </section>

      {/* Generated Forms History */}
      <section className="gp-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#e5ecf5] px-5 py-4">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-[#14308f]" />
            <h2 className="font-display text-base font-extrabold text-[#0f2748]">
              Generated Forms &amp; Reports History
            </h2>
          </div>
          <span className="rounded-full bg-[#eef4ff] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#14308f]">
            {state.generatedForms.length} generated
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] font-extrabold text-[#1b2f52]">
                <th className="px-5 py-3">Form Type</th>
                <th className="px-4 py-3">Document Title</th>
                <th className="px-4 py-3">Term</th>
                <th className="px-4 py-3">Generated By</th>
                <th className="px-5 py-3 text-right">Date &amp; Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f8]">
              {state.generatedForms.map((f) => (
                <tr key={f.id} className="hover:bg-[#f7faff]">
                  <td className="px-5 py-3">
                    <span className="rounded-full bg-[#eef4ff] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#14308f]">
                      {f.formType}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-bold text-[#0f2748]">{f.title}</td>
                  <td className="px-4 py-3 font-mono font-bold text-[#5a6a86]">
                    {f.termId ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-[#334b6b]">{f.generatedBy}</td>
                  <td className="px-5 py-3 text-right font-mono text-[11px] text-[#5a6a86]">
                    {formatDateTime(f.generatedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={confirmReset}
        title="Reset Demo Data?"
        subtitle="This restores all Term 1–3 records, schedules, accounts, and logs to initial sample data."
        onClose={() => setConfirmReset(false)}
      >
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmReset(false)}
            className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              resetDemoData();
              setConfirmReset(false);
            }}
            className="rounded-full bg-rose-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-rose-700"
          >
            Confirm Reset
          </button>
        </div>
      </Modal>
    </div>
  );
};

/* ============================================================
   7. SETTINGS MODULE (Term 1–3 Config + Close/Reopen + School Profile)
   ============================================================ */
export const SettingsModule: React.FC = () => {
  const { state, updateTermConfig, toggleTermLock, setGradingMode, updateSchoolMeta, runAutoAttendanceSubmit, notify } =
    useSchool();

  const [termDrafts, setTermDrafts] = useState<
    Record<TermId, { label: string; shortLabel: string; semester: string; startDate: string; endDate: string; description: string }>
  >(() => {
    const out = {} as Record<TermId, { label: string; shortLabel: string; semester: string; startDate: string; endDate: string; description: string }>;
    state.terms.forEach((t) => {
      out[t.id] = {
        label: t.label,
        shortLabel: t.shortLabel,
        semester: t.semester,
        startDate: t.startDate,
        endDate: t.endDate,
        description: t.description ?? '',
      };
    });
    return out;
  });

  const [metaDraft, setMetaDraft] = useState({ ...state.meta });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
          Settings &amp; Term Configuration
        </h1>
        <p className="mt-0.5 text-sm text-[#5a6a86]">
          Configure Term 1 to Term 3 schedules, close or reopen each term for grading, and update school details.
        </p>
      </div>

      {/* Term 1–3 Configuration Cards */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-extrabold text-[#0f2748]">
          Academic Terms (Term 1 – Term 3)
        </h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {state.terms.map((term) => {
            const draft = termDrafts[term.id];
            return (
              <div
                key={term.id}
                className={`gp-card flex flex-col justify-between p-5 ${
                  term.locked ? 'border-l-4 border-l-amber-500' : 'border-l-4 border-l-emerald-500'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-extrabold text-[#14308f]">
                      {term.id}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                        term.locked
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {term.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                      {term.locked ? 'Closed / Locked' : 'Open for Grading'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-0.5 block text-[10.5px] font-bold text-[#5a6a86]">
                        Label
                      </label>
                      <input
                        value={draft.label}
                        onChange={(e) =>
                          setTermDrafts({
                            ...termDrafts,
                            [term.id]: { ...draft, label: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[#cfdceb] px-2.5 py-1.5 text-xs font-bold text-[#0f2748]"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10.5px] font-bold text-[#5a6a86]">
                        Short Code
                      </label>
                      <input
                        value={draft.shortLabel}
                        onChange={(e) =>
                          setTermDrafts({
                            ...termDrafts,
                            [term.id]: { ...draft, shortLabel: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[#cfdceb] px-2.5 py-1.5 font-mono text-xs font-bold text-[#0f2748]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-0.5 block text-[10.5px] font-bold text-[#5a6a86]">
                      Period / Description
                    </label>
                    <input
                      value={draft.description}
                      onChange={(e) =>
                        setTermDrafts({
                          ...termDrafts,
                          [term.id]: { ...draft, description: e.target.value },
                        })
                      }
                      className="w-full rounded-lg border border-[#cfdceb] px-2.5 py-1.5 text-xs text-[#334b6b]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-0.5 block text-[10.5px] font-bold text-[#5a6a86]">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={draft.startDate}
                        onChange={(e) =>
                          setTermDrafts({
                            ...termDrafts,
                            [term.id]: { ...draft, startDate: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[#cfdceb] px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10.5px] font-bold text-[#5a6a86]">
                        End Date
                      </label>
                      <input
                        type="date"
                        value={draft.endDate}
                        onChange={(e) =>
                          setTermDrafts({
                            ...termDrafts,
                            [term.id]: { ...draft, endDate: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-[#cfdceb] px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  {term.locked && term.lockedAt && (
                    <div className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[10.5px] text-amber-900">
                      Closed by <strong>{term.lockedBy ?? 'Admin'}</strong> ·{' '}
                      {formatDateTime(term.lockedAt)}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#eef2f8] pt-3">
                  <button
                    type="button"
                    onClick={() => updateTermConfig(term.id, draft)}
                    className="gp-btn-line inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Term
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleTermLock(term.id, !term.locked)}
                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold ${
                      term.locked
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-amber-600 text-white hover:bg-amber-700'
                    }`}
                  >
                    {term.locked ? (
                      <>
                        <Unlock className="h-3.5 w-3.5" />
                        Reopen
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        Close Term
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Grading Calculation Mode */}
      <section className="gp-card p-6">
        <h2 className="font-display text-base font-extrabold text-[#0f2748]">
          Grading Calculation Scale
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {(
            [
              {
                id: 'deped_transmuted',
                title: 'DepEd Transmuted (60–100)',
                desc: 'Official DepEd Order transmutation table converting initial weighted grade to final rating.',
              },
              {
                id: 'weighted_raw',
                title: 'Weighted Raw Percentage',
                desc: 'Uses exact rounded weighted percentage directly without transmutation.',
              },
            ] as Array<{ id: GradingMode; title: string; desc: string }>
          ).map((opt) => {
            const active = state.gradingMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setGradingMode(opt.id)}
                className={`rounded-2xl border p-4 text-left transition-all ${
                  active
                    ? 'border-[#14308f] bg-[#eef4ff] ring-2 ring-[#e8b93a]'
                    : 'border-[#d9e3f0] bg-white hover:border-[#14308f]'
                }`}
              >
                <div className="text-sm font-extrabold text-[#0f2748]">{opt.title}</div>
                <div className="mt-1 text-xs text-[#5a6a86]">{opt.desc}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* School Profile */}
      <section className="gp-card p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-extrabold text-[#0f2748]">
            School Profile
          </h2>
          <button
            type="button"
            onClick={() => {
              const { adminAvatarDataUrl: _photo, ...patch } = metaDraft;
              if ((patch.schoolYearEnd ?? '2027-04-08') <= (patch.schoolYearStart ?? '2026-06-08')) {
                notify('The school year must end after it starts.', 'warning');
                return;
              }
              updateSchoolMeta(patch);
            }}
            className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
          >
            <Save className="h-3.5 w-3.5" />
            Save Profile
          </button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#5a6a86]">School Name</label>
            <input
              value={metaDraft.name}
              onChange={(e) => setMetaDraft({ ...metaDraft, name: e.target.value })}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#5a6a86]">Division</label>
            <input
              value={metaDraft.division}
              onChange={(e) => setMetaDraft({ ...metaDraft, division: e.target.value })}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#5a6a86]">Region</label>
            <input
              value={metaDraft.region}
              onChange={(e) => setMetaDraft({ ...metaDraft, region: e.target.value })}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#5a6a86]">School ID</label>
            <input
              value={metaDraft.schoolId}
              onChange={(e) => setMetaDraft({ ...metaDraft, schoolId: e.target.value })}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#5a6a86]">School Year</label>
            <input
              value={metaDraft.schoolYear}
              onChange={(e) => setMetaDraft({ ...metaDraft, schoolYear: e.target.value })}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
            />
          </div>
        </div>
      </section>

      {/* Monthly Attendance Deadline & DLL Week Settings */}
      <section className="gp-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#0f2748]">
              School Year &amp; Attendance Deadline
            </h2>
            <p className="mt-0.5 text-xs text-[#5a6a86]">
              Teachers and advisers receive a dashboard reminder before the deadline; unsubmitted attendance sheets auto-submit after the deadline day.
            </p>
          </div>
          <button
            type="button"
            onClick={() => runAutoAttendanceSubmit()}
            className="gp-btn-line rounded-full px-4 py-2 text-xs font-extrabold"
          >
            Run Auto-Submit Now
          </button>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#5a6a86]">
              Deadline Day of Month (1–31)
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={metaDraft.attendanceDeadlineDay ?? 30}
              onChange={(e) =>
                setMetaDraft({
                  ...metaDraft,
                  attendanceDeadlineDay: Math.min(31, Math.max(1, Number(e.target.value) || 30)),
                })
              }
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm font-bold text-[#0f2748]"
            />
          </div>
          <label className="block text-xs font-bold text-[#5a6a86]">
            First day of school year (Week #1)
            <input
              type="date"
              value={metaDraft.schoolYearStart ?? '2026-06-08'}
              onChange={(e) => setMetaDraft({ ...metaDraft, schoolYearStart: e.target.value || undefined })}
              className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm font-bold text-[#0f2748]"
            />
          </label>
          <label className="block text-xs font-bold text-[#5a6a86]">
            Last day of school year (last week)
            <input
              type="date"
              value={metaDraft.schoolYearEnd ?? '2027-04-08'}
              onChange={(e) => setMetaDraft({ ...metaDraft, schoolYearEnd: e.target.value || undefined })}
              className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm font-bold text-[#0f2748]"
            />
          </label>
          <p className="self-end text-xs font-bold text-[#0f2748]">
            DLL today: week {schoolWeek(metaDraft.schoolYearStart, metaDraft.schoolYearEnd).week} of{' '}
            {schoolWeek(metaDraft.schoolYearStart, metaDraft.schoolYearEnd).total}. Press Save to apply.
          </p>
          <div className="flex items-end">
            <label className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#d5deee] bg-[#f8fbff] px-3.5 py-2.5 text-xs font-bold text-[#0f2748]">
              <input
                type="checkbox"
                checked={metaDraft.attendanceAutoSubmit !== false}
                onChange={(e) =>
                  setMetaDraft({ ...metaDraft, attendanceAutoSubmit: e.target.checked })
                }
                className="h-4 w-4 rounded border-[#cfdceb] text-[#14308f]"
              />
              Auto-submit after deadline
            </label>
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => {
              const { adminAvatarDataUrl: _photo, ...patch } = metaDraft;
              if ((patch.schoolYearEnd ?? '2027-04-08') <= (patch.schoolYearStart ?? '2026-06-08')) {
                notify('The school year must end after it starts.', 'warning');
                return;
              }
              updateSchoolMeta(patch);
            }}
            className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
          >
            <Save className="h-3.5 w-3.5" />
            Save Deadline Settings
          </button>
        </div>
      </section>
    </div>
  );
};

/* ============================================================
   8. USER MANAGEMENT MODULE (Learner Auto-Generated Accounts + Faculty + Role Matrix)
   ============================================================ */
export const UserManagementModule: React.FC<{
  initialSubTab?: 'learners' | 'faculty' | 'roles';
}> = ({ initialSubTab }) => {
  const {
    state,
    getSectionName,
    addLearner,
    addTeacher,
    setTeacherGradeLeader,
    setTeacherShsCoordinator,
    regenerateLearnerCredentials,
    generateSectionCredentials,
    deleteTeacher,
    deleteTeachers,
    deleteLearners,
    teacherDeleteBlock,
    deleteLearner,
    setLearnerSpecialization,
    recordGeneratedForm,
    notify,
    setTeacherTitle,
  } = useSchool();

  const [subTab, setSubTab] = useState<'learners' | 'faculty' | 'roles'>(
    initialSubTab ?? 'learners'
  );
  const [sectionFilter, setSectionFilter] = useState('all');

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);
  const [search, setSearch] = useState('');
  const [showAllPasswords, setShowAllPasswords] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Enroll Learner Modal
  const [showEnroll, setShowEnroll] = useState(false);
  const [lForm, setLForm] = useState({
    lrn: '',
    firstName: '',
    lastName: '',
    middleInitial: '',
    birthDate: '',
    gender: 'Female' as 'Male' | 'Female',
    sectionId: state.sections[0]?.id ?? '',
    specialization: '',
    guardianName: '',
    guardianRelation: 'Mother',
    guardianContact: '',
  });
  const [lErr, setLErr] = useState('');

  // Add Faculty Modal
  const [showAddTeacher, setShowAddTeacher] = useState(false);
  const [tName, setTName] = useState('');
  const [tEmpId, setTEmpId] = useState('');
  const [tDept, setTDept] = useState('Senior High School');
  const [tEmail, setTEmail] = useState('');
  const [tErr, setTErr] = useState('');

  const filteredLearners = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.learners
      .filter((l) => sectionFilter === 'all' || l.sectionId === sectionFilter)
      .filter((l) => {
        if (!q) return true;
        return (
          formatLearnerFullName(l).toLowerCase().includes(q) ||
          l.portalUsername.toLowerCase().includes(q) ||
          l.lrn.includes(q)
        );
      })
      .sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [state.learners, sectionFilter, search]);

  const learnerPick = useSelection(filteredLearners.map((l) => l.id));

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (username: string, password: string, name: string) => {
    try {
      await navigator.clipboard.writeText(
        `GradePoint Portal Login — ${name}\nUsername: ${username}\nPassword: ${password}`
      );
      notify(`Copied credentials for ${name}.`);
    } catch {
      notify(`User: ${username} / Pass: ${password}`, 'info');
    }
  };

  const handlePrintSlips = () => {
    recordGeneratedForm({
      formType: 'Learner Credentials',
      title: `Printable Learner Login Slips (${
        sectionFilter === 'all' ? 'All Sections' : getSectionName(sectionFilter)
      })`,
      sectionId: sectionFilter !== 'all' ? sectionFilter : undefined,
    });
    window.print();
  };

  const [facultyGroup, setFacultyGroup] = useState('Grade 11');
  const inGroup = (teacherId: string, group: string) => {
    if (group === 'All') return true;
    const advised = state.advisers.filter((a) => a.teacherId === teacherId).map((a) => a.sectionId);
    const taught = state.assignments.filter((a) => a.teacherId === teacherId && a.active).map((a) => a.sectionId);
    if (group === 'Subject Teachers') return taught.length > 0 && advised.length === 0;
    const leader = state.teachers.find((t) => t.id === teacherId)?.gradeLeaderLevel;
    const levels = state.sections.filter((s) => advised.includes(s.id) || taught.includes(s.id)).map((s) => s.gradeLevel);
    if (group === 'No Class Yet') return !leader && levels.length === 0;
    return leader === group || levels.includes(group);
  };

  const facultyShown = state.teachers.filter((t) => inGroup(t.id, facultyGroup));
  const facultyPick = useSelection(facultyShown.map((t) => t.id));
  const [deleting, setDeleting] = useState('');

  const deleteSelectedFaculty = async () => {
    const chosen = facultyShown.filter((t) => facultyPick.selected.includes(t.id));
    if (!window.confirm(`Delete ${chosen.length} faculty account(s)? Their logins, adviser roles and class tags will be removed. This cannot be undone.`)) return;
    const done: string[] = [];
    const failed: string[] = [];
    for (const [i, t] of chosen.entries()) {
      setDeleting(`Deleting ${i + 1} of ${chosen.length}…`);
      const error = teacherDeleteBlock(t.id) || (await removeFacultyLogin(t));
      if (error) failed.push(`${t.name}: ${error}`);
      else done.push(t.id);
    }
    setDeleting('');
    if (done.length) deleteTeachers(done);
    facultyPick.clear();
    if (failed.length) window.alert(`Not deleted:\n${failed.join('\n')}`);
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            User Management
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Auto-generated Learner usernames (non-LRN) and passwords, Faculty Grade Leader roles, and access control matrix.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'learners' && (
            <>
              <button
                type="button"
                onClick={handlePrintSlips}
                className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Slips
              </button>
              <button
                type="button"
                onClick={() => {
                  setLErr('');
                  setShowEnroll(true);
                }}
                className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Enroll Learner
              </button>
            </>
          )}
          {subTab === 'faculty' && (
            <button
              type="button"
              onClick={() => {
                setTErr('');
                setShowAddTeacher(true);
              }}
              className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Faculty
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="no-print flex flex-wrap gap-1.5 rounded-2xl border border-[#d9e3f0] bg-[#eef3fa] p-1.5">
        {[
          { id: 'learners', label: 'Learner Accounts (Auto-Generated)', icon: KeyRound },
          { id: 'faculty', label: 'Faculty Accounts', icon: Users },
          { id: 'roles', label: 'Role Access Matrix', icon: ShieldCheck },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as 'learners' | 'faculty' | 'roles')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                active
                  ? 'bg-[#0f2748] text-white shadow-sm'
                  : 'text-[#4d6282] hover:bg-white/60 hover:text-[#0f2748]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* LEARNER AUTO-GENERATED ACCOUNTS */}
      {subTab === 'learners' && (
        <>
          <div className="no-print flex items-start gap-2.5 rounded-2xl border border-[#c8daf5] bg-[#eef4ff] px-4 py-3 text-xs text-[#1b2f52]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#14308f]" />
            <div>
              <strong>Restricted Credential Access:</strong> Only <strong>School Admin</strong> and each learner&apos;s <strong>Section Adviser</strong> can view, copy, or regenerate auto-generated usernames and passwords. Non-adviser Subject Teachers cannot access this list.
            </div>
          </div>

          <section className="no-print gp-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#e5ecf5] bg-[#f8fbff] px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sectionFilter}
                  onChange={(e) => setSectionFilter(e.target.value)}
                  className="rounded-full border border-[#d5deee] bg-white px-3 py-1.5 text-xs font-bold text-[#0f2748]"
                >
                  <option value="all">All Sections ({state.learners.length})</option>
                  {state.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <div className="relative w-56">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#73849f]" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search learner or username..."
                    className="w-full rounded-full border border-[#d5deee] bg-white py-1.5 pr-3 pl-8 text-xs"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAllPasswords((v) => !v)}
                  className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold"
                >
                  {showAllPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showAllPasswords ? 'Hide Passwords' : 'Show All Passwords'}
                </button>
                {learnerPick.selected.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!window.confirm(`Delete ${learnerPick.selected.length} learner account(s)? This cannot be undone.`)) return;
                      deleteLearners(learnerPick.selected);
                      learnerPick.clear();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete selected ({learnerPick.selected.length})
                  </button>
                )}
                {sectionFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => generateSectionCredentials(sectionFilter)}
                    className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Regenerate Section
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-xs font-extrabold text-[#1b2f52]">
                    <th className="px-5 py-3">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" className="h-4 w-4 accent-[#14308f]" checked={learnerPick.all} onChange={learnerPick.toggleAll} aria-label="Select all learners" />
                        Learner
                      </label>
                    </th>
                    <th className="px-4 py-3">Section &amp; Specialization</th>
                    <th className="px-4 py-3">Auto Username</th>
                    <th className="px-4 py-3">Password</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2f8]">
                  {filteredLearners.map((l) => {
                    const visible = showAllPasswords || Boolean(revealedIds[l.id]);
  return (
                      <tr key={l.id} className="hover:bg-[#f7faff]">
                        <td className="px-5 py-3">
                          <input type="checkbox" className="float-left mt-1 mr-3 h-4 w-4 accent-[#14308f]" checked={learnerPick.has(l.id)} onChange={() => learnerPick.toggle(l.id)} aria-label={`Select ${formatLearnerFullName(l)}`} />
                          <div className="font-bold text-[#0f2748]">
                            {formatLearnerFullName(l)}
{state.learnerStatuses?.[l.id] && state.learnerStatuses[l.id].status !== 'active' && (
  <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-800">
    {state.learnerStatuses[l.id].status === 'dropped' ? 'Dropped' : 'Transferred out'}
  </span>
)}
                          </div>
                          <div className="font-mono text-[10.5px] text-[#5a6a86]">
                            LRN (ID only): {l.lrn}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-[#334b6b]">
                          {getSectionName(l.sectionId)}
                          <SpecSelect section={state.sections.find((s) => s.id === l.sectionId)} value={l.specialization ?? ''}
                            onChange={(v) => setLearnerSpecialization(l.id, v)} label={`Specialization of ${formatLearnerFullName(l)}`}
                            className="mt-1 block max-w-[200px] rounded-lg border border-[#cfdceb] bg-white px-2 py-1 text-xs font-bold text-[#0f2748]" />
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-extrabold text-[#14308f]">
                          {l.portalUsername}
                        </td>
                        <td className="px-4 py-3">
                          <div className="inline-flex items-center gap-2">
                            <span className="font-mono text-xs font-extrabold tracking-widest text-[#0f2748]">
                              {visible ? l.portalPin : '••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleReveal(l.id)}
                              className="rounded p-1 text-[#5a6a86] hover:bg-[#eef3fa]"
                              aria-label={visible ? 'Hide password' : 'Show password'}
                            >
                              {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(l.portalUsername, l.portalPin, formatLearnerFullName(l))
                            }
                            className="mr-2 inline-flex items-center gap-1 rounded-full bg-[#eef4ff] px-3 py-1 text-xs font-bold text-[#14308f] hover:bg-[#dbe8fb]"
                          >
                            <Copy className="h-3 w-3" />
                            Copy
                          </button>
                          <button
                            type="button"
                            onClick={() => regenerateLearnerCredentials(l.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#d5deee] bg-white px-3 py-1 text-xs font-bold text-[#4d6282] hover:text-[#0f2748]"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Regenerate
                          </button>
                          <button
                            type="button"
                            onClick={() => window.confirm(`Delete the account of ${formatLearnerFullName(l)}? This cannot be undone.`) && deleteLearner(l.id)}
                            className="ml-2 inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Printable slips */}
          <div className="print-only">
            <h2 className="mb-4 text-center font-display text-lg font-bold text-[#0f2748]">
              {state.meta.name} — Learner Portal Login Slips
            </h2>
            <div className="grid grid-cols-2 gap-4">
              {filteredLearners.map((l) => (
                <div
                  key={l.id}
                  className="print-break-inside-avoid border border-dashed border-slate-400 p-4 text-xs"
                >
                  <div className="font-display text-sm font-bold text-[#0f2748]">
                    GRADE POINT Portal Access
                  </div>
                  <div className="text-slate-600">
                    {getSectionName(l.sectionId)} · S.Y. {state.meta.schoolYear}
                  </div>
                  <div className="mt-2 font-bold text-[#0f2748]">
                    {formatLearnerFullName(l)}
{state.learnerStatuses?.[l.id] && state.learnerStatuses[l.id].status !== 'active' && (
  <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-800">
    {state.learnerStatuses[l.id].status === 'dropped' ? 'Dropped' : 'Transferred out'}
  </span>
)}
                  </div>
                  <div className="mt-1 font-mono font-bold">Username: {l.portalUsername}</div>
                  <div className="font-mono font-bold tracking-widest">
                    Password: {l.portalPin}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* FACULTY ACCOUNTS */}
      {subTab === 'faculty' && (
        <section className="gp-card overflow-hidden">
          <BulkFaculty />
          <BulkFacultyLogins teachers={state.teachers} />
          <div className="flex flex-wrap items-center gap-2 border-b border-[#e5ecf5] px-5 py-3">
            <label htmlFor="faculty-group" className="text-xs font-extrabold text-[#1b2f52]">Grade level</label>
            <select id="faculty-group" value={facultyGroup} onChange={(e) => setFacultyGroup(e.target.value)}
              className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm font-bold text-[#0f2748]">
              {['Grade 11', 'Grade 12', 'Subject Teachers', 'No Class Yet', 'All'].map((g) => (
                <option key={g} value={g}>{g === 'All' ? 'All teachers' : g} ({state.teachers.filter((t) => inGroup(t.id, g)).length})</option>
              ))}
            </select>
            {facultyPick.selected.length > 0 && (
              <button type="button" disabled={Boolean(deleting)} onClick={() => void deleteSelectedFaculty()}
                className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50">
                <Trash2 className="h-3.5 w-3.5" />
                {deleting || `Delete selected (${facultyPick.selected.length})`}
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-xs font-extrabold text-[#1b2f52]">
                  <th className="px-5 py-3">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" className="h-4 w-4 accent-[#14308f]" checked={facultyPick.all} onChange={facultyPick.toggleAll} aria-label="Select all faculty" />
                      Employee ID
                    </label>
                  </th>
                  <th className="px-4 py-3">Name &amp; Email</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-3 py-3">Position</th>
                  <th className="px-3 py-3">Designation</th>
                  <th className="px-4 py-3">Adviser Section</th>
                  <th className="px-4 py-3">Grade Leader</th>
                  <th className="px-4 py-3 text-center">SHS Coord.</th>
                  <th className="px-5 py-3 text-right">Classes</th>
                  <th className="px-4 py-3">Code Login</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f8]">
                {facultyShown.map((t, index) => {
                  const advised = state.advisers.filter((a) => a.teacherId === t.id).map((a) => getSectionName(a.sectionId)).join(', ');
                  const classes = state.assignments.filter(
                    (a) => a.teacherId === t.id && a.active
                  ).length;
                  return (
                    <tr key={t.id} className="hover:bg-[#f7faff]">
                      <td className="px-5 py-3 font-mono text-xs font-extrabold text-[#14308f]">
                        <label className="flex items-center gap-2">
                          <input type="checkbox" className="h-4 w-4 accent-[#14308f]" checked={facultyPick.has(t.id)} onChange={() => facultyPick.toggle(t.id)} aria-label={`Select ${t.name}`} />
                          <span className="text-[#5a6a86]">{index + 1}.</span> {t.employeeId}
                        </label>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#0f2748]">{t.name}</div>
                        <div className="text-xs text-[#5a6a86]">{t.email}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#334b6b]">{t.department}</td>
                      {(['position', 'designation'] as const).map((key) => (
                        <td key={key} className="px-3 py-3">
                          <input key={t[key] ?? ''} defaultValue={t[key] ?? ''} aria-label={`${key} of ${t.name}`}
                            onBlur={(e) => { if (e.target.value.trim() !== (t[key] ?? '')) setTeacherTitle(t.id, { [key]: e.target.value.trim() || undefined }); }}
                            className="w-32 rounded-lg border border-[#cfdceb] bg-white px-2 py-1 text-xs text-[#0f2748]" />
                        </td>
                      ))}
                      <td className="px-4 py-3 text-xs font-semibold text-[#0f2748]">
                        {advised || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={t.gradeLeaderLevel ?? ''}
                          onChange={(e) => setTeacherGradeLeader(t.id, e.target.value)}
                          className="rounded-lg border border-[#cfdceb] bg-white px-2.5 py-1 text-xs font-bold text-[#0f2748]"
                        >
                          <option value="">None</option>
                          <option value="Grade 11">Grade 11</option>
                          <option value="Grade 12">Grade 12</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(t.isShsCoordinator)}
                          onChange={(e) => setTeacherShsCoordinator(t.id, e.target.checked)}
                          aria-label={`SHS Coordinator for ${t.name}`}
                          className="h-4 w-4 accent-[#14308f]"
                        />
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-bold text-[#0f2748]">
                        {classes}
                      </td>
                      <td className="px-4 py-3">
                        <FacultyLoginControls teacher={t} />
                        <DeleteFacultyButton teacher={t} blocked={teacherDeleteBlock(t.id)} onDelete={() => deleteTeacher(t.id)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ROLE ACCESS MATRIX */}
      {subTab === 'roles' && (
        <section className="gp-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] font-extrabold text-[#1b2f52]">
                  <th className="px-5 py-3">Capability</th>
                  <th className="px-3 py-3 text-center">Admin</th>
                  <th className="px-3 py-3 text-center">Grade Leader</th>
                  <th className="px-3 py-3 text-center">Section Adviser</th>
                  <th className="px-3 py-3 text-center">Subject Teacher</th>
                  <th className="px-3 py-3 text-center">Learner / Parent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f8]">
                {[
                  ['Configure & Close Term 1–3', 'Yes', '—', '—', '—', '—'],
                  ['Upload Class Schedules (CSV)', 'Yes', 'Yes (Own Grade)', '—', '—', '—'],
                  ['View & Print Own Schedule', 'Yes', 'Yes', 'Yes', 'Yes', '—'],
                  ['Edit Class Record & Scores', 'Yes (All)', 'Own Classes', 'Own Classes', 'Own Classes', '—'],
                  ['View Auto Learner Usernames & Passwords', 'Yes (All)', '—', 'Yes (Own Section)', 'No', 'Own Only'],
                  ['Regenerate Learner Credentials', 'Yes (All)', '—', 'Yes (Own Section)', 'No', '—'],
                  ['Activity Logs Calendar (By Name)', 'Yes', '—', '—', '—', '—'],
                  ['View SF9 Report Card (T1–T3)', 'Yes', '—', 'Yes (Read-only)', '—', 'Own Only'],
                ].map(([cap, ...vals]) => (
                  <tr key={cap} className="hover:bg-[#f7faff]">
                    <td className="px-5 py-3 font-bold text-[#0f2748]">{cap}</td>
                    {vals.map((v, i) => (
                      <td
                        key={i}
                        className={`px-3 py-3 text-center font-bold ${
                          v.startsWith('Yes')
                            ? 'text-emerald-700'
                            : v === 'No'
                            ? 'text-rose-700'
                            : 'text-[#5a6a86]'
                        }`}
                      >
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Enroll Learner Modal */}
      <Modal
        open={showEnroll}
        title="Enroll New Learner"
        subtitle="A unique non-LRN username and password will be auto-generated immediately."
        onClose={() => setShowEnroll(false)}
      >
        <BulkLearners sectionIds={state.sections.map((x) => x.id)} />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const res = addLearner(lForm);
            if (!res.ok) {
              setLErr(res.error ?? 'Could not enroll learner.');
              return;
            }
            setLForm({
              ...lForm,
              lrn: '',
              firstName: '',
              lastName: '',
              middleInitial: '',
              birthDate: '',
              guardianName: '',
              guardianContact: '',
            });
            setLErr('');
            setShowEnroll(false);
          }}
          className="space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Official LRN</label>
              <input
                value={lForm.lrn}
                onChange={(e) => setLForm({ ...lForm, lrn: e.target.value })}
                placeholder="12 digits (optional)"
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Section</label>
              <select
                value={lForm.sectionId}
                onChange={(e) => setLForm({ ...lForm, sectionId: e.target.value, specialization: '' })}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              >
                {state.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <SpecSelect section={state.sections.find((s) => s.id === lForm.sectionId)} value={lForm.specialization}
            onChange={(v) => setLForm({ ...lForm, specialization: v })} />
          <div className="grid grid-cols-5 gap-2">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">First Name</label>
              <input
                required
                value={lForm.firstName}
                onChange={(e) => setLForm({ ...lForm, firstName: e.target.value })}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              />
            </div>
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Last Name</label>
              <input
                required
                value={lForm.lastName}
                onChange={(e) => setLForm({ ...lForm, lastName: e.target.value })}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Middle Name</label>
              <input
                value={lForm.middleInitial}
                onChange={(e) => setLForm({ ...lForm, middleInitial: e.target.value })}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Birthdate</label>
            <input
              type="date"
              value={lForm.birthDate}
              onChange={(e) => setLForm({ ...lForm, birthDate: e.target.value })}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Guardian Name</label>
              <input
                value={lForm.guardianName}
                onChange={(e) => setLForm({ ...lForm, guardianName: e.target.value })}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Guardian Contact</label>
              <input
                value={lForm.guardianContact}
                onChange={(e) => setLForm({ ...lForm, guardianContact: e.target.value })}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              />
            </div>
          </div>
          {lErr && <p className="text-xs font-bold text-rose-700">{lErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowEnroll(false)}
              className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold"
            >
              Enroll &amp; Auto-Generate
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Faculty Modal */}
      <Modal
        open={showAddTeacher}
        title="Add Faculty Account"
        onClose={() => setShowAddTeacher(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const res = addTeacher({
              name: tName,
              employeeId: '',
              birthDate: tEmpId,
              department: tDept,
              email: tEmail,
            });
            if (!res.ok) {
              setTErr(res.error ?? 'Could not add faculty.');
              return;
            }
            setTName('');
            setTEmpId('');
            setTEmail('');
            setTErr('');
            setShowAddTeacher(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Full Name</label>
            <input
              required
              value={tName}
              onChange={(e) => setTName(e.target.value)}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Birthday</label>
              <input type="date" required value={tEmpId} onChange={(e) => setTEmpId(e.target.value)} className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Department</label>
              <input
                value={tDept}
                onChange={(e) => setTDept(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              />
            </div>
          </div>
          {tErr && <p className="text-xs font-bold text-rose-700">{tErr}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddTeacher(false)}
              className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold"
            >
              Add Faculty
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
