import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileText,
  Printer,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { ScheduleEntry } from '../../types/school';
import {
  DEFAULT_WEEKLY_TEACHING_TARGET_HRS,
  ScheduleConflict,
  WEEKDAYS,
  computeTeacherWorkload,
  detectScheduleConflicts,
  entryWeeklyHours,
  format12To24,
  format24To12,
  getEntryDays,
  parseTimeToMinutes,
} from '../../utils/scheduleConflicts';
import { principalName } from '../../utils/signatories';

interface SchedulerDashboardProps {
  scopeGradeLevel?: string;
  actorTeacherId?: string;
  isAdmin?: boolean;
}

const DAY_LABEL = (days: string[]) => {
  if (days.length === 5) return 'Mon–Fri';
  if (days.length === 4 && !days.includes('Fri')) return 'Mon–Thu';
  if (days.length === 4 && !days.includes('Mon')) return 'Tue–Fri';
  return days.join(', ');
};

export const SchedulerDashboard: React.FC<SchedulerDashboardProps> = ({
  scopeGradeLevel,
  actorTeacherId,
  isAdmin = true,
}) => {
  const {
    state,
    getSectionName,
    getSubjectById,
    getTeacherName,
    addScheduleEntry,
    updateScheduleEntry,
    deleteScheduleEntry,
    postTeacherItl,
    notify,
  } = useSchool();

  const canManage = isAdmin || Boolean(actorTeacherId && state.teachers.find((t) => t.id === actorTeacherId)?.isShsCoordinator) || Boolean(actorTeacherId && state.teachers.find((t) => t.id === actorTeacherId)?.gradeLeaderLevel);

  const [mainTab, setMainTab] = useState<'builder' | 'timetable'>('builder');
  const [flowStep, setFlowStep] = useState<'build' | 'itl-preview' | 'itl-posted'>('build');

  // --- Teacher selection (searchable) ---
  const [teacherQuery, setTeacherQuery] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(state.teachers[0]?.id ?? '');

  // --- Schedule Builder Form state ---
  const [editingId, setEditingId] = useState<string | null>(null);
  const [gradeLevel, setGradeLevel] = useState<string>(scopeGradeLevel ?? 'Grade 11');
  const [sectionId, setSectionId] = useState<string>('');
  const [subjectQuery, setSubjectQuery] = useState('');
  const [subjectId, setSubjectId] = useState<string>(state.subjects[0]?.id ?? 'homeroom');
  const [days, setDays] = useState<string[]>(['Mon']);
  const [startTime24, setStartTime24] = useState('07:30');
  const [endTime24, setEndTime24] = useState('09:00');
  const [room, setRoom] = useState('');
  const [conflicts, setConflicts] = useState<ScheduleConflict[] | null>(null);

  // --- Timetable filters ---
  const [ttTeacherQuery, setTtTeacherQuery] = useState('');
  const [ttGradeFilter, setTtGradeFilter] = useState<string>(scopeGradeLevel ?? 'all');
  const [ttSectionFilter, setTtSectionFilter] = useState<string>('all');
  const [ttYearFilter, setTtYearFilter] = useState<string>('all');
  const [viewTeacherModalId, setViewTeacherModalId] = useState<string | null>(null);

  // Available grade levels & school years
  const gradeLevels = useMemo(() => {
    const set = new Set<string>(state.sections.map((s) => s.gradeLevel));
    if (set.size === 0) return ['Grade 11', 'Grade 12'];
    return Array.from(set).sort();
  }, [state.sections]);

  const schoolYears = useMemo(() => {
    const set = new Set<string>();
    if (state.meta.schoolYear) set.add(state.meta.schoolYear);
    state.schedules.forEach((sc) => { if (sc.schoolYear) set.add(sc.schoolYear); });
    return Array.from(set).sort();
  }, [state.meta.schoolYear, state.schedules]);

  // Filtered teachers for builder dropdown
  const filteredTeachers = useMemo(() => {
    const q = teacherQuery.trim().toLowerCase();
    return state.teachers.filter((t) => {
      if (scopeGradeLevel) {
        const teaches = state.assignments.some(
          (a) => a.teacherId === t.id && state.sections.find((s) => s.id === a.sectionId)?.gradeLevel === scopeGradeLevel
        );
        const hasSched = state.schedules.some((sc) => sc.teacherId === t.id && sc.gradeLevel === scopeGradeLevel);
        if (!teaches && !hasSched && t.gradeLeaderLevel !== scopeGradeLevel) return false;
      }
      if (!q) return true;
      return (
        (t.fullName || getTeacherName(t.id) || '').toLowerCase().includes(q) ||
        (t.employeeId || '').toLowerCase().includes(q)
      );
    });
  }, [state.teachers, state.assignments, state.sections, state.schedules, scopeGradeLevel, teacherQuery]);

  const activeTeacher = state.teachers.find((t) => t.id === selectedTeacherId) ?? filteredTeachers[0] ?? state.teachers[0];

  // Filtered sections by selected gradeLevel
  const gradeSections = useMemo(
    () => state.sections.filter((s) => s.gradeLevel === gradeLevel),
    [state.sections, gradeLevel]
  );

  const effectiveSectionId = gradeSections.some((s) => s.id === sectionId) ? sectionId : gradeSections[0]?.id ?? '';

  // Filtered subjects (searchable)
  const filteredSubjects = useMemo(() => {
    const q = subjectQuery.trim().toLowerCase();
    const list = state.subjects.filter(
      (sub) => !q || sub.title.toLowerCase().includes(q) || sub.code.toLowerCase().includes(q)
    );
    return list;
  }, [state.subjects, subjectQuery]);

  // Existing room suggestions from sections & schedules
  const roomSuggestions = useMemo(() => {
    const set = new Set<string>();
    state.sections.forEach((s) => { if (s.room) set.add(s.room); });
    state.schedules.forEach((s) => { if (s.room) set.add(s.room); });
    return Array.from(set).sort();
  }, [state.sections, state.schedules]);

  // Teacher's schedules & workload
  const teacherSchedules = useMemo(() => {
    if (!activeTeacher) return [];
    return state.schedules
      .filter((s) => s.teacherId === activeTeacher.id)
      .sort((a, b) => (parseTimeToMinutes(a.startTime) ?? 0) - (parseTimeToMinutes(b.startTime) ?? 0));
  }, [state.schedules, activeTeacher]);

  const adminLoadItems = useMemo(
    () => (activeTeacher ? state.adminLoads.filter((a) => a.teacherId === activeTeacher.id) : []),
    [state.adminLoads, activeTeacher]
  );
  const adminSyHrs = adminLoadItems.reduce((sum, a) => sum + (a.syHours || 0), 0);
  const workload = useMemo(
    () => (activeTeacher ? computeTeacherWorkload(state.schedules, activeTeacher.id, adminSyHrs) : null),
    [state.schedules, activeTeacher, adminSyHrs]
  );

  const itlPost = activeTeacher ? state.itlPosts.find((p) => p.teacherId === activeTeacher.id) : undefined;
  const approvedSchedules = teacherSchedules.filter((s) => s.status !== 'draft');
  const draftSchedules = teacherSchedules.filter((s) => s.status === 'draft');

  // --- Conflict Check ---
  const runConflictCheck = (): ScheduleConflict[] => {
    if (!activeTeacher) return [];
    const start12 = format24To12(startTime24);
    const end12 = format24To12(endTime24);
    const found = detectScheduleConflicts(
      {
        id: editingId ?? undefined,
        teacherId: activeTeacher.id,
        sectionId: effectiveSectionId,
        subjectId,
        days,
        startTime: start12,
        endTime: end12,
        room,
      },
      state.schedules,
      { teachers: state.teachers, sections: state.sections, subjects: state.subjects }
    );
    setConflicts(found);
    return found;
  };

  const resetForm = () => {
    setEditingId(null);
    setDays(['Mon']);
    setStartTime24('07:30');
    setEndTime24('09:00');
    setRoom('');
    setConflicts(null);
  };

  const toggleDay = (d: string) => {
    setConflicts(null);
    setDays((prev) => (prev.includes(d) ? (prev.length > 1 ? prev.filter((x) => x !== d) : prev) : [...prev, d]));
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !activeTeacher) return;
    if (!effectiveSectionId) {
      notify('Please select a section.', 'warning');
      return;
    }
    const sMin = parseTimeToMinutes(startTime24);
    const eMin = parseTimeToMinutes(endTime24);
    if (sMin === null || eMin === null || eMin <= sMin) {
      notify('End time must be after start time.', 'warning');
      return;
    }
    if (days.length === 0) {
      notify('Select at least one day.', 'warning');
      return;
    }
    const found = runConflictCheck();
    if (found.length > 0) {
      notify(`Cannot save: ${found.length} schedule conflict(s) detected.`, 'warning');
      return;
    }
    const start12 = format24To12(startTime24);
    const end12 = format24To12(endTime24);
    const payload = {
      gradeLevel,
      sectionId: effectiveSectionId,
      subjectId,
      teacherId: activeTeacher.id,
      day: DAY_LABEL(days),
      days: [...days],
      startTime: start12,
      endTime: end12,
      room: room.trim() || state.sections.find((s) => s.id === effectiveSectionId)?.room || 'TBA',
      uploadedBy: actorTeacherId ?? 'admin',
      updatedAt: new Date().toISOString(),
      status: 'draft' as const,
      schoolYear: state.meta.schoolYear,
    };

    if (editingId) {
      updateScheduleEntry(editingId, payload);
      notify('Schedule updated and saved as Draft.', 'success');
    } else {
      addScheduleEntry(payload);
      notify('Schedule saved as Draft successfully.', 'success');
    }
    resetForm();
  };

  const handleEditEntry = (entry: ScheduleEntry) => {
    setEditingId(entry.id);
    setGradeLevel(entry.gradeLevel);
    setSectionId(entry.sectionId);
    setSubjectId(entry.subjectId);
    setDays(getEntryDays(entry));
    setStartTime24(format12To24(entry.startTime));
    setEndTime24(format12To24(entry.endTime));
    setRoom(entry.room || '');
    setConflicts(null);
    setFlowStep('build');
  };

  const handleApproveEntry = (id: string) => {
    updateScheduleEntry(id, { status: 'approved', updatedAt: new Date().toISOString() });
    notify('Schedule approved.', 'success');
  };

  const handleApproveAllDrafts = () => {
    if (!activeTeacher) return;
    draftSchedules.forEach((d) => {
      updateScheduleEntry(d.id, { status: 'approved', updatedAt: new Date().toISOString() });
    });
    notify(`Approved ${draftSchedules.length} draft schedule(s).`, 'success');
  };

  const handlePostAndSendItl = () => {
    if (!activeTeacher || !isAdmin) return;
    if (draftSchedules.length > 0) {
      notify('Please approve all draft schedules before posting the official ITL.', 'warning');
      return;
    }
    const actorName = actorTeacherId ? getTeacherName(actorTeacherId) : 'School Admin';
    postTeacherItl(
      activeTeacher.id,
      activeTeacher.gradeLeaderLevel ?? gradeLevel,
      actorTeacherId ?? 'admin',
      actorName,
      actorTeacherId ? 'SHS Coordinator' : 'School Admin',
      'Generated and posted via Schedule Builder.'
    );
    notify(`ITL posted and sent to ${activeTeacher.fullName}!`, 'success');
    setFlowStep('itl-posted');
  };

  const handleExportItlExcel = () => {
    if (!activeTeacher || !workload) return;
    const rows = approvedSchedules.map((s) => ({
      Day: DAY_LABEL(getEntryDays(s)),
      'Start Time': s.startTime,
      'End Time': s.endTime,
      Subject: s.subjectId === 'homeroom' ? 'Homeroom Guidance' : getSubjectById(s.subjectId)?.title ?? s.subjectId,
      'Grade Level': s.gradeLevel,
      Section: getSectionName(s.sectionId),
      Room: s.room,
      'Hours / Week': Number(entryWeeklyHours(s).toFixed(2)),
    }));
    rows.push({
      Day: 'TOTAL',
      'Start Time': '',
      'End Time': '',
      Subject: `Teaching SY Hrs: ${workload.teachingSyHours.toFixed(1)} | Admin Hrs: ${workload.adminSyHours.toFixed(1)}`,
      'Grade Level': '',
      Section: `Total Workload: ${workload.totalSyHours.toFixed(1)} hrs`,
      Room: '',
      'Hours / Week': Number(workload.weeklyHours.toFixed(2)),
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ITL');
    XLSX.writeFile(wb, `ITL_${activeTeacher.fullName.replace(/[^a-zA-Z0-9]+/g, '_')}.xlsx`);
  };

  // --- All Teachers Weekly Timetable Data ---
  const filteredTimetableTeachers = useMemo(() => {
    const q = ttTeacherQuery.trim().toLowerCase();
    return state.teachers.filter((t) => {
      if (q && !(t.fullName || getTeacherName(t.id) || '').toLowerCase().includes(q) && !(t.employeeId || '').toLowerCase().includes(q)) return false;
      if (ttGradeFilter !== 'all' || ttSectionFilter !== 'all' || ttYearFilter !== 'all') {
        const hasMatch = state.schedules.some((sc) => {
          if (sc.teacherId !== t.id) return false;
          if (ttGradeFilter !== 'all' && sc.gradeLevel !== ttGradeFilter) return false;
          if (ttSectionFilter !== 'all' && sc.sectionId !== ttSectionFilter) return false;
          if (ttYearFilter !== 'all' && (sc.schoolYear || state.meta.schoolYear) !== ttYearFilter) return false;
          return true;
        });
        return hasMatch;
      }
      return true;
    });
  }, [state.teachers, state.schedules, state.meta.schoolYear, ttTeacherQuery, ttGradeFilter, ttSectionFilter, ttYearFilter]);

  const handleExportAllTimetableExcel = () => {
    const rows: Record<string, string | number>[] = [];
    filteredTimetableTeachers.forEach((t) => {
      const scheds = state.schedules.filter((sc) => {
        if (sc.teacherId !== t.id) return false;
        if (ttGradeFilter !== 'all' && sc.gradeLevel !== ttGradeFilter) return false;
        if (ttSectionFilter !== 'all' && sc.sectionId !== ttSectionFilter) return false;
        if (ttYearFilter !== 'all' && (sc.schoolYear || state.meta.schoolYear) !== ttYearFilter) return false;
        return true;
      });
      scheds.forEach((s) => {
        const post = state.itlPosts.find((p) => p.teacherId === t.id);
        rows.push({
          Teacher: t.fullName,
          'Employee No.': t.employeeId || '',
          Day: DAY_LABEL(getEntryDays(s)),
          'Start Time': s.startTime,
          'End Time': s.endTime,
          Subject: s.subjectId === 'homeroom' ? 'Homeroom Guidance' : getSubjectById(s.subjectId)?.title ?? s.subjectId,
          'Grade Level': s.gradeLevel,
          Section: getSectionName(s.sectionId),
          Room: s.room,
          Status: post?.status === 'posted' ? 'Posted' : s.status === 'draft' ? 'Draft' : 'Approved',
        });
      });
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'All Teachers Timetable');
    XLSX.writeFile(wb, `All_Teachers_Weekly_Timetable_${state.meta.schoolYear || 'SY'}.xlsx`);
  };

  const remainingWeeklyHrs = workload
    ? Math.max(0, DEFAULT_WEEKLY_TEACHING_TARGET_HRS - workload.weeklyHours)
    : DEFAULT_WEEKLY_TEACHING_TARGET_HRS;
  const loadPct = workload
    ? Math.min(100, (workload.weeklyHours / DEFAULT_WEEKLY_TEACHING_TARGET_HRS) * 100)
    : 0;

  const statusBadge = (entry: ScheduleEntry, posted: boolean) => {
    if (entry.status === 'draft') {
      return <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">Draft</span>;
    }
    if (posted) {
      return <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">Posted</span>;
    }
    return <span className="inline-flex items-center rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">Approved</span>;
  };

  const modalTeacher = viewTeacherModalId ? state.teachers.find((t) => t.id === viewTeacherModalId) : undefined;

  return (
    <div className="space-y-5">
      {/* Main Scheduler Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d5deee] bg-white p-3 shadow-sm">
        <div className="inline-flex rounded-xl bg-[#eef3fa] p-1">
          <button
            type="button"
            onClick={() => { setMainTab('builder'); setFlowStep('build'); }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-all ${
              mainTab === 'builder'
                ? 'bg-[#0f2748] text-[#fae28c] shadow-sm'
                : 'text-[#4d6282] hover:text-[#0f2748]'
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            Schedule Builder
          </button>
          <button
            type="button"
            onClick={() => setMainTab('timetable')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-all ${
              mainTab === 'timetable'
                ? 'bg-[#0f2748] text-[#fae28c] shadow-sm'
                : 'text-[#4d6282] hover:text-[#0f2748]'
            }`}
          >
            <Users className="h-4 w-4" />
            All Teachers Weekly Timetable
          </button>
        </div>
        <div className="flex items-center gap-2 text-xs font-bold text-[#5a6a86]">
          <span className="rounded-full bg-[#eef3fa] px-3 py-1 text-[#0f2748]">
            SY {state.meta.schoolYear || '2025–2026'}
          </span>
          {!canManage && (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-800">Read-Only View</span>
          )}
        </div>
      </div>

      {/* ======================================================= */}
      {/* TAB A: SCHEDULE BUILDER (6-step corporate flow)         */}
      {/* ======================================================= */}
      {mainTab === 'builder' && (
        <div className="space-y-5">
          {/* Flow Stepper */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              { label: '1. Select Teacher', active: flowStep === 'build' },
              { label: '2. Build Schedule', active: flowStep === 'build' },
              { label: '3. Save as Draft', active: flowStep === 'build' && teacherSchedules.length > 0 },
              { label: '4. Review & Generate ITL', active: flowStep === 'itl-preview' },
              { label: '5. Post & Send ITL', active: flowStep === 'itl-posted' },
            ].map((st) => (
              <div
                key={st.label}
                className={`rounded-xl border px-3 py-2 text-center text-xs font-bold transition-all ${
                  st.active
                    ? 'border-[#0f2748] bg-[#0f2748] text-[#fae28c]'
                    : 'border-[#d5deee] bg-white text-[#5a6a86]'
                }`}
              >
                {st.label}
              </div>
            ))}
          </div>

          {flowStep === 'itl-posted' && activeTeacher ? (
            <div className="mx-auto max-w-xl rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
                <CheckCircle2 className="h-10 w-10 text-emerald-600" />
              </div>
              <h2 className="font-display text-2xl font-extrabold text-[#0f2748]">ITL Posted Successfully!</h2>
              <p className="mt-2 text-sm text-[#5a6a86]">
                The Individual Teaching Load for <strong>{activeTeacher.fullName}</strong> has been finalized and sent to their teacher account.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setFlowStep('itl-preview')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1d4fc4] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#173fa0]"
                >
                  <Eye className="h-4 w-4" /> View ITL
                </button>
                <button
                  type="button"
                  onClick={() => setFlowStep('build')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#d5deee] bg-white px-5 py-2.5 text-sm font-bold text-[#0f2748] hover:bg-[#f4f7fc]"
                >
                  Back to Schedule Builder
                </button>
              </div>
            </div>
          ) : flowStep === 'itl-preview' && activeTeacher && workload ? (
            <div className="overflow-hidden rounded-2xl border border-[#d5deee] bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0f2748] px-6 py-4 text-white">
                <div>
                  <h2 className="font-display text-lg font-extrabold">Review &amp; Generate Individual Teaching Load (ITL)</h2>
                  <p className="text-xs text-[#c7d7ef]">SY {state.meta.schoolYear} · {activeTeacher.fullName} ({activeTeacher.employeeId || 'N/A'})</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${itlPost?.status === 'posted' ? 'bg-emerald-500 text-white' : 'bg-[#fae28c] text-[#0f2748]'}`}>
                  {itlPost?.status === 'posted' ? 'POSTED' : 'DRAFT'}
                </span>
              </div>

              <div className="space-y-5 p-6">
                {draftSchedules.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    <div className="flex items-center gap-2 font-semibold">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      {draftSchedules.length} draft schedule(s) are not yet approved and are excluded from the official ITL.
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        onClick={handleApproveAllDrafts}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                      >
                        Approve All Drafts
                      </button>
                    )}
                  </div>
                )}

                {/* DepEd ITL Preview Header */}
                <div className="rounded-xl border border-[#d5deee] p-5 print:border-black">
                  <div className="mb-4 text-center">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#5a6a86]">Department of Education · Lapasan National High School</p>
                    <h3 className="font-display text-xl font-extrabold text-[#0f2748]">Individual Teaching Load (ITL)</h3>
                    <p className="text-sm text-[#5a6a86]">SY {state.meta.schoolYear} | {activeTeacher.fullName} · Employee No. {activeTeacher.employeeId || '—'}</p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] border-collapse text-sm">
                      <thead>
                        <tr className="bg-[#0f2748] text-left text-white">
                          <th className="px-3 py-2 font-bold">Day</th>
                          <th className="px-3 py-2 font-bold">Time</th>
                          <th className="px-3 py-2 font-bold">Subject</th>
                          <th className="px-3 py-2 font-bold">Grade / Section</th>
                          <th className="px-3 py-2 font-bold">Room</th>
                          <th className="px-3 py-2 text-right font-bold">Hrs / Wk</th>
                        </tr>
                      </thead>
                      <tbody>
                        {approvedSchedules.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-3 py-6 text-center text-[#5a6a86]">
                              No approved schedules yet. Approve draft schedules first to generate the ITL.
                            </td>
                          </tr>
                        ) : (
                          approvedSchedules.map((s) => (
                            <tr key={s.id} className="border-b border-[#e4ebf5]">
                              <td className="px-3 py-2 font-semibold text-[#0f2748]">{DAY_LABEL(getEntryDays(s))}</td>
                              <td className="px-3 py-2 text-[#4d6282]">{s.startTime} – {s.endTime}</td>
                              <td className="px-3 py-2 font-semibold text-[#0f2748]">
                                {s.subjectId === 'homeroom' ? 'Homeroom Guidance' : getSubjectById(s.subjectId)?.title ?? s.subjectId}
                              </td>
                              <td className="px-3 py-2 text-[#4d6282]">{s.gradeLevel} · {getSectionName(s.sectionId)}</td>
                              <td className="px-3 py-2 text-[#4d6282]">{s.room}</td>
                              <td className="px-3 py-2 text-right font-bold text-[#0f2748]">{entryWeeklyHours(s).toFixed(2)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Workload Totals */}
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-[#f4f7fc] p-3">
                      <p className="text-xs font-bold uppercase text-[#5a6a86]">Teaching Load (SY)</p>
                      <p className="text-xl font-extrabold text-[#0f2748]">{workload.teachingSyHours.toFixed(1)} hrs</p>
                      <p className="text-xs text-[#5a6a86]">{workload.weeklyHours.toFixed(2)} hrs / week</p>
                    </div>
                    <div className="rounded-xl bg-[#f4f7fc] p-3">
                      <p className="text-xs font-bold uppercase text-[#5a6a86]">Administrative Load</p>
                      <p className="text-xl font-extrabold text-[#0f2748]">{workload.adminSyHours.toFixed(1)} hrs</p>
                      <p className="text-xs text-[#5a6a86]">{adminLoadItems.length} designation(s)</p>
                    </div>
                    <div className="rounded-xl bg-[#0f2748] p-3 text-white">
                      <p className="text-xs font-bold uppercase text-[#fae28c]">Total Workload</p>
                      <p className="text-xl font-extrabold">{workload.totalSyHours.toFixed(1)} hrs</p>
                      <p className="text-xs text-[#c7d7ef]">Teaching + Administrative</p>
                    </div>
                  </div>

                  {/* Signatures */}
                  <div className="mt-8 grid gap-6 text-center sm:grid-cols-2">
                    <div>
                      <div className="mx-auto mb-1 w-48 border-b border-[#0f2748]" />
                      <p className="text-sm font-bold text-[#0f2748]">{activeTeacher.fullName}</p>
                      <p className="text-xs text-[#5a6a86]">Prepared for · Teacher</p>
                    </div>
                    <div>
                      <div className="mx-auto mb-1 w-48 border-b border-[#0f2748]" />
                      <p className="text-sm font-bold text-[#0f2748]">{principalName(state) || 'School Principal / SHS Coordinator'}</p>
                      <p className="text-xs text-[#5a6a86]">Approved by</p>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setFlowStep('build')}
                    className="rounded-xl border border-[#d5deee] px-4 py-2 text-sm font-bold text-[#0f2748] hover:bg-[#f4f7fc]"
                  >
                    ← Back to Schedule
                  </button>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#d5deee] bg-white px-4 py-2 text-sm font-bold text-[#0f2748] hover:bg-[#f4f7fc]"
                    >
                      <Printer className="h-4 w-4" /> Preview / Print
                    </button>
                    <button
                      type="button"
                      onClick={handleExportItlExcel}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#d5deee] bg-white px-4 py-2 text-sm font-bold text-[#0f2748] hover:bg-[#f4f7fc]"
                    >
                      <Download className="h-4 w-4" /> Download Excel
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={handlePostAndSendItl}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d4fc4] px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#173fa0]"
                      >
                        <Send className="h-4 w-4" /> Post &amp; Send ITL
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* LEFT: Select Teacher & Workload Card */}
              <div className="space-y-4 lg:col-span-4">
                <div className="rounded-2xl border border-[#d5deee] bg-white p-5 shadow-sm">
                  <h3 className="font-display text-base font-extrabold text-[#0f2748]">Select Teacher</h3>
                  <div className="relative mt-3">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8596b0]" />
                    <input
                      type="text"
                      value={teacherQuery}
                      onChange={(e) => setTeacherQuery(e.target.value)}
                      placeholder="Search teacher or employee #..."
                      className="w-full rounded-xl border border-[#d5deee] bg-[#f8fafd] py-2 pl-9 pr-3 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
                    />
                  </div>
                  <select
                    value={activeTeacher?.id ?? ''}
                    onChange={(e) => { setSelectedTeacherId(e.target.value); setConflicts(null); setEditingId(null); }}
                    className="mt-2.5 w-full rounded-xl border border-[#d5deee] bg-white px-3 py-2 text-sm font-semibold text-[#0f2748] outline-none focus:border-[#1d4fc4]"
                  >
                    {filteredTeachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} {t.employeeId ? `(${t.employeeId})` : ''}
                      </option>
                    ))}
                  </select>

                  {activeTeacher && workload && (
                    <div className="mt-4 space-y-3 rounded-xl border border-[#e4ebf5] bg-[#f8fafd] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#0f2748]">{activeTeacher.fullName}</p>
                          <p className="text-xs text-[#5a6a86]">Employee No.: {activeTeacher.employeeId || '—'}</p>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${itlPost?.status === 'posted' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                          {itlPost?.status === 'posted' ? 'ITL Posted' : 'Draft'}
                        </span>
                      </div>

                      <div>
                        <div className="flex justify-between text-xs font-bold text-[#0f2748]">
                          <span>Current Load (Weekly)</span>
                          <span>{workload.weeklyHours.toFixed(2)} / {DEFAULT_WEEKLY_TEACHING_TARGET_HRS} hrs</span>
                        </div>
                        <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#dde6f4]">
                          <div
                            className={`h-full rounded-full transition-all ${loadPct >= 100 ? 'bg-amber-500' : 'bg-[#1d4fc4]'}`}
                            style={{ width: `${loadPct}%` }}
                          />
                        </div>
                        <p className="mt-1 text-xs text-[#5a6a86]">
                          Remaining: <strong className="text-[#0f2748]">{remainingWeeklyHrs.toFixed(2)} hrs/wk</strong>
                        </p>
                      </div>

                      {/* Automatic Workload Tracker */}
                      <div className="grid grid-cols-3 gap-2 border-t border-[#e4ebf5] pt-3 text-center">
                        <div>
                          <p className="text-[10px] font-bold uppercase text-[#5a6a86]">Teaching</p>
                          <p className="text-sm font-extrabold text-[#0f2748]">{workload.teachingSyHours.toFixed(0)}h</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-[#5a6a86]">Admin</p>
                          <p className="text-sm font-extrabold text-[#0f2748]">{workload.adminSyHours.toFixed(0)}h</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-[#1d4fc4]">Overall</p>
                          <p className="text-sm font-extrabold text-[#1d4fc4]">{workload.totalSyHours.toFixed(0)}h</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT: Build Schedule Form + Teacher Schedule Table */}
              <div className="space-y-5 lg:col-span-8">
                {canManage && (
                  <form onSubmit={handleSaveDraft} className="rounded-2xl border border-[#d5deee] bg-white p-5 shadow-sm">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-base font-extrabold text-[#0f2748]">
                        {editingId ? 'Edit Schedule Assignment' : 'Build Schedule Assignment'}
                      </h3>
                      {editingId && (
                        <button type="button" onClick={resetForm} className="text-xs font-bold text-rose-600 hover:underline">
                          Cancel Edit
                        </button>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#4d6282]">Grade Level</label>
                        <select
                          value={gradeLevel}
                          onChange={(e) => { setGradeLevel(e.target.value); setConflicts(null); }}
                          className="w-full rounded-xl border border-[#d5deee] bg-white px-3 py-2 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
                        >
                          {gradeLevels.map((g) => <option key={g} value={g}>{g}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#4d6282]">Section</label>
                        <select
                          value={effectiveSectionId}
                          onChange={(e) => { setSectionId(e.target.value); setConflicts(null); }}
                          className="w-full rounded-xl border border-[#d5deee] bg-white px-3 py-2 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
                        >
                          {gradeSections.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.track})</option>)}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-bold text-[#4d6282]">Subject (searchable)</label>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8596b0]" />
                            <input
                              type="text"
                              value={subjectQuery}
                              onChange={(e) => setSubjectQuery(e.target.value)}
                              placeholder="Filter subject name or code..."
                              className="w-full rounded-xl border border-[#d5deee] bg-[#f8fafd] py-2 pl-9 pr-3 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
                            />
                          </div>
                          <select
                            value={subjectId}
                            onChange={(e) => { setSubjectId(e.target.value); setConflicts(null); }}
                            className="w-full rounded-xl border border-[#d5deee] bg-white px-3 py-2 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
                          >
                            <option value="homeroom">Homeroom Guidance (HGP)</option>
                            {filteredSubjects.map((sub) => (
                              <option key={sub.id} value={sub.id}>{sub.code} — {sub.title}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-bold text-[#4d6282]">Day(s) (Monday–Friday)</label>
                        <div className="flex flex-wrap gap-2">
                          {WEEKDAYS.map((d) => {
                            const active = days.includes(d);
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() => toggleDay(d)}
                                className={`rounded-lg border px-3.5 py-1.5 text-xs font-bold transition-all ${
                                  active
                                    ? 'border-[#0f2748] bg-[#0f2748] text-[#fae28c]'
                                    : 'border-[#d5deee] bg-white text-[#4d6282] hover:bg-[#f4f7fc]'
                                }`}
                              >
                                {d}
                              </button>
                            );
                          })}
                          <button type="button" onClick={() => { setDays(['Mon', 'Tue', 'Wed', 'Thu']); setConflicts(null); }} className="rounded-lg border border-dashed border-[#b6c6e0] px-2.5 py-1.5 text-xs font-semibold text-[#5a6a86] hover:text-[#0f2748]">Mon–Thu</button>
                          <button type="button" onClick={() => { setDays([...WEEKDAYS]); setConflicts(null); }} className="rounded-lg border border-dashed border-[#b6c6e0] px-2.5 py-1.5 text-xs font-semibold text-[#5a6a86] hover:text-[#0f2748]">Mon–Fri</button>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#4d6282]">Start Time</label>
                        <input
                          type="time"
                          value={startTime24}
                          onChange={(e) => { setStartTime24(e.target.value); setConflicts(null); }}
                          className="w-full rounded-xl border border-[#d5deee] bg-white px-3 py-2 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#4d6282]">End Time</label>
                        <input
                          type="time"
                          value={endTime24}
                          onChange={(e) => { setEndTime24(e.target.value); setConflicts(null); }}
                          className="w-full rounded-xl border border-[#d5deee] bg-white px-3 py-2 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-bold text-[#4d6282]">Room</label>
                        <input
                          type="text"
                          list="gp-room-list"
                          value={room}
                          onChange={(e) => { setRoom(e.target.value); setConflicts(null); }}
                          placeholder="e.g. SHS-101"
                          className="w-full rounded-xl border border-[#d5deee] bg-white px-3 py-2 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
                        />
                        <datalist id="gp-room-list">
                          {roomSuggestions.map((r) => <option key={r} value={r} />)}
                        </datalist>
                      </div>
                    </div>

                    {/* Conflict Detection Banner */}
                    {conflicts !== null && (
                      conflicts.length === 0 ? (
                        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                          No schedule conflict. You can save this schedule as Draft.
                        </div>
                      ) : (
                        <div className="mt-4 space-y-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                          <div className="flex items-center gap-2 font-bold">
                            <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />
                            {conflicts.length} Schedule Conflict(s) Detected — Cannot Save
                          </div>
                          <ul className="list-inside list-disc space-y-1 text-xs">
                            {conflicts.map((c, idx) => (
                              <li key={idx}><strong>{c.type}:</strong> {c.teacherName} · {c.sectionName} · {c.subjectTitle} · {c.overlappingDays.join(', ')} ({c.timeRange}) · {c.room}</li>
                            ))}
                          </ul>
                        </div>
                      )
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={runConflictCheck}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d4fc4] px-4 py-2 text-sm font-bold text-white hover:bg-[#173fa0]"
                      >
                        <ShieldCheck className="h-4 w-4" /> Check Schedule Conflict
                      </button>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f2748] px-5 py-2 text-sm font-bold text-[#fae28c] hover:bg-[#173764]"
                      >
                        <Save className="h-4 w-4" /> {editingId ? 'Update Draft' : 'Save as Draft'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Teacher's Schedule Table */}
                <div className="rounded-2xl border border-[#d5deee] bg-white p-5 shadow-sm">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-extrabold text-[#0f2748]">
                        {activeTeacher ? `${activeTeacher.fullName}'s Schedule` : 'Teacher Schedule'}
                      </h3>
                      <p className="text-xs text-[#5a6a86]">
                        {draftSchedules.length} draft · {approvedSchedules.length} approved
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canManage && draftSchedules.length > 0 && (
                        <button
                          type="button"
                          onClick={handleApproveAllDrafts}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve All Drafts
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setFlowStep('itl-preview')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f2748] px-4 py-1.5 text-xs font-bold text-[#fae28c] hover:bg-[#173764]"
                      >
                        <FileText className="h-3.5 w-3.5" /> Generate ITL
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[620px] border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#d5deee] text-left text-xs uppercase text-[#5a6a86]">
                          <th className="py-2 pr-3 font-bold">Day</th>
                          <th className="py-2 pr-3 font-bold">Time</th>
                          <th className="py-2 pr-3 font-bold">Subject</th>
                          <th className="py-2 pr-3 font-bold">Section</th>
                          <th className="py-2 pr-3 font-bold">Room</th>
                          <th className="py-2 pr-3 font-bold">Status</th>
                          {canManage && <th className="py-2 text-right font-bold">Actions</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {teacherSchedules.length === 0 ? (
                          <tr>
                            <td colSpan={canManage ? 7 : 6} className="py-8 text-center text-sm text-[#5a6a86]">
                              No schedule assignments yet for this teacher.
                            </td>
                          </tr>
                        ) : (
                          teacherSchedules.map((s) => (
                            <tr key={s.id} className="border-b border-[#eef3fa] hover:bg-[#f8fafd]">
                              <td className="py-2.5 pr-3 font-semibold text-[#0f2748]">{DAY_LABEL(getEntryDays(s))}</td>
                              <td className="py-2.5 pr-3 text-[#4d6282]">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3.5 w-3.5 text-[#8596b0]" />
                                  {s.startTime} – {s.endTime}
                                </span>
                              </td>
                              <td className="py-2.5 pr-3 font-semibold text-[#0f2748]">
                                {s.subjectId === 'homeroom' ? 'Homeroom Guidance' : getSubjectById(s.subjectId)?.title ?? s.subjectId}
                              </td>
                              <td className="py-2.5 pr-3 text-[#4d6282]">{s.gradeLevel} · {getSectionName(s.sectionId)}</td>
                              <td className="py-2.5 pr-3 text-[#4d6282]">{s.room}</td>
                              <td className="py-2.5 pr-3">{statusBadge(s, itlPost?.status === 'posted')}</td>
                              {canManage && (
                                <td className="py-2.5 text-right">
                                  <div className="inline-flex items-center gap-1">
                                    {s.status === 'draft' && (
                                      <button
                                        type="button"
                                        title="Approve Draft"
                                        onClick={() => handleApproveEntry(s.id)}
                                        className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-50"
                                      >
                                        <CheckCircle2 className="h-4 w-4" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      title="Edit"
                                      onClick={() => handleEditEntry(s)}
                                      className="rounded-lg p-1.5 text-[#1d4fc4] hover:bg-sky-50"
                                    >
                                      <Edit3 className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      title="Delete"
                                      onClick={() => { deleteScheduleEntry(s.id); notify('Schedule deleted.', 'info'); }}
                                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB B: ALL TEACHERS WEEKLY TIMETABLE (Read-Only)        */}
      {/* ======================================================= */}
      {mainTab === 'timetable' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="rounded-2xl border border-[#d5deee] bg-white p-4 shadow-sm">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8596b0]" />
                <input
                  type="text"
                  value={ttTeacherQuery}
                  onChange={(e) => setTtTeacherQuery(e.target.value)}
                  placeholder="Search teacher..."
                  className="w-full rounded-xl border border-[#d5deee] bg-[#f8fafd] py-2 pl-9 pr-3 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
                />
              </div>
              <select
                value={ttGradeFilter}
                onChange={(e) => { setTtGradeFilter(e.target.value); setTtSectionFilter('all'); }}
                className="rounded-xl border border-[#d5deee] bg-white px-3 py-2 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
              >
                <option value="all">All Grade Levels</option>
                {gradeLevels.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <select
                value={ttSectionFilter}
                onChange={(e) => setTtSectionFilter(e.target.value)}
                className="rounded-xl border border-[#d5deee] bg-white px-3 py-2 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
              >
                <option value="all">All Sections</option>
                {state.sections
                  .filter((s) => ttGradeFilter === 'all' || s.gradeLevel === ttGradeFilter)
                  .map((s) => <option key={s.id} value={s.id}>{s.gradeLevel} · {s.name}</option>)}
              </select>
              <select
                value={ttYearFilter}
                onChange={(e) => setTtYearFilter(e.target.value)}
                className="rounded-xl border border-[#d5deee] bg-white px-3 py-2 text-sm text-[#0f2748] outline-none focus:border-[#1d4fc4]"
              >
                <option value="all">All School Years</option>
                {schoolYears.map((sy) => <option key={sy} value={sy}>SY {sy}</option>)}
              </select>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#eef3fa] pt-3">
              {/* Status Legend */}
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[#5a6a86]">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Draft</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Approved</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Posted ITL</span>
                <span className="text-[#8596b0]">· Showing {filteredTimetableTeachers.length} teacher(s)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#d5deee] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0f2748] hover:bg-[#f4f7fc]"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={handleExportAllTimetableExcel}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f2748] px-3.5 py-1.5 text-xs font-bold text-[#fae28c] hover:bg-[#173764]"
                >
                  <Download className="h-3.5 w-3.5" /> Export Excel
                </button>
              </div>
            </div>
          </div>

          {/* Weekly Timetable Matrix */}
          <div className="overflow-x-auto rounded-2xl border border-[#d5deee] bg-white shadow-sm">
            <table className="w-full min-w-[960px] border-collapse text-xs">
              <thead>
                <tr className="bg-[#0f2748] text-left text-white">
                  <th className="w-52 px-4 py-3 font-bold">Teacher</th>
                  {WEEKDAYS.map((d) => (
                    <th key={d} className="px-3 py-3 font-bold">{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredTimetableTeachers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#5a6a86]">
                      No teachers match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredTimetableTeachers.map((t) => {
                    const post = state.itlPosts.find((p) => p.teacherId === t.id);
                    const posted = post?.status === 'posted';
                    const tScheds = state.schedules
                      .filter((sc) => {
                        if (sc.teacherId !== t.id) return false;
                        if (ttGradeFilter !== 'all' && sc.gradeLevel !== ttGradeFilter) return false;
                        if (ttSectionFilter !== 'all' && sc.sectionId !== ttSectionFilter) return false;
                        if (ttYearFilter !== 'all' && (sc.schoolYear || state.meta.schoolYear) !== ttYearFilter) return false;
                        return true;
                      })
                      .sort((a, b) => (parseTimeToMinutes(a.startTime) ?? 0) - (parseTimeToMinutes(b.startTime) ?? 0));

                    return (
                      <tr key={t.id} className="border-b border-[#e4ebf5] align-top hover:bg-[#f8fafd]">
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setViewTeacherModalId(t.id)}
                            className="text-left font-bold text-[#0f2748] hover:text-[#1d4fc4] hover:underline"
                          >
                            {t.fullName}
                          </button>
                          <div className="mt-0.5 text-[11px] text-[#5a6a86]">{t.employeeId || '—'}</div>
                          <div className="mt-1">
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${posted ? 'bg-emerald-100 text-emerald-800' : 'bg-[#eef3fa] text-[#4d6282]'}`}>
                              {posted ? 'ITL Posted' : `${tScheds.length} class(es)`}
                            </span>
                          </div>
                        </td>
                        {WEEKDAYS.map((day) => {
                          const dayItems = tScheds.filter((sc) => getEntryDays(sc).includes(day));
                          return (
                            <td key={day} className="min-w-[140px] px-2.5 py-2.5">
                              {dayItems.length === 0 ? (
                                <span className="text-[#c5d0e2]">—</span>
                              ) : (
                                <div className="space-y-1.5">
                                  {dayItems.map((sc) => {
                                    const borderCls =
                                      sc.status === 'draft'
                                        ? 'border-l-amber-400 bg-amber-50/70'
                                        : posted
                                        ? 'border-l-emerald-500 bg-emerald-50/70'
                                        : 'border-l-sky-500 bg-sky-50/70';
                                    return (
                                      <div key={`${sc.id}-${day}`} className={`rounded-lg border border-[#e4ebf5] border-l-4 p-2 ${borderCls}`}>
                                        <div className="font-bold text-[#0f2748]">
                                          {sc.subjectId === 'homeroom' ? 'HGP' : getSubjectById(sc.subjectId)?.title ?? sc.subjectId}
                                        </div>
                                        <div className="mt-0.5 text-[11px] font-semibold text-[#1d4fc4]">
                                          {sc.gradeLevel} · {getSectionName(sc.sectionId)}
                                        </div>
                                        <div className="mt-0.5 text-[10px] text-[#5a6a86]">
                                          {sc.startTime}–{sc.endTime} · {sc.room}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Individual Teacher Full Weekly Timetable Modal */}
      {modalTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f2748]/60 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0f2748] px-6 py-4 text-white">
              <div>
                <h3 className="font-display text-lg font-extrabold">{modalTeacher.fullName} — Full Weekly Timetable</h3>
                <p className="text-xs text-[#c7d7ef]">Employee No. {modalTeacher.employeeId || '—'} · SY {state.meta.schoolYear}</p>
              </div>
              <button type="button" onClick={() => setViewTeacherModalId(null)} className="rounded-lg p-1.5 hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5">
              <div className="grid gap-3 sm:grid-cols-5">
                {WEEKDAYS.map((day) => {
                  const items = state.schedules
                    .filter((sc) => sc.teacherId === modalTeacher.id && getEntryDays(sc).includes(day))
                    .sort((a, b) => (parseTimeToMinutes(a.startTime) ?? 0) - (parseTimeToMinutes(b.startTime) ?? 0));
                  return (
                    <div key={day} className="rounded-xl border border-[#d5deee] bg-[#f8fafd] p-3">
                      <div className="mb-2 border-b border-[#d5deee] pb-1 text-center text-xs font-extrabold uppercase text-[#0f2748]">{day}</div>
                      {items.length === 0 ? (
                        <p className="text-center text-xs text-[#8596b0]">No classes</p>
                      ) : (
                        <div className="space-y-2">
                          {items.map((sc) => (
                            <div key={sc.id} className="rounded-lg border border-[#d5deee] bg-white p-2 text-xs">
                              <p className="font-bold text-[#0f2748]">{sc.subjectId === 'homeroom' ? 'Homeroom' : getSubjectById(sc.subjectId)?.title ?? sc.subjectId}</p>
                              <p className="text-[11px] font-semibold text-[#1d4fc4]">{sc.gradeLevel} · {getSectionName(sc.sectionId)}</p>
                              <p className="text-[11px] text-[#5a6a86]">{sc.startTime}–{sc.endTime}</p>
                              <p className="text-[11px] text-[#5a6a86]">Room: {sc.room}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl border border-[#d5deee] px-4 py-2 text-xs font-bold text-[#0f2748] hover:bg-[#f4f7fc]">
                  <Printer className="h-4 w-4" /> Print
                </button>
                <button type="button" onClick={() => setViewTeacherModalId(null)} className="rounded-xl bg-[#0f2748] px-4 py-2 text-xs font-bold text-[#fae28c]">
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
