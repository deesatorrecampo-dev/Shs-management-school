import { DeleteScheduleButton } from '../DeleteScheduleButton';
import { LisEnrollmentReport } from '../LisEnrollmentReport';
import { buildSf4Rows } from '../../utils/sf4';
import { termsInMonth } from '../../utils/terms';
import { learnerSpec, sectionSpecLabel, sectionSpecs } from '../../utils/tracks';
import { todayIso } from '../../utils/today';
import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileCheck2,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { Modal } from '../Modal';
import { SchoolSeals } from '../SchoolSeals';
import { ClassScheduleModule } from './TeachingModules';
import { SchedulerDashboard } from './SchedulerDashboard';
import {
  JdvpProgramType,
  JdvpRecord,
  JdvpStatus,
  NcStatus,
} from '../../types/school';
import { downloadCsv, formatDateTime, formatLearnerFullName } from '../../utils/grading';

const SCHOOL_MONTHS = [
  { key: '2026-06', label: 'Jun 2026' },
  { key: '2026-07', label: 'Jul 2026' },
  { key: '2026-08', label: 'Aug 2026' },
  { key: '2026-09', label: 'Sep 2026' },
  { key: '2026-10', label: 'Oct 2026' },
  { key: '2026-11', label: 'Nov 2026' },
  { key: '2026-12', label: 'Dec 2026' },
  { key: '2027-01', label: 'Jan 2027' },
  { key: '2027-02', label: 'Feb 2027' },
  { key: '2027-03', label: 'Mar 2027' },
  { key: '2027-04', label: 'Apr 2027' },
];

function computeScheduleHoursPerWeek(startTime: string, endTime: string, dayCount: number): number {
  const parse = (t: string): number | null => {
    const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!m) return null;
    let h = Number(m[1]);
    const min = Number(m[2]);
    const ap = m[3].toUpperCase();
    if (ap === 'PM' && h < 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
    return h * 60 + min;
  };
  const s = parse(startTime);
  const e = parse(endTime);
  const perMeeting = s !== null && e !== null && e > s ? (e - s) / 60 : 1;
  return perMeeting * Math.max(1, dayCount);
}

/* ============================================================
   1. GRADE LEADER / SHS COORDINATOR ITL POSTING CONSOLE
   ============================================================ */
interface ItlPostingModuleProps {
  scopeGradeLevel?: string; // undefined = all grades (Admin / SHS Coordinator)
  actorTeacherId?: string;
  onOpenScheduleForTeacher?: (teacherId: string) => void;
  initialView?: 'post' | 'builder';
}

export const ItlPostingModule: React.FC<ItlPostingModuleProps> = ({
  scopeGradeLevel,
  actorTeacherId,
  initialView = 'post',
}) => {
  const {
    state,
    getSectionName,
    getSubjectById,
    postTeacherItl,
    postMultipleTeacherItls,
    unpostTeacherItl,
    deleteTeacherSchedule,
    addAdminLoad,
    deleteAdminLoad,
  } = useSchool();

  const [subView, setSubView] = useState<'post' | 'builder'>(initialView);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(state.teachers[0]?.id ?? '');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [gradeFilter, setGradeFilter] = useState<string>(scopeGradeLevel ?? 'all');
  const [remarks, setRemarks] = useState('');
  const [newDesig, setNewDesig] = useState('');
  const [newDesigHrs, setNewDesigHrs] = useState('120');

  const visibleTeachers = useMemo(() => {
    const effective = scopeGradeLevel ?? (gradeFilter === 'all' ? undefined : gradeFilter);
    if (!effective) return state.teachers;
    return state.teachers.filter((t) => {
      const teachesLevel = state.assignments.some(
        (a) =>
          a.teacherId === t.id &&
          state.sections.find((s) => s.id === a.sectionId)?.gradeLevel === effective
      );
      const hasSched = state.schedules.some(
        (sc) => sc.teacherId === t.id && sc.gradeLevel === effective
      );
      return teachesLevel || hasSched || t.gradeLeaderLevel === effective;
    });
  }, [state.teachers, state.assignments, state.sections, state.schedules, scopeGradeLevel, gradeFilter]);

  const activeTeacher =
    visibleTeachers.find((t) => t.id === selectedTeacherId) ??
    visibleTeachers[0] ??
    state.teachers[0];

  const getTeacherItlSummary = (teacherId: string) => {
    const scheds = state.schedules.filter((s) => s.teacherId === teacherId);
    let teachingSyHrs = 0;
    scheds.forEach((s) => {
      const dayCount = s.days?.length || (s.day.includes('Mon–Fri') ? 5 : s.day.includes('–') ? 4 : 1);
      teachingSyHrs += computeScheduleHoursPerWeek(s.startTime, s.endTime, dayCount) * 40;
    });
    const adminItems = state.adminLoads.filter((a) => a.teacherId === teacherId);
    const adminSyHrs = adminItems.reduce((sum, a) => sum + (a.syHours || 0), 0);
    const post = state.itlPosts.find((p) => p.teacherId === teacherId);
    return { scheds, adminItems, teachingSyHrs, adminSyHrs, grandTotal: teachingSyHrs + adminSyHrs, post };
  };

  const activeSummary = activeTeacher ? getTeacherItlSummary(activeTeacher.id) : null;
  const postedCount = visibleTeachers.filter(
    (t) => state.itlPosts.find((p) => p.teacherId === t.id)?.status === 'posted'
  ).length;

  return (
    <div className="gp-itl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Teaching Loads &amp; ITLs
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            {scopeGradeLevel
              ? `Create schedules, check cross-grade conflicts, and post Individual Teaching Loads (ITL) for ${scopeGradeLevel} teachers.`
              : 'Create schedules, check cross-grade conflicts, and post Individual Teaching Loads (ITL) across all SHS faculty.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-[#d5deee] bg-[#eef3fa] p-1">
            <button
              type="button"
              onClick={() => setSubView('post')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-all ${
                subView === 'post'
                  ? 'bg-[#0f2748] text-[#fae28c] shadow-sm'
                  : 'text-[#4d6282] hover:text-[#0f2748]'
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              Post &amp; Send ITLs
            </button>
            <button
              type="button"
              onClick={() => setSubView('builder')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-all ${
                subView === 'builder'
                  ? 'bg-[#0f2748] text-[#fae28c] shadow-sm'
                  : 'text-[#4d6282] hover:text-[#0f2748]'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Schedule Builder &amp; Conflicts
            </button>
          </div>
          {!scopeGradeLevel && subView === 'post' && (
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
            >
              <option value="all">All Grade Levels</option>
              <option value="Grade 11">Grade 11</option>
              <option value="Grade 12">Grade 12</option>
            </select>
          )}
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800">
            {postedCount} / {visibleTeachers.length} Posted
          </span>
        </div>
      </div>

      {subView === 'builder' ? (
        <SchedulerDashboard
          scopeGradeLevel={scopeGradeLevel}
          actorTeacherId={actorTeacherId}
          isAdmin={!actorTeacherId}
        />
      ) : (
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Teacher List */}
        <div className="gp-card overflow-hidden lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5ecf5] bg-[#f6f9fe] px-4 py-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#334b6b]">
              <input
                type="checkbox"
                checked={
                  visibleTeachers.length > 0 &&
                  visibleTeachers.every((t) => checkedIds.includes(t.id))
                }
                onChange={(e) => {
                  if (e.target.checked) {
                    setCheckedIds(visibleTeachers.map((t) => t.id));
                  } else {
                    setCheckedIds([]);
                  }
                }}
                className="h-3.5 w-3.5 accent-[#14308f]"
              />
              Select All ({visibleTeachers.length})
            </label>
            <button
              type="button"
              disabled={checkedIds.length === 0}
              onClick={() => {
                postMultipleTeacherItls(checkedIds, remarks);
                setCheckedIds([]);
              }}
              className="gp-btn-gold inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold disabled:opacity-40"
            >
              <Send className="h-3 w-3" />
              Send Selected ({checkedIds.length})
            </button>
            <button
              type="button"
              disabled={checkedIds.length === 0}
              onClick={() => {
                // A grade leader removes only their own grade's classes.
                const actor = state.teachers.find((t) => t.id === actorTeacherId);
                const grade = actor && !actor.isShsCoordinator ? actor.gradeLeaderLevel : undefined;
                if (!window.confirm(`Delete the ${grade ? `${grade} ` : ''}class schedules of ${checkedIds.length} selected teacher(s)? The posted ITL is removed too when no class is left. This cannot be undone.`)) return;
                deleteTeacherSchedule(checkedIds, grade);
                setCheckedIds([]);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-white px-3 py-1 text-[11px] font-extrabold text-rose-700 disabled:opacity-40"
            >
              Delete Selected ({checkedIds.length})
            </button>
          </div>
          <div className="divide-y divide-[#eef2f8]">
            {visibleTeachers.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#5a6a86]">
                No teachers assigned to this grade level yet.
              </div>
            ) : (
              visibleTeachers.map((t) => {
                const s = getTeacherItlSummary(t.id);
                const selected = activeTeacher?.id === t.id;
                const isPosted = s.post?.status === 'posted';
                const isChecked = checkedIds.includes(t.id);
                return (
                  <div
                    key={t.id}
                    className={`flex w-full items-center gap-3 px-4 py-3.5 transition-colors ${
                      selected ? 'bg-[#eef4ff] ring-1 ring-inset ring-[#14308f]/30' : 'hover:bg-[#f8fbff]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Select ${t.name} for batch ITL posting`}
                      checked={isChecked}
                      onChange={(e) => {
                        setCheckedIds((prev) =>
                          e.target.checked
                            ? Array.from(new Set([...prev, t.id]))
                            : prev.filter((id) => id !== t.id)
                        );
                      }}
                      className="h-4 w-4 shrink-0 accent-[#14308f]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTeacherId(t.id);
                        setRemarks(s.post?.remarks ?? '');
                      }}
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-[#0f2748]">{t.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#5a6a86]">
                          <span>{t.employeeId}</span>
                          {t.gradeLeaderLevel && (
                            <span className="rounded-full bg-[#e6eefc] px-2 py-0.5 text-[10px] font-extrabold text-[#14308f]">
                              {t.gradeLeaderLevel} Leader
                            </span>
                          )}
                          {t.isShsCoordinator && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                              SHS Coordinator
                            </span>
                          )}
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-[#334b6b]">
                          Teach: <strong>{s.teachingSyHrs.toFixed(0)}h</strong> + Admin:{' '}
                          <strong>{s.adminSyHrs.toFixed(0)}h</strong> ={' '}
                          <strong className="text-[#0f2748]">{s.grandTotal.toFixed(0)}h</strong>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold ${
                          isPosted
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {isPosted ? 'Posted' : 'Draft'}
                      </span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Active Teacher ITL Detail & Post Action */}
        <div className="space-y-4 lg:col-span-7">
          {activeTeacher && activeSummary && (
            <div className="gp-card p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e5ecf5] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-extrabold text-[#0f2748]">
                      {activeTeacher.name}
                    </h2>
                    {activeSummary.post?.status === 'posted' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Posted to Account
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                        <Clock className="h-3.5 w-3.5" />
                        Draft — Not Yet Posted
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#5a6a86]">
                    {activeTeacher.employeeId} · {activeTeacher.department}
                    {activeSummary.post?.status === 'posted' && (
                      <>
                        {' '}
                        · Posted by <strong>{activeSummary.post.postedByName}</strong> (
                        {formatDateTime(activeSummary.post.postedAt)})
                      </>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <DeleteScheduleButton teacherId={activeTeacher.id} actorTeacherId={actorTeacherId} />
                  {activeSummary.post?.status === 'posted' && (
                    <button
                      type="button"
                      onClick={() => unpostTeacherItl(activeTeacher.id)}
                      className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Revert Draft
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => postTeacherItl(activeTeacher.id, remarks)}
                    className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {activeSummary.post?.status === 'posted'
                      ? 'Re-Post Updated ITL'
                      : 'Post ITL to Teacher'}
                  </button>
                </div>
              </div>

              {/* A + B = GRAND TOTAL */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-[#dce6f5] bg-[#f4f8ff] p-3">
                  <div className="text-[10.5px] font-extrabold uppercase text-[#14308f]">A. Teaching Load</div>
                  <div className="mt-0.5 font-mono text-xl font-extrabold text-[#0f2748]">
                    {activeSummary.teachingSyHrs.toFixed(0)} hrs
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <div className="text-[10.5px] font-extrabold uppercase text-amber-800">B. Admin Load</div>
                  <div className="mt-0.5 font-mono text-xl font-extrabold text-[#0f2748]">
                    {activeSummary.adminSyHrs.toFixed(0)} hrs
                  </div>
                </div>
                <div className="rounded-xl bg-[#0f2748] p-3 text-white">
                  <div className="text-[10.5px] font-extrabold uppercase text-[#fae28c]">Grand Total</div>
                  <div className="mt-0.5 font-mono text-xl font-extrabold">
                    {activeSummary.grandTotal.toFixed(0)} hrs
                  </div>
                </div>
              </div>

              {/* Teaching Load preview */}
              <div>
                <div className="mb-1.5 text-xs font-extrabold text-[#0f2748]">
                  A. Teaching Load ({activeSummary.scheds.length} schedule entries)
                </div>
                {activeSummary.scheds.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#cfdceb] p-3 text-xs text-[#5a6a86]">
                    No schedule entries encoded yet for this teacher. Add them under Class Schedule &amp; ITL.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[#e3eaf4]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#f1f5fb] text-[10.5px] font-extrabold uppercase text-[#334b6b]">
                        <tr>
                          <th className="px-3 py-2">Section</th>
                          <th className="px-3 py-2">Subject</th>
                          <th className="px-3 py-2">Days</th>
                          <th className="px-3 py-2">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef2f8]">
                        {activeSummary.scheds.map((s) => (
                          <tr key={s.id}>
                            <td className="px-3 py-2 font-bold text-[#0f2748]">
                              {getSectionName(s.sectionId)}
                            </td>
                            <td className="px-3 py-2 text-[#334b6b]">
                              {s.subjectId === 'homeroom'
                                ? 'Daily / Homeroom'
                                : getSubjectById(s.subjectId)?.code ?? s.subjectId}
                            </td>
                            <td className="px-3 py-2">{s.days?.join(', ') || s.day}</td>
                            <td className="px-3 py-2 font-mono text-[11px]">
                              {s.startTime} – {s.endTime}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Admin Load quick editor */}
              <div>
                <div className="mb-1.5 text-xs font-extrabold text-[#0f2748]">
                  B. Admin Load (Designations)
                </div>
                <div className="space-y-1.5">
                  {activeSummary.adminItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-[#e3eaf4] bg-[#f9fbff] px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-[#0f2748]">{item.designation}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-[#14308f]">{item.syHours} hrs</span>
                        <button
                          type="button"
                          onClick={() => deleteAdminLoad(item.id)}
                          aria-label="Remove designation"
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      type="text"
                      value={newDesig}
                      onChange={(e) => setNewDesig(e.target.value)}
                      placeholder="Add designation (e.g. Grade 12 Adviser)"
                      className="min-w-[200px] flex-1 rounded-xl border border-[#cfdceb] px-3 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      value={newDesigHrs}
                      onChange={(e) => setNewDesigHrs(e.target.value)}
                      className="w-24 rounded-xl border border-[#cfdceb] px-3 py-1.5 font-mono text-xs"
                      placeholder="SY hrs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newDesig.trim()) return;
                        addAdminLoad({
                          teacherId: activeTeacher.id,
                          designation: newDesig.trim(),
                          syHours: Math.max(1, Number(newDesigHrs) || 0),
                        });
                        setNewDesig('');
                      }}
                      className="gp-btn-navy inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>
                </div>
              </div>

              {/* Posting Remarks */}
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334b6b]">
                  Note / Remarks shown on teacher&apos;s ITL
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Approved S.Y. 2026–2027 teaching load. Please acknowledge and print."
                  className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-xs text-[#0f2748]"
                />
              </div>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
};

/* ============================================================
   2. GRADE 12 JDVP / OJT MONITORING
   ============================================================ */
const JDVP_STATUSES: JdvpStatus[] = [
  'Passed',
  'Ongoing',
  'Needs Completion',
  'At Risk',
  'Not Yet Deployed',
];

const NC_STATUSES: NcStatus[] = ['Not Taking', 'For Assessment', 'Competent', 'Not Yet Competent'];

function jdvpBadgeClass(status: JdvpStatus): string {
  switch (status) {
    case 'Passed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Ongoing':
      return 'bg-blue-50 text-[#14308f] border-blue-200';
    case 'Needs Completion':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'At Risk':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

/** Advisers pass their own section ids; grade leader and admin see all of Grade 12 and can approve. */
export const JdvpMonitoringModule: React.FC<{ sectionIds?: string[]; canApprove?: boolean }> = ({ sectionIds, canApprove = false }) => {
  const { state, upsertJdvpRecord, recordGeneratedForm, notify } = useSchool();

  const g12Sections = useMemo(
    () => state.sections.filter((s) => s.gradeLevel.toLowerCase().includes('12') && (!sectionIds || sectionIds.includes(s.id))),
    [state.sections, sectionIds]
  );

  const g12Learners = useMemo(() => {
    const ids = new Set(g12Sections.map((s) => s.id));
    return state.learners
      .filter((l) => ids.has(l.sectionId))
      .sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [state.learners, g12Sections]);

  const [sectionFilter, setSectionFilter] = useState('all');
  const [programFilter, setProgramFilter] = useState<'all' | JdvpProgramType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | JdvpStatus>('all');
  const [search, setSearch] = useState('');

  // Edit modal state
  const [editingLearnerId, setEditingLearnerId] = useState<string | null>(null);
  const [form, setForm] = useState<{
    programType: JdvpProgramType | '';
    partnerName: string;
    supervisorName: string;
    supervisorContact: string;
    requiredHours: string;
    renderedHours: string;
    rating: string;
    status: JdvpStatus | '';
    remarks: string;
    ncStatus: NcStatus | '';
    ncTitle: string;
    ncDate: string;
  }>({
    programType: 'JDVP',
    partnerName: '',
    supervisorName: '',
    supervisorContact: '',
    requiredHours: '320',
    renderedHours: '0',
    rating: '',
    status: 'Not Yet Deployed',
    remarks: '',
    ncStatus: 'Not Taking',
    ncTitle: '',
    ncDate: '',
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return g12Learners
      .map((learner) => {
        const section = g12Sections.find((s) => s.id === learner.sectionId);
        const record = state.jdvpRecords.find((r) => r.learnerId === learner.id);
        return { learner, section, record };
      })
      .filter((row) => sectionFilter === 'all' || row.learner.sectionId === sectionFilter)
      .filter((row) => programFilter === 'all' || row.record?.programType === programFilter)
      .filter((row) => {
        const st = row.record?.status ?? 'Not Yet Deployed';
        return statusFilter === 'all' || st === statusFilter;
      })
      .filter((row) => {
        if (!q) return true;
        return (
          formatLearnerFullName(row.learner).toLowerCase().includes(q) ||
          row.learner.lrn.includes(q) ||
          (row.record?.partnerName ?? '').toLowerCase().includes(q)
        );
      });
  }, [g12Learners, g12Sections, state.jdvpRecords, sectionFilter, programFilter, statusFilter, search]);

  // Learners are listed by section and specialization so a whole group can be ticked at once.
  const groups = useMemo(() => {
    const map = new Map<string, typeof rows>();
    rows.forEach((r) => {
      const key = `${r.section?.name ?? ''} · ${learnerSpec(r.learner, r.section) || r.section?.track || ''}`;
      map.set(key, [...(map.get(key) ?? []), r]);
    });
    return [...map].sort(([a], [b]) => a.localeCompare(b));
  }, [rows]);
  const [picked, setPicked] = useState<string[]>([]);
  const chosen = rows.filter((r) => picked.includes(r.learner.id));
  const bulk = editingLearnerId === 'bulk';
  const toggle = (ids: string[], on: boolean) =>
    setPicked((p) => (on ? [...new Set([...p, ...ids])] : p.filter((id) => !ids.includes(id))));

  const openBulk = () => {
    setEditingLearnerId('bulk');
    // Start from what was last saved. Where the selected learners differ, the field stays empty
    // so that saving does not copy one learner's details over another's.
    const own = chosen.flatMap((r) => (r.record ? [r.record] : []));
    const ids = new Set(g12Learners.map((l) => l.id));
    const latest = state.jdvpRecords
      .filter((r) => ids.has(r.learnerId))
      .reduce<JdvpRecord | undefined>((top, r) => (!top || r.updatedAt > top.updatedAt ? r : top), undefined);
    const source = own.length ? own : latest ? [latest] : [];
    const shared = <K extends keyof JdvpRecord>(key: K) =>
      source.length && source.every((r) => r[key] === source[0][key]) ? source[0][key] : undefined;
    const str = (key: keyof JdvpRecord) => String(shared(key) ?? '');
    setForm({
      programType: shared('programType') ?? '',
      partnerName: str('partnerName'),
      supervisorName: str('supervisorName'),
      supervisorContact: str('supervisorContact'),
      requiredHours: str('requiredHours'),
      // Hours and rating are personal: never borrowed from a learner who is not selected.
      renderedHours: own.length ? str('renderedHours') : '',
      rating: own.length ? str('rating') : '',
      status: shared('status') ?? '',
      remarks: str('remarks'),
      ncStatus: shared('ncStatus') ?? '',
      ncTitle: str('ncTitle'),
      ncDate: str('ncDate'),
    });
  };

  // Only the fields that were filled in are changed; everything else stays per learner.
  const saveBulk = () => {
    const text = (v: string, old?: string) => v.trim() || old || '';
    chosen.forEach(({ learner, record }) => {
      const programType = form.programType || record?.programType || 'JDVP';
      upsertJdvpRecord({
        ...record,
        learnerId: learner.id,
        sectionId: learner.sectionId,
        programType,
        partnerName: text(form.partnerName, record?.partnerName),
        supervisorName: text(form.supervisorName, record?.supervisorName),
        supervisorContact: text(form.supervisorContact, record?.supervisorContact),
        requiredHours: form.requiredHours ? Math.max(1, Number(form.requiredHours)) : record?.requiredHours ?? (programType === 'OJT' ? 80 : 320),
        renderedHours: form.renderedHours ? Math.max(0, Number(form.renderedHours)) : record?.renderedHours ?? 0,
        rating: form.rating ? Number(form.rating) : record?.rating ?? null,
        status: form.status || record?.status || 'Not Yet Deployed',
        remarks: text(form.remarks, record?.remarks),
        ncStatus: form.ncStatus || record?.ncStatus || 'Not Taking',
        ncTitle: text(form.ncTitle, record?.ncTitle),
        ncDate: form.ncDate || record?.ncDate || '',
        approval: canApprove ? 'Approved' : 'Pending',
        returnNote: '',
      });
    });
    notify(`Updated ${chosen.length} learner(s).`, 'success');
    setPicked([]);
    setEditingLearnerId(null);
  };

  const stats = useMemo(() => {
    const passed = rows.filter((r) => r.record?.status === 'Passed');
    const ongoing = rows.filter((r) => r.record?.status === 'Ongoing');
    const attention = rows.filter(
      (r) => r.record?.status === 'Needs Completion' || r.record?.status === 'At Risk'
    );
    const undeployed = rows.filter(
      (r) => !r.record || r.record.status === 'Not Yet Deployed'
    );
    return {
      total: rows.length,
      passedTotal: passed.length,
      passedMale: passed.filter((r) => r.learner.gender === 'Male').length,
      passedFemale: passed.filter((r) => r.learner.gender === 'Female').length,
      ongoing: ongoing.length,
      attention: attention.length,
      undeployed: undeployed.length,
    };
  }, [rows]);

  const openEdit = (learnerId: string, existing?: JdvpRecord) => {
    setEditingLearnerId(learnerId);
    setForm({
      programType: existing?.programType ?? 'JDVP',
      partnerName: existing?.partnerName ?? '',
      supervisorName: existing?.supervisorName ?? '',
      supervisorContact: existing?.supervisorContact ?? '',
      requiredHours: String(existing?.requiredHours ?? (existing?.programType === 'OJT' ? 80 : 320)),
      renderedHours: String(existing?.renderedHours ?? 0),
      rating: existing?.rating !== null && existing?.rating !== undefined ? String(existing.rating) : '',
      status: existing?.status ?? 'Not Yet Deployed',
      remarks: existing?.remarks ?? '',
      ncStatus: existing?.ncStatus ?? 'Not Taking',
      ncTitle: existing?.ncTitle ?? '',
      ncDate: existing?.ncDate ?? '',
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLearnerId) return;
    if (bulk) return saveBulk();
    const learner = g12Learners.find((l) => l.id === editingLearnerId);
    if (!learner) return;
    upsertJdvpRecord({
      learnerId: learner.id,
      sectionId: learner.sectionId,
      programType: form.programType || 'JDVP',
      partnerName: form.partnerName.trim(),
      supervisorName: form.supervisorName.trim(),
      supervisorContact: form.supervisorContact.trim(),
      requiredHours: Math.max(1, Number(form.requiredHours) || 80),
      renderedHours: Math.max(0, Number(form.renderedHours) || 0),
      rating: form.rating.trim() === '' ? null : Number(form.rating),
      status: form.status || 'Not Yet Deployed',
      remarks: form.remarks.trim(),
      ncStatus: form.ncStatus || 'Not Taking',
      ncTitle: form.ncTitle.trim(),
      ncDate: form.ncDate,
      approval: canApprove ? 'Approved' : 'Pending',
      returnNote: '',
    });
    setEditingLearnerId(null);
  };

  const pending = rows.filter((r) => r.record?.approval === 'Pending');
  const approve = (record: JdvpRecord) =>
    upsertJdvpRecord({ ...record, approval: 'Approved', returnNote: '' });
  const sendBack = (record: JdvpRecord) => {
    const note = window.prompt('What should the adviser correct?');
    if (note?.trim()) upsertJdvpRecord({ ...record, approval: 'Returned', returnNote: note.trim() });
  };

  const handleExportCsv = () => {
    downloadCsv(
      `Grade12_JDVP_OJT_Monitoring_${state.meta.schoolYear}.csv`,
      [
        'LRN',
        'Learner Name',
        'Gender',
        'Section',
        'Track',
        'Specialization',
        'Program',
        'Partner / Company',
        'Supervisor',
        'Rendered Hours',
        'Required Hours',
        'Rating',
        'Status',
        'Remarks',
        'NC II Qualification',
        'NC II Result',
        'Assessment Date',
        'Approval',
        'Approved By',
      ],
      rows.map((r) => [
        r.learner.lrn,
        formatLearnerFullName(r.learner),
        r.learner.gender,
        r.section?.name ?? '',
        r.section?.track ?? '',
        learnerSpec(r.learner, r.section),
        r.record?.programType ?? '—',
        r.record?.partnerName ?? '',
        r.record?.supervisorName ?? '',
        r.record?.renderedHours ?? 0,
        r.record?.requiredHours ?? 0,
        r.record?.rating ?? '',
        r.record?.status ?? 'Not Yet Deployed',
        r.record?.remarks ?? '',
        r.record?.ncTitle ?? '',
        r.record?.ncStatus ?? 'Not Taking',
        r.record?.ncDate ?? '',
        r.record?.approval ?? '',
        r.record?.approval === 'Approved' ? r.record.updatedBy : '',
      ])
    );
    recordGeneratedForm({
      formType: 'JDVP / OJT Report',
      title: `Grade 12 JDVP / OJT Monitoring (${stats.passedTotal}/${stats.total} Passed)`,
    });
    notify('JDVP / OJT monitoring report exported.');
  };

  const editingLearner = g12Learners.find((l) => l.id === editingLearnerId);

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Grade 12 JDVP / OJT Monitoring
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Adviser updates → Grade Leader approves.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canApprove && pending.length > 0 && (
            <button
              type="button"
              onClick={() => { if (window.confirm(`Approve ${pending.length} pending record(s) shown?`)) pending.forEach((r) => approve(r.record!)); }}
              className="gp-btn-gold rounded-full px-4 py-2 text-xs font-extrabold"
            >
              Approve all pending ({pending.length})
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              recordGeneratedForm({
                formType: 'JDVP / OJT Report',
                title: `Printed Grade 12 JDVP / OJT Report`,
              });
              window.print();
            }}
            className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Report
          </button>
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:flex items-center justify-between border-b-2 border-[#0f2748] pb-3">
        <SchoolSeals order="header" size="sm" />
        <div className="text-center">
          <div className="text-sm font-extrabold uppercase text-[#0f2748]">
            {state.meta.name} — Grade 12 JDVP / OJT Monitoring
          </div>
          <div className="text-xs text-[#5a6a86]">S.Y. {state.meta.schoolYear}</div>
        </div>
        <div className="w-20" />
      </div>

      {/* KPI Strip */}
      <div className="gp-card grid grid-cols-2 divide-y divide-[#e9eef6] overflow-hidden sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3.5">
          <div className="text-[10.5px] font-bold uppercase text-[#5a6a86]">Total G12</div>
          <div className="mt-0.5 font-mono text-2xl font-extrabold text-[#0f2748]">{stats.total}</div>
        </div>
        <div className="px-4 py-3.5 bg-emerald-50/50">
          <div className="text-[10.5px] font-bold uppercase text-emerald-700">Passed (M / F)</div>
          <div className="mt-0.5 font-mono text-2xl font-extrabold text-emerald-700">
            {stats.passedTotal}{' '}
            <span className="text-xs font-bold text-emerald-800">
              ({stats.passedMale}M / {stats.passedFemale}F)
            </span>
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[10.5px] font-bold uppercase text-[#14308f]">Ongoing</div>
          <div className="mt-0.5 font-mono text-2xl font-extrabold text-[#14308f]">{stats.ongoing}</div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[10.5px] font-bold uppercase text-amber-800">Needs Follow-Up</div>
          <div className="mt-0.5 font-mono text-2xl font-extrabold text-amber-700">{stats.attention}</div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[10.5px] font-bold uppercase text-slate-500">Not Deployed</div>
          <div className="mt-0.5 font-mono text-2xl font-extrabold text-slate-700">{stats.undeployed}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print gp-card flex flex-wrap items-center gap-2.5 px-4 py-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search learner, LRN, or partner company..."
            className="w-full rounded-xl border border-[#cfdceb] py-2 pr-3 pl-9 text-xs text-[#0f2748]"
          />
        </div>
        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
        >
          <option value="all">All G12 Sections</option>
          {g12Sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={programFilter}
          onChange={(e) => setProgramFilter(e.target.value as 'all' | JdvpProgramType)}
          className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
        >
          <option value="all">JDVP &amp; OJT</option>
          <option value="JDVP">JDVP Only</option>
          <option value="OJT">OJT Only</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | JdvpStatus)}
          className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
        >
          <option value="all">All Statuses</option>
          {JDVP_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {chosen.length > 0 && (
        <div className="no-print sticky top-2 z-20 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3">
          <strong className="text-sm text-[#0f2748]">{chosen.length} selected</strong>
          <button type="button" onClick={openBulk} className="gp-btn-gold rounded-full px-4 py-2 text-xs font-extrabold">Update selected</button>
          <button type="button" onClick={() => setPicked([])} className="text-xs font-bold text-[#14308f] underline">Clear</button>
        </div>
      )}

      {/* Monitoring Table */}
      <div className="gp-card overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5a6a86]">
            <Briefcase className="mx-auto h-8 w-8 text-slate-300" />
            <div className="mt-2 font-bold text-[#0f2748]">No Grade 12 learners match these filters</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] text-left text-xs">
              <thead className="border-b border-[#d5deee] bg-[#f1f5fb] text-[10.5px] font-extrabold uppercase text-[#1b2f52]">
                <tr>
                  <th className="px-4 py-3">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" className="no-print h-4 w-4" aria-label="Select all learners shown" checked={rows.every((r) => picked.includes(r.learner.id))} onChange={(e) => toggle(rows.map((r) => r.learner.id), e.target.checked)} />
                      Learner &amp; Track
                    </label>
                  </th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3">Partner School / Company</th>
                  <th className="px-3 py-3">Hours Progress</th>
                  <th className="px-3 py-3 text-center">Rating</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">NC II</th>
                  <th className="px-3 py-3">Approval</th>
                  <th className="px-3 py-3">Remarks</th>
                  <th className="no-print sticky right-0 bg-[#f1f5fb] px-4 py-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f8]">
                {groups.map(([group, members]) => (
                <React.Fragment key={group}>
                <tr className="bg-[#e8eefb]">
                  <td colSpan={10} className="px-4 py-2">
                    <label className="flex items-center gap-2 text-xs font-extrabold text-[#0f2748]">
                      <input type="checkbox" className="no-print h-4 w-4" checked={members.every((r) => picked.includes(r.learner.id))} onChange={(e) => toggle(members.map((r) => r.learner.id), e.target.checked)} />
                      {group} ({members.length})
                    </label>
                  </td>
                </tr>
                {members.map(({ learner, section, record }) => {
                  const pct =
                    record && record.requiredHours > 0
                      ? Math.min(100, Math.round((record.renderedHours / record.requiredHours) * 100))
                      : 0;
                  const status: JdvpStatus = record?.status ?? 'Not Yet Deployed';
                  return (
                    <tr key={learner.id} className="hover:bg-[#f8fbff]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-bold text-[#0f2748]">
                          <input type="checkbox" className="no-print h-4 w-4 shrink-0" aria-label={`Select ${formatLearnerFullName(learner)}`} checked={picked.includes(learner.id)} onChange={(e) => toggle([learner.id], e.target.checked)} />
                          {formatLearnerFullName(learner)}
                          <span
                            className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                              learner.gender === 'Male'
                                ? 'bg-[#eff5ff] text-[#14308f]'
                                : 'bg-[#fff1f4] text-rose-700'
                            }`}
                          >
                            {learner.gender === 'Male' ? 'M' : 'F'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5a6a86]">
                          {section?.name} · {learnerSpec(learner, section) || section?.track}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className="rounded-full bg-[#eef3fa] px-2 py-0.5 font-extrabold text-[#14308f]">
                          {record?.programType ?? '—'}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-[#0f2748]">
                          {record?.partnerName || <span className="italic text-slate-400">Not assigned</span>}
                        </div>
                        {record?.supervisorName && (
                          <div className="text-[10.5px] text-[#5a6a86]">
                            {record.supervisorName}
                            {record.supervisorContact ? ` · ${record.supervisorContact}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 min-w-[140px]">
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="font-bold text-[#0f2748]">
                            {record?.renderedHours ?? 0}/{record?.requiredHours ?? 0}h
                          </span>
                          <span className="text-[#5a6a86]">{pct}%</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full ${
                              pct >= 100
                                ? 'bg-emerald-600'
                                : pct >= 50
                                ? 'bg-[#14308f]'
                                : 'bg-amber-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-sm font-extrabold text-[#0f2748]">
                        {record?.rating ?? '—'}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold whitespace-nowrap ${jdvpBadgeClass(
                            status
                          )}`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-bold text-[#0f2748]">{record?.ncStatus ?? 'Not Taking'}</div>
                        {record?.ncTitle && <div className="text-[10.5px] text-[#5a6a86]">{record.ncTitle}</div>}
                      </td>
                      <td className="px-3 py-3">
                        <div className={`font-extrabold ${record?.approval === 'Approved' ? 'text-emerald-700' : record?.approval === 'Returned' ? 'text-rose-700' : 'text-amber-700'}`}>
                          {record?.approval ?? '—'}
                        </div>
                        {record?.approval === 'Returned' && <div className="max-w-[160px] text-[10.5px] text-rose-700">{record.returnNote}</div>}
                        {canApprove && record && record.approval !== 'Approved' && (
                          <div className="no-print mt-1 flex gap-1">
                            <button type="button" onClick={() => approve(record)} className="rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white">Approve</button>
                            <button type="button" onClick={() => sendBack(record)} className="rounded-full border border-rose-300 px-2.5 py-1 text-[11px] font-bold text-rose-700">Return</button>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 max-w-[200px] text-[#334b6b]">
                        {record?.remarks || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="no-print sticky right-0 bg-white px-4 py-3 text-right shadow-[-8px_0_8px_-8px_rgba(15,39,72,.25)]">
                        <button
                          type="button"
                          onClick={() => openEdit(learner.id, record)}
                          className="gp-btn-line inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold"
                        >
                          <Edit3 className="h-3 w-3" />
                          Update
                        </button>
                      </td>
                    </tr>
                  );
                })}
                </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Modal */}
      <Modal
        open={Boolean(editingLearnerId)}
        onClose={() => setEditingLearnerId(null)}
        title={bulk ? `Update ${chosen.length} learners` : 'Update JDVP / OJT Status'}
        subtitle={bulk ? 'Shows the last saved details. Empty fields are not changed.' : editingLearner ? formatLearnerFullName(editingLearner) : ''}
      >
        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-[#334b6b]">Program Type</label>
              <select
                value={form.programType}
                onChange={(e) => setForm((f) => ({ ...f, programType: e.target.value as JdvpProgramType }))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              >
                {bulk && <option value="">— No change —</option>}
                <option value="JDVP">JDVP (Joint Delivery Voucher)</option>
                <option value="OJT">OJT / Work Immersion</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold text-[#334b6b]">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as JdvpStatus }))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm font-bold"
              >
                {bulk && <option value="">— No change —</option>}
                {JDVP_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold text-[#334b6b]">Partner School / Company</label>
            <input
              type="text"
              value={form.partnerName}
              onChange={(e) => setForm((f) => ({ ...f, partnerName: e.target.value }))}
              placeholder="e.g. Cagayan de Oro Tech Vocational Institute"
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-[#334b6b]">Supervisor Name</label>
              <input
                type="text"
                value={form.supervisorName}
                onChange={(e) => setForm((f) => ({ ...f, supervisorName: e.target.value }))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-[#334b6b]">Supervisor Contact</label>
              <input
                type="text"
                value={form.supervisorContact}
                onChange={(e) => setForm((f) => ({ ...f, supervisorContact: e.target.value }))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-bold text-[#334b6b]">Required Hours</label>
              <input
                type="number"
                min={1}
                value={form.requiredHours}
                onChange={(e) => setForm((f) => ({ ...f, requiredHours: e.target.value }))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-[#334b6b]">Rendered Hours</label>
              <input
                type="number"
                min={0}
                value={form.renderedHours}
                onChange={(e) => setForm((f) => ({ ...f, renderedHours: e.target.value }))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-[#334b6b]">Final Rating</label>
              <input
                type="number"
                min={60}
                max={100}
                value={form.rating}
                onChange={(e) => setForm((f) => ({ ...f, rating: e.target.value }))}
                placeholder="e.g. 92"
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="font-bold text-[#334b6b]">NC II Result
              <select
                value={form.ncStatus}
                onChange={(e) => setForm((f) => ({ ...f, ncStatus: e.target.value as NcStatus }))}
                className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm font-normal"
              >
                {bulk && <option value="">— No change —</option>}
                {NC_STATUSES.map((st) => <option key={st}>{st}</option>)}
              </select>
            </label>
            <label className="font-bold text-[#334b6b]">NC II Qualification
              <input
                value={form.ncTitle}
                onChange={(e) => setForm((f) => ({ ...f, ncTitle: e.target.value }))}
                placeholder="e.g. Cookery NC II"
                className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm font-normal"
              />
            </label>
            <label className="font-bold text-[#334b6b]">Assessment Date
              <input
                type="date"
                value={form.ncDate}
                onChange={(e) => setForm((f) => ({ ...f, ncDate: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm font-normal"
              />
            </label>
          </div>

          <div>
            <label className="mb-1 block font-bold text-[#334b6b]">Remarks</label>
            <textarea
              rows={2}
              value={form.remarks}
              onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))}
              placeholder="e.g. Passed NC II assessment, or pending parent consent..."
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>

          <div className="sticky -bottom-5 -mx-6 flex justify-end gap-2 border-t border-[#e5ecf5] bg-white px-6 py-3">
            <button
              type="button"
              onClick={() => setEditingLearnerId(null)}
              className="gp-btn-line rounded-full px-4 py-2 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-5 py-2 font-extrabold"
            >
              <Save className="h-3.5 w-3.5" />
              Save Status
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

/* ============================================================
   3. MONTHLY ENROLLMENT COUNT (MALE, FEMALE, TOTAL) BY TRACK & SPECIALIZATION
   ============================================================ */
const leftBy = (rec: { status: string; effectiveMonth?: string; updatedAt: string } | undefined, month: string) =>
  Boolean(rec && rec.status !== 'active' && (rec.effectiveMonth ?? rec.updatedAt.slice(0, 7)) <= month);

interface MonthlyEnrollmentModuleProps {
  scopeGradeLevel?: string; // undefined = Admin / SHS Coordinator (all levels)
}

export const MonthlyEnrollmentModule: React.FC<MonthlyEnrollmentModuleProps> = ({
  scopeGradeLevel,
}) => {
  const {
    state,
    saveMonthlyEnrollment,
    syncMonthlyEnrollmentFromAttendance,
    recordGeneratedForm,
    notify,
  } = useSchool();
  const [monthKey, setMonthKey] = useState(() => {
    const now = todayIso().slice(0, 7);
    return SCHOOL_MONTHS.some((m) => m.key === now) ? now : SCHOOL_MONTHS[SCHOOL_MONTHS.length - 1].key;
  });
  const [gradeFilter, setGradeFilter] = useState(scopeGradeLevel ?? 'all');

  const [editingSecId, setEditingSecId] = useState<string | null>(null);
  const [adj, setAdj] = useState({
    maleEnrolled: 0,
    femaleEnrolled: 0,
    maleTransferIn: 0,
    femaleTransferIn: 0,
    maleTransferOut: 0,
    femaleTransferOut: 0,
    maleDropped: 0,
    femaleDropped: 0,
  });

  const scopedSections = useMemo(() => {
    const targetGrade = scopeGradeLevel ?? (gradeFilter === 'all' ? undefined : gradeFilter);
    return state.sections.filter((s) => !targetGrade || s.gradeLevel === targetGrade);
  }, [state.sections, scopeGradeLevel, gradeFilter]);

  const sectionRows = useMemo(() => {
    const sf4 = buildSf4Rows(state, monthKey);
    return scopedSections.map((sec) => {
      const saved = state.monthlyEnrollments.find(
        (m) => m.monthKey === monthKey && m.sectionId === sec.id
      );
      const rosterLearners = state.learners.filter((l) => l.sectionId === sec.id);
      const baseM = saved ? saved.maleEnrolled : rosterLearners.filter((l) => l.gender === 'Male').length;
      const baseF = saved ? saved.femaleEnrolled : rosterLearners.filter((l) => l.gender === 'Female').length;
      const tiM = saved?.maleTransferIn ?? 0;
      const tiF = saved?.femaleTransferIn ?? 0;
      const gone = (gender: string, status: string) => rosterLearners.filter((l) => l.gender === gender
        && state.learnerStatuses?.[l.id]?.status === status && leftBy(state.learnerStatuses[l.id], monthKey)).length;
      const toM = saved ? saved.maleTransferOut : gone('Male', 'transferred');
      const toF = saved ? saved.femaleTransferOut : gone('Female', 'transferred');
      const drM = saved ? saved.maleDropped : gone('Male', 'dropped');
      const drF = saved ? saved.femaleDropped : gone('Female', 'dropped');
      // Same figures as SF4: the registered learners, plus the adviser's typed totals when there are any.
      const row = sf4.find((r) => r.sectionId === sec.id)!;
      const [activeM, activeF] = row.registered!;
      const total = (a: [number, number], b: [number, number], i: number) => a[i] + b[i];
      const moves = row.manual
        ? {
            tiM: total(row.inPrev, row.inMonth, 0), tiF: total(row.inPrev, row.inMonth, 1),
            toM: total(row.outPrev, row.outMonth, 0), toF: total(row.outPrev, row.outMonth, 1),
            drM: total(row.dropPrev, row.dropMonth, 0), drF: total(row.dropPrev, row.dropMonth, 1),
          }
        : { tiM, tiF, toM, toF, drM, drF };
      return {
        section: sec,
        track: sec.track || 'Academic',
        specialization: sectionSpecLabel(sec) || 'No specialization',
        baseM: Math.max(0, activeM - moves.tiM + moves.toM + moves.drM),
        baseF: Math.max(0, activeF - moves.tiF + moves.toF + moves.drF),
        ...moves,
        activeM,
        activeF,
        activeTotal: activeM + activeF,
        isAdjusted: Boolean(saved),
      };
    });
  }, [scopedSections, state, monthKey]);

  // One line per section and strand, for the per track and strand report
  const strandRows = useMemo(() => {
    return sectionRows.flatMap((r) => {
      const specs = sectionSpecs(r.section);
      if (specs.length === 1) return [r];
      const roster = state.learners.filter((l) => l.sectionId === r.section.id
        && !leftBy(state.learnerStatuses?.[l.id], monthKey));
      const names = new Map(roster.map((l) => [l.id, learnerSpec(l, r.section) || 'No specialization']));
      const split = [...new Set(names.values())].map((name) => {
        const mine = roster.filter((l) => names.get(l.id) === name);
        const male = mine.filter((l) => l.gender === 'Male').length;
        return { ...r, specialization: name, activeM: male, activeF: mine.length - male, activeTotal: mine.length };
      });
      // Manual adjustments are per section, so any difference is shown on its own line.
      const m = r.activeM - split.reduce((n, x) => n + x.activeM, 0);
      const f = r.activeF - split.reduce((n, x) => n + x.activeF, 0);
      return m || f ? [...split, { ...r, specialization: 'Adjustment', activeM: m, activeF: f, activeTotal: m + f }] : split;
    });
  }, [sectionRows, state.learners, state.learnerStatuses, monthKey]);

  const grandTotal = useMemo(() => {
    const male = sectionRows.reduce((s, r) => s + r.activeM, 0);
    const female = sectionRows.reduce((s, r) => s + r.activeF, 0);
    return { male, female, total: male + female };
  }, [sectionRows]);

  const openEditSection = (row: (typeof sectionRows)[number]) => {
    setEditingSecId(row.section.id);
    setAdj({
      maleEnrolled: row.baseM,
      femaleEnrolled: row.baseF,
      maleTransferIn: row.tiM,
      femaleTransferIn: row.tiF,
      maleTransferOut: row.toM,
      femaleTransferOut: row.toF,
      maleDropped: row.drM,
      femaleDropped: row.drF,
    });
  };

  const handleSaveAdj = (e: React.FormEvent) => {
    e.preventDefault();
    const sec = scopedSections.find((s) => s.id === editingSecId);
    if (!sec) return;
    saveMonthlyEnrollment({
      monthKey,
      sectionId: sec.id,
      gradeLevel: sec.gradeLevel,
      track: sec.track,
      specialization: sectionSpecLabel(sec) || sec.track,
      ...adj,
    });
    setEditingSecId(null);
  };

  const monthLabel = SCHOOL_MONTHS.find((m) => m.key === monthKey)?.label ?? monthKey;

  const handleExport = () => {
    downloadCsv(
      `Enrollment_${monthKey}_${scopeGradeLevel ?? gradeFilter}.csv`,
      [
        'Month',
        'Grade Level',
        'Track',
        'Specialization',
        'Section',
        'Base M',
        'Base F',
        'TI M',
        'TI F',
        'TO M',
        'TO F',
        'Drop M',
        'Drop F',
        'Active Male',
        'Active Female',
        'Total',
      ],
      sectionRows.map((r) => [
        monthLabel,
        r.section.gradeLevel,
        r.track,
        r.specialization,
        r.section.name,
        r.baseM,
        r.baseF,
        r.tiM,
        r.tiF,
        r.toM,
        r.toF,
        r.drM,
        r.drF,
        r.activeM,
        r.activeF,
        r.activeTotal,
      ])
    );
    recordGeneratedForm({
      formType: 'Monthly Enrollment',
      title: `Monthly Enrollment Count · ${monthLabel} (${scopeGradeLevel ?? gradeFilter})`,
    });
    notify('Monthly enrollment CSV exported.');
  };

  const editingSection = scopedSections.find((s) => s.id === editingSecId);

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Monthly Enrollment Count
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            {scopeGradeLevel
              ? `${scopeGradeLevel} Male, Female & Total enrollment grouped by Track and Specialization.`
              : 'Male, Female & Total enrollment across Grade 11 & Grade 12 grouped by Track and Specialization.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!scopeGradeLevel && (
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
            >
              <option value="all">All Grade Levels</option>
              <option value="Grade 11">Grade 11</option>
              <option value="Grade 12">Grade 12</option>
            </select>
          )}
          <button
            type="button"
            onClick={() =>
              syncMonthlyEnrollmentFromAttendance(
                monthKey,
                scopedSections.map((s) => s.id)
              )
            }
            title="Sync Male, Female & Total counts directly from Adviser Attendance rosters"
            className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync from Adviser Attendance
          </button>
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
            onClick={() => window.print()}
            className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
        </div>
      </div>

      {/* Month Strip */}
      <div className="no-print gp-card flex flex-wrap gap-1.5 p-3">
        {SCHOOL_MONTHS.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMonthKey(m.key)}
            className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors ${
              m.key === monthKey
                ? 'bg-[#0f2748] text-[#fae28c] shadow-sm'
                : 'bg-[#f4f7fc] text-[#334b6b] hover:bg-[#e7eef9]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Summary Male / Female / Total Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="gp-card border-l-4 border-l-[#14308f] bg-[#eff5ff]/60 p-4">
          <div className="text-[11px] font-extrabold uppercase text-[#14308f]">Male ({monthLabel})</div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-[#0f2748]">{grandTotal.male}</div>
        </div>
        <div className="gp-card border-l-4 border-l-rose-500 bg-[#fff1f4]/60 p-4">
          <div className="text-[11px] font-extrabold uppercase text-rose-700">Female ({monthLabel})</div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-[#0f2748]">{grandTotal.female}</div>
        </div>
        <div className="gp-card border-l-4 border-l-[#e8b93a] bg-white p-4">
          <div className="text-[11px] font-extrabold uppercase text-[#7a4a05]">Total Active Enrollment</div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-[#0f2748]">{grandTotal.total}</div>
        </div>
      </div>

      {/* Per Track & Strand, LIS report layout */}
      <LisEnrollmentReport
        rows={strandRows.map((r) => ({ grade: r.section.gradeLevel, track: r.track, strand: r.specialization, male: r.activeM, female: r.activeF }))}
        grades={scopeGradeLevel ? [scopeGradeLevel] : gradeFilter === 'all' ? ['Grade 11', 'Grade 12'] : [gradeFilter]}
        monthLabel={monthLabel}
        asOf={monthKey === todayIso().slice(0, 7)
          ? new Date(`${todayIso()}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
          : monthLabel}
        term={termsInMonth(state.terms, monthKey)}
      />

      {/* Per-Section Breakdown + Monthly Movement Editor */}
      <div className="gp-card overflow-hidden">
        <div className="border-b border-[#e5ecf5] bg-[#f6f9fe] px-5 py-3 text-xs font-extrabold uppercase text-[#0f2748]">
          <Users className="mr-1.5 inline h-4 w-4 text-[#14308f]" />
          Per-Section Monthly Enrollment Breakdown (Synced with Adviser Attendance &amp; Learner Status)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left text-xs">
            <thead className="bg-[#f1f5fb] text-[10.5px] font-extrabold uppercase text-[#1b2f52]">
              <tr className="border-b border-[#d5deee]">
                <th rowSpan={2} className="border-r border-[#d5deee] px-4 py-2.5 align-bottom">
                  Section
                </th>
                <th rowSpan={2} className="border-r border-[#d5deee] px-3 py-2.5 align-bottom">
                  Track &amp; Specialization
                </th>
                <th colSpan={3} className="border-r border-[#d5deee] bg-[#eef3fa] px-2 py-2 text-center">
                  Enrolled
                </th>
                <th colSpan={2} className="border-r border-[#d5deee] bg-emerald-50 px-2 py-2 text-center text-emerald-800">
                  Transferred In
                </th>
                <th colSpan={2} className="border-r border-[#d5deee] bg-amber-50 px-2 py-2 text-center text-amber-800">
                  Transferred Out
                </th>
                <th colSpan={2} className="border-r border-[#d5deee] bg-rose-50 px-2 py-2 text-center text-rose-800">
                  Dropped Out
                </th>
                <th colSpan={3} className="border-r border-[#d5deee] bg-[#e6efff] px-2 py-2 text-center text-[#14308f]">
                  End of Month
                </th>
                <th rowSpan={2} className="no-print px-3 py-2.5 text-right align-bottom">
                  Edit
                </th>
              </tr>
              <tr className="border-b border-[#cbd5e1] text-[10px]">
                <th className="border-r border-[#e2e8f0] px-2 py-1.5 text-center">Male</th>
                <th className="border-r border-[#e2e8f0] px-2 py-1.5 text-center">Female</th>
                <th className="border-r border-[#d5deee] px-2 py-1.5 text-center">Total</th>
                <th className="border-r border-[#e2e8f0] bg-emerald-50/60 px-2 py-1.5 text-center text-emerald-800">Male</th>
                <th className="border-r border-[#d5deee] bg-emerald-50/60 px-2 py-1.5 text-center text-emerald-800">Female</th>
                <th className="border-r border-[#e2e8f0] bg-amber-50/60 px-2 py-1.5 text-center text-amber-800">Male</th>
                <th className="border-r border-[#d5deee] bg-amber-50/60 px-2 py-1.5 text-center text-amber-800">Female</th>
                <th className="border-r border-[#e2e8f0] bg-rose-50/60 px-2 py-1.5 text-center text-rose-800">Male</th>
                <th className="border-r border-[#d5deee] bg-rose-50/60 px-2 py-1.5 text-center text-rose-800">Female</th>
                <th className="border-r border-[#e2e8f0] bg-[#eff5ff] px-2 py-1.5 text-center text-[#14308f]">Male</th>
                <th className="border-r border-[#e2e8f0] bg-[#fff1f4] px-2 py-1.5 text-center text-rose-700">Female</th>
                <th className="border-r border-[#d5deee] bg-[#e6efff] px-2 py-1.5 text-center text-[#0f2748]">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f8]">
              {sectionRows.map((r) => (
                <tr key={r.section.id} className="hover:bg-[#f8fbff]">
                  <td className="border-r border-[#eef2f8] px-4 py-3 font-bold text-[#0f2748]">
                    {r.section.name}
                    <div className="text-[10.5px] font-normal text-[#5a6a86]">
                      {r.section.gradeLevel}
                      {r.isAdjusted && ' · Saved'}
                    </div>
                  </td>
                  <td className="border-r border-[#eef2f8] px-3 py-3 text-[#334b6b]">
                    <div className="font-bold">{r.track}</div>
                    <div className="text-[10.5px] text-[#5a6a86]">{r.specialization}</div>
                  </td>
                  <td className="border-r border-[#eef2f8] px-2 py-3 text-center font-mono">{r.baseM}</td>
                  <td className="border-r border-[#eef2f8] px-2 py-3 text-center font-mono">{r.baseF}</td>
                  <td className="border-r border-[#d5deee] px-2 py-3 text-center font-mono font-bold text-[#0f2748]">
                    {r.baseM + r.baseF}
                  </td>
                  <td className="border-r border-[#eef2f8] px-2 py-3 text-center font-mono text-emerald-700">
                    {r.tiM}
                  </td>
                  <td className="border-r border-[#d5deee] px-2 py-3 text-center font-mono text-emerald-700">
                    {r.tiF}
                  </td>
                  <td className="border-r border-[#eef2f8] px-2 py-3 text-center font-mono text-amber-700">
                    {r.toM}
                  </td>
                  <td className="border-r border-[#d5deee] px-2 py-3 text-center font-mono text-amber-700">
                    {r.toF}
                  </td>
                  <td className="border-r border-[#eef2f8] px-2 py-3 text-center font-mono text-rose-700">
                    {r.drM}
                  </td>
                  <td className="border-r border-[#d5deee] px-2 py-3 text-center font-mono text-rose-700">
                    {r.drF}
                  </td>
                  <td className="border-r border-[#eef2f8] bg-[#eff5ff]/50 px-2 py-3 text-center font-mono font-extrabold text-[#14308f]">
                    {r.activeM}
                  </td>
                  <td className="border-r border-[#eef2f8] bg-[#fff1f4]/50 px-2 py-3 text-center font-mono font-extrabold text-rose-700">
                    {r.activeF}
                  </td>
                  <td className="border-r border-[#d5deee] bg-[#e6efff]/40 px-2 py-3 text-center font-mono font-extrabold text-[#0f2748]">
                    {r.activeTotal}
                  </td>
                  <td className="no-print px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEditSection(r)}
                      className="gp-btn-line rounded-full px-3 py-1 text-[11px] font-bold"
                    >
                      Update
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Monthly Counts Modal */}
      <Modal
        open={Boolean(editingSecId)}
        onClose={() => setEditingSecId(null)}
        title={`Update Enrollment — ${monthLabel}`}
        subtitle={editingSection ? `${editingSection.name} · ${editingSection.track} (${sectionSpecLabel(editingSection)})` : ''}
      >
        <form onSubmit={handleSaveAdj} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            {[
              { key: 'maleEnrolled', label: 'Base Enrolled (Male)' },
              { key: 'femaleEnrolled', label: 'Base Enrolled (Female)' },
              { key: 'maleTransferIn', label: 'Transferred In (Male)' },
              { key: 'femaleTransferIn', label: 'Transferred In (Female)' },
              { key: 'maleTransferOut', label: 'Transferred Out (Male)' },
              { key: 'femaleTransferOut', label: 'Transferred Out (Female)' },
              { key: 'maleDropped', label: 'Dropped / NLS (Male)' },
              { key: 'femaleDropped', label: 'Dropped / NLS (Female)' },
            ].map((field) => (
              <div key={field.key}>
                <label className="mb-1 block font-bold text-[#334b6b]">{field.label}</label>
                <input
                  type="number"
                  min={0}
                  value={adj[field.key as keyof typeof adj]}
                  onChange={(e) =>
                    setAdj((prev) => ({
                      ...prev,
                      [field.key]: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingSecId(null)}
              className="gp-btn-line rounded-full px-4 py-2 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-5 py-2 font-extrabold"
            >
              <Save className="h-3.5 w-3.5" />
              Save Counts
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
