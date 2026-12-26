import React, { useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  Flag,
  HeartHandshake,
  HeartPulse,
  Home,
  Layers,
  Lock,
  MessageSquare,
  MessagesSquare,
  Monitor,
  NotebookPen,
  PenLine,
  Send,
  Settings,
  ShieldAlert,
  Unlock,
  UserCheck,
  UserCog,
  UserMinus,
  Users,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { AppShell, HeaderNotification, NavItem } from './AppShell';
import { WelcomeBanner } from './WelcomeBanner';
import {
  AdminClassRecordModule,
  AssessmentRecordModule,
  AttendanceModule,
  ClassScheduleModule,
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
  SignatoriesModule,
  UserManagementModule,
} from './modules/ManagementModules';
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
  | 'overview'
  // TEACHING
  | 'schedule'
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
  | 'lead-enrollment';

export const AdminPortal: React.FC = () => {
  const { state, activeTerm, toggleTermLock } = useSchool();
  const [tab, setTab] = useState<AdminTab>('overview');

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
  const activeWeek = state.meta.currentWeekNumber ?? 6;
  const missingDllCount = state.teachers.filter(
    (t) =>
      !(state.dllSubmissions ?? []).some(
        (d) => d.teacherId === t.id && d.termId === activeTerm && d.weekNumber === activeWeek
      )
  ).length;
  const facultyChatCount = (state.facultyChatMessages ?? []).length;

  const adminNotifications = useMemo<HeaderNotification[]>(() => {
    const list: HeaderNotification[] = [];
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
    return list;
  }, [pendingMedicalCount, missingDllCount, pendingAttendanceCount, activeTerm, activeWeek]);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Dashboard', icon: Home, group: 'Home' },

    // CLASS MANAGEMENT
    {
      id: 'class-setup',
      label: 'Class Setup',
      icon: Layers,
      group: 'CLASS MANAGEMENT',
      children: [
        { id: 'cs-tagging', label: 'Teacher Tagging' },
        { id: 'cs-subjects', label: 'Subjects Creation' },
        { id: 'cs-sections', label: 'Sections' },
        { id: 'cs-advisers', label: 'Section Advisers' },
        { id: 'cs-leaders', label: 'Grade Leaders' },
        { id: 'cs-schedule', label: 'Class Schedule & ITL' },
      ],
    },
    {
      id: 'accounts',
      label: 'Accounts',
      icon: UserCog,
      group: 'CLASS MANAGEMENT',
      children: [
        { id: 'users', label: 'Learner Accounts' },
        { id: 'faculty-accounts', label: 'Faculty Accounts' },
        { id: 'learner-status', label: 'Learner Status' },
        { id: 'messages', label: 'Learner Messages' },
      ],
    },

    // TEACHING
    { id: 'schedule', label: 'Class Schedule', icon: CalendarDays, group: 'TEACHING' },
    { id: 'attendance', label: 'Attendance', icon: UserCheck, group: 'TEACHING' },
    { id: 'class-record', label: 'Class Record', icon: ClipboardCheck, group: 'TEACHING' },
    {
      id: 'assessment-record',
      label: 'Assessment Record',
      icon: FileSpreadsheet,
      group: 'TEACHING',
    },

    // LEARNER MONITORING
    {
      id: 'anecdotal',
      label: 'Anecdotal Records',
      icon: FileText,
      badge: openAnecdotalCount > 0 ? openAnecdotalCount : undefined,
      group: 'LEARNER MONITORING',
    },
    {
      id: 'behavior',
      label: 'Behavior Monitoring',
      icon: ShieldAlert,
      group: 'LEARNER MONITORING',
    },
    {
      id: 'guidance',
      label: 'Guidance Reports',
      icon: HeartHandshake,
      group: 'LEARNER MONITORING',
    },

    // SHS COORDINATION
    { id: 'lead-itl', label: 'Teaching Loads & ITLs', icon: Send, group: 'SHS COORDINATION' },
    { id: 'lead-enrollment', label: 'Monthly Enrollment', icon: Users, group: 'SHS COORDINATION' },
    {
      id: 'lead-dll',
      label: 'DLL Monitoring',
      icon: FileSpreadsheet,
      badge: missingDllCount > 0 ? missingDllCount : undefined,
      badgeTone: missingDllCount > 0 ? 'alert' : 'default',
      group: 'SHS COORDINATION',
    },
    { id: 'lead-jdvp', label: 'JDVP / OJT Monitor', icon: Briefcase, group: 'SHS COORDINATION' },

    // TOOLS
    {
      id: 'faculty-chat',
      label: 'Faculty Chat',
      icon: MessagesSquare,
      badge: facultyChatCount > 0 ? facultyChatCount : undefined,
      group: 'TOOLS',
    },
    {
      id: 'medical',
      label: 'Medical Requests',
      icon: HeartPulse,
      badge: pendingMedicalCount > 0 ? pendingMedicalCount : undefined,
      badgeTone: pendingMedicalCount > 0 ? 'alert' : 'default',
      group: 'TOOLS',
    },
    { id: 'calendar', label: 'Calendar', icon: Calendar, group: 'TOOLS' },
    { id: 'notebook', label: 'My Notebook', icon: NotebookPen, group: 'TOOLS' },
    { id: 'holidays', label: 'PH Holidays', icon: Flag, group: 'TOOLS' },

    // ADMIN MANAGEMENT
    { id: 'id-generator', label: 'ID Generator', icon: CreditCard, group: 'MANAGEMENT' },
    { id: 'com-lab', label: 'Com Lab Inventory', icon: Monitor, group: 'MANAGEMENT' },
    { id: 'reports', label: 'Reports & Export', icon: FileBarChart2, group: 'MANAGEMENT' },
    {
      id: 'activity-logs',
      label: 'Activity Logs',
      icon: Activity,
      badge: state.activityLogs.length,
      group: 'MANAGEMENT',
    },
    { id: 'archives', label: 'School Archives', icon: Archive, group: 'MANAGEMENT' },
    { id: 'signatories', label: 'Signatories', icon: PenLine, group: 'MANAGEMENT' },
    { id: 'settings', label: 'Settings', icon: Settings, group: 'MANAGEMENT' },
  ];

  const metaByTab: Record<AdminTab, { section: string; page: string }> = {
    overview: { section: 'Admin Console', page: 'Overview' },
    schedule: { section: 'TEACHING', page: 'Class Schedule & ITL' },
    attendance: { section: 'TEACHING', page: 'Attendance' },
    'class-record': { section: 'TEACHING', page: 'Class Record' },
    'assessment-record': { section: 'TEACHING', page: 'Assessment Record' },
    anecdotal: { section: 'LEARNER MONITORING', page: 'Anecdotal Records' },
    behavior: { section: 'LEARNER MONITORING', page: 'Behavior Monitoring' },
    guidance: { section: 'LEARNER MONITORING', page: 'Guidance Reports' },
    calendar: { section: 'TOOLS', page: 'Calendar' },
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
    'faculty-accounts': { section: 'CLASS MANAGEMENT', page: 'Faculty Accounts' },
    'learner-status': { section: 'CLASS MANAGEMENT', page: 'Learner Status' },
    archives: { section: 'MANAGEMENT', page: 'School Archives' },
    'lead-itl': { section: 'SHS COORDINATION', page: 'Teaching Loads & ITLs' },
    'lead-enrollment': { section: 'SHS COORDINATION', page: 'Monthly Enrollment Count' },
    'lead-dll': { section: 'SHS COORDINATION', page: 'DLL Submission Monitoring' },
    'lead-jdvp': { section: 'SHS COORDINATION', page: 'Grade 12 JDVP / OJT Monitoring' },
  };

  return (
    <AppShell
      variant="teacher"
      roleLabel="School Administrator"
      userName="School Admin"
      userSubtext={`${state.meta.name} · S.Y. ${state.meta.schoolYear}`}
      navItems={navItems}
      activeNav={tab}
      onSelectNav={(id) => setTab(id as AdminTab)}
      notifications={adminNotifications}
      breadcrumbSection={metaByTab[tab].section}
      breadcrumbPage={metaByTab[tab].page}
    >
      {tab === 'overview' && (
        <div className="space-y-6">
          <AnnouncementsFeed mode="admin" />

          <WelcomeBanner
            name="Deesa M. Torrecampo"
            subtitle="Your classes, grades & school overview"
            schoolYear={state.meta.schoolYear}
            actions={
              <>
                <button
                  type="button"
                  onClick={() => setTab('class-record')}
                  className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Open Class Record
                </button>
                <button
                  type="button"
                  onClick={() => setTab('cs-learners')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-bold text-white backdrop-blur-sm hover:bg-white/20 whitespace-nowrap"
                >
                  + Add learners
                </button>
                <button
                  type="button"
                  onClick={() => setTab('users')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-bold text-white backdrop-blur-sm hover:bg-white/20 whitespace-nowrap"
                >
                  Access codes
                </button>
              </>
            }
          />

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

          {/* Term 1–3 Status & Quick Close/Reopen */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold text-[#0f2748]">
                Academic Terms (Term 1 – Term 3)
              </h2>
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="text-xs font-bold text-[#14308f] hover:underline"
              >
                Configure all term dates &amp; details →
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {state.terms.map((term) => (
                <div
                  key={term.id}
                  className={`gp-card flex flex-col justify-between p-5 border-l-4 ${
                    term.locked ? 'border-l-amber-500' : 'border-l-emerald-500'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-extrabold text-[#0f2748]">
                        {term.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                          term.locked
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {term.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                        {term.locked ? 'Closed' : 'Open'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#5a6a86]">
                      {term.startDate} to {term.endDate}
                    </p>
                    {term.description && (
                      <p className="mt-1 text-xs text-[#334b6b]">{term.description}</p>
                    )}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#eef2f8] pt-3">
                    <span className="font-mono text-[11px] font-bold text-[#5a6a86]">
                      {state.postedGrades.filter((pg) => pg.termId === term.id).length} posted
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleTermLock(term.id, !term.locked)}
                      className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
                        term.locked
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-amber-600 text-white hover:bg-amber-700'
                      }`}
                    >
                      {term.locked ? 'Reopen Term' : 'Close Term'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Clean Quick Shortcuts (NO Recent Activity clutter — points directly to Activity Logs Calendar) */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setTab('activity-logs')}
              className="gp-card p-5 text-left transition-all hover:border-[#14308f] hover:shadow-md"
            >
              <Activity className="h-6 w-6 text-[#14308f]" />
              <div className="mt-3 font-display text-sm font-extrabold text-[#0f2748]">
                Activity Logs Calendar
              </div>
              <p className="mt-1 text-xs text-[#5a6a86]">
                {uniqueActiveUsers} active users logged. Click any date to view actions grouped by user name.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setTab('cs-tagging')}
              className="gp-card p-5 text-left transition-all hover:border-[#14308f] hover:shadow-md"
            >
              <Layers className="h-6 w-6 text-emerald-700" />
              <div className="mt-3 font-display text-sm font-extrabold text-[#0f2748]">
                Class Setup Hub
              </div>
              <p className="mt-1 text-xs text-[#5a6a86]">
                Tag teachers, create subjects, manage sections, advisers &amp; grade leaders.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setTab('users')}
              className="gp-card p-5 text-left transition-all hover:border-[#14308f] hover:shadow-md"
            >
              <UserCog className="h-6 w-6 text-amber-700" />
              <div className="mt-3 font-display text-sm font-extrabold text-[#0f2748]">
                Learner Auto Accounts
              </div>
              <p className="mt-1 text-xs text-[#5a6a86]">
                View, copy, and regenerate auto-generated usernames &amp; passwords.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setTab('reports')}
              className="gp-card p-5 text-left transition-all hover:border-[#14308f] hover:shadow-md"
            >
              <FileBarChart2 className="h-6 w-6 text-indigo-700" />
              <div className="mt-3 font-display text-sm font-extrabold text-[#0f2748]">
                Reports &amp; Generated Forms
              </div>
              <p className="mt-1 text-xs text-[#5a6a86]">
                Export CSV summaries, backup/restore JSON, and review form history.
              </p>
            </button>
          </div>

          {/* 4-Step School Workflow */}
          <section className="gp-card p-5">
            <h2 className="font-display text-sm font-extrabold text-[#0f2748]">
              School Workflow Status
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: '1. Configure Terms & Setup', done: true, tab: 'settings' as AdminTab },
                {
                  label: '2. Grade Leaders Upload Schedules',
                  done: state.schedules.length > 0,
                  tab: 'schedule' as AdminTab,
                },
                {
                  label: '3. Encode & Post Grades',
                  done: termPostedCount > 0,
                  tab: 'class-record' as AdminTab,
                },
                {
                  label: '4. Release SF9 & Export Reports',
                  done: state.generatedForms.length > 0,
                  tab: 'reports' as AdminTab,
                },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setTab(s.tab)}
                  className="flex items-center gap-2.5 rounded-xl border border-[#e3eaf4] bg-[#f8fbff] px-3.5 py-3 text-left text-xs font-bold text-[#0f2748] hover:border-[#14308f]"
                >
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      s.done ? 'text-emerald-600' : 'text-slate-300'
                    }`}
                  />
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TEACHING */}
      {tab === 'schedule' && <ClassScheduleModule mode="admin" />}
      {tab === 'attendance' && <AttendanceModule mode="admin" />}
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
      {tab === 'cs-schedule' && <ClassScheduleModule mode="admin" />}
      {tab === 'cs-learners' && <UserManagementModule initialSubTab="learners" />}
      {tab === 'id-generator' && <IdGeneratorModule />}
      {tab === 'com-lab' && <ComLabInventoryModule />}
      {tab === 'reports' && <ReportsExportModule />}
      {tab === 'activity-logs' && <ActivityLogsCalendarModule />}
      {tab === 'signatories' && <SignatoriesModule />}
      {tab === 'settings' && <SettingsModule />}
      {tab === 'users' && <UserManagementModule />}
      {tab === 'faculty-accounts' && <UserManagementModule initialSubTab="faculty" />}
      {tab === 'messages' && <LearnerMessagesModule mode="admin" />}
      {tab === 'faculty-chat' && <FacultyChatModule mode="admin" />}
      {tab === 'medical' && <MedicalRequestsModule mode="admin" />}
      {tab === 'learner-status' && <LearnerStatusModule />}
      {tab === 'archives' && <SchoolArchivesModule />}

      {/* SHS COORDINATION */}
      {tab === 'lead-itl' && <ItlPostingModule />}
      {tab === 'lead-enrollment' && <MonthlyEnrollmentModule />}
      {tab === 'lead-dll' && <DllMonitoringModule mode="admin" />}
      {tab === 'lead-jdvp' && <JdvpMonitoringModule />}
    </AppShell>
  );
};
