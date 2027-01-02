import { SectionRecords } from './modules/SectionRecords';
import { CmssSubjects } from './modules/CmssSubjects';
import { useStoredTab } from '../utils/useStoredTab';
import { CmssSubmissions } from './modules/CmssSubmissions';
import { CmssReport } from './modules/CmssReport';
import { HomeDashboard } from './HomeDashboard';
import { AttendanceSubmitCard } from './AttendanceSubmitCard';
import { SubmissionSettings, SyncedCard, useSubmissionShown, useSyncedSubmissions } from './SubmissionSync';
import { LeaveModule } from './modules/LeaveModule';
import { LeaveAlerts, useLeaveNotes } from './LeaveAlerts';
import { MissingSubmissions } from './MissingSubmissions';
import { LisRequestsModule } from './modules/LisRequestsModule';
import { schoolWeek } from '../utils/schoolWeek';
import { TopPerformers } from './Extras';
import { ParentProofs } from './ParentConfirmations';
import { ChatBubble } from './ChatBubble';
import { BirthdayBanner } from './BirthdayBanner';
import React, { useMemo, useState } from 'react';
import { Activity, Archive, BookOpen, Briefcase, Calendar, CalendarDays, CheckCircle2, ClipboardCheck, CreditCard, FileBarChart2, FileSpreadsheet, FileText, Flag, HeartHandshake, HeartPulse, Home, Layers, Lock, MessageSquare, MessagesSquare, Monitor, NotebookPen, PenLine, Send, Settings, ShieldAlert, Unlock, UserCheck, UserCog, UserMinus, Users, Trophy, GraduationCap, School } from 'lucide-react';
import { Sf4Module } from './modules/Sf4Module';
import { useSchool } from '../context/SchoolContext';
import { AppShell, HeaderNotification, NavItem } from './AppShell';
import { WelcomeBanner } from './WelcomeBanner';
import {
  AdminClassRecordModule,
  AssessmentRecordModule,
  AttendanceModule,
} from './modules/TeachingModules';
import {
  AnecdotalRecordsModule,
  BehaviorMonitoringModule,
  GuidanceReportsModule,
  MyNotebookModule,
  PhHolidaysModule,
  SchoolCalendarModule,
} from './modules/MonitoringAndTools';
import {
  ItlPostingModule,
  JdvpMonitoringModule,
  MonthlyEnrollmentModule,
} from './modules/LeadershipModules';
import {
  ActivityLogsCalendarModule,
  ClassSetupModule,
  ComLabInventoryModule,
  IdGeneratorModule,
  ReportsExportModule,
  SettingsModule,
  UserManagementModule,
} from './modules/ManagementModules';
import { SignatoriesModule } from './SignatoriesModule';
import {
  AnnouncementsFeed,
  LearnerMessagesModule,
  LearnerStatusModule,
  SchoolArchivesModule,
} from './modules/CommunityModules';
import {
  DllMonitoringModule,
  FacultyChatModule,
  MedicalRequestsModule,
} from './modules/CoordinationAndFormsModules';

type AdminTab =
  | 'section-records'
  | 'cmss'
  | 'lis-requests'
  | 'leave'
  | 'overview'
  // TEACHING
  | 'schedule'
  | 'top'
  | 'proofs'
  | 'attendance'
  | 'class-record'
  | 'assessment-record'
  // LEARNER MONITORING
  | 'anecdotal'
  | 'behavior'
  | 'guidance'
  // TOOLS
  | 'calendar'
  | 'notebook'
  | 'holidays'
  // MANAGEMENT
  | 'class-setup'
  | 'cs-tagging'
  | 'cs-subjects'
  | 'cs-sections'
  | 'cs-advisers'
  | 'cs-leaders'
  | 'cs-schedule'
  | 'cs-learners'
  | 'id-generator'
  | 'com-lab'
  | 'reports'
  | 'activity-logs'
  | 'signatories'
  | 'settings'
  | 'users'
  | 'accounts'
  | 'records'
  | 'monitoring'
  | 'coordination'
  | 'communication'
  | 'system'
  | 'faculty-accounts'
  | 'messages'
  | 'faculty-chat'
  | 'medical'
  | 'learner-status'
  | 'archives'
  // SHS LEADERSHIP
  | 'lead-itl'
  | 'lead-jdvp'
  | 'lead-dll'
  | 'lead-enrollment'
  | 'lead-sf4';

export const AdminPortal: React.FC = () => {
  const { updateSchoolMeta, state, activeTerm, toggleTermLock } = useSchool();
  const [tab, setTab] = useStoredTab<AdminTab>('admin', 'overview');
  const synced = useSyncedSubmissions();
  const showSubmission = useSubmissionShown();

  const openAnecdotalCount = useMemo(
    () => state.anecdotalRecords.filter((r) => r.status === 'open').length,
    [state.anecdotalRecords]
  );

  const uniqueActiveUsers = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const recentLogs = state.activityLogs.filter((l) => l.timestamp.slice(0, 10) === todayKey);
    const source = recentLogs.length > 0 ? recentLogs : state.activityLogs;
    return new Set(source.map((l) => l.actorId)).size;
  }, [state.activityLogs]);

  const termPostedCount = useMemo(
    () => state.postedGrades.filter((pg) => pg.termId === activeTerm).length,
    [state.postedGrades, activeTerm]
  );

  const termAckCount = useMemo(
    () => state.parentAcknowledgements.filter((pa) => pa.termId === activeTerm).length,
    [state.parentAcknowledgements, activeTerm]
  );

  const activeAssignmentsCount = useMemo(
    () => state.assignments.filter((a) => a.active).length,
    [state.assignments]
  );

  const pendingMedicalCount = (state.medicalRequests ?? []).filter((r) => r.status === 'pending').length;
  const pendingAttendanceCount = (state.attendanceSubmissions ?? []).filter((s) => s.status === 'submitted').length;
  const activeWeek = schoolWeek(state.meta.schoolYearStart, state.meta.schoolYearEnd).week;
  const missingDllCount = state.teachers.filter(
    (t) =>
      !(state.dllSubmissions ?? []).some(
        (d) => d.teacherId === t.id && d.termId === activeTerm && d.weekNumber === activeWeek && d.status !== 'returned'
      )
  ).length;
  const facultyChatCount = (state.facultyChatMessages ?? []).length;

  const leaveNotes = useLeaveNotes(null);
  const newLis = (state.lisRequests ?? []).filter((r) => r.status === 'Submitted').length;
  const adminNotifications = useMemo<HeaderNotification[]>(() => {
    const list: HeaderNotification[] = (state.subjectRequests ?? []).map((r) => ({
      id: r.id, title: `Subject request: ${r.title}`, detail: `${r.requestedBy} · ${r.gradeLevel}`, tone: 'alert', targetTab: 'cs-subjects',
    }));
    if (pendingMedicalCount > 0) {
      list.push({
        id: 'adm-med',
        title: `${pendingMedicalCount} pending medical request(s)`,
        detail: 'Learners awaiting medicine or clinic support.',
        tone: 'alert',
        targetTab: 'medical',
      });
    }
    if (missingDllCount > 0) {
      list.push({
        id: 'adm-dll',
        title: `${missingDllCount} teacher(s) missing DLL`,
        detail: `${activeTerm} · Week #${activeWeek} not yet submitted.`,
        tone: 'warning',
        targetTab: 'lead-dll',
      });
    }
    if (pendingAttendanceCount > 0) {
      list.push({
        id: 'adm-att',
        title: `${pendingAttendanceCount} submitted attendance sheet(s)`,
        detail: 'Awaiting LIS / Admin verification.',
        tone: 'info',
        targetTab: 'attendance',
      });
    }
    let lastBackup = 0;
    try { lastBackup = Number(localStorage.getItem('gp_last_backup') ?? 0); } catch { /* storage blocked */ }
    if (Date.now() - lastBackup > 7 * 24 * 60 * 60 * 1000) {
      list.push({
        id: 'adm-backup',
        title: 'School data backup is due',
        detail: 'No backup downloaded on this device in the last 7 days. Open Reports to download one.',
        tone: 'warning',
        targetTab: 'reports',
      });
    }
    return list;
  }, [tab, pendingMedicalCount, missingDllCount, pendingAttendanceCount, activeTerm, activeWeek, state.subjectRequests]);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Dashboard', icon: Home, group: 'Home' },
    { id: 'top', label: 'Top Performing Students', icon: Trophy, group: 'Home' },
    { id: 'proofs', label: 'Parent Confirmations', icon: Home, group: 'Home' },
    { id: 'lis-requests', label: 'LIS Requests', icon: Home, group: 'Home', badge: (state.lisRequests ?? []).filter((r) => r.status === 'Submitted').length || undefined, badgeTone: 'alert' },
    {
      id: 'accounts',
      label: 'Accounts',
      icon: UserCog,
      group: 'ADMIN SETTINGS',
      children: [
        { id: 'users', label: 'Learner Accounts' },
        { id: 'faculty-accounts', label: 'Faculty' },
      ],
    },
    {
      id: 'class-setup',
      label: 'Class Setup',
      icon: Layers,
      group: 'ADMIN SETTINGS',
      children: [
        { id: 'learner-status', label: 'Learner Status' },
        { id: 'cs-tagging', label: 'Teacher Tagging' },
        { id: 'cs-subjects', label: 'Subjects' },
        { id: 'cs-sections', label: 'Sections' },
        { id: 'cs-advisers', label: 'Section Advisers' },
        { id: 'cs-leaders', label: 'Grade Leaders' },
      ],
    },
    {
      id: 'records',
      label: 'Class Records',
      icon: ClipboardCheck,
      group: 'ADMIN SETTINGS',
      children: [
        { id: 'class-record', label: 'Class Record' },
        { id: 'assessment-record', label: 'Assessment Record' },
        { id: 'attendance', label: 'Attendance' },
        { id: 'cmss', label: 'CMSS Report' },
        { id: 'section-records', label: 'Section Records' },
      ],
    },
    {
      id: 'monitoring',
      label: 'Learner Monitoring',
      icon: ShieldAlert,
      group: 'ADMIN SETTINGS',
      badge: openAnecdotalCount + pendingMedicalCount || undefined,
      children: [
        { id: 'anecdotal', label: 'Anecdotal Records' },
        { id: 'behavior', label: 'Behavior' },
        { id: 'guidance', label: 'Guidance Reports' },
        { id: 'medical', label: 'Medical Requests' },
      ],
    },
    {
      id: 'coordination',
      label: 'SHS Coordination',
      icon: Briefcase,
      group: 'ADMIN SETTINGS',
      badge: missingDllCount || undefined,
      children: [
        { id: 'lead-itl', label: 'Teaching Loads & ITLs' },
        { id: 'lead-enrollment', label: 'Monthly Enrollment' },
        { id: 'lead-sf4', label: 'SF4 Monthly Report' },
        { id: 'lead-dll', label: 'DLL Monitoring' },
        { id: 'lead-jdvp', label: 'JDVP / OJT Monitor' },
        { id: 'leave', label: 'Leave Scheduler' },
      ],
    },
    {
      id: 'communication',
      label: 'Messages & Calendar',
      icon: MessagesSquare,
      group: 'ADMIN SETTINGS',
      badge: facultyChatCount || undefined,
      children: [
        { id: 'messages', label: 'Learner Messages' },
        { id: 'faculty-chat', label: 'Faculty Chat' },
        { id: 'calendar', label: 'Academic Calendar' },
        { id: 'holidays', label: 'PH Holidays' },
        { id: 'notebook', label: 'My Notebook' },
      ],
    },
    {
      id: 'system',
      label: 'System & Reports',
      icon: FileBarChart2,
      group: 'ADMIN SETTINGS',
      children: [
        { id: 'id-generator', label: 'ID Generator' },
        { id: 'com-lab', label: 'Com Lab Inventory' },
        { id: 'reports', label: 'Reports & Export' },
        { id: 'activity-logs', label: 'Activity Logs' },
        { id: 'signatories', label: 'Signatories' },
        { id: 'settings', label: 'Settings' },
        { id: 'archives', label: 'School Archives' },
      ],
    },
  ];


  const metaByTab: Record<AdminTab, { section: string; page: string }> = {
    overview: { section: 'Admin Console', page: 'Overview' },
    leave: { section: 'ADMIN SETTINGS', page: 'Leave Scheduler' },
    schedule: { section: 'TEACHING', page: 'Class Schedule & ITL' },
    attendance: { section: 'TEACHING', page: 'Attendance' },
    cmss: { section: 'Class Records', page: 'CMSS Report' },
    'section-records': { section: 'Class Records', page: 'Section Records' },
    'class-record': { section: 'TEACHING', page: 'Class Record' },
    'assessment-record': { section: 'TEACHING', page: 'Assessment Record' },
    anecdotal: { section: 'LEARNER MONITORING', page: 'Anecdotal Records' },
    behavior: { section: 'LEARNER MONITORING', page: 'Behavior Monitoring' },
    guidance: { section: 'LEARNER MONITORING', page: 'Guidance Reports' },
    calendar: { section: 'TOOLS', page: 'Academic Calendar' },
    notebook: { section: 'TOOLS', page: 'My Notebook' },
    holidays: { section: 'TOOLS', page: 'PH Holidays' },
    'class-setup': { section: 'MANAGEMENT', page: 'Class Setup' },
    'cs-tagging': { section: 'Class Setup', page: 'Teacher Tagging' },
    'cs-subjects': { section: 'Class Setup', page: 'Subjects Creation' },
    'cs-sections': { section: 'Class Setup', page: 'Sections' },
    'cs-advisers': { section: 'Class Setup', page: 'Section Advisers' },
    'cs-leaders': { section: 'Class Setup', page: 'Grade Leaders' },
    'cs-schedule': { section: 'Class Setup', page: 'Class Schedule & ITL' },
    'cs-learners': { section: 'Class Setup', page: 'Create Learner Accts' },
    'id-generator': { section: 'MANAGEMENT', page: 'ID Generator' },
    'com-lab': { section: 'MANAGEMENT', page: 'Com Lab Inventory' },
    reports: { section: 'MANAGEMENT', page: 'Reports & Export' },
    'activity-logs': { section: 'MANAGEMENT', page: 'Activity Logs' },
    signatories: { section: 'MANAGEMENT', page: 'Signatories' },
    settings: { section: 'MANAGEMENT', page: 'Settings' },
    users: { section: 'CLASS MANAGEMENT', page: 'Learner Accounts' },
    messages: { section: 'CLASS MANAGEMENT', page: 'Learner Messages' },
    'faculty-chat': { section: 'TOOLS', page: 'Faculty Chat Box' },
    medical: { section: 'TOOLS', page: 'Medical & Clinic Requests' },
    accounts: { section: 'ADMIN SETTINGS', page: 'Accounts' },
    records: { section: 'ADMIN SETTINGS', page: 'Class Records' },
    monitoring: { section: 'ADMIN SETTINGS', page: 'Learner Monitoring' },
    coordination: { section: 'ADMIN SETTINGS', page: 'SHS Coordination' },
    communication: { section: 'ADMIN SETTINGS', page: 'Messages & Calendar' },
    system: { section: 'ADMIN SETTINGS', page: 'System & Reports' },
    'faculty-accounts': { section: 'CLASS MANAGEMENT', page: 'Faculty' },
    top: { section: 'HOME', page: 'Top Performing Students' },
    proofs: { section: 'HOME', page: 'Parent Confirmations' },
    'lis-requests': { section: 'HOME', page: 'LIS Requests' },
    'learner-status': { section: 'CLASS MANAGEMENT', page: 'Learner Status' },
    archives: { section: 'MANAGEMENT', page: 'School Archives' },
    'lead-itl': { section: 'SHS COORDINATION', page: 'Teaching Loads & ITLs' },
    'lead-enrollment': { section: 'SHS COORDINATION', page: 'Monthly Enrollment Count' },
    'lead-sf4': { section: 'SHS COORDINATION', page: 'School Form 4 (SF4)' },
    'lead-dll': { section: 'SHS COORDINATION', page: 'DLL Submission Monitoring' },
    'lead-jdvp': { section: 'SHS COORDINATION', page: 'Grade 12 JDVP / OJT Monitoring' },
  };

  return (
    <AppShell
      variant="teacher"
      roleLabel="School Administrator"
      userName="School Admin"
      userAvatarUrl={state.meta.adminAvatarDataUrl}
      onAvatarChange={(url) => updateSchoolMeta({ adminAvatarDataUrl: url })}
      userSubtext={`${state.meta.name} · S.Y. ${state.meta.schoolYear}`}
      navItems={navItems}
      activeNav={tab}
      onSelectNav={(id) => setTab(id as AdminTab)}
      notifications={[
        ...leaveNotes,
        ...(newLis ? [{ id: `adm-lis-${newLis}`, title: `${newLis} new LIS request(s)`, detail: 'Waiting for the Admin.', tone: 'alert' as const, targetTab: 'lis-requests' }] : []),
        ...adminNotifications,
      ]}
      breadcrumbSection={(metaByTab[tab] ?? metaByTab.overview).section}
      breadcrumbPage={(metaByTab[tab] ?? metaByTab.overview).page}
    >
      {tab === 'overview' && (
        <div className="space-y-6">
          <HomeDashboard
            compact
            name="Deesa M. Torrecampo"
            teacherId={state.teachers.find((t) => t.name.includes('Torrecampo'))?.id}
            onStudents={() => setTab('users')}
            onRecords={() => setTab('class-record')}
            onAttendance={() => setTab('class-record')}
            onSchedule={() => setTab('class-record')}
          />
          <section aria-label="Quick access" className="space-y-3">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[#0f2748]">Quick Access</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {([
                [GraduationCap, 'bg-blue-50 text-blue-700', state.learners.length, 'Registered Learners', 'users'],
                [Users, 'bg-orange-50 text-orange-600', state.teachers.length, 'Teachers', 'faculty-accounts'],
                [School, 'bg-emerald-50 text-emerald-700', state.sections.length, 'Sections', 'cs-sections'],
                [UserCheck, 'bg-violet-50 text-violet-700', new Set(state.attendance.filter((r) => r.date === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) && (r.status === 'P' || r.status === 'L')).map((r) => r.learnerId)).size, 'Present Today', 'attendance'],
              ] as [React.ElementType, string, number, string, AdminTab][]).map(([Icon, tone, count, label, go]) => (
                <button key={go} type="button" onClick={() => setTab(go)} className="gp-card flex min-w-0 flex-col items-center gap-1 px-2 py-4 text-center">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-full ${tone}`}><Icon aria-hidden="true" className="h-5 w-5" /></span>
                  <span className="text-2xl font-extrabold tabular-nums text-[#0f2748]">{count}</span>
                  <span className="text-xs font-semibold text-[#5a6a86]">{label}</span>
                </button>
              ))}
            </div>
          </section>
          <>
          <LeaveAlerts viewerId={null} onOpen={() => setTab('leave')} />
          <BirthdayBanner />
          <AnnouncementsFeed mode="admin" />

          <section aria-label="Submissions" className="gp-card space-y-3 p-4 sm:p-6">
            <h2 className="border-l-4 border-[#d9a21b] pl-3 font-display text-xl font-extrabold text-[#0f2748]">
              <span aria-hidden="true">📥</span> Submissions
            </h2>
            <SubmissionSettings />
            <MissingSubmissions selfId="admin" />
            {synced.cmss.length > 0 && <SyncedCard title={`${synced.cmss.length} section(s) with CMSS not submitted`} detail={synced.cmss.map((x) => x.name).join(', ')} onOpen={() => setTab('cmss')} />}
            {synced.lis > 0 && <SyncedCard title="LIS Requests" detail={`${synced.lis} newly submitted`} onOpen={() => setTab('lis-requests')} />}
            {state.advisers
              .filter((a) => state.teachers.some((t) => t.id === a.teacherId && t.name.includes('Torrecampo')))
              .filter(() => showSubmission('attendance'))
              .map((a) => <AttendanceSubmitCard key={a.sectionId} sectionId={a.sectionId} />)}
            {([
              [showSubmission('attendance') ? pendingAttendanceCount : 0, 'Attendance sheets to verify', 'attendance'],
              [showSubmission('dll') ? missingDllCount : 0, `Teachers missing DLL · Week #${activeWeek}`, 'lead-dll'],
              [showSubmission('medical') ? pendingMedicalCount : 0, 'Pending medical requests', 'medical'],
            ] as [number, string, AdminTab][]).filter(([n]) => n > 0).map(([n, label, go]) => (
              <button key={go} type="button" onClick={() => setTab(go)} className="gp-card block w-full border-l-4 border-l-amber-500 p-4 text-left">
                <div className="text-sm text-[#506581]">{label}</div>
                <div className="text-base font-extrabold text-[#0f2748]">{n} pending</div>
              </button>
            ))}
            {(showSubmission('attendance') ? pendingAttendanceCount : 0) + (showSubmission('dll') ? missingDllCount : 0) + (showSubmission('medical') ? pendingMedicalCount : 0) + synced.total - synced.sf4.length === 0 && (
              <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-base font-extrabold text-emerald-800">
                <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
                No pending submissions
              </p>
            )}
          </section>
          </>

          {/* Summary KPI strip */}
          <div className="gp-card grid grid-cols-2 divide-y divide-[#e9eef6] overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-4">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#5a6a86]">
                Unique Learners
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-[#0f2748] tabular-nums">
                {state.learners.length}
              </div>
              <div className="text-[11px] text-[#5a6a86]">
                {state.sections.length} sections
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#5a6a86]">
                Tagged Assignments
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-[#0f2748] tabular-nums">
                {activeAssignmentsCount}
              </div>
              <div className="text-[11px] text-[#5a6a86]">
                {state.teachers.length} faculty members
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#5a6a86]">
                {activeTerm} Posted Grades
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-[#14308f] tabular-nums">
                {termPostedCount}
              </div>
              <div className="text-[11px] text-[#5a6a86]">
                Parent confirmations: {termAckCount}
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#5a6a86]">
                Generated Forms
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-700 tabular-nums">
                {state.generatedForms.length}
              </div>
              <div className="text-[11px] text-[#5a6a86]">
                Open anecdotal: {openAnecdotalCount}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TEACHING */}
      {tab === 'lis-requests' && <LisRequestsModule teacherId={null} />}
      {tab === 'accounts' && <UserManagementModule />}
      {tab === 'records' && <AdminClassRecordModule />}
      {tab === 'monitoring' && <AnecdotalRecordsModule />}
      {tab === 'coordination' && <ItlPostingModule />}
      {tab === 'communication' && <LearnerMessagesModule mode="admin" />}
      {tab === 'system' && <ReportsExportModule />}
      {tab === 'cmss' && <div className="space-y-6"><CmssSubjects /><CmssSubmissions /><CmssReport /></div>}
      {tab === 'section-records' && <SectionRecords />}
      {tab === 'attendance' && <AttendanceModule mode="admin" />}
      {tab === 'leave' && <LeaveModule teacherId={null} />}
      {tab === 'class-record' && <AdminClassRecordModule />}
      {tab === 'assessment-record' && <AssessmentRecordModule />}

      {/* LEARNER MONITORING */}
      {tab === 'anecdotal' && <AnecdotalRecordsModule />}
      {tab === 'behavior' && <BehaviorMonitoringModule />}
      {tab === 'guidance' && <GuidanceReportsModule />}

      {/* TOOLS */}
      {tab === 'calendar' && (
        <SchoolCalendarModule role="admin" onOpenSettings={() => setTab('holidays')} />
      )}
      {tab === 'notebook' && <MyNotebookModule />}
      {tab === 'holidays' && <PhHolidaysModule />}

      {/* MANAGEMENT */}
      {tab === 'class-setup' && <ClassSetupModule initialSubTab="tagging" />}
      {tab === 'cs-tagging' && <ClassSetupModule initialSubTab="tagging" />}
      {tab === 'cs-subjects' && <ClassSetupModule initialSubTab="subjects" />}
      {tab === 'cs-sections' && <ClassSetupModule initialSubTab="sections" />}
      {tab === 'cs-advisers' && <ClassSetupModule initialSubTab="advisers" />}
      {tab === 'cs-leaders' && <ClassSetupModule initialSubTab="leaders" />}
      {(tab === 'schedule' || tab === 'cs-schedule') && <ItlPostingModule initialView="builder" />}
      {tab === 'cs-learners' && <UserManagementModule initialSubTab="learners" />}
      {tab === 'id-generator' && <IdGeneratorModule />}
      {tab === 'com-lab' && <ComLabInventoryModule />}
      {tab === 'reports' && <ReportsExportModule />}
      {tab === 'activity-logs' && <ActivityLogsCalendarModule />}
      {tab === 'signatories' && <SignatoriesModule />}
      {tab === 'settings' && <SettingsModule />}
      {tab === 'users' && <UserManagementModule />}
      {tab === 'faculty-accounts' && <UserManagementModule initialSubTab="faculty" />}
      {tab !== 'messages' && tab !== 'faculty-chat' && <ChatBubble mode="admin" />}
      {tab === 'top' && <TopPerformers />}
      {tab === 'proofs' && <ParentProofs />}
      {tab === 'messages' && <LearnerMessagesModule mode="admin" />}
      {tab === 'faculty-chat' && <FacultyChatModule mode="admin" />}
      {tab === 'medical' && <MedicalRequestsModule mode="admin" />}
      {tab === 'learner-status' && <LearnerStatusModule />}
      {tab === 'archives' && <SchoolArchivesModule />}

      {/* SHS COORDINATION */}
      {tab === 'lead-itl' && <ItlPostingModule />}
      {tab === 'lead-enrollment' && <MonthlyEnrollmentModule />}
      {tab === 'lead-sf4' && <Sf4Module canEditStaff />}
      {tab === 'lead-dll' && <DllMonitoringModule mode="admin" />}
      {tab === 'lead-jdvp' && <JdvpMonitoringModule canApprove />}
    </AppShell>
  );
};
