import { CmssSubjects } from './modules/CmssSubjects';
import { SubjectTeachers } from './modules/SubjectTeachers';
import { useStoredTab } from '../utils/useStoredTab';
import { CmssAdviser } from './modules/CmssAdviser';
import { todayIso as currentDate } from '../utils/today';
import { sectionSubmission } from '../utils/monthAttendance';
import { Sf4ManualInput } from './modules/Sf4Module';
import { HomeDashboard } from './HomeDashboard';
import { FinalGrades } from './FinalGrades';
import { officialSubject } from '../utils/ecrWeights';
import { useSeen } from './ChatExtras';
import { ParentProofs } from './ParentConfirmations';
import { StatusGate, useDueStatusMonth } from './StatusGate';
import { scheduleLabel } from '../utils/scheduleLabel';
import { BulkLearners, Desc, TopPerformers } from './Extras';
import { groupNav } from '../utils/groupNav';
import { LisNotices, useLisNotes } from './LisNotices';
import { Sf4StatusCard, SyncedCard, useSubmissionShown, useSyncedSubmissions } from './SubmissionSync';
import { AttendanceSubmitCard } from './AttendanceSubmitCard';
import { ChatBubble } from './ChatBubble';
import { DllStatusCard, ReceivedGradesCard, useDllPending } from './DashboardCards';
import { BirthdayBanner } from './BirthdayBanner';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  HeartPulse,
  Home,
  KeyRound,
  Layers,
  Lock,
  Maximize2,
  MessageSquare,
  MessagesSquare,
  Minimize2,
  NotebookPen,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Trophy,
  UserCheck,
  UserMinus,
  Users,
  ShieldAlert,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { AppShell, HeaderNotification, NavItem } from './AppShell';
import { WelcomeBanner } from './WelcomeBanner';
import { AdviserSectionView } from './AdviserPortal';
import { GradeNotices } from './GradeNotices';
import { AttendanceModule, ClassScheduleModule } from './modules/TeachingModules';
import { AnecdotalRecordsModule, BehaviorMonitoringModule, GuidanceReportsModule, MyNotebookModule, SchoolCalendarModule } from './modules/MonitoringAndTools';
import {
  AdviserSchoolFormsModule,
  DllMonitoringModule,
  FacultyChatModule,
  MedicalRequestsModule,
} from './modules/CoordinationAndFormsModules';
import {
  ItlPostingModule,
  JdvpMonitoringModule,
  MonthlyEnrollmentModule,
} from './modules/LeadershipModules';
import { ClassRecordExcelModal } from './ClassRecordExcelModal';
import { SpreadsheetClassRecord } from './SpreadsheetClassRecord';
import { LeaveModule, nextLeaveActions } from './modules/LeaveModule';
import { MissingSubmissions } from './MissingSubmissions';
import { useMySubstitutions } from './Substitutes';
import { LisRequestsModule } from './modules/LisRequestsModule';
import {
  AdviserClassProgramModule,
  AdviserClassSetupModule,
  AnnouncementsFeed,
  LearnerMessagesModule,
  LearnerStatusModule,
} from './modules/CommunityModules';
import { Modal } from './Modal';
import { ComponentCategory, LackingItem, TermId } from '../types/school';
import {
  calculateLearnerGrade,
  COMPONENT_LABELS,
  downloadCsv,
  formatDateTime,
  formatLearnerFullName,
  getGradeRemarks,
} from '../utils/grading';
import { useAdvisory } from '../utils/useAdvisory';
import { AdvisorySwitcher } from './AdvisorySwitcher';

type TeacherTab =
  | 'adv-lis'
  | 'leave'
  | 'dashboard'
  | 'record'
  | 'attendance'
  | 'feedback'
  | 'post'
  | 'schedule'
  | 'messages'
  | 'status'
  | 'calendar'
  | 'notebook'
  | 'dll'
  | 'faculty-chat'
  | 'medical'
  | 'adv-program'
  | 'adv-anecdotal'
  | 'adv-behavior'
  | 'adv-guidance'
  | 'adv-medical'
  | 'adv-forms'
  | 'adv-cmss'
  | 'lead-scheduler'
  | 'top'
  | 'adv-summary'
  | 'parent-confirm'
  | 'adv-setup'
  | 'adv-pins'
  | 'lead-itl'
  | 'lead-enrollment'
  | 'lead-sf4'
  | 'lead-dll'
  | 'lead-jdvp'
  | 'adv-jdvp'
  | 'adv-sf4';

interface TeacherPortalProps {
  teacherId: string;
}

export const TeacherPortal: React.FC<TeacherPortalProps> = ({ teacherId }) => {
  const {
    updateTeacherAvatar,
    state,
    activeTerm,
    setActiveTerm,
    isTermLocked,
    getSectionName,
    getSubjectById,
    addAssessment,
    updateAssessment,
    deleteAssessmentsBulk,
    setScore,
    setScoreBatch,
    setPlusPoints,
    setPlusReason,
    updateAssignmentWeights,
    saveFeedback,
    saveFeedbackBulk,
    addLackingItem,
    updateLackingStatus,
    deleteLackingItem,
    syncLackingFromClassRecord,
    postFinalGrades,
    submitGradesForApproval,
    setGradesVisibleToLearners,
    addGradeApprovalComment,
    getEffectivePermissions,
    isLearnerExcludedInTerm,
    notify,
  } = useSchool();

  const teacher = state.teachers.find((t) => t.id === teacherId);
  const { sections: advisorySections, section: advisorySection, select: selectAdvisory } = useAdvisory(teacherId);
  const dueStatusMonth = useDueStatusMonth(advisorySection?.id);

  // Strict privacy scope: ONLY assignments tagged to this teacher
  const myAssignments = useMemo(
    () => state.assignments.filter((a) => a.teacherId === teacherId && a.active),
    [state.assignments, teacherId]
  );

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>(myAssignments[0]?.id ?? '');
  const [tab, setTab] = useStoredTab<TeacherTab>(`teacher:${teacherId}`, 'dashboard');
  const [fullscreenRecord, setFullscreenRecord] = useState(false);
  // Class Record opens in the normal view; leaving the tab also leaves the expanded view
  useEffect(() => setFullscreenRecord(false), [tab]);
  const [showFinal, setShowFinal] = useState(false);
  useEffect(() => setShowFinal(false), [tab]);
  const [approvalReplyDraft, setApprovalReplyDraft] = useState('');
  const [manualDraft, setManualDraft] = useState<Record<string, string>>({});

  // Modals
  const [showAddAsmt, setShowAddAsmt] = useState(false);
  const [asmtCat, setAsmtCat] = useState<ComponentCategory>('WW');
  const [asmtTitle, setAsmtTitle] = useState('');
  const [asmtMax, setAsmtMax] = useState('25');
  const [asmtDate, setAsmtDate] = useState(new Date().toISOString().slice(0, 10));
  const [asmtError, setAsmtError] = useState('');

  const [showWeightsModal, setShowWeightsModal] = useState(false);
  const [showExcelModal, setShowExcelModal] = useState(false);
  const [wWW, setWWW] = useState(25);
  const [wPT, setWPT] = useState(50);
  const [wQA, setWQA] = useState(25);
  const [wError, setWError] = useState('');

  const [selectedLearnerForFeedback, setSelectedLearnerForFeedback] = useState<string | null>(null);
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [newLackingTitle, setNewLackingTitle] = useState('');
  const [newLackingDue, setNewLackingDue] = useState(new Date().toISOString().slice(0, 10));
  const [newLackingStatus, setNewLackingStatus] = useState<LackingItem['status']>('released');

  // Bulk feedback (Feedback for All + Performance Level Auto-Feedback)
  const [bulkFeedbackText, setBulkFeedbackText] = useState('');
  const [showPerfTemplates, setShowPerfTemplates] = useState(false);
  const [perfOverwrite, setPerfOverwrite] = useState(false);
  const [perfTemplates, setPerfTemplates] = useState({
    outstanding: 'Advancing performance! Keep up the consistent excellence and leadership in class.',
    verySatisfactory: 'You are benchmarking well this term. Continue refining your skills to reach the highest level.',
    satisfactory: 'You are connecting with the lessons. Focus on consistent practice and reviewing feedback before tasks.',
    fairlySatisfactory: 'Your skills are still developing. Complete missing tasks early and seek help when needed.',
    needsImprovement: 'Needs immediate remediation and closer monitoring. Please schedule a consultation to catch up.',
  });

  const activeAssignment =
    myAssignments.find((a) => a.id === selectedAssignmentId) ?? myAssignments[0];

  const locked = isTermLocked(activeTerm);
  const termInfo = state.terms.find((t) => t.id === activeTerm);

  const allSectionLearners = useMemo(() => {
    if (!activeAssignment) return [];
    return state.learners
      .filter((l) => l.sectionId === activeAssignment.sectionId)
      .sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [state.learners, activeAssignment]);

  const sectionLearners = useMemo(
    () => allSectionLearners.filter((l) => !isLearnerExcludedInTerm(l.id, activeTerm)),
    [allSectionLearners, isLearnerExcludedInTerm, activeTerm]
  );

  const excludedLearnerCount = allSectionLearners.length - sectionLearners.length;

  const termAssessments = useMemo(() => {
    if (!activeAssignment) return [];
    const order: Record<ComponentCategory, number> = { WW: 1, PT: 2, QA: 3 };
    return state.assessments
      .filter((a) => a.assignmentId === activeAssignment.id && a.termId === activeTerm)
      .sort((a, b) => order[a.category] - order[b.category] || a.date.localeCompare(b.date));
  }, [state.assessments, activeAssignment, activeTerm]);

  const scoreLookup = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of state.scores) {
      if (s.score !== null) {
        map.set(`${s.assessmentId}::${s.learnerId}`, s.score);
      }
    }
    return map;
  }, [state.scores]);

  const rows = useMemo(() => {
    if (!activeAssignment) return [];
    return sectionLearners.map((learner) => {
      const calc = calculateLearnerGrade(
        learner.id,
        termAssessments,
        state.scores,
        activeAssignment.weights,
        state.gradingMode
      );
      const posted = state.postedGrades.find(
        (pg) =>
          pg.assignmentId === activeAssignment.id &&
          pg.termId === activeTerm &&
          pg.learnerId === learner.id
      );
      const feedback = state.feedbacks.find(
        (f) =>
          f.assignmentId === activeAssignment.id &&
          f.termId === activeTerm &&
          f.learnerId === learner.id
      );
      const lacking = state.lackingItems.filter(
        (i) =>
          i.assignmentId === activeAssignment.id &&
          i.termId === activeTerm &&
          i.learnerId === learner.id
      );
      return { learner, calc, posted, feedback, lacking };
    });
  }, [
    activeAssignment,
    sectionLearners,
    termAssessments,
    state.scores,
    state.gradingMode,
    state.postedGrades,
    state.feedbacks,
    state.lackingItems,
    activeTerm,
  ]);

  const draftKey = (learnerId: string) => `${activeAssignment?.id}::${activeTerm}::${learnerId}`;

  const postManualGrades = () => {
    if (!activeAssignment) return;
    const manual: Record<string, number | null> = {};
    for (const { learner } of rows) {
      const raw = manualDraft[draftKey(learner.id)];
      if (raw === undefined) continue;
      if (raw !== '' && (Number(raw) < 60 || Number(raw) > 100)) {
        notify(`${formatLearnerFullName(learner)}: grade must be 60 to 100.`, 'warning');
        return;
      }
      manual[learner.id] = raw === '' ? null : Number(raw);
    }
    const res = postFinalGrades(activeAssignment.id, activeTerm, manual);
    if (!res.ok) notify(res.error ?? 'Could not post grades.', 'warning');
    else setManualDraft({});
  };

  const classStats = useMemo(() => {
    const finals = rows.map((r) => r.calc.finalGrade).filter((g): g is number => g !== null);
    if (finals.length === 0)
      return { avg: null, high: null, low: null, passRate: null, postedCount: 0 };
    const sum = finals.reduce((a, b) => a + b, 0);
    const passing = finals.filter((g) => g >= 75).length;
    const postedCount = rows.filter((r) => Boolean(r.posted)).length;
    return {
      avg: Math.round((sum / finals.length) * 10) / 10,
      high: Math.max(...finals),
      low: Math.min(...finals),
      passRate: Math.round((passing / finals.length) * 100),
      postedCount,
    };
  }, [rows]);

  const advisoryLearnerCount = advisorySection
    ? state.learners.filter((l) => l.sectionId === advisorySection.id).length
    : 0;

  // Today's classes for highlighted Dashboard card (using school day snapshot)
  const todayIso = currentDate();
  const todayHoliday = state.holidays.find((h) => h.date === todayIso)?.name;
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const todayDayName = dayNames[new Date(`${todayIso}T12:00:00`).getDay()];
  const todaysDashboardClasses = useMemo(() => {
    if (todayHoliday) return [];
    const matchesDay = (days?: string[], day?: string) => {
      if (days && days.length > 0) return days.includes(todayDayName);
      const raw = (day ?? '').toLowerCase();
      if (raw.includes('mon–fri') || raw.includes('mon-fri')) {
        return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(todayDayName);
      }
      if (raw.includes('mon–thu') || raw.includes('mon-thu')) {
        return ['Mon', 'Tue', 'Wed', 'Thu'].includes(todayDayName);
      }
      return raw.includes(todayDayName.toLowerCase());
    };
    return state.schedules.filter(
      (s) => s.teacherId === teacherId && matchesDay(s.days, s.day)
    );
  }, [state.schedules, teacherId, todayDayName, todayHoliday]);

  const perms = getEffectivePermissions(teacherId);
  const isGradeLeader = Boolean(teacher?.gradeLeaderLevel);
  const isShsCoordinator = Boolean(teacher?.isShsCoordinator);
  const substitutions = useMySubstitutions(teacherId).length;
  const canPostItl = perms.canPostItl;
  const canViewEnrollment = perms.canViewEnrollment;
  const canViewJdvp = perms.canViewJdvp;
  const hasLeadershipAccess = canPostItl || canViewEnrollment || canViewJdvp;
  const isG12Adviser = Boolean(advisorySection?.gradeLevel.includes('12'));
  const canApproveJdvp = teacher?.gradeLeaderLevel === 'Grade 12';
  const jdvpPending = canApproveJdvp ? state.jdvpRecords.filter((r) => r.approval === 'Pending').length : 0;
  const leadershipScopeGrade = isShsCoordinator ? undefined : teacher?.gradeLeaderLevel;

  const teacherSectionIds = useMemo(() => {
    const ids = myAssignments.map((a) => a.sectionId);
    if (advisorySection) ids.unshift(advisorySection.id);
    ids.push(...advisorySections.map((s) => s.id));
    return Array.from(new Set(ids));
  }, [myAssignments, advisorySection, advisorySections.map((s) => s.id).join()]);

  // Live red notification counts & Bell dropdown items
  const myDllReminders = useMemo(
    () => (state.dllReminders ?? []).filter((r) => r.teacherId === teacherId),
    [state.dllReminders, teacherId]
  );
  const myCurrentMonthKey = new Date().toLocaleDateString('en-CA').slice(0, 7);
  const currentMonthLabel = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const attendanceDeadlineDay = state.meta.attendanceDeadlineDay ?? 30;
  // Only advisers submit, once per advisory section
  const unsubmittedSections = useMemo(
    () =>
      state.advisers.filter(
        (a) => a.teacherId === teacherId && !sectionSubmission(state, a.sectionId, myCurrentMonthKey)
      ),
    [state, teacherId, myCurrentMonthKey]
  );
  const unsubmittedAttendanceCount = unsubmittedSections.length;
  const dllPending = useDllPending(teacherId);
  const synced = useSyncedSubmissions(teacherId);
  const showSubmission = useSubmissionShown();
  const pendingClassNames = unsubmittedSections.map((a) => `Section ${getSectionName(a.sectionId)}`).join(', ');
  const pendingGradeApprovalsCount = useMemo(() => {
    if (!advisorySection) return 0;
    const secAsgnIds = new Set(
      state.assignments.filter((a) => a.sectionId === advisorySection.id).map((a) => a.id)
    );
    return state.gradeApprovals.filter(
      (g) => secAsgnIds.has(g.assignmentId) && g.status === 'submitted'
    ).length;
  }, [advisorySection, state.assignments, state.gradeApprovals]);
  const seenLearners = useSeen(`l:${teacherId}`);
  const seenFaculty = useSeen(`f:${teacherId}`);
  const learnerMessagesCount = useMemo(() => {
    const myAsgnIds = new Set(myAssignments.map((a) => a.id));
    return (state.chatMessages ?? []).filter(
      (m) => myAsgnIds.has(m.assignmentId) && m.senderRole === 'learner' && m.timestamp > seenLearners && !m.deleted
    ).length;
  }, [myAssignments, state.chatMessages, seenLearners]);
  const facultyChatCount = useMemo(
    () => (state.facultyChatMessages ?? []).filter((m) => m.senderId !== teacherId && m.timestamp > seenFaculty && !m.deleted).length,
    [state.facultyChatMessages, teacherId, seenFaculty]
  );
  const pendingMedicalCount = useMemo(
    () => (state.medicalRequests ?? []).filter((m) => m.status === 'pending').length,
    [state.medicalRequests]
  );
  const announcementsCount = useMemo(
    () =>
      (state.announcements ?? []).filter(
        (a) =>
          a.audience === 'all_teachers' ||
          a.audience === 'everyone' ||
          (a.audience === 'section' && a.sectionId && teacherSectionIds.includes(a.sectionId))
      ).length,
    [state.announcements, teacherSectionIds]
  );

  const teacherNotifications = useMemo<HeaderNotification[]>(() => {
    const items: HeaderNotification[] = [];
    myDllReminders.forEach((r) => {
      items.push({
        id: r.id,
        title: `Lacking DLL · ${r.termId} Week #${r.weekNumber}`,
        detail: r.message,
        tone: 'alert',
        targetTab: 'dll',
      });
    });
    if (unsubmittedAttendanceCount > 0) {
      items.push({
        id: 'att-deadline',
        title: `Attendance due on the ${attendanceDeadlineDay}th`,
        detail: `Pending for ${currentMonthLabel}: ${pendingClassNames}.`,
        tone: 'warning',
        targetTab: 'dashboard',
      });
    }
    if (pendingGradeApprovalsCount > 0) {
      items.push({
        id: 'adv-approvals',
        title: `${pendingGradeApprovalsCount} pending grade approval(s)`,
        detail: `Submitted by subject teachers for ${advisorySection?.name ?? 'your advisory'}.`,
        tone: 'alert',
        targetTab: 'adv-summary',
      });
    }
    if (learnerMessagesCount > 0) {
      items.push({
        id: 'l-msgs',
        title: `${learnerMessagesCount} learner message(s)`,
        detail: 'Open Learner Messages to reply.',
        tone: 'info',
        targetTab: 'messages',
      });
    }
    if (announcementsCount > 0) {
      items.push({
        id: 'anns',
        title: `${announcementsCount} active announcement(s)`,
        detail: 'Check your dashboard announcements feed.',
        tone: 'info',
        targetTab: 'dashboard',
      });
    }
    if (pendingMedicalCount > 0) {
      items.push({
        id: 'med-pend',
        title: `${pendingMedicalCount} pending medical request(s)`,
        detail: 'Open Medical / Clinic Requests to view status.',
        tone: 'alert',
        targetTab: 'medical',
      });
    }
    return items;
  }, [
    myDllReminders,
    unsubmittedAttendanceCount,
    pendingClassNames,
    currentMonthLabel,
    attendanceDeadlineDay,
    pendingGradeApprovalsCount,
    advisorySection,
    learnerMessagesCount,
    announcementsCount,
    pendingMedicalCount,
  ]);

  const leaveForAction = (state.leaveRequests ?? []).filter(
    (r) => nextLeaveActions(r, { isAdmin: false, teacherId, gradeLeaderLevel: teacher?.gradeLeaderLevel, isShsCoordinator }).length
  ).length;
  const lisNotes = useLisNotes(teacherId, 'adv-lis', 'adv-sf4');
  const leaveNotes: HeaderNotification[] = [];
  if (leaveForAction > 0) {
    leaveNotes.push({
      id: `leave-${leaveForAction}`,
      title: `${leaveForAction} leave request(s) waiting`,
      detail: 'Open Leave Scheduler to note or approve.',
      tone: 'alert',
      targetTab: 'leave',
    });
  }

  const baseNavItems: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: Home,
      badge: announcementsCount > 0 ? announcementsCount : undefined,
      badgeTone: announcementsCount > 0 ? 'alert' : 'default',
      group: 'Home',
    },
    {
      id: 'record',
      label: 'Class Record',
      icon: ClipboardCheck,
      badge: termAssessments.length,
      group: 'Home',
    },
    ...(perms.canEditAttendance
      ? [
          {
            id: 'attendance',
            label: 'Attendance',
            icon: UserCheck,
            badge: unsubmittedAttendanceCount > 0 ? unsubmittedAttendanceCount : undefined,
            badgeTone: unsubmittedAttendanceCount > 0 ? ('alert' as const) : ('default' as const),
            group: 'My teaching',
          },
        ]
      : []),
    {
      id: 'feedback',
      label: 'Feedback & Lacking',
      icon: MessageSquare,
      group: 'My teaching',
    },
    {
      id: 'post',
      label: 'Post Final Grades',
      icon: Send,
      badge: `${classStats.postedCount}/${rows.length}`,
      group: 'My teaching',
    },
    {
      id: 'schedule',
      label: 'My Schedule',
      icon: CalendarDays,
      group: 'My teaching',
    },
    {
      id: 'messages',
      label: 'Learner Messages',
      icon: MessageSquare,
      badge: learnerMessagesCount > 0 ? learnerMessagesCount : undefined,
      badgeTone: learnerMessagesCount > 0 ? 'alert' : 'default',
      group: 'My teaching',
    },
    {
      id: 'faculty-chat',
      label: 'Faculty Chat',
      icon: MessagesSquare,
      badge: facultyChatCount > 0 ? facultyChatCount : undefined,
      badgeTone: facultyChatCount > 0 ? 'alert' : 'default',
      group: 'My teaching',
    },
    {
      id: 'status',
      label: 'Learner Status',
      icon: UserMinus,
      group: 'My teaching',
    },
    ...(advisorySection ? [{ id: 'parent-confirm', label: 'Parent Confirmations', icon: UserCheck, group: 'My teaching' }] : []),
    {
      id: 'dll',
      label: 'My DLL Status',
      icon: FileText,
      badge: myDllReminders.length > 0 ? myDllReminders.length : undefined,
      badgeTone: myDllReminders.length > 0 ? 'alert' : 'default',
      group: 'Records and tools',
    },
    {
      id: 'medical',
      label: 'Medical Requests',
      icon: HeartPulse,
      badge: pendingMedicalCount > 0 ? pendingMedicalCount : undefined,
      badgeTone: pendingMedicalCount > 0 ? 'alert' : 'default',
      group: 'Records and tools',
    },
    {
      id: 'calendar',
      label: 'Academic Calendar',
      icon: Calendar,
      group: 'Records and tools',
    },
    {
      id: 'notebook',
      label: 'My Notebook',
      icon: NotebookPen,
      group: 'Records and tools',
    },
    ...(hasLeadershipAccess || isShsCoordinator
      ? [
          ...(canPostItl
            ? [
                {
                  id: 'lead-itl',
                  label: 'Teaching Loads & ITLs',
                  icon: Send,
                  group: isShsCoordinator
                    ? 'SHS Coordination (All Grades)'
                    : isGradeLeader
                    ? `${teacher?.gradeLeaderLevel} Coordination`
                    : 'Grade Coordination',
                },
              ]
            : []),
          ...(canViewEnrollment
            ? [
                {
                  id: 'lead-enrollment',
                  label: 'Monthly Enrollment',
                  icon: Users,
                  group: isShsCoordinator
                    ? 'SHS Coordination (All Grades)'
                    : isGradeLeader
                    ? `${teacher?.gradeLeaderLevel} Coordination`
                    : 'Grade Coordination',
                },
              ]
            : []),
          ...(canViewJdvp
            ? [
                {
                  id: 'lead-jdvp',
                  label: 'JDVP / OJT Monitor',
                  icon: Briefcase,
                  badge: jdvpPending || undefined,
                  badgeTone: jdvpPending ? ('alert' as const) : ('default' as const),
                  group: isShsCoordinator
                    ? 'SHS Coordination (All Grades)'
                    : isGradeLeader
                    ? `${teacher?.gradeLeaderLevel} Coordination`
                    : 'Grade Coordination',
                },
              ]
            : []),
          ...(isShsCoordinator
            ? [
                {
                  id: 'lead-dll',
                  label: 'DLL Monitoring',
                  icon: FileSpreadsheet,
                  group: 'SHS Coordination (All Grades)',
                },
              ]
            : []),
        ]
      : []),
    ...(advisorySection
      ? [
          { id: 'adv-anecdotal', label: 'Anecdotal Records', icon: ShieldAlert, group: `My advisory: ${advisorySection.name}` },
          { id: 'adv-behavior', label: 'Behavior', icon: ShieldAlert, group: `My advisory: ${advisorySection.name}` },
          { id: 'adv-guidance', label: 'Guidance Reports', icon: ShieldAlert, group: `My advisory: ${advisorySection.name}` },
          { id: 'adv-medical', label: 'Medical Requests', icon: ShieldAlert, group: `My advisory: ${advisorySection.name}` },
          ...(isG12Adviser && !canViewJdvp ? [{ id: 'adv-jdvp', label: 'JDVP / NC II', icon: Briefcase, group: `My advisory: ${advisorySection.name}` }] : []),
          { id: 'adv-sf4', label: 'SF4 Input', icon: FileSpreadsheet, group: `My advisory: ${advisorySection.name}` },
          {
            id: 'adv-program',
            label: 'Class Program',
            icon: CalendarDays,
            group: `My advisory: ${advisorySection.name}`,
          },
          {
            id: 'adv-forms',
            label: 'Generate School Forms',
            icon: FileSpreadsheet,
            group: `My advisory: ${advisorySection.name}`,
          },
          {
            id: 'adv-cmss',
            label: 'CMSS',
            icon: FileSpreadsheet,
            group: `My advisory: ${advisorySection.name}`,
          },
          {
            id: 'adv-lis',
            label: 'LIS Requests',
            icon: Send,
            group: `My advisory: ${advisorySection.name}`,
          },
          {
            id: 'adv-setup',
            label: 'My Class Setup',
            icon: Layers,
            group: `My advisory: ${advisorySection.name}`,
          },
          {
            id: 'adv-summary',
            label: 'Class Summary',
            icon: Table2,
            badge: pendingGradeApprovalsCount > 0 ? pendingGradeApprovalsCount : undefined,
            badgeTone: (pendingGradeApprovalsCount > 0 ? 'alert' : 'default') as 'alert' | 'default',
            group: 'My teaching',
          },
          {
            id: 'adv-pins',
            label: 'Learner Accounts',
            icon: KeyRound,
            badge: advisoryLearnerCount,
            group: `My advisory: ${advisorySection.name}`,
          },
        ]
      : []),
  ];

  baseNavItems.push({
    id: 'leave',
    label: 'Leave Scheduler',
    icon: CalendarDays,
    group: 'Home',
    badge: leaveForAction || undefined,
    badgeTone: leaveForAction ? 'alert' : 'default',
  });
  // The scheduler lives inside Teaching Loads & ITLs; show it alone only if ITL posting is switched off.
  if (isGradeLeader && !canPostItl) {
    baseNavItems.push({ id: 'lead-scheduler', label: 'Scheduler', icon: CalendarDays, group: `${teacher?.gradeLeaderLevel} Coordination` });
  }
  const rank = (i: NavItem) => {
    const g = i.group ?? '';
    return g === 'Home' ? 0 : g.startsWith('SHS Coordination') ? 0.5 : g.startsWith('My advisory') ? 1 : g === 'My teaching' ? 2 : g.startsWith('Records') ? 3 : 4;
  };
  const sortedNav = [...baseNavItems].sort((a, b) => rank(a) - rank(b));
  sortedNav.splice(1, 0, { id: 'top', label: 'Top Performing Students', icon: Trophy, group: 'Home' });
  // Most used modules first. Anything not listed (coordination work) keeps its own heading at the end.
  const NAV_ORDER: [string, string[]][] = [
    ['Daily work', ['dashboard', 'attendance', 'f-record', 'record', 'post', 'feedback', 'adv-sf4', 'adv-summary', 'adv-lis', 'top', 'f-sched', 'schedule', 'leave']],
    ['My class', ['f-class', 'f-monitor', 'adv-setup', 'adv-pins', 'status', 'parent-confirm', 'adv-forms', 'adv-cmss', 'f-chat', 'messages', 'faculty-chat']],
    ['Others', ['f-more', 'dll', 'medical', 'calendar', 'notebook']],
  ];
  const order = NAV_ORDER.flatMap(([, ids]) => ids);
  const position = (i: NavItem) => (order.indexOf(i.id) + 1) || order.length + 1;
  const navItems = groupNav(sortedNav)
    .sort((a, b) => position(a) - position(b))
    .map((i) => ({ ...i, tabs: i.id === 'f-record' || i.id === 'f-sched' || i.id === 'f-monitor', group: NAV_ORDER.find(([, ids]) => ids.includes(i.id))?.[0] ?? i.group }));

  const handleAddAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssignment) return;
    const res = addAssessment({
      assignmentId: activeAssignment.id,
      termId: activeTerm,
      category: asmtCat,
      title: asmtTitle,
      maxScore: Number(asmtMax),
      date: asmtDate,
    });
    if (!res.ok) {
      setAsmtError(res.error ?? 'Could not add assessment.');
      return;
    }
    setAsmtTitle('');
    setAsmtError('');
    setShowAddAsmt(false);
  };

  const handleOpenWeights = () => {
    if (!activeAssignment) return;
    setWWW(activeAssignment.weights.WW);
    setWPT(activeAssignment.weights.PT);
    setWQA(activeAssignment.weights.QA);
    setWError('');
    setShowWeightsModal(true);
  };

  const handleSaveWeights = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssignment) return;
    const res = updateAssignmentWeights(activeAssignment.id, {
      WW: Number(wWW),
      PT: Number(wPT),
      QA: Number(wQA),
    });
    if (!res.ok) {
      setWError(res.error ?? 'Weights must equal 100%.');
      return;
    }
    setShowWeightsModal(false);
  };

  const handleExportClassCsv = () => {
    if (!activeAssignment) return;
    const subCode = getSubjectById(activeAssignment.subjectId)?.code ?? 'SUBJ';
    const secName = getSectionName(activeAssignment.sectionId);
    const headers = [
      'LRN',
      'Learner Name',
      ...termAssessments.map((a) => `${a.category}: ${a.title} (/${a.maxScore})`),
      'Initial Grade',
      'Final Grade',
      'Remarks',
      'Posted Status',
    ];
    const dataRows = rows.map((r) => [
      r.learner.lrn,
      formatLearnerFullName(r.learner),
      ...termAssessments.map((a) => scoreLookup.get(`${a.id}::${r.learner.id}`) ?? ''),
      r.calc.initialGrade ?? '',
      r.calc.finalGrade ?? '',
      getGradeRemarks(r.calc.finalGrade),
      r.posted ? 'Posted' : 'Draft',
    ]);
    downloadCsv(
      `ClassRecord_${secName.replace(/\s+/g, '_')}_${subCode}_${activeTerm}.csv`,
      headers,
      dataRows
    );
    notify('Class record CSV exported.');
  };

  const openFeedbackDrawer = (learnerId: string, existingComment: string) => {
    setSelectedLearnerForFeedback(learnerId);
    setFeedbackDraft(existingComment);
    setNewLackingTitle('');
  };

  const activeSubject = activeAssignment ? getSubjectById(activeAssignment.subjectId) : undefined;
  const activeLearnerRow = rows.find((r) => r.learner.id === selectedLearnerForFeedback);
  const activeApproval = activeAssignment
    ? state.gradeApprovals.find(
        (g) => g.assignmentId === activeAssignment.id && g.termId === activeTerm
      )
    : undefined;
  // After approval, learners with no posted grade stay open for late scores.
  const openIds = !locked && activeAssignment && activeApproval?.status === 'approved'
    ? new Set(state.learners.filter((l) => l.sectionId === activeAssignment.sectionId && !state.postedGrades.some(
        (g) => g.assignmentId === activeAssignment.id && g.termId === activeTerm && g.learnerId === l.id)).map((l) => l.id))
    : undefined;
  const hasNewScores = state.scores.some((sc) => sc.score !== null && openIds?.has(sc.learnerId)
    && state.assessments.some((a) => a.id === sc.assessmentId && a.assignmentId === activeAssignment?.id && a.termId === activeTerm));

  const getPerformanceTemplate = (grade: number | null): string => {
    if (grade === null) return '';
    if (grade >= 90) return perfTemplates.outstanding;
    if (grade >= 80) return perfTemplates.verySatisfactory;
    if (grade >= 75) return perfTemplates.satisfactory;
    if (grade >= 65) return perfTemplates.fairlySatisfactory;
    return perfTemplates.needsImprovement;
  };

  const handleApplyFeedbackToAll = (onlyBlanks: boolean) => {
    if (!activeAssignment || locked) return;
    const msg = bulkFeedbackText.trim();
    if (!msg) {
      notify('Enter a feedback message first.', 'warning');
      return;
    }
    const items = rows
      .filter((r) => !onlyBlanks || !r.feedback?.comment?.trim())
      .map((r) => ({ learnerId: r.learner.id, comment: msg }));
    if (items.length === 0) {
      notify('Every learner already has feedback saved.', 'warning');
      return;
    }
    saveFeedbackBulk(
      activeAssignment.id,
      activeTerm,
      items,
      onlyBlanks ? 'Feedback filled for blanks' : 'Feedback applied to all learners'
    );
  };

  const handleApplyPerformanceFeedback = () => {
    if (!activeAssignment || locked) return;
    const items = rows
      .filter((r) => r.calc.finalGrade !== null)
      .filter((r) => perfOverwrite || !r.feedback?.comment?.trim())
      .map((r) => ({
        learnerId: r.learner.id,
        comment: getPerformanceTemplate(r.calc.finalGrade),
      }))
      .filter((item) => item.comment.trim().length > 0);
    if (items.length === 0) {
      notify(
        'No learners matched (make sure grades exist, or check "Overwrite existing feedback").',
        'warning'
      );
      return;
    }
    saveFeedbackBulk(
      activeAssignment.id,
      activeTerm,
      items,
      'Performance-level feedback applied'
    );
    setShowPerfTemplates(false);
  };

  const firstName = (teacher?.name ?? 'Teacher').split(' ')[0];
  const roleLabel =
    [
      'Subject Teacher',
      advisorySection ? 'Adviser' : null,
      teacher?.gradeLeaderLevel ? `${teacher.gradeLeaderLevel} Leader` : null,
      teacher?.isShsCoordinator ? 'SHS Coordinator' : null,
    ]
      .filter(Boolean)
      .join(' · ');

  const pageLabel =
    tab === 'dashboard'
      ? 'Dashboard'
      : tab === 'record'
      ? 'Class Record'
      : tab === 'attendance'
      ? 'Attendance'
      : tab === 'feedback'
      ? 'Feedback & Lacking'
      : tab === 'post'
      ? 'Post Final Grades'
      : tab === 'schedule'
      ? 'My Schedule'
      : tab === 'messages'
      ? 'Learner Messages'
      : tab === 'faculty-chat'
      ? 'Faculty Chat Box'
      : tab === 'parent-confirm'
      ? 'Parent Confirmations'
      : tab === 'status'
      ? 'Learner Status'
      : tab === 'dll'
      ? 'My DLL Status'
      : tab === 'medical'
      ? 'Medical & Clinic Requests'
      : tab === 'calendar'
      ? 'Academic Calendar'
      : tab === 'notebook'
      ? 'My Notebook'
      : tab === 'lead-itl'
      ? 'Teaching Loads & ITLs'
      : tab === 'lead-enrollment'
      ? 'Monthly Enrollment Count'
      : tab === 'top'
      ? 'Top Performing Students'
      : tab === 'lead-scheduler'
      ? 'Scheduler'
      : tab === 'lead-sf4'
      ? 'School Form 4 (SF4)'
      : tab === 'lead-dll'
      ? 'DLL Submission Monitoring'
      : tab === 'lead-jdvp' || tab === 'adv-jdvp'
      ? 'Grade 12 JDVP / OJT Monitoring'
      : tab === 'adv-anecdotal'
      ? 'Anecdotal Records'
      : tab === 'adv-behavior'
      ? 'Behavior Monitoring'
      : tab === 'adv-guidance'
      ? 'Guidance Reports'
      : tab === 'adv-medical'
      ? 'Medical Requests'
      : tab === 'adv-program'
      ? 'Class Program'
      : tab === 'adv-lis'
      ? 'LIS Requests'
      : tab === 'adv-sf4'
      ? 'SF4 Input'
      : tab === 'adv-cmss'
      ? 'CMSS Submission'
      : tab === 'adv-forms'
      ? 'Generate School Forms'
      : tab === 'adv-setup'
      ? 'Advisory Class Setup'
      : tab === 'adv-summary'
      ? 'Advisory Grade Summary'
      : 'Advisory Learner Accounts';

  if (myAssignments.length === 0 && !advisorySection && !isShsCoordinator && !isGradeLeader) {
    return (
      <AppShell
        variant="teacher"
        roleLabel="Subject Teacher"
        userName={teacher?.name ?? 'Teacher'}
        userAvatarUrl={teacher?.avatarDataUrl}
        onAvatarChange={(url) => updateTeacherAvatar(teacherId, url)}
        userSubtext={teacher?.department ?? 'Faculty'}
        navItems={navItems}
        activeNav={tab}
        onSelectNav={(id) => setTab(id as TeacherTab)}
        notifications={leaveNotes}
        breadcrumbSection="Teacher Portal"
        breadcrumbPage="Assigned Classes"
      >
        {tab === 'leave' ? <LeaveModule teacherId={teacherId} /> : <div className="gp-card p-10 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
          <h1 className="mt-3 font-display text-lg font-extrabold text-[#0f2748]">
            No Classes Assigned Yet
          </h1>
          <p className="mt-1 text-sm text-[#5a6a86]">
            Ask the School Admin to tag your account to a section and subject before entering scores.
          </p>
        </div>}
      </AppShell>
    );
  }

  const officialWeights = activeAssignment ? officialSubject(getSubjectById(activeAssignment.subjectId)?.title ?? '') : null;
  const recordBar = activeAssignment ? (
                <div className="flex flex-wrap items-center gap-3 bg-[#12305c] px-4 py-3">
                  <select aria-label="Subject and section" value={activeAssignment.id} onChange={(e) => setSelectedAssignmentId(e.target.value)}
                    className="max-w-full rounded-lg bg-white px-3 py-2 text-sm font-bold text-[#0f2748]">
                    {myAssignments.map((a) => (
                      <option key={a.id} value={a.id}>{getSubjectById(a.subjectId)?.title ?? 'Subject'} · {getSectionName(a.sectionId)}</option>
                    ))}
                  </select>
                  <div className="inline-flex gap-1 rounded-xl bg-[#e8eef8] p-1">
                    {state.terms.map((t) => (
                      <button key={t.id} type="button" aria-pressed={t.id === activeTerm && !showFinal} onClick={() => { setActiveTerm(t.id as TermId); setShowFinal(false); }}
                        className={`rounded-lg px-4 py-1.5 text-sm font-bold ${t.id === activeTerm && !showFinal ? 'bg-[#2457b8] text-white' : 'text-[#12305c]'}`}>
                        Term {t.id.slice(1)}
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={() => setShowFinal(true)} className={`rounded-lg px-4 py-2 text-sm font-bold ${showFinal ? 'bg-[#2457b8] text-white' : 'bg-[#e8eef8] text-[#12305c]'}`}>
                    Final Grades
                  </button>
                  {officialWeights && activeAssignment && (['WW', 'PT', 'QA'] as const).some((c) => officialWeights.weights[c] !== activeAssignment.weights[c]) && (
                    <button type="button" onClick={() => { const r = updateAssignmentWeights(activeAssignment.id, officialWeights.weights); notify(r.ok ? 'DepEd weights applied.' : r.error ?? 'Not applied.', r.ok ? 'success' : 'warning'); }}
                      className="rounded-lg bg-[#f6c84c] px-3 py-2 text-sm font-bold text-[#2b1d03]">
                      Apply DepEd weights {officialWeights.weights.WW}/{officialWeights.weights.PT}/{officialWeights.weights.QA}
                    </button>
                  )}
                  <button type="button" onClick={() => setFullscreenRecord(false)} className="ml-auto rounded-lg bg-[#2457b8] px-4 py-2 text-sm font-bold text-white">
                    ✕ Exit (Esc)
                  </button>
                </div>
  ) : null;

  return (
    <AppShell
      variant="teacher"
      roleLabel={roleLabel}
      userName={teacher?.name ?? 'Teacher'}
      userAvatarUrl={teacher?.avatarDataUrl}
      onAvatarChange={(url) => updateTeacherAvatar(teacherId, url)}
      userSubtext={
        advisorySection
          ? `${myAssignments.length} classes · Adviser: ${advisorySection.name}`
          : `${myAssignments.length} assigned ${myAssignments.length === 1 ? 'class' : 'classes'}`
      }
      navItems={navItems}
      activeNav={tab}
      onSelectNav={(id) => setTab(id as TeacherTab)}
      notifications={[...lisNotes, ...leaveNotes, ...teacherNotifications]}
      breadcrumbSection={
        tab.startsWith('adv-')
          ? advisorySection?.name ?? 'Advisory'
          : activeSubject
          ? `${getSectionName(activeAssignment.sectionId)} · ${activeSubject.code}`
          : 'Classes'
      }
      breadcrumbPage={pageLabel}
      headerAction={
        tab === 'record' && activeAssignment ? (
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              setAsmtError('');
              setShowAddAsmt(true);
            }}
            className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Assignment
          </button>
        ) : undefined
      }
    >
      {leaveForAction > 0 && tab !== 'leave' && (
        <button type="button" onClick={() => setTab('leave')}
          className="mb-4 flex w-full items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-left shadow-[0_0_0_4px_rgba(251,191,36,.25)]">
          <span className="h-3 w-3 shrink-0 animate-pulse rounded-full bg-rose-600" />
          <span className="flex-1 text-sm font-extrabold text-amber-950">{leaveForAction} leave request(s) waiting for your approval</span>
          <span className="shrink-0 rounded-full bg-[#14308f] px-3 py-1.5 text-xs font-bold text-white">Review now</span>
        </button>
      )}
      {substitutions > 0 && tab !== 'leave' && (
        <button type="button" onClick={() => setTab('leave')} className="mb-4 flex w-full items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-left">
          <span className="flex-1 text-sm font-extrabold text-amber-950">You are substituting in {substitutions} class(es)</span>
          <span className="shrink-0 rounded-full bg-[#14308f] px-3 py-1.5 text-xs font-bold text-white">View</span>
        </button>
      )}
      {tab === 'leave' && <LeaveModule teacherId={teacherId} />}

      {/* Teacher Dashboard: Highlighted Today's Classes + Announcements Feed + Royal Navy Welcome Banner */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          {(isShsCoordinator || teacher?.gradeLeaderLevel) && <MissingSubmissions selfId={teacherId} gradeLevel={isShsCoordinator ? undefined : teacher?.gradeLeaderLevel} />}
          <HomeDashboard
            compact
            name={teacher?.name ?? firstName}
            teacherId={teacherId}
            onStudents={() => setTab('record')}
            onRecords={() => setTab('record')}
            onAttendance={() => setTab('attendance')}
            onSchedule={() => setTab('schedule')}
          />

          <>
          <BirthdayBanner />
          {advisorySections.map((s) => <ReceivedGradesCard key={s.id} sectionId={s.id} onOpen={() => { selectAdvisory(s.id); setTab('adv-summary'); }} />)}
          <AnnouncementsFeed mode="teacher" teacherId={teacherId} />

          <section aria-label="Submissions" className="gp-card space-y-3 p-4 sm:p-6">
            <h2 className="border-l-4 border-[#d9a21b] pl-3 font-display text-xl font-extrabold text-[#0f2748]">
              <span aria-hidden="true">📥</span> Submissions
            </h2>
            {showSubmission('dll') && dllPending && <DllStatusCard teacherId={teacherId} onOpen={() => setTab('dll')} />}
            {showSubmission('dll') && myDllReminders.length > 0 && (
              <p className="text-xs font-bold text-rose-800">
                DLL hard copy to submit: {myDllReminders.map((r) => `${r.termId} · Week #${r.weekNumber}`).join(', ')}
              </p>
            )}
            {showSubmission('lis') && <LisNotices notes={lisNotes.filter((n) => !n.id.startsWith('sf4-'))} onOpen={(t) => setTab(t as Parameters<typeof setTab>[0])} />}
            {advisorySections.map((s) => <Sf4StatusCard key={s.id} sectionId={s.id} onOpen={() => { selectAdvisory(s.id); setTab('adv-sf4'); }} />)}
            {synced.cmss.map((s) => <SyncedCard key={s.id} title={`CMSS · ${s.name}`} detail={`${activeTerm} not yet submitted`} onOpen={() => { selectAdvisory(s.id); setTab('adv-cmss'); }} />)}
            {showSubmission('attendance') && perms.canEditAttendance && state.advisers.filter((a) => a.teacherId === teacherId).map((a) => (
              <AttendanceSubmitCard key={a.sectionId} sectionId={a.sectionId} hideSubmittedInManualMonths />
            ))}
            {showSubmission('medical') && pendingMedicalCount > 0 && (
              <button
                type="button"
                onClick={() => setTab('medical')}
                className="gp-card block w-full border-l-4 border-l-rose-600 p-4 text-left"
              >
                <div className="text-sm text-[#506581]">Medical requests</div>
                <div className="text-base font-extrabold text-[#0f2748]">{pendingMedicalCount} pending</div>
              </button>
            )}
            {!(showSubmission('dll') && (dllPending || myDllReminders.length > 0)) && !(showSubmission('attendance') && perms.canEditAttendance && unsubmittedAttendanceCount > 0) && !(showSubmission('medical') && pendingMedicalCount > 0) && synced.total === 0 && (
              <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-base font-extrabold text-emerald-800">
                <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
                No pending submissions
              </p>
            )}
          </section>
          </>

          <div className="gp-card grid grid-cols-2 divide-y divide-[#e9eef6] overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-4">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#5a6a86]">
                Assigned Classes
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-[#0f2748] tabular-nums">
                {myAssignments.length}
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#5a6a86]">
                Class Average
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-[#0f2748] tabular-nums">
                {classStats.avg !== null ? classStats.avg.toFixed(1) : '—'}
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#5a6a86]">
                Passing Rate
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-700 tabular-nums">
                {classStats.passRate !== null ? `${classStats.passRate}%` : '—'}
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#5a6a86]">
                {activeTerm} Posted
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-[#14308f] tabular-nums">
                {classStats.postedCount}/{rows.length}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Advisory Section tabs when teacher is also tagged as a Section Adviser */}
      {((tab.startsWith('adv-') && tab !== 'adv-jdvp') || tab === 'parent-confirm') && <AdvisorySwitcher teacherId={teacherId} />}
      <React.Fragment key={advisorySection?.id}>
      {tab === 'adv-anecdotal' && advisorySection && <AnecdotalRecordsModule sectionId={advisorySection.id} />}
      {tab === 'adv-behavior' && advisorySection && <BehaviorMonitoringModule sectionId={advisorySection.id} />}
      {tab === 'adv-guidance' && advisorySection && <GuidanceReportsModule sectionId={advisorySection.id} />}
      {tab === 'adv-medical' && advisorySection && <MedicalRequestsModule mode="teacher" teacherId={teacherId} />}
      {tab === 'adv-program' && advisorySection && (
        <AdviserClassProgramModule teacherId={teacherId} />
      )}
      {tab === 'adv-lis' && advisorySection && <LisRequestsModule teacherId={teacherId} />}
      {tab === 'adv-sf4' && advisorySection && <Sf4ManualInput sectionId={advisorySection.id} />}
      {tab === 'adv-cmss' && advisorySection && <CmssAdviser teacherId={teacherId} section={advisorySection} />}
      {tab === 'adv-forms' && advisorySection && (
        <AdviserSchoolFormsModule teacherId={teacherId} />
      )}
      {tab === 'adv-setup' && advisorySection && (
        <AdviserClassSetupModule teacherId={teacherId} />
      )}
      {tab === 'parent-confirm' && advisorySection && <ParentProofs sectionId={advisorySection.id} />}

      {tab === 'adv-summary' && <GradeNotices teacherId={teacherId} />}

      {(tab === 'adv-summary' || tab === 'adv-pins') && (
        <AdviserSectionView
          teacherId={teacherId}
          mode={tab === 'adv-summary' ? 'summary' : 'pins'}
        />
      )}

      </React.Fragment>

      {/* Attendance (Face biometrics, Bulk Present, Male/Female count, Daily report) */}
      {tab === 'attendance' && (myAssignments.length || advisorySection
        ? <AttendanceModule mode="teacher" teacherId={teacherId} />
        : <div className="gp-card p-10 text-center text-sm font-semibold text-[#5a6a86]">No classes assigned to you, so there is no attendance to show.</div>)}

      {/* Personal Class Schedule (strictly teacher's own classes) */}
      {tab === 'schedule' && <ClassScheduleModule mode="teacher-own" teacherId={teacherId} />}

      {/* Learner Messages & Faculty Chat Box */}
      {tab === 'messages' && <LearnerMessagesModule mode="teacher" teacherId={teacherId} />}
      {tab === 'faculty-chat' && <FacultyChatModule mode="teacher" teacherId={teacherId} />}

      {/* Learner Status (Active / Dropped out / Transferred out synced to Class Record & Attendance) */}
      {dueStatusMonth && advisorySection && (
        <StatusGate
          sectionId={advisorySection.id}
          month={dueStatusMonth}
          reviewing={tab === 'status'}
          onReview={() => setTab('status')}
        />
      )}
      {tab === 'status' && (
        <LearnerStatusModule
          key={dueStatusMonth ?? 'status'}
          scopeSectionIds={dueStatusMonth && advisorySection ? [advisorySection.id] : teacherSectionIds}
          initialMonth={dueStatusMonth}
        />
      )}

      {/* DLL Submissions & Medical Requests */}
      {tab === 'dll' && <DllMonitoringModule mode="teacher" teacherId={teacherId} />}
      {tab === 'medical' && <MedicalRequestsModule mode="teacher" teacherId={teacherId} />}

      {/* Grade Coordination Modules (permission-gated) */}
      {tab === 'lead-itl' && canPostItl && (
        <ItlPostingModule scopeGradeLevel={leadershipScopeGrade} actorTeacherId={teacherId} />
      )}
      {tab === 'lead-enrollment' && canViewEnrollment && (
        <MonthlyEnrollmentModule scopeGradeLevel={leadershipScopeGrade} />
      )}
      {tab === 'lead-dll' && isShsCoordinator && (
        <DllMonitoringModule mode="coordinator" teacherId={teacherId} />
      )}
      {tab === 'lead-jdvp' && canViewJdvp && <JdvpMonitoringModule canApprove={canApproveJdvp} />}
      {tab === 'adv-jdvp' && <AdvisorySwitcher teacherId={teacherId} />}
      {tab === 'adv-jdvp' && advisorySection && isG12Adviser && <JdvpMonitoringModule key={advisorySection.id} sectionIds={[advisorySection.id]} />}

      {tab === 'top' && <TopPerformers sectionIds={teacherSectionIds} />}
      {tab === 'adv-setup' && advisorySection && <BulkLearners key={advisorySection.id} sectionIds={[advisorySection.id]} />}
      {tab === 'lead-scheduler' && isGradeLeader && (
        <div className="space-y-4">
          <CmssSubjects gradeLevel={teacher?.gradeLeaderLevel} />
          <SubjectTeachers gradeLevel={teacher?.gradeLeaderLevel ?? ''} />
          <ClassScheduleModule mode="leader" teacherId={teacherId} />
        </div>
      )}
      {tab !== 'messages' && tab !== 'faculty-chat' && (
        <ChatBubble mode="teacher" teacherId={teacherId} unread={learnerMessagesCount + facultyChatCount} facultyUnread={facultyChatCount} />
      )}

      {/* School Calendar & Personal Teaching Notebook */}
      {tab === 'calendar' && <SchoolCalendarModule role="teacher" teacherId={teacherId} />}
      {tab === 'notebook' && <MyNotebookModule />}

      {/* Teaching & Grading tabs */}
      {tab !== 'dashboard' &&
        tab !== 'leave' &&
        tab !== 'parent-confirm' &&
        !tab.startsWith('adv-') &&
        !tab.startsWith('lead-') &&
        tab !== 'attendance' &&
        tab !== 'schedule' &&
        tab !== 'messages' &&
        tab !== 'faculty-chat' &&
        tab !== 'status' &&
        tab !== 'dll' &&
        tab !== 'top' &&
        tab !== 'medical' &&
        tab !== 'calendar' &&
        tab !== 'notebook' &&
        activeAssignment && (
        <div className="space-y-5">
          {!fullscreenRecord && <GradeNotices teacherId={teacherId} />}
          {!fullscreenRecord && (
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={locked} onClick={() => { setAsmtError(''); setShowAddAsmt(true); }} className="gp-btn-navy inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold">
                <Plus className="h-3.5 w-3.5" /> New Assignment
              </button>
              <button type="button" onClick={handleExportClassCsv} className="gp-btn-line inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold">
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>
          )}

          {/* Term Lock Banner */}
          {locked && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-950 shadow-sm">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <strong>{termInfo?.label} ({activeTerm}) is locked by Admin.</strong> You can review scores and export your class record, but edits, feedback updates, lacking notices, and final grade posting are disabled.
              </div>
            </div>
          )}

          {/* Compact stats strip */}
          {!fullscreenRecord && (
            <div className="gp-card grid grid-cols-2 divide-y divide-[#e9eef6] overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="px-5 py-4">
                <div className="text-[11px] font-bold tracking-wide uppercase text-[#5a6a86]">
                  Class Average
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-[#0f2748] tabular-nums">
                  {classStats.avg !== null ? classStats.avg.toFixed(1) : '—'}
                </div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[11px] font-bold tracking-wide uppercase text-[#5a6a86]">
                  Highest / Lowest
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-[#0f2748] tabular-nums">
                  {classStats.high !== null ? `${classStats.high} / ${classStats.low}` : '—'}
                </div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[11px] font-bold tracking-wide uppercase text-[#5a6a86]">
                  Passing Rate
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-700 tabular-nums">
                  {classStats.passRate !== null ? `${classStats.passRate}%` : '—'}
                </div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[11px] font-bold tracking-wide uppercase text-[#5a6a86]">
                  {activeTerm} Posted
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-[#14308f] tabular-nums">
                  {classStats.postedCount}/{rows.length}
                </div>
              </div>
            </div>
          )}

          {/* Dark Navy Class Record Toolbar (matches .gp2-crbar from index_755ade79.html) */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-[#0f2a52] px-3.5 py-3 shadow-[0_8px_22px_rgba(15,42,82,0.18)]">
            <select
              aria-label="Select assigned class"
              value={activeAssignment.id}
              onChange={(e) => setSelectedAssignmentId(e.target.value)}
              className="h-10 min-w-[200px] rounded-xl border-0 bg-white px-3.5 text-sm font-extrabold text-[#0f2748] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#e8b93a]"
            >
              {myAssignments.map((asgn) => {
                const sub = getSubjectById(asgn.subjectId);
                return (
                  <option key={asgn.id} value={asgn.id}>
                    {getSectionName(asgn.sectionId)} · {sub?.code ?? 'SUBJ'}
                  </option>
                );
              })}
            </select>

            <div className="inline-flex items-center gap-0.5 rounded-xl bg-white/10 p-1">
              {state.terms.map((t) => {
                const active = t.id === activeTerm;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTerm(t.id as TermId)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-all ${
                      active
                        ? 'bg-[#e8b93a] text-[#0f2748] shadow-sm'
                        : 'text-blue-100 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {t.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="hidden text-xs font-medium text-blue-100/85 xl:block">
              {scheduleLabel(state.schedules, activeAssignment)} ·{' '}
              <span className="font-mono font-bold text-[#f6dc82]">
                WW {activeAssignment.weights.WW}% · PT {activeAssignment.weights.PT}% · QA{' '}
                {activeAssignment.weights.QA}% 🔒
              </span>
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-2">
              {tab === 'record' && (
                <>
                  {perms.canImportExcel && (
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => setShowExcelModal(true)}
                      title="Download Excel template or import scores from .xlsx / .xls / .csv"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-45"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Excel</span>
                    </button>
                  )}
                  {perms.canSyncLacking && (
                    <button
                      type="button"
                      disabled={locked || termAssessments.length === 0}
                      onClick={() => syncLackingFromClassRecord(activeAssignment.id, activeTerm)}
                      title="Sync missing scores directly to Learner & Parent Lacking Activities"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#e8b93a] px-3 text-xs font-extrabold text-[#0f2748] shadow-sm transition-colors hover:bg-[#f6dc82] disabled:opacity-45"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Sync Lacking</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportClassCsv}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white transition-colors hover:bg-white/20"
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setFullscreenRecord((v) => !v)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-[#0f2748] shadow-sm transition-colors hover:bg-[#f6dc82]"
                    title={fullscreenRecord ? 'Exit expanded view' : 'Expand class record'}
                  >
                    {fullscreenRecord ? (
                      <Minimize2 className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {fullscreenRecord ? 'Compact' : 'Focus Grid'}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* CLASS RECORD SPREADSHEET GRID */}
          {tab === 'record' && (
            <div className="space-y-2.5">
              {excludedLearnerCount > 0 && (
                <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800">
                  <span>
                    {excludedLearnerCount}{' '}
                    {excludedLearnerCount === 1 ? 'learner' : 'learners'} marked Dropped out or Transferred out from {activeTerm} onward {excludedLearnerCount === 1 ? 'is' : 'are'} hidden from this Class Record. Earlier terms and saved scores stay intact.
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab('status')}
                    className="ml-3 shrink-0 font-extrabold underline hover:text-rose-950"
                  >
                    Manage Status
                  </button>
                </div>
              )}
              {fullscreenRecord && showFinal && (
                <FinalGrades key={activeAssignment.id} assignmentId={activeAssignment.id} learners={sectionLearners} bar={recordBar} />
              )}
              <SpreadsheetClassRecord
              assignmentId={activeAssignment.id}
              termId={activeTerm}
              subjectTitle={activeSubject?.title ?? 'Subject'}
              sectionName={getSectionName(activeAssignment.sectionId)}
              weights={activeAssignment.weights}
              gradingMode={state.gradingMode}
              locked={locked || activeApproval?.status === 'approved'}
              openIds={openIds}
              learners={sectionLearners}
              assessments={termAssessments}
              scores={state.scores}
              plusPointsMap={state.plusPoints ?? {}}
              plusReasonsMap={state.plusReasons ?? {}}
              onSetPlusReason={(learnerId, reason) => {
                setPlusReason(activeAssignment.id, activeTerm, learnerId, reason);
              }}
              canImportExcel={perms.canImportExcel}
              fullscreen={fullscreenRecord}
              topBar={recordBar}
              onToggleFullscreen={() => setFullscreenRecord((v) => !v)}
              onAddAssessment={(category, title, maxScore) => {
                const res = addAssessment({
                  assignmentId: activeAssignment.id,
                  termId: activeTerm,
                  category,
                  title,
                  maxScore,
                  date: new Date().toISOString().slice(0, 10),
                });
                if (!res.ok) notify(res.error ?? 'Could not add column.', 'warning');
              }}
              onUpdateAssessment={(assessmentId, patch) => {
                const res = updateAssessment(assessmentId, patch);
                if (!res.ok) notify(res.error ?? 'Could not update assessment.', 'warning');
              }}
              onDeleteAssessmentsBulk={(assessmentIds) => {
                const res = deleteAssessmentsBulk(assessmentIds);
                if (!res.ok) notify(res.error ?? 'Could not delete columns.', 'warning');
              }}
              onSetScore={(assessmentId, learnerId, score) => {
                const res = setScore(assessmentId, learnerId, score);
                if (!res.ok) notify(res.error ?? 'Could not update score.', 'warning');
              }}
              onSetScoreBatch={(updates) => {
                const res = setScoreBatch(updates);
                if (!res.ok) notify(res.error ?? 'Could not paste scores.', 'warning');
              }}
              onSetPlusPoints={(learnerId, points) => {
                setPlusPoints(activeAssignment.id, activeTerm, learnerId, points);
              }}
              onOpenExcel={() => setShowExcelModal(true)}
              onNotify={notify}
            />
            </div>
          )}

          {/* FEEDBACK & LACKING */}
          {tab === 'feedback' && (
            <div className="space-y-4">
              {/* Bulk Feedback Tools: Feedback for All + Auto-Feedback by Performance Level */}
              <section className="gp-card space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-extrabold text-[#0f2748]">
                      Quick Feedback Tools — {activeTerm}
                    </h2>
                    <p className="text-xs text-[#5a6a86]">
                      Send one message to all learners or auto-assign comments based on live Class Record performance level.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => setShowPerfTemplates((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition-colors disabled:opacity-45 ${
                      showPerfTemplates
                        ? 'bg-[#0f2748] text-[#fae28c]'
                        : 'gp-btn-gold'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {showPerfTemplates ? 'Hide Performance Templates' : 'Auto-Feedback by Performance'}
                  </button>
                </div>

                {/* Feedback for All Bar */}
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#dce6f5] bg-[#f6f9fe] p-3">
                  <input
                    type="text"
                    disabled={locked}
                    value={bulkFeedbackText}
                    onChange={(e) => setBulkFeedbackText(e.target.value)}
                    placeholder="Type feedback message to apply to all learners in this class..."
                    className="min-w-[240px] flex-1 rounded-xl border border-[#cfdceb] bg-white px-3.5 py-2 text-xs text-[#0f2748] focus:border-[#14308f] focus:outline-none disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={locked || !bulkFeedbackText.trim()}
                    onClick={() => handleApplyFeedbackToAll(true)}
                    className="gp-btn-line rounded-full px-3.5 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-45"
                  >
                    Fill Blanks Only
                  </button>
                  <button
                    type="button"
                    disabled={locked || !bulkFeedbackText.trim()}
                    onClick={() => handleApplyFeedbackToAll(false)}
                    className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap disabled:opacity-45"
                  >
                    Apply to All ({rows.length})
                  </button>
                </div>

                {/* Performance Level Editable Templates */}
                {showPerfTemplates && (
                  <div className="space-y-3 rounded-2xl border border-[#e8d59a] bg-[#fffaf0] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-[#6c4807]">
                        Customize Feedback by DepEd Performance Level
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#5a4212]">
                        <input
                          type="checkbox"
                          checked={perfOverwrite}
                          onChange={(e) => setPerfOverwrite(e.target.checked)}
                          className="h-3.5 w-3.5 accent-[#14308f]"
                        />
                        Overwrite existing feedback
                      </label>
                    </div>
                    <div className="grid gap-2.5 md:grid-cols-2">
                      {[
                        {
                          key: 'outstanding' as const,
                          label: '90–100 · Advancing',
                          badge: 'bg-emerald-100 text-emerald-800',
                        },
                        {
                          key: 'verySatisfactory' as const,
                          label: '80–89 · Benchmarking',
                          badge: 'bg-blue-100 text-[#14308f]',
                        },
                        {
                          key: 'satisfactory' as const,
                          label: '75–79 · Connecting',
                          badge: 'bg-sky-100 text-sky-800',
                        },
                        {
                          key: 'fairlySatisfactory' as const,
                          label: '65–74 · Developing',
                          badge: 'bg-amber-100 text-amber-800',
                        },
                        {
                          key: 'needsImprovement' as const,
                          label: '0–64 · Emerging',
                          badge: 'bg-rose-100 text-rose-800',
                        },
                      ].map((lvl) => (
                        <div key={lvl.key} className="space-y-1">
                          <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${lvl.badge}`}>
                            {lvl.label}
                          </span>
                          <textarea
                            rows={2}
                            value={perfTemplates[lvl.key]}
                            onChange={(e) =>
                              setPerfTemplates((prev) => ({
                                ...prev,
                                [lvl.key]: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-[#dfd2ae] bg-white px-3 py-1.5 text-xs text-[#0f2748]"
                          />
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPerfTemplates(false)}
                        className="gp-btn-line rounded-full px-4 py-1.5 text-xs font-bold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={locked}
                        onClick={handleApplyPerformanceFeedback}
                        className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold disabled:opacity-45"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Apply Matching Feedback
                      </button>
                    </div>
                  </div>
                )}
              </section>

              <section className="gp-card overflow-hidden">
                <div className="border-b border-[#e5ecf5] bg-gradient-to-r from-[#f8fbff] to-white px-5 py-4">
                  <h2 className="font-display text-base font-extrabold text-[#0f2748]">
                    Learner Feedback &amp; Lacking Release — {activeTerm}
                  </h2>
                  <p className="text-xs text-[#5a6a86]">
                    Save narrative comments and release missing requirement notices straight to each learner and parent portal.
                  </p>
                </div>
                <div className="divide-y divide-[#eef2f8]">
                {rows.map(({ learner, calc, feedback, lacking }) => (
                  <div
                    key={learner.id}
                    className="flex flex-wrap items-start justify-between gap-4 px-5 py-4 hover:bg-[#f7faff]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-bold text-[#0f2748]">
                          {formatLearnerFullName(learner)}
                        </span>
                        <span className="rounded-full bg-[#eef3fa] px-2 py-0.5 font-mono text-[11px] font-bold text-[#14308f] tabular-nums">
                          Grade: {calc.finalGrade ?? '—'}
                        </span>
                        {lacking.filter((i) => i.status !== 'cleared').length > 0 && (
                          <span className="text-xs font-extrabold text-[#c2570c]">
                            · {lacking.filter((i) => i.status !== 'cleared').length} active lacking
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm text-[#334b6b]">
                        {feedback?.comment || (
                          <span className="text-slate-400 italic">
                            No feedback saved for {activeTerm} yet.
                          </span>
                        )}
                      </p>
                      {lacking.length > 0 && (
                        <ul className="mt-2.5 space-y-1.5">
                          {lacking.map((item) => (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center gap-2 text-xs text-[#5a6a86]"
                            >
                              <AlertTriangle
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  item.status === 'cleared'
                                    ? 'text-emerald-600'
                                    : item.status === 'released'
                                    ? 'text-[#c2570c]'
                                    : 'text-slate-400'
                                }`}
                              />
                              <span
                                className={
                                  item.status === 'cleared'
                                    ? 'line-through text-slate-400'
                                    : 'font-semibold text-[#0f2748]'
                                }
                              >
                                {item.title}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>Due {item.dueDate}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-bold capitalize">{item.status}</span>
                              {!locked && (
                                <span className="ml-1 inline-flex items-center gap-2">
                                  {item.status === 'pending' && (
                                    <button
                                      type="button"
                                      onClick={() => updateLackingStatus(item.id, 'released')}
                                      className="font-bold text-[#14308f] hover:underline"
                                    >
                                      Release
                                    </button>
                                  )}
                                  {item.status !== 'cleared' && (
                                    <button
                                      type="button"
                                      onClick={() => updateLackingStatus(item.id, 'cleared')}
                                      className="font-bold text-emerald-700 hover:underline"
                                    >
                                      Mark cleared
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => deleteLackingItem(item.id)}
                                    className="text-slate-400 hover:text-rose-600"
                                  >
                                    Delete
                                  </button>
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => openFeedbackDrawer(learner.id, feedback?.comment ?? '')}
                      className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap"
                    >
                      Edit Feedback / Lacking
                    </button>
                  </div>
                ))}
              </div>
            </section>
            </div>
          )}

          {/* POST FINAL GRADES */}
          {tab === 'post' && (
            <section className="gp-card p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#0f2748]">
                    Publish {activeTerm} Final Grades
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm text-[#5a6a86]">
                    Synced live from your Class Record for{' '}
                    <strong className="text-[#0f2748]">
                      {getSectionName(activeAssignment.sectionId)} · {activeSubject?.code}
                    </strong>
                    . Post grades, send them to the Section Adviser for approval, and control whether learners can see them yet.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={locked || activeApproval?.status === 'approved'}
                    onClick={() => {
                      const res = postFinalGrades(activeAssignment.id, activeTerm);
                      if (!res.ok) notify(res.error ?? 'Could not post grades.', 'warning');
                    }}
                    className="gp-btn-navy inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-extrabold whitespace-nowrap disabled:opacity-45"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Sync &amp; Post Grades
                  </button>
                  <button
                    type="button"
                    disabled={locked || !rows.some((r) => manualDraft[draftKey(r.learner.id)] !== undefined)}
                    onClick={postManualGrades}
                    className="gp-btn-line rounded-full px-4 py-2.5 text-xs font-extrabold whitespace-nowrap disabled:opacity-45"
                  >
                    Post Manual Grades
                  </button>
                  <button
                    type="button"
                    disabled={locked || (activeApproval?.status === 'approved' && !hasNewScores)}
                    onClick={() => {
                      const items = state.assessments.filter(
                        (x) =>
                          x.assignmentId === activeAssignment.id &&
                          x.termId === activeTerm &&
                          (!/^(WW|PT) \d+$/.test(x.title) || state.scores.some((sc) => sc.assessmentId === x.id && sc.score !== null))
                      );
                      const done = new Set(state.scores.filter((sc) => sc.score !== null).map((sc) => `${sc.assessmentId}|${sc.learnerId}`));
                      const roster = state.learners.filter((l) => l.sectionId === activeAssignment.sectionId);
                      const noReason = roster.filter((l) => {
                        const k = `${activeAssignment.id}::${activeTerm}::${l.id}`;
                        return (state.plusPoints?.[k] ?? 0) !== 0 && !state.plusReasons?.[k]?.trim();
                      });
                      if (noReason.length) {
                        notify(`Add a reason for the plus points of: ${noReason.map((l) => l.lastName).join(', ')}`, 'warning');
                        return;
                      }
                      const missing = roster.filter((l) => items.some((x) => !done.has(`${x.id}|${l.id}`)));
                      if (
                        missing.length &&
                        !window.confirm(
                          `${missing.length} learner(s) have missing scores:\n${missing.map((l) => `${l.lastName}, ${l.firstName}`).join('\n')}\n\nSend to adviser anyway?`
                        )
                      )
                        return;
                      if (activeApproval?.status === 'approved') {
                        const post = postFinalGrades(activeAssignment.id, activeTerm);
                        if (!post.ok) return notify(post.error ?? 'Could not post the new grades.', 'warning');
                      }
                      const res = submitGradesForApproval(activeAssignment.id, activeTerm);
                      if (!res.ok) notify(res.error ?? 'Could not send for approval.', 'warning');
                    }}
                    className="gp-btn-gold inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-extrabold whitespace-nowrap disabled:opacity-45"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {activeApproval?.status === 'submitted'
                      ? 'Re-Send to Adviser'
                      : activeApproval?.status === 'approved'
                      ? 'Resubmit New Grades'
                      : 'Send to Adviser for Approval'}
                  </button>
                </div>
              </div>

              {/* Approval Status & Learner Portal Visibility Bar */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dce6f5] bg-[#f6f9fe] px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-bold text-[#334b6b]">Adviser Approval:</span>
                  {activeApproval?.status === 'approved' ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-extrabold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approved
                    </span>
                  ) : activeApproval?.status === 'submitted' ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-extrabold text-[#14308f]">
                      <Clock className="h-3.5 w-3.5" />
                      Pending Adviser Approval
                    </span>
                  ) : activeApproval?.status === 'returned' ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-extrabold text-rose-700">
                      <RotateCcw className="h-3.5 w-3.5" />
                      Returned for Revision
                    </span>
                  ) : (
                    <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-bold text-[#5a6a86]">
                      Draft — Not yet submitted
                    </span>
                  )}
                  {activeApproval?.adviserNotes && (
                    <span className="text-[#334b6b] italic">
                      &ldquo;{activeApproval.adviserNotes}&rdquo;
                    </span>
                  )}
                </div>

                {perms.canControlLearnerRelease ? (
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() =>
                      setGradesVisibleToLearners(
                        activeAssignment.id,
                        activeTerm,
                        !(activeApproval?.visibleToLearners ?? true)
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors disabled:opacity-45 ${
                      (activeApproval?.visibleToLearners ?? true)
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {(activeApproval?.visibleToLearners ?? true) ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Visible on Learner Portal
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Hidden from Learners
                      </>
                    )}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5a6a86]">
                    {(activeApproval?.visibleToLearners ?? true) ? 'Visible to Learners' : 'Hidden from Learners'}
                    {' '}· Controlled by Admin
                  </span>
                )}
              </div>

              {/* Adviser Remarks & Clarification Thread for Subject Teacher */}
              {activeApproval && (
                <div className="mt-3 space-y-2.5 rounded-2xl border border-[#dce6f5] bg-[#f8fbff] p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#4d6282]">
                      <MessageSquare className="h-3.5 w-3.5 text-[#14308f]" />
                      Adviser Remarks &amp; Clarification Comments ({activeApproval.comments?.length ?? 0})
                    </div>
                    {activeApproval.adviserNotes && (
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0f2748] ring-1 ring-[#d5deee]">
                        Latest Remark: &ldquo;{activeApproval.adviserNotes}&rdquo;
                      </span>
                    )}
                  </div>
                  {(activeApproval.comments ?? []).length > 0 ? (
                    <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                      {(activeApproval.comments ?? []).map((c) => (
                        <div
                          key={c.id}
                          className={`rounded-lg border px-3 py-2 text-xs ${
                            c.authorRole === 'adviser'
                              ? 'border-blue-200 bg-white'
                              : 'border-amber-200 bg-[#fffdf5]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-[#0f2748]">
                              {c.authorName}{' '}
                              <span className="font-semibold capitalize text-[#5a6a86]">
                                ({c.authorRole})
                              </span>
                            </span>
                            <span className="text-[10px] text-[#7888a0]">
                              {formatDateTime(c.createdAt)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[#334b6b]">{c.text}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#5a6a86]">
                      No clarification comments yet. Use the box below to send a note or respond to your adviser.
                    </p>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const text = approvalReplyDraft.trim();
                      if (!text) return;
                      addGradeApprovalComment(activeApproval.id, text);
                      setApprovalReplyDraft('');
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={approvalReplyDraft}
                      onChange={(e) => setApprovalReplyDraft(e.target.value)}
                      placeholder="Reply to adviser or clarify a grade..."
                      className="flex-1 rounded-xl border border-[#cfdceb] bg-white px-3 py-1.5 text-xs text-[#0f2748]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0f2748] px-3.5 py-1.5 text-xs font-extrabold text-[#fae28c] hover:bg-[#193b6b]"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </button>
                  </form>
                </div>
              )}

              <div className="mt-6 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-xs font-extrabold text-[#1b2f52]">
                      <th className="px-4 py-3">Learner</th>
                      <th className="px-4 py-3 text-right">Scored Items</th>
                      <th className="gp-cr-init px-4 py-3 text-right">Initial Grade</th>
                      <th className="gp-cr-final px-4 py-3 text-right">Computed Final</th>
                      <th className="px-4 py-3 text-right">Manual Input</th>
                      <th className="px-4 py-3 text-right">Currently Posted</th>
                      <th className="px-4 py-3 text-right">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2f8]">
                    {rows.map(({ learner, calc, posted }) => (
                      <tr key={learner.id} className="hover:bg-[#f7faff]">
                        <td className="px-4 py-3 font-bold text-[#0f2748]">
                          {formatLearnerFullName(learner)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[#5a6a86] tabular-nums">
                          {calc.scoredAssessments}/{calc.totalAssessments}
                        </td>
                        <td className="bg-[#fff8e6] px-4 py-3 text-right font-mono text-xs font-bold text-[#7a4a05] tabular-nums">
                          {calc.initialGrade !== null ? calc.initialGrade.toFixed(2) : '—'}
                        </td>
                        <td className="bg-[#eaf8ee] px-4 py-3 text-right font-mono text-sm font-extrabold text-[#14532d] tabular-nums">
                          {calc.finalGrade ?? '—'}
                          <Desc grade={calc.finalGrade} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <input
                            type="text"
                            inputMode="numeric"
                            disabled={locked}
                            aria-label={`Manual grade for ${formatLearnerFullName(learner)}`}
                            placeholder="—"
                            value={manualDraft[draftKey(learner.id)] ?? (posted?.manual ? String(posted.finalGrade) : '')}
                            onChange={(e) => {
                              const v = e.target.value.replace(/\D/g, '').slice(0, 3);
                              setManualDraft((d) => ({ ...d, [draftKey(learner.id)]: v }));
                            }}
                            className="w-16 rounded-lg border border-[#cfdceb] px-2 py-1.5 text-center font-mono text-sm font-bold text-[#0f2748] disabled:opacity-50"
                          />
                        </td>
                        <td className="px-4 py-3 text-right text-xs">
                          {posted ? (
                            <span className="font-mono font-bold text-emerald-700 tabular-nums">
                              {posted.finalGrade}{posted.manual ? ' (manual)' : ''}{' '}
                              <span className="font-sans font-normal text-[#5a6a86]">
                                ({formatDateTime(posted.postedAt)})
                              </span>
                            </span>
                          ) : (
                            <span className="text-[#5a6a86]">Not posted</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-extrabold">
                          <span
                            className={
                              calc.finalGrade !== null && calc.finalGrade < 75
                                ? 'text-rose-700'
                                : 'text-[#334b6b]'
                            }
                          >
                            {getGradeRemarks(calc.finalGrade)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Add Assignment Modal */}
      {activeAssignment && (
        <Modal
          open={showAddAsmt}
          title="Add Graded Assignment"
          subtitle={`${getSectionName(activeAssignment.sectionId)} · ${activeSubject?.code} · ${activeTerm}`}
          onClose={() => setShowAddAsmt(false)}
        >
          <form onSubmit={handleAddAssessment} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Component</label>
              <select
                value={asmtCat}
                onChange={(e) => setAsmtCat(e.target.value as ComponentCategory)}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              >
                {(['WW', 'PT', 'QA'] as ComponentCategory[]).map((c) => (
                  <option key={c} value={c}>
                    {COMPONENT_LABELS[c]} ({activeAssignment.weights[c]}%)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">
                Assignment Title
              </label>
              <input
                type="text"
                required
                value={asmtTitle}
                onChange={(e) => setAsmtTitle(e.target.value)}
                placeholder="e.g. Quiz 3: Critical Reading"
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334b6b]">
                  Highest Possible Score
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={500}
                  value={asmtMax}
                  onChange={(e) => setAsmtMax(e.target.value)}
                  className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm text-[#0f2748]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#334b6b]">Date</label>
                <input
                  type="date"
                  value={asmtDate}
                  onChange={(e) => setAsmtDate(e.target.value)}
                  className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
                />
              </div>
            </div>
            {asmtError && <p className="text-xs font-semibold text-rose-700">{asmtError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddAsmt(false)}
                className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="gp-btn-navy rounded-full px-5 py-2 text-xs font-bold"
              >
                Add to Class Record
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Component Weights Modal */}
      <Modal
        open={showWeightsModal}
        title="Component Weights"
        subtitle="Set percentage weights for Written Works, Performance Tasks, and Term Assessment (must equal 100%)."
        onClose={() => setShowWeightsModal(false)}
      >
        <form onSubmit={handleSaveWeights} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1d4f91]">WW (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={wWW}
                onChange={(e) => setWWW(Number(e.target.value))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1b6b3a]">PT (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={wPT}
                onChange={(e) => setWPT(Number(e.target.value))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#5b3a9a]">QA (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={wQA}
                onChange={(e) => setWQA(Number(e.target.value))}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>
          <p className="font-mono text-xs font-semibold text-[#5a6a86] tabular-nums">
            Total: {Number(wWW) + Number(wPT) + Number(wQA)}%
          </p>
          {wError && <p className="text-xs font-semibold text-rose-700">{wError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowWeightsModal(false)}
              className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="gp-btn-navy rounded-full px-5 py-2 text-xs font-bold"
            >
              Save Weights
            </button>
          </div>
        </form>
      </Modal>

      {/* Feedback & Lacking Modal */}
      {activeAssignment && (
        <Modal
          open={Boolean(activeLearnerRow)}
          title={activeLearnerRow ? formatLearnerFullName(activeLearnerRow.learner) : 'Feedback'}
          subtitle={`${activeSubject?.code} · ${activeTerm} Feedback & Lacking Release`}
          onClose={() => setSelectedLearnerForFeedback(null)}
          maxWidthClass="max-w-xl"
        >
          {activeLearnerRow && (
            <div className="space-y-5">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#334b6b]">
                  Teacher Feedback (visible to learner and parent)
                </label>
                <textarea
                  rows={3}
                  value={feedbackDraft}
                  onChange={(e) => setFeedbackDraft(e.target.value)}
                  placeholder="Write concise guidance on strengths, progress, or next steps..."
                  className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748] focus:border-[#14308f] focus:outline-none"
                />
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      saveFeedback(
                        activeAssignment.id,
                        activeTerm,
                        activeLearnerRow.learner.id,
                        feedbackDraft
                      );
                    }}
                    className="gp-btn-navy rounded-full px-4 py-1.5 text-xs font-bold"
                  >
                    Save Feedback
                  </button>
                </div>
              </div>

              <div className="border-t border-[#e5ecf5] pt-4">
                <div className="text-xs font-bold text-[#334b6b]">Add Lacking Requirement</div>
                <div className="mt-2 space-y-2.5">
                  <input
                    type="text"
                    value={newLackingTitle}
                    onChange={(e) => setNewLackingTitle(e.target.value)}
                    placeholder="e.g. Missing Activity 3: Argumentative Essay"
                    className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
                  />
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <input
                      type="date"
                      value={newLackingDue}
                      onChange={(e) => setNewLackingDue(e.target.value)}
                      className="rounded-xl border border-[#cfdceb] px-3 py-2 text-xs text-[#0f2748]"
                    />
                    <select
                      value={newLackingStatus}
                      onChange={(e) =>
                        setNewLackingStatus(e.target.value as LackingItem['status'])
                      }
                      className="rounded-xl border border-[#cfdceb] px-3 py-2 text-xs text-[#0f2748]"
                    >
                      <option value="released">Release now</option>
                      <option value="pending">Save as draft</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const res = addLackingItem({
                          assignmentId: activeAssignment.id,
                          termId: activeTerm,
                          learnerId: activeLearnerRow.learner.id,
                          title: newLackingTitle,
                          dueDate: newLackingDue,
                          status: newLackingStatus,
                        });
                        if (res.ok) setNewLackingTitle('');
                        else notify(res.error ?? 'Could not add item.', 'warning');
                      }}
                      className="gp-btn-gold rounded-full px-3 py-2 text-xs font-extrabold"
                    >
                      Add Notice
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </Modal>
      )}

      {activeAssignment && (
        <ClassRecordExcelModal
          open={showExcelModal}
          onClose={() => setShowExcelModal(false)}
          assignmentId={activeAssignment.id}
          sectionId={activeAssignment.sectionId}
          sectionName={getSectionName(activeAssignment.sectionId)}
          subjectCode={activeSubject?.code ?? 'SUBJ'}
          subjectTitle={activeSubject?.title ?? ''}
          termId={activeTerm}
          learners={sectionLearners}
          assessments={termAssessments}
          weights={activeAssignment.weights}
        />
      )}
    </AppShell>
  );
};
