import { itlTerm, scheduleTerm } from '../utils/scheduleTerm';
import { dropUnusedTags, tagFromSchedules } from '../utils/scheduleTags';
import { untag } from '../utils/untag';
import { SHS_TERM3, SHS_HOLIDAYS } from '../data/shsTerm3';
import { gradeOf, tracksFor } from '../utils/tracks';
import { ensureTracks, onePerSection } from '../utils/tracks';
import { dailyId, sectionSubmission } from '../utils/monthAttendance';
import { officialSubject } from '../utils/ecrWeights';
import { DEPED_TERMS_2026, hasUnsetTermDates, termOn, termName } from '../utils/terms';
import { merge3, sameData } from '../utils/merge';
import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  ActivityLog,
  AdminLoadEntry,
  AnecdotalRecord,
  Announcement,
  AnnouncementAudience,
  Assessment,
  Assignment,
  AttendanceStatus,
  AttendanceSubmission,
  BehaviorRecord,
  ChatMessage,
  ComponentCategory,
  DepEdCalendarEntry,
  DllReminder,
  DllSubmission,
  FacultyChatMessage,
  GeneratedFormRecord,
  GradeApprovalSubmission,
  GradeWeights,
  GradingMode,
  GuidanceReport,
  HolidayEntry,
  ItlPostRecord,
  JdvpRecord,
  LabInventoryItem,
  LackingItem,
  Learner,
  LearnerStatusRecord,
  LearnerStatusValue,
  MedicalRequest,
  MedicalRequestStatus,
  MedicalUrgency,
  MonthlyEnrollmentRecord,
  NotebookEntry,
  Role,
  ScheduleEntry,
  SchoolEvent,
  SchoolMeta,
  SchoolState,
  Section,
  SessionUser,
  Signatory,
  Subject,
  TeacherPermissions,
  TermId,
  TermInfo,
  TrackConfig,
  LeaveRequest,
  LisRequest,
  CmssEntry,
  Sf4Manual,
} from '../types/school';
import { createSeedState, STORAGE_KEY } from '../data/seedData';
import {
  calculateLearnerGrade,
  generatePortalPin,
  generatePortalUsername,
} from '../utils/grading';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  isSupabaseConfigured,
  resolveStaffAccess,
  signInWithEmailPasswordSupabase,
  signInWithGoogleSupabase,
  signOutSupabase,
  signUpWithEmailPasswordSupabase,
  supabase,
} from '../supabase';

interface ToastMessage {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export type MyInformation = Record<'lrn' | 'birthDate' | 'middleName' | 'guardianName' | 'guardianRelation' | 'guardianContact', string>;

interface SchoolContextValue {
  state: SchoolState;
  session: SessionUser | null;
  activeTerm: TermId;
  allSchedules: SchoolState['schedules']; // every term; state.schedules holds the selected term only
  allItlPosts: SchoolState['itlPosts'];
  setActiveTerm: (term: TermId) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (message: string, tone?: ToastMessage['tone']) => void;

  // Auth / Session
  signInAsRole: (role: Role, userId: string, portalAudience?: 'student' | 'parent') => void;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  signInStaffWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerStaffWithEmail: (
    email: string,
    password: string,
    fullName?: string
  ) => Promise<{ ok: boolean; needsConfirmation?: boolean; error?: string }>;
  signInTeacherWithCode: (code: string, password: string) => { ok: boolean; error?: string };
  signInLearnerWithPin: (
    usernameOrLrn: string,
    passwordOrPin: string,
    audience: 'student' | 'parent'
  ) => Promise<{ ok: boolean; error?: string }>;
  setPortalAudience: (audience: 'student' | 'parent') => void;
  signOut: () => void;
  cloudStatus: 'local' | 'syncing' | 'synced' | 'error';
  firebaseEmail: string | null;

  // Settings & Term Configuration
  updateSchoolMeta: (patch: Partial<SchoolMeta>) => void;
  setGradingMode: (mode: GradingMode) => void;
  toggleTermLock: (termId: TermId, locked: boolean) => void;
  updateTermConfig: (
    termId: TermId,
    patch: Partial<Pick<TermInfo, 'label' | 'shortLabel' | 'semester' | 'startDate' | 'endDate' | 'description'>>
  ) => void;

  // Class Setup (Sections, Subjects, Tagging, Advisers, Grade Leaders)
  addSection: (payload: Omit<Section, 'id'>) => { ok: boolean; error?: string };
  requestSubject: (title: string, gradeLevel: string, requestedBy: string) => void;
  resolveSubjectRequest: (id: string) => void;
  addSubject: (payload: Omit<Subject, 'id'>) => { ok: boolean; error?: string };
  updateSubject: (subject: Subject) => boolean;
  organizeSubjects: (ids: string[], patch: Partial<Subject>) => void;
  deleteSubject: (id: string) => void;
  deleteSubjects: (ids: string[]) => void;
  updateSection: (section: Section) => boolean;
  deleteSection: (id: string) => void;
  removeAssignment: (id: string) => void;
  removeAssignments: (ids: string[]) => void;
  purgeSubjects: (ids: string[]) => void;
  addAssignment: (payload: {
    sectionId: string;
    subjectId: string;
    teacherId: string;
    schedule: string;
    weights: GradeWeights;
  }) => { ok: boolean; error?: string };
  reassignTeacher: (assignmentId: string, newTeacherId: string) => void;
  addSectionAdviser: (sectionId: string, teacherId: string) => void;
  removeSectionAdviser: (sectionId: string, teacherId: string) => void;
  deleteTeacher: (teacherId: string) => boolean;
  teacherDeleteBlock: (teacherId: string) => string;
  deleteLearner: (learnerId: string) => boolean;
  setLearnerSpecialization: (learnerId: string, specialization: string) => void;
  setTeacherGradeLeader: (teacherId: string, gradeLevel: string) => void;
  setTeacherShsCoordinator: (teacherId: string, isCoordinator: boolean) => void;
  saveLeaveRequest: (request: LeaveRequest) => void;
  deleteLeaveRequest: (id: string) => void;
  saveLisRequest: (request: LisRequest) => void;
  saveCmss: (entry: CmssEntry) => void;
  saveCmssSubjects: (lists: { id: string; subjects: string[]; removed?: string[] }[]) => void;
  deleteLisRequest: (id: string) => void;
  updateMyProfile: (patch: { name: string; birthDate: string; department: string; position?: string }) => void;
  updateTeacherPermissions: (teacherId: string, patch: Partial<TeacherPermissions>) => void;
  getEffectivePermissions: (teacherId: string) => TeacherPermissions;
  addTrackSpecialization: (trackId: string, specialization: string) => { ok: boolean; error?: string };
  removeTrackSpecialization: (trackId: string, specialization: string) => void;
  updateTrackName: (trackId: string, name: string) => void;
  addTrack: (gradeLevel: string, name: string) => { ok: boolean; error?: string };
  removeTrack: (trackId: string) => void;
  deleteTeachers: (teacherIds: string[]) => void;
  deleteLearners: (learnerIds: string[]) => void;
  addTeachersBulk: (rows: { line: number; name: string; birthDate: string; department: string; email: string }[]) => number[];
  addTeacher: (payload: {
    name: string;
    employeeId: string;
    birthDate?: string;
    department: string;
    email: string;
    gradeLeaderLevel?: string;
    isShsCoordinator?: boolean;
  }) => { ok: boolean; error?: string };
  updateLearnerDetails: (patches: Record<string, LearnerDetails>) => void;
  updateLearnerProfiles: (patches: Record<string, Partial<LearnerProfile>>, sectionId: string) => void;
  updateLearnerProfile: (learnerId: string, profile: LearnerProfile) => { ok: boolean; error?: string };
  addLearnersBulk: (rows: { lrn: string; lastName: string; firstName: string; middleInitial: string; gender: 'Male' | 'Female'; birthDate?: string; specialization?: string }[], sectionId: string) => { added: number; skipped: number[] };
  getLearnerLogin: () => { username: string; pin: string } | null;
  addLearner: (payload: {
    specialization?: string;
    lrn: string;
    firstName: string;
    lastName: string;
    middleInitial: string;
    middleName?: string;
    birthDate?: string;
    gender: 'Male' | 'Female';
    sectionId: string;
    guardianName: string;
    guardianRelation: string;
    guardianContact: string;
  }) => { ok: boolean; error?: string };

  // Learner Credentials (Admin & Adviser only — NOT non-adviser Subject Teachers)
  regenerateLearnerPin: (learnerId: string) => string;
  regenerateLearnerCredentials: (learnerId: string) => { username: string; password: string };
  generateSectionPins: (sectionId: string) => number;
  generateSectionCredentials: (sectionId: string) => number;

  // Backup / Reset
  importBackupJson: (raw: string) => { ok: boolean; error?: string };
  resetDemoData: () => void;

  // Grading & Assessments
  updateAssignmentWeights: (assignmentId: string, weights: GradeWeights) => { ok: boolean; error?: string };
  addAssessment: (payload: {
    assignmentId: string;
    termId: TermId;
    category: ComponentCategory;
    title: string;
    maxScore: number;
    date: string;
  }) => { ok: boolean; error?: string };
  updateAssessment: (
    assessmentId: string,
    patch: Partial<Pick<Assessment, 'title' | 'maxScore' | 'category' | 'date'>>
  ) => { ok: boolean; error?: string };
  deleteAssessment: (assessmentId: string) => { ok: boolean; error?: string };
  deleteAssessmentsBulk: (assessmentIds: string[]) => { ok: boolean; error?: string };
  setScore: (assessmentId: string, learnerId: string, score: number | null) => { ok: boolean; error?: string };
  setScoreBatch: (
    updates: Array<{ assessmentId: string; learnerId: string; score: number | null }>
  ) => { ok: boolean; updated: number; error?: string };
  setPlusPoints: (assignmentId: string, termId: TermId, learnerId: string, points: number) => void;
  setPlusReason: (assignmentId: string, termId: TermId, learnerId: string, reason: string) => void;
  unsendMessage: (id: string) => void;
  updateLearnerAvatar: (learnerId: string, avatarDataUrl: string | null) => void;
  saveMyInformation: (patch: MyInformation) => Promise<boolean>;
  updateTeacherAvatar: (teacherId: string, avatarDataUrl: string | null) => void;
  updateLearnerLrns: (updates: Record<string, string>) => void;
  confirmLearnerStatus: (sectionId: string, month: string) => void;
  deleteFaceScans: (ids: string[]) => void;
  // Announcements
  createAnnouncement: (payload: {
    title: string;
    body: string;
    audience: AnnouncementAudience;
    sectionId?: string;
    pinned?: boolean;
    untilDate?: string;
  }) => void;
  togglePinAnnouncement: (id: string) => void;
  toggleAnnouncementComments: (id: string) => void;
  deleteAnnouncement: (id: string) => void;
  addAnnouncementComment: (id: string, text: string) => void;
  // Messages (Private + Group Chat per subject)
  sendChatMessage: (payload: {
    channelType: 'private' | 'group';
    assignmentId: string;
    teacherId?: string;
    learnerId?: string;
    text: string;
    image?: string;
  }) => void;
  // Learner Status (Active / Dropped out / Transferred out) synced to Class Record & Attendance
  setLearnerStatus: (
    learnerId: string,
    status: LearnerStatusValue,
    effectiveTerm: TermId,
    reason?: string,
    reasonDetail?: string,
    effectiveMonth?: string
  ) => void;
  addGradeApprovalComment: (submissionId: string, text: string) => void;
  getLearnerStatusForTerm: (learnerId: string, termId: TermId) => LearnerStatusRecord | undefined;
  isLearnerExcludedInTerm: (learnerId: string, termId: TermId) => boolean;
  // Adviser Class Setup & Admin Archive helpers
  deleteAssignment: (assignmentId: string) => void;
  archiveCurrentSchoolYear: (label: string) => void;
  saveFeedback: (assignmentId: string, termId: TermId, learnerId: string, comment: string) => { ok: boolean; error?: string };
  saveFeedbackBulk: (
    assignmentId: string,
    termId: TermId,
    items: Array<{ learnerId: string; comment: string }>,
    label?: string
  ) => { ok: boolean; count?: number; error?: string };
  addLackingItem: (payload: {
    assignmentId: string;
    termId: TermId;
    learnerId: string;
    title: string;
    dueDate: string;
    status: LackingItem['status'];
  }) => { ok: boolean; error?: string };
  updateLackingStatus: (lackingId: string, status: LackingItem['status']) => { ok: boolean; error?: string };
  deleteLackingItem: (lackingId: string) => { ok: boolean; error?: string };
  postFinalGrades: (
    assignmentId: string,
    termId: TermId,
    // learnerId -> typed grade; null = go back to the class record grade
    manual?: Record<string, number | null>
  ) => { ok: boolean; count?: number; error?: string };
  submitGradesForApproval: (assignmentId: string, termId: TermId) => { ok: boolean; error?: string };
  reviewGradeSubmission: (
    submissionId: string,
    decision: 'approved' | 'returned' | 'submitted',
    adviserNotes?: string
  ) => void;
  setGradesVisibleToLearners: (
    assignmentId: string,
    termId: TermId,
    visible: boolean
  ) => void;

  // Class Schedule & ITL (Grade Leader & Admin upload, visible to Teachers)
  addScheduleEntry: (payload: Omit<ScheduleEntry, 'id' | 'uploadedBy' | 'updatedAt'>) => void;
  updateScheduleEntry: (
    id: string,
    patch: Partial<Omit<ScheduleEntry, 'id' | 'uploadedBy' | 'updatedAt'>>
  ) => void;
  deleteScheduleEntry: (id: string) => void;
  deleteTeacherSchedule: (teacherIds: string | string[], gradeLevel?: string) => void;
  setItlMinutes: (key: string, value: string) => void;
  addSubjects: (items: Omit<Subject, 'id'>[]) => { added: number; skipped: string[] };
  syncSubjectWeights: () => number;
  importScheduleEntries: (entries: Array<Omit<ScheduleEntry, 'id' | 'uploadedBy' | 'updatedAt'>>) => number;
  addAdminLoad: (payload: Omit<AdminLoadEntry, 'id'>) => void;
  updateAdminLoad: (id: string, patch: Partial<Omit<AdminLoadEntry, 'id'>>) => void;
  deleteAdminLoad: (id: string) => void;

  // Class Record -> Learner Lacking Sync & Excel Batch Import
  syncLackingFromClassRecord: (
    assignmentId: string,
    termId: TermId
  ) => { ok: boolean; created?: number; cleared?: number; error?: string };
  importClassRecordBatch: (payload: {
    assignmentId: string;
    termId: TermId;
    columns: Array<{
      tempId: string;
      existingAssessmentId?: string;
      category: ComponentCategory;
      title: string;
      maxScore: number;
      date: string;
    }>;
    scores: Array<{ colTempId: string; learnerId: string; score: number }>;
    overwriteExisting: boolean;
  }) => { ok: boolean; createdAssessments?: number; importedScores?: number; error?: string };

  // Grade Leader / SHS Coordinator modules
  postTeacherItl: (teacherId: string, remarks?: string) => void;
  postMultipleTeacherItls: (teacherIds: string[], remarks?: string) => void;
  unpostTeacherItl: (teacherId: string) => void;
  upsertJdvpRecord: (
    payload: Omit<JdvpRecord, 'id' | 'updatedAt' | 'updatedBy'> & { id?: string }
  ) => void;
  deleteJdvpRecord: (id: string) => void;
  saveMonthlyEnrollment: (
    payload: Omit<MonthlyEnrollmentRecord, 'id' | 'updatedAt' | 'updatedBy'>
  ) => void;
  syncMonthlyEnrollmentFromAttendance: (monthKey: string, sectionIds?: string[]) => number;

  // Attendance & Face Biometrics
  setAttendanceStatus: (
    assignmentId: string,
    termId: TermId,
    date: string,
    learnerId: string,
    status: AttendanceStatus,
    note?: string
  ) => void;
  clearAttendanceDay: (assignmentId: string, date: string) => void;
  bulkMarkPresent: (
    assignmentId: string,
    termId: TermId,
    dates: string[],
    learnerIds: string[]
  ) => number;
  toggleFaceRegistered: (learnerId: string) => void;
  recordFaceScan: (learnerId: string, sectionName: string, photoDataUrl?: string) => void;

  // Monitoring
  addAnecdotalRecord: (payload: Omit<AnecdotalRecord, 'id' | 'recordedBy'>) => void;
  toggleAnecdotalStatus: (id: string) => void;
  deleteAnecdotalRecord: (id: string) => void;
  addBehaviorRecord: (payload: Omit<BehaviorRecord, 'id' | 'recordedBy'>) => void;
  deleteBehaviorRecord: (id: string) => void;
  addGuidanceReport: (payload: Omit<GuidanceReport, 'id'>) => void;
  updateGuidanceStatus: (id: string, status: GuidanceReport['status'], counselorNotes?: string) => void;
  deleteGuidanceReport: (id: string) => void;

  // Tools
  addSchoolEvent: (payload: Omit<SchoolEvent, 'id'>) => void;
  deleteSchoolEvent: (id: string) => void;
  addHoliday: (payload: Omit<HolidayEntry, 'id'>) => void;
  updateHoliday: (id: string, patch: Partial<Omit<HolidayEntry, 'id'>>) => void;
  deleteHoliday: (id: string) => void;
  restoreDefaultPhHolidays: () => void;
  addDepEdCalendarEntry: (payload: Omit<DepEdCalendarEntry, 'id'>) => void;
  deleteDepEdCalendarEntry: (id: string) => void;
  submitAttendanceToLis: (payload: Omit<AttendanceSubmission, 'id' | 'submittedBy' | 'submittedByName' | 'submittedAt' | 'status'>) => void;
  verifyAttendanceSubmission: (id: string, remarks?: string) => void;
  deleteAttendanceSubmissions: (ids: string[]) => void;
  submitDll: (payload: {
    teacherId: string;
    termId: TermId;
    weekNumber: number;
    subjectCode?: string;
    topic: string;
    fileLink?: string;
  }) => void;
  reviewDllSubmission: (id: string, remarks?: string) => void;
  setSf4Move: (learnerId: string, key: 'transferIn' | 'nlpa', month: string) => void;
  setSf4Manual: (key: string, value: Sf4Manual | null) => void;
  setSf4Staff: (teacherId: string, key: 'position' | 'major' | 'ancillary' | 'residence', value: string) => void;
  setSf4Settings: (patch: { district?: string; deaths?: Record<string, number> }) => void;
  setDllStatus: (teacherId: string, termId: TermId, weekNumber: number, status: DllSubmission['status'] | 'none') => void;
  notifyMissingDllTeachers: (termId: TermId, weekNumber: number, teacherIds: string[]) => void;
  sendFacultyChatMessage: (payload: {
    channelType: 'group' | 'dm';
    peerKey: string;
    text: string;
    image?: string;
  }) => void;
  submitMedicalRequest: (payload: {
    learnerId: string;
    complaint: string;
    medicineRequested: string;
    urgency: MedicalUrgency;
    notes?: string;
  }) => void;
  updateMedicalRequestStatus: (
    id: string,
    status: MedicalRequestStatus,
    actionTaken?: string
  ) => void;
  runAutoAttendanceSubmit: (monthKey?: string) => number;
  saveNotebookEntry: (payload: {
    id?: string;
    title: string;
    body: string;
    category: string;
    pinned?: boolean;
  }) => void;
  togglePinNotebook: (id: string) => void;
  deleteNotebookEntry: (id: string) => void;

  // Management
  addLabInventoryItem: (payload: Omit<LabInventoryItem, 'id'>) => void;
  updateLabInventoryItem: (id: string, patch: Partial<LabInventoryItem>) => void;
  deleteLabInventoryItem: (id: string) => void;
  updateSignatory: (id: string, patch: Partial<Signatory>) => void;
  addSignatory: (payload: Omit<Signatory, 'id'>) => void;
  recordGeneratedForm: (payload: Omit<GeneratedFormRecord, 'id' | 'generatedAt' | 'generatedBy'>) => void;

  // Parent / Learner actions
  acknowledgeReportCard: (learnerId: string, termId: TermId, guardianName: string) => void;

  // Helpers
  isTermLocked: (termId: TermId) => boolean;
  getTeacherName: (teacherId: string) => string;
  getSectionName: (sectionId: string) => string;
  getSubjectById: (subjectId: string) => SchoolState['subjects'][number] | undefined;
  logEvent: (entry: Omit<ActivityLog, 'id' | 'timestamp'>) => void;
}

type LearnerDetails = Partial<Pick<Learner, 'middleName' | 'birthDate' | 'sf9Comments'>>;
export type LearnerProfile = Pick<Learner, 'lrn' | 'lastName' | 'firstName' | 'gender' | 'guardianName' | 'guardianRelation' | 'guardianContact'> & {
  middleName: string;
  birthDate: string;
  specialization: string;
};

/** Splits what was typed into the full middle name (if more than an initial) and the initial. */
const middleParts = (value: string) => {
  const name = value.trim().replace(/\.$/, '');
  return { middleName: name.length > 1 ? name : '', middleInitial: name.slice(0, 1).toUpperCase() };
};

const SchoolContext = createContext<SchoolContextValue | null>(null);

function loadInitialState(): SchoolState {
  const seed = createSeedState();
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<SchoolState>;
      if (parsed && Array.isArray(parsed.teachers) && Array.isArray(parsed.learners)) {
        return {
          ...seed,
          ...parsed,
          meta: {
            ...seed.meta,
            ...(parsed.meta ?? {}),
          },
          adminLoads: Array.isArray(parsed.adminLoads) ? parsed.adminLoads : seed.adminLoads,
          faceRegisteredIds: Array.isArray(parsed.faceRegisteredIds)
            ? parsed.faceRegisteredIds
            : seed.faceRegisteredIds,
          faceScans: Array.isArray(parsed.faceScans) ? parsed.faceScans : seed.faceScans,
          itlPosts: Array.isArray(parsed.itlPosts) ? parsed.itlPosts : seed.itlPosts,
          jdvpRecords: Array.isArray(parsed.jdvpRecords) ? parsed.jdvpRecords : seed.jdvpRecords,
          monthlyEnrollments: Array.isArray(parsed.monthlyEnrollments)
            ? parsed.monthlyEnrollments
            : seed.monthlyEnrollments,
          gradeApprovals: Array.isArray(parsed.gradeApprovals)
            ? parsed.gradeApprovals
            : seed.gradeApprovals,
          trackConfigs:
            Array.isArray(parsed.trackConfigs)
              ? ensureTracks(parsed.trackConfigs)
              : seed.trackConfigs,
          leaveRequests: Array.isArray(parsed.leaveRequests) ? parsed.leaveRequests : [],
          lisRequests: Array.isArray(parsed.lisRequests) ? parsed.lisRequests : [],
          cmssEntries: Array.isArray(parsed.cmssEntries) ? parsed.cmssEntries : [],
          cmssSubjects: Array.isArray(parsed.cmssSubjects) ? parsed.cmssSubjects : [],
          plusPoints:
            parsed.plusPoints && typeof parsed.plusPoints === 'object' ? parsed.plusPoints : {},
          plusReasons:
            parsed.plusReasons && typeof parsed.plusReasons === 'object' ? parsed.plusReasons : {},
          announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
          chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
          learnerStatuses:
            parsed.learnerStatuses && typeof parsed.learnerStatuses === 'object'
              ? parsed.learnerStatuses
              : {},
          statusConfirmations: parsed.statusConfirmations ?? {},
          schoolArchives: Array.isArray(parsed.schoolArchives) ? parsed.schoolArchives : [],
          depEdCalendar:
            Array.isArray(parsed.depEdCalendar) && parsed.depEdCalendar.length > 0
              ? parsed.depEdCalendar
              : seed.depEdCalendar ?? [],
          attendanceSubmissions: Array.isArray(parsed.attendanceSubmissions)
            ? parsed.attendanceSubmissions
            : [],
          dllSubmissions: Array.isArray(parsed.dllSubmissions) ? parsed.dllSubmissions : [],
          dllReminders: Array.isArray(parsed.dllReminders) ? parsed.dllReminders : [],
          facultyChatMessages: Array.isArray(parsed.facultyChatMessages)
            ? parsed.facultyChatMessages
            : [],
          medicalRequests: Array.isArray(parsed.medicalRequests) ? parsed.medicalRequests : [],
          sections: Array.isArray(parsed.sections)
            ? parsed.sections.map((s) => ({
                ...s,
                specialization: s.specialization || s.track,
              }))
            : seed.sections,
          learners: parsed.learners.map((l) => ({
            ...l,
            portalUsername:
              l.portalUsername ||
              generatePortalUsername(l.firstName, l.lastName),
          })),
        } as SchoolState;
      }
    }
  } catch {
    // Fallback to clean production state
  }
  return seed;
}

export const SchoolProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<SchoolState>(loadInitialState);
  const [session, setSession] = useState<SessionUser | null>(null);
  const [activeTerm, setActiveTerm] = useState<TermId>('T2');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [cloudStatus, setCloudStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');

  // Adds the Term 3 SHS dates once, for whoever is signed in.
  useEffect(() => {
    if (!session || state.depEdCalendar?.some((x) => x.id.startsWith('do9-t3-'))) return;
    setState((prev) => ({
      ...prev,
      depEdCalendar: [...(prev.depEdCalendar ?? []).filter((x) => x.id !== 'deped-7'), ...SHS_TERM3],
      holidays: [...prev.holidays, ...SHS_HOLIDAYS.filter(([date]) => !prev.holidays.some((h) => h.date === date))
        .map(([date, name, type]) => ({ id: `do9-hol-${date}`, name, date, type, noClass: true }))],
    }));
  }, [session, state.depEdCalendar]);
  const [authUser, setAuthUser] = useState<SupabaseUser | null>(null);
  const [firebaseEmail, setFirebaseEmail] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const lastPushedRef = React.useRef<string>('');
  // User id whose cloud workspace has loaded. No uploads until then, so stale browser data cannot overwrite it.
  const hydratedUserRef = React.useRef<string | null>(null);
  // Kept in memory only, so a learner's photo can be saved through the portal function.
  const learnerLoginRef = React.useRef<{ username: string; pin: string } | null>(null);
  const learnerWritesRef = React.useRef(0);
  // Saves run one at a time.
  const saveQueueRef = React.useRef<Promise<void>>(Promise.resolve());

  // Startup Supabase Auth listener + OAuth redirect session restoration
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthReady(true);
      setCloudStatus('local');
      return;
    }

    let active = true;

    const applyUser = async (user: SupabaseUser | null) => {
      if (!active) return;
      setAuthUser(user);
      setFirebaseEmail(user?.email ?? null);
      setAuthReady(true);

      if (user) {
        try {
          const staff = await resolveStaffAccess(user);
          if (!active) return;
          if (staff) {
            setSession((prev) => {
              if (prev && (prev.role === 'admin' || prev.role === 'teacher' || prev.role === 'adviser')) {
                return prev;
              }
              return {
                role: staff.role,
                userId: staff.role === 'admin' ? 'admin' : (staff.teacherId ?? 'admin'),
              };
            });
            setActiveTerm('T2');
          }
        } catch (err) {
          console.error('Supabase staff resolution error:', err);
        }
      }
    };

    void supabase.auth.getSession().then(({ data }) => {
      void applyUser(data.session?.user ?? null);
    });

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void applyUser(nextSession?.user ?? null);
    });

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, []);

  // Subscribe to live Supabase workspace once a staff user is authenticated
  useEffect(() => {
    const sb = supabase;
    if (!authReady || !authUser || !sb) {
      hydratedUserRef.current = null;
      setCloudStatus('local');
      return;
    }

    let active = true;
    setCloudStatus('syncing');

    const applyRemotePayload = (payload: unknown) => {
      if (!active || !payload || typeof payload !== 'object') return;
      const remote = { ...createSeedState(), ...(payload as Partial<SchoolState>) } as SchoolState;
      remote.trackConfigs = ensureTracks(remote.trackConfigs);
      const firstLoad = hydratedUserRef.current !== authUser.id;
      const base = lastPushedRef.current ? JSON.parse(lastPushedRef.current) : undefined;
      lastPushedRef.current = JSON.stringify(remote);
      setState((current) => (firstLoad ? remote : (merge3(base, current, remote) as SchoolState)));
    };

    let seen = '';
    const pull = async () => {
      if (!active) return;
      const { data, error } = await sb
        .from('school_data_slices')
        .select('payload, updated_at')
        .eq('slice_key', 'workspace')
        .maybeSingle();
      if (!active) return;
      if (error) {
        console.error('Supabase workspace load error:', error.message);
        setCloudStatus('error');
        return;
      }
      if (data?.payload) {
        seen = data.updated_at;
        applyRemotePayload(data.payload);
      }
      if (hydratedUserRef.current !== authUser.id) {
        if (!data?.payload) lastPushedRef.current = JSON.stringify(createSeedState());
        hydratedUserRef.current = authUser.id;
      }
      setCloudStatus('synced');
    };
    // Queued behind saves so an older copy never overwrites a newer one.
    const queuePull = () => {
      saveQueueRef.current = saveQueueRef.current.then(pull).catch(() => setCloudStatus('error'));
    };
    queuePull();

    // Live events can be missed or too large to carry the data, so also check the save time.
    const check = async () => {
      if (document.hidden || hydratedUserRef.current !== authUser.id) return;
      const { data } = await sb.from('school_data_slices').select('updated_at').eq('slice_key', 'workspace').maybeSingle();
      if (active && data && data.updated_at !== seen) queuePull();
    };
    const timer = window.setInterval(() => void check(), 3000);
    const onShow = () => void check();
    document.addEventListener('visibilitychange', onShow);

    const channel = sb
      .channel('school-workspace-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'school_data_slices', filter: 'slice_key=eq.workspace' },
        () => void check()
      )
      .subscribe();

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
      void sb.removeChannel(channel);
    };
  }, [authReady, authUser]);

  // Plotted schedules become teacher tags, only after the cloud copy has loaded
  useEffect(() => {
    if (cloudStatus !== 'synced') return;
    setState(tagFromSchedules);
  }, [cloudStatus, state.schedules]);

  // Replace the old placeholder School IDs already saved in the cloud copy.
  useEffect(() => {
    if (cloudStatus !== 'synced' || !['304114', '304120'].includes(state.meta.schoolId)) return;
    setState((prev) => ({ ...prev, meta: { ...prev.meta, schoolId: '304118' } }));
  }, [cloudStatus, state.meta.schoolId]);

  // Persist to localStorage & debounced Supabase upsert (never writes on keystrokes)
  useEffect(() => {
    const serialized = JSON.stringify(state);
    try {
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Ignore quota errors cleanly
    }

    if (!authUser || !supabase) return;
    if (hydratedUserRef.current !== authUser.id) return;
    if (lastPushedRef.current && sameData(state, JSON.parse(lastPushedRef.current))) return;

    const sb = supabase;
    const userId = authUser.id;
    const local = JSON.parse(serialized) as SchoolState;

    const save = async () => {
      setCloudStatus('syncing');
      for (let attempt = 0; attempt < 5; attempt++) {
        const { data: row, error: readError } = await sb
          .from('school_data_slices')
          .select('payload, updated_at')
          .eq('slice_key', 'workspace')
          .maybeSingle();
        if (readError) break;

        const base = lastPushedRef.current ? JSON.parse(lastPushedRef.current) : undefined;
        const saved = row?.payload as SchoolState | undefined;
        if (saved) saved.trackConfigs = ensureTracks(saved.trackConfigs);
        const merged = (saved ? merge3(base, local, saved) : local) as SchoolState;
        const next = {
          slice_key: 'workspace',
          payload: merged,
          updated_by: userId,
          updated_at: new Date().toISOString(),
        };
        // Only write if nobody else saved since we read.
        const { data: written, error } = row
          ? await sb
              .from('school_data_slices')
              .update(next)
              .eq('slice_key', 'workspace')
              .eq('updated_at', row.updated_at)
              .select('slice_key')
          : await sb.from('school_data_slices').insert(next).select('slice_key');

        if (!error && written?.length) {
          lastPushedRef.current = JSON.stringify(merged);
          if (!sameData(merged, local)) {
            setState((current) => merge3(local, current, merged) as SchoolState);
          }
          setCloudStatus('synced');
          return;
        }
      }
      console.error('Supabase workspace sync failed.');
      setCloudStatus('error');
    };

    const timer = window.setTimeout(() => {
      saveQueueRef.current = saveQueueRef.current.then(save).catch(() => setCloudStatus('error'));
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [state, authUser]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message: string, tone: ToastMessage['tone'] = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const getTeacherName = useCallback(
    (teacherId: string) => state.teachers.find((t) => t.id === teacherId)?.name ?? 'Unassigned',
    [state.teachers]
  );

  const getSectionName = useCallback(
    (sectionId: string) => state.sections.find((s) => s.id === sectionId)?.name ?? 'Unknown Section',
    [state.sections]
  );

  const getSubjectById = useCallback(
    (subjectId: string) => state.subjects.find((s) => s.id === subjectId),
    [state.subjects]
  );

  const isTermLocked = useCallback(
    (termId: TermId) => Boolean(state.terms.find((t) => t.id === termId)?.locked),
    [state.terms]
  );

  // Approved grades stay locked until the adviser undoes the approval.
  const approvalsRef = useRef(state.gradeApprovals);
  approvalsRef.current = state.gradeApprovals;
  const postedRef = useRef(state.postedGrades);
  postedRef.current = state.postedGrades;
  const isApproved = useCallback(
    // With a learnerId: after approval, only learners who already have a posted grade stay locked.
    (assignmentId: string, termId: TermId, learnerId?: string) =>
      approvalsRef.current.some(
        (g) => g.assignmentId === assignmentId && g.termId === termId && g.status === 'approved'
      ) && (!learnerId || postedRef.current.some(
        (g) => g.assignmentId === assignmentId && g.termId === termId && g.learnerId === learnerId
      )),
    []
  );
  const APPROVED_MSG = 'Already approved by the adviser. Ask the adviser to Undo approval before editing.';

  const getActorInfo = useCallback((): { actorId: string; actorName: string; actorRole: Role } => {
    if (!session) return { actorId: 'system', actorName: 'System', actorRole: 'admin' };
    if (session.role === 'admin') return { actorId: 'admin', actorName: 'School Admin', actorRole: 'admin' };
    if (session.role === 'learner') {
      const l = state.learners.find((x) => x.id === session.userId);
      return {
        actorId: session.userId,
        actorName: l ? `${l.firstName} ${l.lastName}` : 'Learner',
        actorRole: 'learner',
      };
    }
    const t = state.teachers.find((x) => x.id === session.userId);
    return {
      actorId: session.userId,
      actorName: t?.name ?? 'Teacher',
      actorRole: session.role,
    };
  }, [session, state.learners, state.teachers]);

  const appendLog = (prev: SchoolState, entry: Omit<ActivityLog, 'id' | 'timestamp'>): ActivityLog[] => {
    const newLog: ActivityLog = {
      ...entry,
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    return [newLog, ...prev.activityLogs].slice(0, 400);
  };

  const logEvent = useCallback((entry: Omit<ActivityLog, 'id' | 'timestamp'>) => {
    setState((prev) => ({
      ...prev,
      activityLogs: appendLog(prev, entry),
    }));
  }, []);

  const signInAsRole = useCallback(
    (role: Role, userId: string, portalAudience: 'student' | 'parent' = 'student') => {
      setSession({ role, userId, portalAudience });
      setActiveTerm(role === 'learner' ? 'T1' : 'T2');
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        error:
          'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Cloudflare Pages environment variables.',
      };
    }

    // If a Supabase session already exists, resolve access immediately
    const { data: existing } = await supabase.auth.getSession();
    if (existing.session?.user) {
      const staff = await resolveStaffAccess(existing.session.user);
      if (staff) {
        setSession({
          role: staff.role,
          userId: staff.role === 'admin' ? 'admin' : (staff.teacherId ?? 'admin'),
        });
        setActiveTerm('T2');
        notify(
          staff.role === 'admin'
            ? 'Signed in as School Administrator.'
            : `Welcome back, ${existing.session.user.email || 'Teacher'}.`
        );
        return { ok: true };
      }
      await signOutSupabase();
      return {
        ok: false,
        error:
          'This Google account is not yet authorized. Ask the School Administrator to add your email under Faculty Directory.',
      };
    }

    const { error } = await signInWithGoogleSupabase();
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  }, [notify]);

  const signInStaffWithEmail = useCallback(
    async (emailInput: string, passwordInput: string) => {
      const cleanedEmail = emailInput.trim().toLowerCase();
      if (!cleanedEmail || !passwordInput) {
        return { ok: false, error: 'Enter both your email address and password.' };
      }
      if (!isSupabaseConfigured || !supabase) {
        return {
          ok: false,
          error:
            'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment variables.',
        };
      }

      const { data, error } = await signInWithEmailPasswordSupabase(cleanedEmail, passwordInput);
      if (error) {
        return { ok: false, error: error.message };
      }
      const user = data?.user;
      if (!user) {
        return { ok: false, error: 'Unable to sign in. Please check your credentials.' };
      }

      const staff = await resolveStaffAccess(user);
      if (!staff) {
        await signOutSupabase();
        return {
          ok: false,
          error:
            'This email is not yet authorized as School Admin or Faculty. Ask the School Administrator to add your email under Faculty Directory.',
        };
      }

      setSession({
        role: staff.role,
        userId: staff.role === 'admin' ? 'admin' : (staff.teacherId ?? 'admin'),
      });
      setActiveTerm('T2');
      notify(
        staff.role === 'admin'
          ? 'Signed in as School Administrator.'
          : `Welcome back, ${user.email || 'Teacher'}.`
      );
      return { ok: true };
    },
    [notify]
  );

  const registerStaffWithEmail = useCallback(
    async (emailInput: string, passwordInput: string, fullName?: string) => {
      const cleanedEmail = emailInput.trim().toLowerCase();
      if (!cleanedEmail || !cleanedEmail.includes('@')) {
        return { ok: false, error: 'Enter a valid email address.' };
      }
      if (!passwordInput || passwordInput.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }
      if (!isSupabaseConfigured || !supabase) {
        return {
          ok: false,
          error:
            'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment variables.',
        };
      }

      const { data, error } = await signUpWithEmailPasswordSupabase(
        cleanedEmail,
        passwordInput,
        fullName
      );
      if (error) {
        return { ok: false, error: error.message };
      }

      const user = data?.user;
      const hasSession = Boolean(data?.session && user);
      if (!hasSession) {
        notify('Account created! Check your email to confirm, then sign in.', 'info');
        return { ok: true, needsConfirmation: true };
      }

      const staff = user ? await resolveStaffAccess(user) : null;
      if (!staff) {
        await signOutSupabase();
        return {
          ok: false,
          error:
            'Account registered, but this email is not yet authorized in Faculty Directory. Ask the School Administrator to add it.',
        };
      }

      setSession({
        role: staff.role,
        userId: staff.role === 'admin' ? 'admin' : (staff.teacherId ?? 'admin'),
      });
      setActiveTerm('T2');
      notify(
        staff.role === 'admin'
          ? 'Admin account registered and signed in!'
          : 'Faculty account registered and signed in!'
      );
      return { ok: true };
    },
    [notify]
  );

  const signInTeacherWithCode = useCallback(
    (code: string, password: string) => {
      const cleanedCode = code.trim().toLowerCase();
      const cleanedPwd = password.trim();
      if (!cleanedCode || !cleanedPwd) {
        return { ok: false, error: 'Enter both your faculty code (or email) and password.' };
      }

      if (cleanedCode === 'admin' || cleanedCode === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        return {
          ok: false,
          error:
            'For security, School Administrator accounts sign in using the "Sign in with Google" button above.',
        };
      }

      const teacher = state.teachers.find(
        (t) =>
          t.employeeId.toLowerCase() === cleanedCode ||
          t.email.toLowerCase() === cleanedCode
      );
      if (!teacher) {
        return {
          ok: false,
          error:
            'No registered faculty account matched that code or email. Use "Sign in with Google" or contact your School Admin.',
        };
      }

      return {
        ok: false,
        error:
          'Faculty accounts now authenticate via "Sign in with Google" using the email registered by your School Admin.',
      };
    },
    [state.teachers]
  );

  const signInLearnerWithPin = useCallback(
    async (usernameOrLrn: string, passwordOrPin: string, audience: 'student' | 'parent') => {
      if (!supabase) return { ok: false, error: 'Supabase is not configured yet.' };
      // A signed-in staff account on this device must not sync the learner's limited copy.
      await signOutSupabase();
      setAuthUser(null);
      const { data, error } = await supabase.functions.invoke('learner-portal', {
        body: { username: usernameOrLrn, pin: passwordOrPin },
      });
      if (error || !data?.learnerId) {
        return { ok: false, error: data?.error ?? 'Sign-in is unavailable. Try again later.' };
      }
      // Start from empty lists so nothing cached on this device is shown.
      const empty = Object.fromEntries(
        Object.entries(createSeedState()).map(([k, v]) => [k, Array.isArray(v) ? [] : v])
      ) as unknown as SchoolState;
      lastPushedRef.current = '';
      learnerLoginRef.current = { username: usernameOrLrn, pin: passwordOrPin };
      setState({ ...empty, ...(data.data as Partial<SchoolState>) });
      setSession({ role: 'learner', userId: data.learnerId, portalAudience: audience });
      setActiveTerm('T1');
      return { ok: true };
    },
    []
  );

  // Learners have no database session, so their portal refreshes itself.
  useEffect(() => {
    if (session?.role !== 'learner') return;
    let busy = false;
    const refresh = async () => {
      const login = learnerLoginRef.current;
      if (!supabase || !login || busy || document.hidden || learnerWritesRef.current > 0) return;
      busy = true;
      const { data } = await supabase.functions.invoke('learner-portal', { body: login });
      busy = false;
      if (data?.data && learnerLoginRef.current === login && learnerWritesRef.current === 0) {
        setState((prev) => ({ ...prev, ...(data.data as Partial<SchoolState>) }));
      }
    };
    const timer = window.setInterval(() => void refresh(), 5000);
    const onShow = () => void refresh();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [session?.role, session?.userId]);

  const setPortalAudience = useCallback((audience: 'student' | 'parent') => {
    setSession((prev) => (prev ? { ...prev, portalAudience: audience } : prev));
  }, []);

  const signOut = useCallback(() => {
    if (session?.role === 'learner') setState(createSeedState());
    learnerLoginRef.current = null;
    lastPushedRef.current = '';
    setSession(null);
    setAuthUser(null);
    setFirebaseEmail(null);
    void signOutSupabase();
  }, [session]);

  // Settings & Term Config
  const updateSchoolMeta = useCallback(
    (patch: Partial<SchoolMeta>) => {
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        meta: { ...prev.meta, ...patch },
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Updated School Settings',
          category: 'settings',
          details: 'Updated school profile information.',
        }),
      }));
      notify('School settings saved.');
    },
    [getActorInfo, notify]
  );

  const setGradingMode = useCallback(
    (mode: GradingMode) => {
      setState((prev) => ({
        ...prev,
        gradingMode: mode,
        activityLogs: appendLog(prev, {
          ...getActorInfo(),
          action: 'Updated Grading Scale',
          category: 'settings',
          details: `Switched grading calculation mode to ${
            mode === 'deped_transmuted' ? 'DepEd Transmuted (60–100)' : 'Weighted Raw Percentage'
          }.`,
        }),
      }));
      notify('Grading calculation mode updated.');
    },
    [getActorInfo, notify]
  );

  const toggleTermLock = useCallback(
    (termId: TermId, locked: boolean) => {
      const actor = getActorInfo();
      const termLabel = state.terms.find((t) => t.id === termId)?.label ?? termId;
      setState((prev) => ({
        ...prev,
        terms: prev.terms.map((t) =>
          t.id === termId
            ? {
                ...t,
                locked,
                lockedAt: locked ? new Date().toISOString() : undefined,
                lockedBy: locked ? actor.actorName : undefined,
              }
            : t
        ),
        activityLogs: appendLog(prev, {
          ...actor,
          action: locked ? `Closed ${termLabel}` : `Reopened ${termLabel}`,
          category: 'term_lock',
          termId,
          details: locked
            ? `Closed ${termLabel} (${termId}). Teachers can no longer edit scores or post final grades for ${termLabel}.`
            : `Reopened ${termLabel} (${termId}) for teacher score updates and posting.`,
        }),
      }));
      notify(
        locked ? `${termLabel} closed — teacher edits disabled.` : `${termLabel} reopened for editing.`,
        locked ? 'warning' : 'success'
      );
    },
    [getActorInfo, notify, state.terms]
  );

  const updateTermConfig = useCallback(
    (
      termId: TermId,
      patch: Partial<
        Pick<TermInfo, 'label' | 'shortLabel' | 'semester' | 'startDate' | 'endDate' | 'description'>
      >
    ) => {
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        terms: prev.terms.map((t) => (t.id === termId ? { ...t, ...patch } : t)),
        activityLogs: appendLog(prev, {
          ...actor,
          action: `Configured ${termId}`,
          category: 'settings',
          termId,
          details: `Updated ${patch.label ?? termId} schedule and details.`,
        }),
      }));
      notify(`${patch.label ?? termId} configuration saved.`);
    },
    [getActorInfo, notify]
  );

  // Class Setup
  const addSection = useCallback(
    (payload: Omit<Section, 'id'>) => {
      if (!payload.name.trim()) return { ok: false, error: 'Enter a section name.' };
      const newSection: Section = {
        ...payload,
        id: `sec-${Date.now()}`,
        name: payload.name.trim(),
      };
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        sections: [...prev.sections, newSection],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Created Section',
          category: 'assignment',
          sectionId: newSection.id,
          details: `Created section ${newSection.name} (${newSection.gradeLevel} · ${newSection.room}).`,
        }),
      }));
      notify(`Added section ${newSection.name}.`);
      return { ok: true };
    },
    [getActorInfo, notify]
  );

  const requestSubject = useCallback((title: string, gradeLevel: string, requestedBy: string) => {
    setState((prev) => ({
      ...prev,
      subjectRequests: [...(prev.subjectRequests ?? []), { id: `sreq-${Date.now()}`, title, gradeLevel, requestedBy, at: new Date().toISOString() }],
    }));
    notify(`Request for "${title}" sent to the LIS Coordinator.`, 'success');
  }, [notify]);

  const resolveSubjectRequest = useCallback((id: string) => {
    setState((prev) => ({ ...prev, subjectRequests: (prev.subjectRequests ?? []).filter((r) => r.id !== id) }));
  }, []);

  const addSubject = useCallback(
    (payload: Omit<Subject, 'id'>) => {
      const official = officialSubject(payload.title);
      if (official) payload = { ...payload, defaultWeights: official.weights };
      if (!payload.code.trim() || !payload.title.trim()) {
        return { ok: false, error: 'Subject code and title are required.' };
      }
      const total =
        payload.defaultWeights.WW + payload.defaultWeights.PT + payload.defaultWeights.QA;
      if (total !== 100) {
        return { ok: false, error: 'Default weights must total 100%.' };
      }
      const titleKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (state.subjects.some((s) => titleKey(s.title) === titleKey(payload.title))) {
        return { ok: false, error: 'That subject is already in the list. No need to add it again.' };
      }
      const code = payload.code.trim().toUpperCase();
      if (state.subjects.some((s) => s.code.toUpperCase() === code)) {
        return { ok: false, error: 'A subject with that code already exists.' };
      }
      const newSubject: Subject = {
        ...payload,
        id: `sub-${Date.now()}`,
        code,
        title: payload.title.trim(),
      };
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        subjects: [...prev.subjects, newSubject],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Created Subject',
          category: 'assignment',
          subjectId: newSubject.id,
          details: `Created subject ${newSubject.code} — ${newSubject.title} (${newSubject.category}).`,
        }),
      }));
      notify(`Created subject ${newSubject.code}.`);
      return { ok: true };
    },
    [state.subjects, getActorInfo, notify]
  );

  const addSubjects = useCallback((items: Omit<Subject, 'id'>[]) => {
    const titleKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
    const titles = new Set(state.subjects.map((s) => titleKey(s.title)));
    const codes = new Set(state.subjects.map((s) => s.code.toUpperCase()));
    const created: Subject[] = [];
    const skipped: string[] = [];
    items.forEach((item, i) => {
      const title = item.title.trim();
      if (!title) return;
      if (titles.has(titleKey(title))) { skipped.push(`${title} (already in the list)`); return; }
      let code = item.code.trim().toUpperCase();
      if (code && codes.has(code)) { skipped.push(`${title} (code ${code} is taken)`); return; }
      if (!code) {
        const base = title.split(/\s+/).map((w) => w[0]).join('').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'SUB';
        code = base;
        for (let n = 2; codes.has(code); n += 1) code = `${base}${n}`;
      }
      titles.add(titleKey(title));
      codes.add(code);
      created.push({ ...item, id: `sub-${Date.now()}-${i}`, code, title, defaultWeights: officialSubject(title)?.weights ?? item.defaultWeights });
    });
    if (created.length) {
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        subjects: [...prev.subjects, ...created],
        activityLogs: appendLog(prev, { ...actor, action: 'Created Subject', category: 'assignment', details: `Added ${created.length} subjects: ${created.map((s) => s.code).join(', ')}.` }),
      }));
      notify(`Added ${created.length} subject(s).`, 'success');
    }
    return { added: created.length, skipped };
  }, [state.subjects, getActorInfo, notify]);

  // Class records hold their own copy of the weights. This brings them back to the subject's weights.
  const syncSubjectWeights = useCallback(() => {
    const weightsOf = (a: Assignment) => {
      const subject = state.subjects.find((s) => s.id === a.subjectId);
      return subject ? officialSubject(subject.title)?.weights ?? subject.defaultWeights : a.weights;
    };
    const differs = (a: Assignment) => a.active && (['WW', 'PT', 'QA'] as const).some((c) => weightsOf(a)[c] !== a.weights[c]);
    const count = state.assignments.filter(differs).length;
    if (count) setState((prev) => ({ ...prev, assignments: prev.assignments.map((a) => (differs(a) ? { ...a, weights: weightsOf(a) } : a)) }));
    return count;
  }, [state.assignments, state.subjects]);

  // Bulk prospectus details only. Weights and class records are left as they are.
  const organizeSubjects = useCallback((ids: string[], patch: Partial<Subject>) => {
    setState((prev) => ({ ...prev, subjects: prev.subjects.map((s) => (ids.includes(s.id) ? { ...s, ...patch } : s)) }));
    notify(`Updated ${ids.length} subject(s).`);
  }, [notify]);

  const updateSubject = useCallback((subject: Subject) => {
    const code = subject.code.trim().toUpperCase();
    const title = subject.title.trim();
    const { WW, PT, QA } = subject.defaultWeights;
    const error = !code || !title ? 'Subject code and title are required.'
      : WW + PT + QA !== 100 ? 'Default weights must total 100%.'
      : state.subjects.some((s) => s.id !== subject.id && s.code.toUpperCase() === code) ? 'A subject with that code already exists.'
      : '';
    if (error) { notify(error, 'warning'); return false; }
    const old = state.subjects.find((s) => s.id === subject.id);
    const before = old?.defaultWeights;
    // Editing only hours, term and the like must leave the weights of class records alone.
    const regraded = !before || old.title !== title || before.WW !== WW || before.PT !== PT || before.QA !== QA;
    const weights = regraded ? officialSubject(title)?.weights ?? subject.defaultWeights : before;
    const changed = !before || before.WW !== weights.WW || before.PT !== weights.PT || before.QA !== weights.QA;
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === subject.id ? { ...subject, code, title, defaultWeights: weights } : s)),
      // Class records of this subject follow the new weights.
      assignments: changed ? prev.assignments.map((a) => (a.subjectId === subject.id && a.active ? { ...a, weights } : a)) : prev.assignments,
    }));
    notify(`Updated subject ${code}.`);
    return true;
  }, [state.subjects, notify]);

  const updateSection = useCallback((section: Section) => {
    const name = section.name.trim();
    if (!name) { notify('Enter a section name.', 'warning'); return false; }
    setState((prev) => ({ ...prev, sections: prev.sections.map((s) => (s.id === section.id ? { ...section, name } : s)) }));
    notify(`Updated section ${name}.`);
    return true;
  }, [notify]);

  // Classes that are still tagged, or that already hold scores or grades, must not be orphaned.
  const inUse = useCallback((match: (a: Assignment) => boolean) =>
    state.assignments.some((a) => match(a) && (a.active
      || state.assessments.some((x) => x.assignmentId === a.id)
      || state.postedGrades.some((x) => x.assignmentId === a.id))), [state.assignments, state.assessments, state.postedGrades]);

  const deleteSubject = useCallback((id: string) => {
    if (inUse((a) => a.subjectId === id))
      return notify('Cannot delete: this subject has tagged classes or saved grades.', 'warning');
    setState((prev) => ({ ...prev, subjects: prev.subjects.filter((s) => s.id !== id) }));
    notify('Subject deleted.');
  }, [inUse, notify]);

  // Bulk delete. Subjects with tagged classes or saved grades are kept.
  const deleteSubjects = useCallback((ids: string[]) => {
    const free = new Set(ids.filter((id) => !inUse((a) => a.subjectId === id)));
    if (free.size) setState((prev) => ({ ...prev, subjects: prev.subjects.filter((s) => !free.has(s.id)) }));
    const kept = ids.length - free.size;
    notify(`Deleted ${free.size} subject(s).${kept ? ` ${kept} kept: they have tagged classes or saved grades.` : ''}`, kept ? 'warning' : 'success');
  }, [inUse, notify]);

  const deleteSection = useCallback((id: string) => {
    const section = state.sections.find((s) => s.id === id);
    if (!section) return;
    const learnerIds = new Set(state.learners.filter((l) => l.sectionId === id).map((l) => l.id));
    const classIds = new Set(state.assignments.filter((a) => a.sectionId === id).map((a) => a.id));
    if (learnerIds.size || inUse((a) => a.sectionId === id)) {
      if (session?.role !== 'admin') return notify('Only the admin can delete a section that has records.', 'warning');
      const typed = window.prompt(`PERMANENT: ${section.name} has ${learnerIds.size} learner(s) and ${classIds.size} class(es). Their grades and attendance will be erased. A backup file downloads first. Type the section name to continue.`);
      if (typed?.trim() !== section.name) return notify('Nothing was deleted.', 'warning');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
      link.download = `backup-before-deleting-${section.name}.json`;
      link.click();
    }
    const gone = (r: { sectionId?: string; assignmentId?: string; learnerId?: string }) =>
      r?.sectionId === id || classIds.has(r?.assignmentId ?? '') || learnerIds.has(r?.learnerId ?? '');
    setState((prev) => {
      const next = Object.fromEntries(Object.entries(prev).map(([key, value]) =>
        [key, Array.isArray(value) && key !== 'activityLogs' && key !== 'schoolArchives' ? value.filter((r) => !gone(r as never)) : value])) as typeof prev;
      next.sections = next.sections.filter((s) => s.id !== id);
      next.learners = next.learners.filter((l) => !learnerIds.has(l.id));
      next.assignments = next.assignments.filter((a) => !classIds.has(a.id));
      return next;
    });
    notify('Section deleted.');
  }, [state, session, inUse, notify]);

  // Untag only: the class is hidden but its scores stay saved.
  const removeAssignment = useCallback((id: string) => {
    setState((prev) => ({ ...prev, assignments: prev.assignments.map((a) => (a.id === id ? { ...a, active: false } : a)) }));
    notify('Teacher tagging removed.');
  }, [notify]);

  // Bulk untag. The same classes leave the teachers' schedules too; saved scores stay.
  const removeAssignments = useCallback((ids: string[]) => {
    setState((prev) => untag(prev, new Set(ids)));
    notify(`Removed ${ids.length} class tagging(s).`);
  }, [notify]);

  // Deletes subjects with their class records, tags and schedule slots.
  // Recorded grades are erased only after a second confirmation, with a backup file first.
  const purgeSubjects = useCallback((ids: string[]) => {
    const picked = new Set(ids);
    const graded = state.assignments.filter((a) => {
      if (!picked.has(a.subjectId)) return false;
      const columns = new Set(state.assessments.filter((x) => x.assignmentId === a.id).map((x) => x.id));
      return state.postedGrades.some((x) => x.assignmentId === a.id) || state.scores.some((x) => x.score !== null && columns.has(x.assessmentId));
    });
    const gradedSubjects = new Set(graded.map((a) => a.subjectId));
    if (gradedSubjects.size) {
      const codes = state.subjects.filter((s) => gradedSubjects.has(s.id)).map((s) => s.code).join(', ');
      if (window.confirm(`${codes} already have recorded scores. Delete those scores and grades too? A backup file downloads first. OK = delete everything, Cancel = keep these subjects.`)) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
        link.download = 'backup-before-deleting-subjects.json';
        link.click();
        gradedSubjects.clear();
      }
    }
    const free = new Set([...picked].filter((id) => !gradedSubjects.has(id)));
    setState((prev) => {
      const next = untag(prev, new Set(prev.assignments.filter((a) => picked.has(a.subjectId)).map((a) => a.id)));
      const dead = new Set(prev.assignments.filter((a) => free.has(a.subjectId)).map((a) => a.id));
      const columns = new Set(prev.assessments.filter((x) => dead.has(x.assignmentId)).map((x) => x.id));
      const gone = (r: { assignmentId?: string; assessmentId?: string }) => dead.has(r?.assignmentId ?? '') || columns.has(r?.assessmentId ?? '');
      const cleaned = Object.fromEntries(Object.entries(next).map(([key, value]) =>
        [key, Array.isArray(value) && key !== 'activityLogs' && key !== 'schoolArchives' ? value.filter((r) => !gone(r as never)) : value])) as typeof next;
      return {
        ...cleaned,
        schedules: cleaned.schedules.filter((e) => !picked.has(e.subjectId)),
        assignments: cleaned.assignments.filter((a) => !free.has(a.subjectId)),
        subjects: cleaned.subjects.filter((s) => !free.has(s.id)),
      };
    });
    notify(`Deleted ${free.size} subject(s).${gradedSubjects.size ? ` ${gradedSubjects.size} kept because of recorded scores.` : ''}`, gradedSubjects.size ? 'warning' : 'success');
  }, [state, notify]);

  const addAssignment = useCallback(
    (payload: {
      sectionId: string;
      subjectId: string;
      teacherId: string;
      schedule: string;
      weights: GradeWeights;
    }) => {
      const official = officialSubject(state.subjects.find((x) => x.id === payload.subjectId)?.title ?? '');
      if (official) payload = { ...payload, weights: official.weights };
      const total = payload.weights.WW + payload.weights.PT + payload.weights.QA;
      if (total !== 100) {
        return { ok: false, error: 'Component weights must add up to exactly 100%.' };
      }
      const duplicate = state.assignments.find(
        (a) =>
          a.sectionId === payload.sectionId &&
          a.subjectId === payload.subjectId &&
          a.teacherId === payload.teacherId &&
          a.active
      );
      if (duplicate) {
        return { ok: false, error: 'This teacher is already tagged to that section and subject.' };
      }
      const newAsgn: Assignment = {
        id: `asgn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sectionId: payload.sectionId,
        subjectId: payload.subjectId,
        teacherId: payload.teacherId,
        schedule: payload.schedule.trim() || 'Schedule TBD',
        weights: payload.weights,
        active: true,
        createdAt: new Date().toISOString(),
      };
      const actor = getActorInfo();
      const tName = getTeacherName(payload.teacherId);
      const secName = getSectionName(payload.sectionId);
      const subCode = getSubjectById(payload.subjectId)?.code ?? 'SUBJ';

      setState((prev) => ({
        ...prev,
        assignments: [...prev.assignments, newAsgn],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Tagged Subject Teacher',
          category: 'assignment',
          sectionId: payload.sectionId,
          subjectId: payload.subjectId,
          details: `Tagged ${tName} to ${secName} · ${subCode} (${newAsgn.schedule}).`,
        }),
      }));
      notify(`Tagged ${tName} to ${secName} · ${subCode}.`);
      return { ok: true };
    },
    [state.assignments, getActorInfo, getTeacherName, getSectionName, getSubjectById, notify]
  );

  const reassignTeacher = useCallback(
    (assignmentId: string, newTeacherId: string) => {
      const existing = state.assignments.find((a) => a.id === assignmentId);
      if (!existing || existing.teacherId === newTeacherId) return;
      const oldTeacherName = getTeacherName(existing.teacherId);
      const newTeacherName = getTeacherName(newTeacherId);
      const secName = getSectionName(existing.sectionId);
      const subCode = getSubjectById(existing.subjectId)?.code ?? 'SUBJ';
      const actor = getActorInfo();

      setState((prev) => ({
        ...prev,
        assignments: prev.assignments.map((a) =>
          a.id === assignmentId ? { ...a, teacherId: newTeacherId } : a
        ),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Reassigned Subject',
          category: 'assignment',
          sectionId: existing.sectionId,
          subjectId: existing.subjectId,
          details: `Reassigned ${secName} · ${subCode} from ${oldTeacherName} to ${newTeacherName}. Records preserved.`,
        }),
      }));
      notify(`Reassigned ${secName} · ${subCode} to ${newTeacherName}.`);
    },
    [state.assignments, getTeacherName, getSectionName, getSubjectById, getActorInfo, notify]
  );

  const addSectionAdviser = useCallback(
    (sectionId: string, teacherId: string) => {
      const secName = getSectionName(sectionId);
      const tName = getTeacherName(teacherId);
      const actor = getActorInfo();

      setState((prev) => {
        // A teacher may advise several sections; a section can have several advisers (the first signs the forms).
        if (prev.advisers.some((a) => a.sectionId === sectionId && a.teacherId === teacherId)) return prev;
        return {
          ...prev,
          advisers: [
            ...prev.advisers,
            {
              id: `adv-${sectionId}-${teacherId}`,
              sectionId,
              teacherId,
              assignedAt: new Date().toISOString(),
            },
          ],
          activityLogs: appendLog(prev, {
            ...actor,
            action: 'Tagged Section Adviser',
            category: 'adviser',
            sectionId,
            details: `Designated ${tName} as Adviser for ${secName}.`,
          }),
        };
      });
      notify(`${tName} is now Adviser for ${secName}.`);
    },
    [getSectionName, getTeacherName, getActorInfo, notify]
  );

  const removeSectionAdviser = useCallback((sectionId: string, teacherId: string) => {
    const actor = getActorInfo();
    const details = `Removed ${getTeacherName(teacherId)} as Adviser of ${getSectionName(sectionId)}.`;
    setState((prev) => ({
      ...prev,
      advisers: prev.advisers.filter((a) => !(a.sectionId === sectionId && a.teacherId === teacherId)),
      activityLogs: appendLog(prev, { ...actor, action: 'Removed Section Adviser', category: 'adviser', sectionId, details }),
    }));
    notify('Adviser removed.');
  }, [getActorInfo, getTeacherName, getSectionName, notify]);

  // Deleting must never orphan saved scores or grades.
  const teacherDeleteBlock = useCallback((teacherId: string) =>
    state.assignments.some((a) => a.teacherId === teacherId && a.active
      && (state.assessments.some((x) => x.assignmentId === a.id) || state.postedGrades.some((x) => x.assignmentId === a.id)))
      ? 'Cannot delete: this teacher has classes with saved scores or grades. Reassign those classes first.' : '',
  [state.assignments, state.assessments, state.postedGrades]);

  const deleteTeachers = useCallback((teacherIds: string[]) => {
    const ids = new Set(teacherIds.filter((id) => !teacherDeleteBlock(id)));
    if (!ids.size) return notify('Nothing was deleted.', 'warning');
    const actor = getActorInfo();
    const details = `Deleted faculty account(s): ${[...ids].map(getTeacherName).join('; ')}.`;
    setState((prev) => ({
      ...prev,
      teachers: prev.teachers.filter((t) => !ids.has(t.id)),
      advisers: prev.advisers.filter((a) => !ids.has(a.teacherId)),
      assignments: prev.assignments.map((a) => (ids.has(a.teacherId) ? { ...a, active: false } : a)),
      activityLogs: appendLog(prev, { ...actor, action: 'Deleted Faculty', category: 'assignment', details }),
    }));
    if (authUser && supabase) {
      void supabase.from('teachers').delete().in('id', [...ids])
        .then(({ error }) => { if (error) console.error('Supabase teacher delete error:', error.message); });
    }
    notify(`Deleted ${ids.size} faculty account(s).`);
  }, [teacherDeleteBlock, getActorInfo, getTeacherName, authUser, notify]);

  const deleteTeacher = useCallback((teacherId: string) => {
    const blocked = teacherDeleteBlock(teacherId);
    if (blocked) { notify(blocked, 'warning'); return false; }
    deleteTeachers([teacherId]);
    return true;
  }, [teacherDeleteBlock, deleteTeachers, notify]);

  const deleteLearners = useCallback((learnerIds: string[]) => {
    const wanted = state.learners.filter((l) => learnerIds.includes(l.id));
    const graded = new Set([
      ...state.scores.filter((s) => s.score !== null).map((s) => s.learnerId),
      ...state.postedGrades.map((g) => g.learnerId),
      ...state.attendance.map((r) => r.learnerId),
    ]);
    const risky = wanted.filter((l) => graded.has(l.id));
    let force = false;
    if (risky.length && session?.role === 'admin') {
      const typed = window.prompt(`PERMANENT: ${risky.length} learner(s) have saved grades or attendance, which will be erased. A backup file downloads first. Type DELETE to continue.`);
      if (typed?.trim() !== 'DELETE') return notify('Nothing was deleted.', 'warning');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
      link.download = 'backup-before-deleting-learners.json';
      link.click();
      force = true;
    }
    const gone = force ? wanted : wanted.filter((l) => !graded.has(l.id));
    const kept = wanted.length - gone.length;
    const why = kept ? ` ${kept} kept because they have saved scores, grades or attendance; set them to Dropped or Transferred out instead.` : '';
    if (!gone.length) return notify(`Nothing was deleted.${why}`, 'warning');
    const ids = new Set(gone.map((l) => l.id));
    const actor = getActorInfo();
    const details = `Deleted learner account(s): ${gone.map((l) => `${l.lastName}, ${l.firstName} (LRN ${l.lrn})`).join('; ')}.`;
    setState((prev) => ({
      ...(Object.fromEntries(Object.entries(prev).map(([key, value]) =>
        [key, Array.isArray(value) && key !== 'activityLogs' && key !== 'schoolArchives'
          ? value.filter((r) => !ids.has((r as { learnerId?: string })?.learnerId ?? '')) : value])) as typeof prev),
      learners: prev.learners.filter((l) => !ids.has(l.id)),
      faceRegisteredIds: prev.faceRegisteredIds.filter((id) => !ids.has(id)),
      learnerStatuses: Object.fromEntries(Object.entries(prev.learnerStatuses ?? {}).filter(([id]) => !ids.has(id))),
      activityLogs: appendLog(prev, { ...actor, action: 'Deleted Learner', category: 'learner', sectionId: gone[0].sectionId, details }),
    }));
    notify(`Deleted ${gone.length} learner account(s).${why}`, kept ? 'warning' : undefined);
  }, [state, session, getActorInfo, notify]);

  const deleteLearner = useCallback((learnerId: string) => {
    deleteLearners([learnerId]);
    return true;
  }, [deleteLearners]);

  const setLearnerSpecialization = useCallback((learnerId: string, specialization: string) => {
    setState((prev) => ({
      ...prev,
      learners: prev.learners.map((l) => (l.id === learnerId ? { ...l, specialization: specialization || undefined } : l)),
    }));
  }, []);

  const saveLeaveRequest = useCallback((request: LeaveRequest) => {
    setState((prev) => {
      const list = prev.leaveRequests ?? [];
      return {
        ...prev,
        leaveRequests: list.some((r) => r.id === request.id)
          ? list.map((r) => (r.id === request.id ? request : r))
          : [...list, request],
      };
    });
  }, []);

  const deleteLeaveRequest = useCallback((id: string) => {
    setState((prev) => ({ ...prev, leaveRequests: (prev.leaveRequests ?? []).filter((r) => r.id !== id) }));
  }, []);

  const saveLisRequest = useCallback((request: LisRequest) => {
    setState((prev) => {
      const list = prev.lisRequests ?? [];
      return { ...prev, lisRequests: list.some((r) => r.id === request.id) ? list.map((r) => (r.id === request.id ? request : r)) : [...list, request] };
    });
  }, []);

  const saveCmss = useCallback((entry: CmssEntry) => {
    setState((prev) => ({ ...prev, cmssEntries: [...(prev.cmssEntries ?? []).filter((e) => e.id !== entry.id), entry] }));
  }, []);

  const saveCmssSubjects = useCallback((lists: { id: string; subjects: string[]; removed?: string[] }[]) => {
    setState((prev) => ({ ...prev, cmssSubjects: [...(prev.cmssSubjects ?? []).filter((x) => !lists.some((l) => l.id === x.id)), ...lists] }));
  }, []);

  const deleteLisRequest = useCallback((id: string) => {
    setState((prev) => ({ ...prev, lisRequests: (prev.lisRequests ?? []).filter((r) => r.id !== id) }));
  }, []);

  const updateMyProfile = useCallback(
    (patch: { name: string; birthDate: string; department: string; position?: string }) => {
      if (session?.role !== 'teacher' && session?.role !== 'adviser') return;
      const id = session.userId;
      setState((prev) => ({
        ...prev,
        teachers: prev.teachers.map((t) =>
          t.id === id
            ? { ...t, name: patch.name.trim() || t.name, birthDate: patch.birthDate || undefined, department: patch.department.trim() || t.department, position: patch.position?.trim() || undefined }
            : t
        ),
      }));
      notify('Profile saved.');
    },
    [session, notify]
  );

  const setTeacherGradeLeader = useCallback(
    (teacherId: string, gradeLevel: string) => {
      const actor = getActorInfo();
      const tName = getTeacherName(teacherId);
      const cleaned = gradeLevel.trim();
      setState((prev) => ({
        ...prev,
        teachers: prev.teachers.map((t) =>
          t.id === teacherId ? { ...t, gradeLeaderLevel: cleaned || undefined } : t
        ),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Updated Grade Leader',
          category: 'assignment',
          details: cleaned
            ? `Designated ${tName} as ${cleaned} Leader (can upload schedules, post ITLs & view enrollment).`
            : `Removed Grade Leader assignment from ${tName}.`,
        }),
      }));
      notify(cleaned ? `${tName} is now ${cleaned} Leader.` : `Updated Grade Leader role.`);
    },
    [getActorInfo, getTeacherName, notify]
  );

  const setTeacherShsCoordinator = useCallback(
    (teacherId: string, isCoordinator: boolean) => {
      const actor = getActorInfo();
      const tName = getTeacherName(teacherId);
      setState((prev) => ({
        ...prev,
        teachers: prev.teachers.map((t) =>
          t.id === teacherId ? { ...t, isShsCoordinator: isCoordinator || undefined } : t
        ),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Updated SHS Coordinator',
          category: 'assignment',
          details: isCoordinator
            ? `Tagged ${tName} as SHS Coordinator (all grade levels ITL, enrollment & JDVP/OJT access).`
            : `Removed SHS Coordinator designation from ${tName}.`,
        }),
      }));
      notify(
        isCoordinator
          ? `${tName} is now tagged as SHS Coordinator.`
          : `Removed SHS Coordinator tag from ${tName}.`
      );
    },
    [getActorInfo, getTeacherName, notify]
  );

  const addTeacher = useCallback(
    (payload: {
      name: string;
      employeeId: string;
      birthDate?: string;
      department: string;
      email: string;
      gradeLeaderLevel?: string;
      isShsCoordinator?: boolean;
    }) => {
      if (!payload.name.trim()) {
        return { ok: false, error: 'Teacher name is required.' };
      }
      if (
        state.teachers.some(
          (t) => t.employeeId.toLowerCase() === payload.employeeId.trim().toLowerCase()
        )
      ) {
        return { ok: false, error: 'An employee with this ID already exists.' };
      }
      const employeeId = payload.employeeId.trim().toUpperCase() || `LNHS-${Date.now()}`;
      const newTeacher = {
        birthDate: payload.birthDate || undefined,
        id: `t-${Date.now()}`,
        name: payload.name.trim(),
        employeeId,
        department: payload.department.trim() || 'Senior High School',
        email: payload.email.trim() || `${employeeId.toLowerCase()}@lnhs.edu.ph`,
        gradeLeaderLevel: payload.gradeLeaderLevel?.trim() || undefined,
        isShsCoordinator: payload.isShsCoordinator || undefined,
      };
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        teachers: [...prev.teachers, newTeacher],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Added Teacher',
          category: 'assignment',
          details: `Added faculty profile for ${newTeacher.name} (${newTeacher.employeeId}).`,
        }),
      }));
      notify(`Added ${newTeacher.name} to faculty directory.`);
      if (authUser && supabase && newTeacher.email.includes('@')) {
        void supabase
          .from('teachers')
          .upsert(
            {
              id: newTeacher.id,
              name: newTeacher.name,
              employee_id: newTeacher.employeeId,
              department: newTeacher.department,
              email: newTeacher.email.trim().toLowerCase(),
              grade_leader_level: newTeacher.gradeLeaderLevel ?? null,
              is_shs_coordinator: Boolean(newTeacher.isShsCoordinator),
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          )
          .then(({ error }) => {
            if (error) console.error('Supabase teacher sync error:', error.message);
          });
      }
      return { ok: true };
    },
    [state.teachers, getActorInfo, notify, authUser]
  );

  const addTeachersBulk = useCallback<SchoolContextValue['addTeachersBulk']>(
    (rows) => {
      const taken = new Set(state.teachers.flatMap((t) => [t.name.toLowerCase(), (t.email ?? '').toLowerCase()]));
      const skipped: number[] = [];
      const stamp = Date.now();
      const made = rows.flatMap((r, i) => {
        const employeeId = `LNHS-${stamp}-${i}`;
        const email = (r.email || `${employeeId}@lnhs.edu.ph`).toLowerCase();
        if (taken.has(r.name.toLowerCase()) || taken.has(email)) { skipped.push(r.line); return []; }
        taken.add(r.name.toLowerCase());
        taken.add(email);
        return [{ id: `t-${stamp}-${i}`, name: r.name, employeeId, birthDate: r.birthDate || undefined, department: r.department || 'Senior High School', email }];
      });
      if (!made.length) return skipped;
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        teachers: [...prev.teachers, ...made],
        activityLogs: appendLog(prev, { ...actor, action: 'Added Faculty in Bulk', category: 'assignment', details: `Added ${made.length} teachers.` }),
      }));
      if (authUser && supabase) {
        void supabase
          .from('teachers')
          .upsert(made.map((t) => ({ id: t.id, name: t.name, employee_id: t.employeeId, department: t.department, email: t.email, updated_at: new Date().toISOString() })), { onConflict: 'id' })
          .then(({ error }) => { if (error) console.error('Supabase teacher sync error:', error.message); });
      }
      return skipped;
    },
    [state.teachers, getActorInfo, authUser]
  );

  const addLearner = useCallback(
    (payload: {
      lrn: string;
      firstName: string;
      lastName: string;
      middleInitial: string;
      middleName?: string;
      birthDate?: string;
      gender: 'Male' | 'Female';
      sectionId: string;
      specialization?: string;
      guardianName: string;
      guardianRelation: string;
      guardianContact: string;
    }) => {
      const cleanedLrn = payload.lrn.trim().replace(/\s+/g, '');
      if (cleanedLrn && !/^\d{6,14}$/.test(cleanedLrn)) {
        return { ok: false, error: 'LRN must contain 6 to 14 digits.' };
      }
      if (!payload.firstName.trim() || !payload.lastName.trim()) {
        return { ok: false, error: 'First name and last name are required.' };
      }
      if (cleanedLrn && state.learners.some((l) => l.lrn === cleanedLrn)) {
        return { ok: false, error: 'A learner account with this LRN already exists.' };
      }
      const actor = getActorInfo();
      const existingUsernames = state.learners.map((l) => l.portalUsername);
      const portalUsername = generatePortalUsername(
        payload.firstName,
        payload.lastName,
        existingUsernames
      );
      const portalPin = generatePortalPin();
      const newLearner: Learner = {
        id: `lrn-${Date.now()}`,
        lrn: cleanedLrn,
        firstName: payload.firstName.trim(),
        lastName: payload.lastName.trim(),
        ...middleParts(payload.middleName || payload.middleInitial),
        birthDate: payload.birthDate || undefined,
        gender: payload.gender,
        sectionId: payload.sectionId,
        specialization: payload.specialization || undefined,
        guardianName: payload.guardianName.trim() || 'Parent / Guardian',
        guardianRelation: payload.guardianRelation.trim() || 'Guardian',
        guardianContact: payload.guardianContact.trim() || 'Not provided',
        portalUsername,
        portalPin,
        pinUpdatedAt: new Date().toISOString(),
        pinUpdatedBy: actor.actorName,
      };
      const secName = getSectionName(payload.sectionId);
      setState((prev) => ({
        ...prev,
        learners: [...prev.learners, newLearner],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Enrolled Learner',
          category: 'learner',
          sectionId: payload.sectionId,
          details: `Enrolled ${newLearner.lastName}, ${newLearner.firstName} in ${secName} (User: ${portalUsername}).`,
        }),
      }));
      notify(`Enrolled ${newLearner.firstName} — User: ${portalUsername} / Pass: ${portalPin}`);
      return { ok: true };
    },
    [state.learners, getActorInfo, getSectionName, notify]
  );

  const updateLearnerDetails = useCallback((patches: Record<string, LearnerDetails>) => {
    const actor = getActorInfo();
    setState((prev) => ({
      ...prev,
      learners: prev.learners.map((l) => {
        const p = patches[l.id];
        if (!p) return l;
        const { middleName, ...rest } = p;
        return { ...l, ...rest, ...(middleName === undefined ? {} : middleParts(middleName)) };
      }),
      activityLogs: appendLog(prev, { ...actor, action: 'Updated Learner Details', category: 'learner', details: `Updated ${Object.keys(patches).length} learner(s).` }),
    }));
    notify('Learner details saved.');
  }, [getActorInfo, notify]);

  // The one learner record that every school form reads. Login username and password stay as they are.
  const updateLearnerProfile = useCallback(
    (learnerId: string, p: LearnerProfile) => {
      const lrn = p.lrn.replace(/\s+/g, '');
      const current = state.learners.find((l) => l.id === learnerId);
      if (!current) return { ok: false, error: 'Learner not found.' };
      // An older LRN in another format may stay; only a changed one is checked.
      if (lrn && lrn !== current.lrn && !/^\d{6,14}$/.test(lrn)) return { ok: false, error: 'LRN must contain 6 to 14 digits.' };
      if (lrn && state.learners.some((l) => l.id !== learnerId && l.lrn === lrn)) return { ok: false, error: 'Another learner already has this LRN.' };
      if (!p.firstName.trim() || !p.lastName.trim()) return { ok: false, error: 'First name and last name are required.' };
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        learners: prev.learners.map((l) =>
          l.id === learnerId
            ? {
                ...l,
                lrn,
                firstName: p.firstName.trim(),
                lastName: p.lastName.trim(),
                ...middleParts(p.middleName),
                gender: p.gender,
                birthDate: p.birthDate || undefined,
                specialization: p.specialization || undefined,
                guardianName: p.guardianName.trim() || 'Parent / Guardian',
                guardianRelation: p.guardianRelation.trim() || 'Guardian',
                guardianContact: p.guardianContact.trim() || 'Not provided',
              }
            : l
        ),
        activityLogs: appendLog(prev, { ...actor, action: 'Updated Learner Profile', category: 'learner', sectionId: current.sectionId, details: `Updated the profile of ${p.lastName.trim()}, ${p.firstName.trim()}.` }),
      }));
      notify('Learner profile saved.');
      return { ok: true };
    },
    [state.learners, getActorInfo, notify]
  );

  /** "Edit all" in Learner Accounts: saves only the fields given for each learner. */
  const updateLearnerProfiles = useCallback(
    (patches: Record<string, Partial<LearnerProfile>>, sectionId: string) => {
      const actor = getActorInfo();
      const count = Object.keys(patches).length;
      setState((prev) => ({
        ...prev,
        learners: prev.learners.map((l) => {
          if (!patches[l.id]) return l;
          const { middleName, ...rest } = patches[l.id];
          return { ...l, ...rest, ...(middleName ? middleParts(middleName) : {}) };
        }),
        activityLogs: appendLog(prev, { ...actor, action: 'Updated Learner Profile', category: 'learner', sectionId, details: `Updated ${count} learner profile(s) with Edit all.` }),
      }));
      notify(`${count} learner profile(s) saved.`);
    },
    [getActorInfo, notify]
  );

  const addLearnersBulk = useCallback<SchoolContextValue['addLearnersBulk']>(
    (rows, sectionId) => {
      const actor = getActorInfo();
      const names = state.learners.map((l) => l.portalUsername);
      const lrns = new Set(state.learners.map((l) => l.lrn));
      const skipped: number[] = [];
      const made: Learner[] = [];
      rows.forEach((r, i) => {
        if ((r.lrn && (!/^\d{6,14}$/.test(r.lrn) || lrns.has(r.lrn))) || !r.firstName || !r.lastName) return skipped.push(i + 1);
        const portalUsername = generatePortalUsername(r.firstName, r.lastName, names);
        names.push(portalUsername);
        lrns.add(r.lrn);
        made.push({
          ...r, id: `lrn-${Date.now()}-${i}`, sectionId, ...middleParts(r.middleInitial),
          guardianName: 'Parent / Guardian', guardianRelation: 'Guardian', guardianContact: 'Not provided',
          portalUsername, portalPin: generatePortalPin(), pinUpdatedAt: new Date().toISOString(), pinUpdatedBy: actor.actorName,
        });
      });
      if (made.length) {
        setState((prev) => ({
          ...prev,
          learners: [...prev.learners, ...made],
          activityLogs: appendLog(prev, { ...actor, action: 'Enrolled Learners in Bulk', category: 'learner', sectionId, details: `Enrolled ${made.length} learners.` }),
        }));
      }
      return { added: made.length, skipped };
    },
    [state.learners, getActorInfo]
  );

  const getLearnerLogin = useCallback(() => learnerLoginRef.current, []);

  const regenerateLearnerCredentials = useCallback(
    (learnerId: string) => {
      const learner = state.learners.find((l) => l.id === learnerId);
      const existing = state.learners
        .filter((l) => l.id !== learnerId)
        .map((l) => l.portalUsername);
      const username = generatePortalUsername(
        learner?.firstName ?? 'learner',
        learner?.lastName ?? 'lnhs',
        existing
      );
      const password = generatePortalPin();
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        learners: prev.learners.map((l) =>
          l.id === learnerId
            ? {
                ...l,
                portalUsername: username,
                portalPin: password,
                pinUpdatedAt: new Date().toISOString(),
                pinUpdatedBy: actor.actorName,
              }
            : l
        ),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Generated Learner Credentials',
          category: 'adviser',
          sectionId: learner?.sectionId,
          details: `Auto-generated new username & password for ${
            learner ? `${learner.lastName}, ${learner.firstName}` : 'learner'
          }.`,
        }),
      }));
      notify(`New login: ${username} / ${password}`);
      return { username, password };
    },
    [state.learners, getActorInfo, notify]
  );

  const regenerateLearnerPin = useCallback(
    (learnerId: string) => {
      const newPin = generatePortalPin();
      const learner = state.learners.find((l) => l.id === learnerId);
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        learners: prev.learners.map((l) =>
          l.id === learnerId
            ? {
                ...l,
                portalPin: newPin,
                pinUpdatedAt: new Date().toISOString(),
                pinUpdatedBy: actor.actorName,
              }
            : l
        ),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Reset Learner Password',
          category: 'adviser',
          sectionId: learner?.sectionId,
          details: `Auto-generated new password for ${
            learner ? `${learner.lastName}, ${learner.firstName}` : 'learner'
          }.`,
        }),
      }));
      notify(`New password generated: ${newPin}`);
      return newPin;
    },
    [state.learners, getActorInfo, notify]
  );

  const generateSectionCredentials = useCallback(
    (sectionId: string) => {
      const actor = getActorInfo();
      const targets = state.learners.filter((l) => l.sectionId === sectionId);
      const used = new Set(
        state.learners.filter((l) => l.sectionId !== sectionId).map((l) => l.portalUsername)
      );
      const credMap = new Map<string, { u: string; p: string }>();
      targets.forEach((l) => {
        const u = generatePortalUsername(l.firstName, l.lastName, Array.from(used));
        used.add(u);
        credMap.set(l.id, { u, p: generatePortalPin() });
      });

      setState((prev) => ({
        ...prev,
        learners: prev.learners.map((l) =>
          credMap.has(l.id)
            ? {
                ...l,
                portalUsername: credMap.get(l.id)!.u,
                portalPin: credMap.get(l.id)!.p,
                pinUpdatedAt: new Date().toISOString(),
                pinUpdatedBy: actor.actorName,
              }
            : l
        ),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Generated Section Credentials',
          category: 'adviser',
          sectionId,
          details: `Regenerated usernames & passwords for all ${targets.length} learners in ${getSectionName(sectionId)}.`,
        }),
      }));
      notify(`Generated new usernames & passwords for ${targets.length} learners.`);
      return targets.length;
    },
    [state.learners, getActorInfo, getSectionName, notify]
  );

  const generateSectionPins = generateSectionCredentials;

  const importBackupJson = useCallback(
    (raw: string) => {
      try {
        const parsed = JSON.parse(raw) as Partial<SchoolState>;
        if (!parsed.teachers || !parsed.learners || !parsed.assignments || !parsed.assessments) {
          return { ok: false, error: 'Backup file is missing required GradePoint collections.' };
        }
        const seed = createSeedState();
        const merged: SchoolState = { ...seed, ...parsed } as SchoolState;
        setState({
          ...merged,
          activityLogs: appendLog(merged, {
            ...getActorInfo(),
            action: 'Restored Backup',
            category: 'backup',
            details: `Restored JSON backup (${merged.learners.length} learners, ${merged.assignments.length} assignments).`,
          }),
        });
        notify('School backup restored successfully.');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Invalid JSON backup file.' };
      }
    },
    [getActorInfo, notify]
  );

  const resetDemoData = useCallback(() => {
    const fresh = createSeedState();
    setState(fresh);
    setActiveTerm('T2');
    notify('Sample school data restored to initial Term 1–3 state.', 'info');
  }, [notify]);

  const updateAssignmentWeights = useCallback(
    (assignmentId: string, weights: GradeWeights) => {
      const total = weights.WW + weights.PT + weights.QA;
      if (total !== 100) {
        return { ok: false, error: `Weights must sum to 100% (currently ${total}%).` };
      }
      const asgn = state.assignments.find((a) => a.id === assignmentId);
      if (!asgn) return { ok: false, error: 'Assignment not found.' };

      // Only the Admin sets weights freely; a teacher can only apply the DepEd weights of the subject.
      const actor = getActorInfo();
      const official = officialSubject(state.subjects.find((s) => s.id === asgn.subjectId)?.title ?? '')?.weights;
      if (actor.actorRole !== 'admin' && !(official && official.WW === weights.WW && official.PT === weights.PT && official.QA === weights.QA)) {
        return { ok: false, error: 'Weights are locked. Ask the Admin to change them.' };
      }
      setState((prev) => ({
        ...prev,
        assignments: prev.assignments.map((a) => (a.id === assignmentId ? { ...a, weights } : a)),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Updated Grade Weights',
          category: 'grading',
          sectionId: asgn.sectionId,
          subjectId: asgn.subjectId,
          details: `Updated weights to WW ${weights.WW}% / PT ${weights.PT}% / QA ${weights.QA}%.`,
        }),
      }));
      notify('Component weights saved.');
      return { ok: true };
    },
    [state.assignments, state.subjects, getActorInfo, notify]
  );

  const addAssessment = useCallback(
    (payload: {
      assignmentId: string;
      termId: TermId;
      category: ComponentCategory;
      title: string;
      maxScore: number;
      date: string;
    }) => {
      if (isTermLocked(payload.termId)) {
        return { ok: false, error: `${payload.termId} is closed by Admin. Editing is disabled.` };
      }
      if (!payload.title.trim()) return { ok: false, error: 'Enter an assignment title.' };
      if (!Number.isFinite(payload.maxScore) || payload.maxScore < 1 || payload.maxScore > 500) {
        return { ok: false, error: 'Max score must be between 1 and 500.' };
      }
      const asgn = state.assignments.find((a) => a.id === payload.assignmentId);
      if (!asgn) return { ok: false, error: 'Assignment not found.' };

      const newAssessment: Assessment = {
        id: `as-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        assignmentId: payload.assignmentId,
        termId: payload.termId,
        category: payload.category,
        title: payload.title.trim(),
        maxScore: Math.round(payload.maxScore),
        date: payload.date || new Date().toISOString().slice(0, 10),
      };

      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        assessments: [...prev.assessments, newAssessment],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Added Assessment',
          category: 'grading',
          termId: payload.termId,
          sectionId: asgn.sectionId,
          subjectId: asgn.subjectId,
          details: `Added ${payload.category} item "${newAssessment.title}" (${newAssessment.maxScore} pts) in ${payload.termId}.`,
        }),
      }));
      notify(`Added "${newAssessment.title}".`);
      return { ok: true };
    },
    [isTermLocked, state.assignments, getActorInfo, notify]
  );

  const updateAssessment = useCallback(
    (
      assessmentId: string,
      patch: Partial<Pick<Assessment, 'title' | 'maxScore' | 'category' | 'date'>>
    ) => {
      const target = state.assessments.find((a) => a.id === assessmentId);
      if (!target) return { ok: false, error: 'Assessment not found.' };
      if (isTermLocked(target.termId)) {
        return { ok: false, error: `${target.termId} is closed by Admin.` };
      }
      if (isApproved(target.assignmentId, target.termId)) return { ok: false, error: APPROVED_MSG };
      setState((prev) => ({
        ...prev,
        assessments: prev.assessments.map((a) => (a.id === assessmentId ? { ...a, ...patch } : a)),
      }));
      notify('Assessment updated.');
      return { ok: true };
    },
    [state.assessments, isTermLocked, notify]
  );

  const deleteAssessment = useCallback(
    (assessmentId: string) => {
      const target = state.assessments.find((a) => a.id === assessmentId);
      if (!target) return { ok: false, error: 'Assessment not found.' };
      if (isTermLocked(target.termId)) {
        return { ok: false, error: `${target.termId} is closed by Admin.` };
      }
      if (isApproved(target.assignmentId, target.termId)) return { ok: false, error: APPROVED_MSG };
      const asgn = state.assignments.find((a) => a.id === target.assignmentId);
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        assessments: prev.assessments.filter((a) => a.id !== assessmentId),
        scores: prev.scores.filter((s) => s.assessmentId !== assessmentId),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Removed Assessment',
          category: 'grading',
          termId: target.termId,
          sectionId: asgn?.sectionId,
          subjectId: asgn?.subjectId,
          details: `Removed ${target.category} item "${target.title}" from ${target.termId}.`,
        }),
      }));
      notify(`Removed "${target.title}".`, 'info');
      return { ok: true };
    },
    [state.assessments, state.assignments, isTermLocked, getActorInfo, notify]
  );

  const setScore = useCallback(
    (assessmentId: string, learnerId: string, score: number | null) => {
      const target = state.assessments.find((a) => a.id === assessmentId);
      if (!target) return { ok: false, error: 'Assessment not found.' };
      if (isTermLocked(target.termId)) {
        return { ok: false, error: `${target.termId} is closed by Admin. Scores cannot be edited.` };
      }
      if (isApproved(target.assignmentId, target.termId, learnerId)) return { ok: false, error: APPROVED_MSG };
      if (score !== null && (Number.isNaN(score) || score < 0 || score > target.maxScore)) {
        return { ok: false, error: `Score must be between 0 and ${target.maxScore}.` };
      }
      const actor = getActorInfo();
      setState((prev) => {
        const existingIdx = prev.scores.findIndex(
          (s) => s.assessmentId === assessmentId && s.learnerId === learnerId
        );
        const updatedScores = [...prev.scores];
        if (score === null) {
          if (existingIdx !== -1) updatedScores.splice(existingIdx, 1);
        } else if (existingIdx !== -1) {
          updatedScores[existingIdx] = {
            ...updatedScores[existingIdx],
            score,
            updatedAt: new Date().toISOString(),
            updatedBy: actor.actorId,
          };
        } else {
          updatedScores.push({
            assessmentId,
            learnerId,
            score,
            updatedAt: new Date().toISOString(),
            updatedBy: actor.actorId,
          });
        }
        return { ...prev, scores: updatedScores };
      });
      return { ok: true };
    },
    [state.assessments, isTermLocked, getActorInfo]
  );

  const saveFeedback = useCallback(
    (assignmentId: string, termId: TermId, learnerId: string, comment: string) => {
      if (isTermLocked(termId)) {
        return { ok: false, error: `${termId} is closed by Admin.` };
      }
      const asgn = state.assignments.find((a) => a.id === assignmentId);
      const learner = state.learners.find((l) => l.id === learnerId);
      const actor = getActorInfo();
      setState((prev) => {
        const existingIdx = prev.feedbacks.findIndex(
          (f) => f.assignmentId === assignmentId && f.termId === termId && f.learnerId === learnerId
        );
        const nextFeedbacks = [...prev.feedbacks];
        const entry = {
          id: existingIdx !== -1 ? nextFeedbacks[existingIdx].id : `fb-${Date.now()}`,
          assignmentId,
          termId,
          learnerId,
          comment: comment.trim(),
          updatedAt: new Date().toISOString(),
          updatedBy: actor.actorName,
        };
        if (existingIdx !== -1) nextFeedbacks[existingIdx] = entry;
        else nextFeedbacks.push(entry);

        return {
          ...prev,
          feedbacks: nextFeedbacks,
          activityLogs: appendLog(prev, {
            ...actor,
            action: 'Saved Feedback',
            category: 'grading',
            termId,
            sectionId: asgn?.sectionId,
            subjectId: asgn?.subjectId,
            details: `Updated ${termId} feedback for ${
              learner ? `${learner.lastName}, ${learner.firstName}` : 'learner'
            }.`,
          }),
        };
      });
      notify('Teacher feedback saved.');
      return { ok: true };
    },
    [isTermLocked, state.assignments, state.learners, getActorInfo, notify]
  );

  const addLackingItem = useCallback(
    (payload: {
      assignmentId: string;
      termId: TermId;
      learnerId: string;
      title: string;
      dueDate: string;
      status: LackingItem['status'];
    }) => {
      if (isTermLocked(payload.termId)) {
        return { ok: false, error: `${payload.termId} is closed by Admin.` };
      }
      if (!payload.title.trim()) {
        return { ok: false, error: 'Enter the missing requirement description.' };
      }
      const asgn = state.assignments.find((a) => a.id === payload.assignmentId);
      const learner = state.learners.find((l) => l.id === payload.learnerId);
      const actor = getActorInfo();
      const item: LackingItem = {
        id: `lk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        assignmentId: payload.assignmentId,
        termId: payload.termId,
        learnerId: payload.learnerId,
        title: payload.title.trim(),
        status: payload.status,
        dueDate: payload.dueDate || new Date().toISOString().slice(0, 10),
        updatedAt: new Date().toISOString(),
        updatedBy: actor.actorName,
      };
      setState((prev) => ({
        ...prev,
        lackingItems: [item, ...prev.lackingItems],
        activityLogs: appendLog(prev, {
          ...actor,
          action: payload.status === 'released' ? 'Released Lacking Notice' : 'Logged Lacking Item',
          category: 'grading',
          termId: payload.termId,
          sectionId: asgn?.sectionId,
          subjectId: asgn?.subjectId,
          details: `${payload.status === 'released' ? 'Released' : 'Recorded'} "${item.title}" for ${
            learner ? `${learner.lastName}, ${learner.firstName}` : 'learner'
          }.`,
        }),
      }));
      notify(
        payload.status === 'released'
          ? 'Lacking notice released to learner portal.'
          : 'Lacking item saved as draft.'
      );
      return { ok: true };
    },
    [isTermLocked, state.assignments, state.learners, getActorInfo, notify]
  );

  const updateLackingStatus = useCallback(
    (lackingId: string, status: LackingItem['status']) => {
      const target = state.lackingItems.find((i) => i.id === lackingId);
      if (!target) return { ok: false, error: 'Lacking item not found.' };
      if (isTermLocked(target.termId)) {
        return { ok: false, error: `${target.termId} is closed by Admin.` };
      }
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        lackingItems: prev.lackingItems.map((i) =>
          i.id === lackingId
            ? { ...i, status, updatedAt: new Date().toISOString(), updatedBy: actor.actorName }
            : i
        ),
        activityLogs: appendLog(prev, {
          ...actor,
          action:
            status === 'released'
              ? 'Released Lacking Notice'
              : status === 'cleared'
              ? 'Cleared Lacking Item'
              : 'Updated Lacking Item',
          category: 'grading',
          termId: target.termId,
          details: `Marked "${target.title}" as ${status}.`,
        }),
      }));
      notify(`Lacking item marked as ${status}.`);
      return { ok: true };
    },
    [state.lackingItems, isTermLocked, getActorInfo, notify]
  );

  const deleteLackingItem = useCallback(
    (lackingId: string) => {
      const target = state.lackingItems.find((i) => i.id === lackingId);
      if (!target) return { ok: false, error: 'Item not found.' };
      if (isTermLocked(target.termId)) {
        return { ok: false, error: `${target.termId} is closed by Admin.` };
      }
      setState((prev) => ({
        ...prev,
        lackingItems: prev.lackingItems.filter((i) => i.id !== lackingId),
      }));
      notify('Lacking item deleted.', 'info');
      return { ok: true };
    },
    [state.lackingItems, isTermLocked, notify]
  );

  const postFinalGrades = useCallback(
    (assignmentId: string, termId: TermId, manual?: Record<string, number | null>) => {
      if (isTermLocked(termId)) {
        return { ok: false, error: `${termId} is closed by Admin. Grades cannot be re-posted.` };
      }
      const asgn = state.assignments.find((a) => a.id === assignmentId);
      if (!asgn) return { ok: false, error: 'Assignment not found.' };

      const termAssessments = state.assessments.filter(
        (a) => a.assignmentId === assignmentId && a.termId === termId
      );
      if (!manual && termAssessments.length === 0) {
        return { ok: false, error: 'Add at least one graded assessment before posting final grades.' };
      }

      const sectionLearners = state.learners.filter((l) => l.sectionId === asgn.sectionId);
      const now = new Date().toISOString();
      const existing = new Map(
        state.postedGrades
          .filter((pg) => pg.assignmentId === assignmentId && pg.termId === termId)
          .map((pg) => [pg.learnerId, pg])
      );
      const newPostedEntries = sectionLearners
        .map((learner) => {
          const typed = manual?.[learner.id];
          const old = existing.get(learner.id);
          // Approved grades never change here.
          if (old && isApproved(assignmentId, termId)) return old;
          // Posting typed grades leaves everyone else as they were.
          if (manual && typed === undefined) return old ?? null;
          // Syncing never overwrites a typed grade.
          if (!manual && old?.manual) return old;
          if (typeof typed === 'number') {
            return {
              id: `pg-${assignmentId}-${termId}-${learner.id}`,
              assignmentId,
              termId,
              learnerId: learner.id,
              initialGrade: typed,
              finalGrade: typed,
              gradingMode: state.gradingMode,
              postedAt: now,
              postedByTeacherId: asgn.teacherId,
              manual: true,
            };
          }
          const calc = calculateLearnerGrade(
            learner.id,
            termAssessments,
            state.scores,
            asgn.weights,
            state.gradingMode
          );
          if (calc.initialGrade === null || calc.finalGrade === null) return null;
          const plus = state.plusPoints?.[`${assignmentId}::${termId}::${learner.id}`] ?? 0;
          return {
            id: `pg-${assignmentId}-${termId}-${learner.id}`,
            assignmentId,
            termId,
            learnerId: learner.id,
            initialGrade: calc.initialGrade,
            finalGrade: plus ? Math.max(60, Math.min(100, calc.finalGrade + plus)) : calc.finalGrade,
            gradingMode: state.gradingMode,
            postedAt: now,
            postedByTeacherId: asgn.teacherId,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (!manual && newPostedEntries.length === 0) {
        return { ok: false, error: 'Enter at least one student score before posting final grades.' };
      }

      const actor = getActorInfo();
      const secName = getSectionName(asgn.sectionId);
      const subCode = getSubjectById(asgn.subjectId)?.code ?? 'SUBJ';

      setState((prev) => {
        const remaining = prev.postedGrades.filter(
          (pg) => !(pg.assignmentId === assignmentId && pg.termId === termId)
        );
        return {
          ...prev,
          postedGrades: [...remaining, ...newPostedEntries],
          activityLogs: appendLog(prev, {
            ...actor,
            action: 'Posted Final Grades',
            category: 'posting',
            termId,
            sectionId: asgn.sectionId,
            subjectId: asgn.subjectId,
            details: `Published ${termId} final grades for ${secName} · ${subCode} (${newPostedEntries.length}/${sectionLearners.length} learners).`,
          }),
        };
      });

      notify(`${termName(termId)} final grades posted: ${subCode}, Section ${secName}.`);
      return { ok: true, count: newPostedEntries.length };
    },
    [
      isTermLocked,
      state.assignments,
      state.assessments,
      state.learners,
      state.scores,
      state.gradingMode,
      state.postedGrades,
      state.plusPoints,
      getActorInfo,
      getSectionName,
      getSubjectById,
      notify,
    ]
  );

  // Class Schedule
  const addScheduleEntry = useCallback(
    (payload: Omit<ScheduleEntry, 'id' | 'uploadedBy' | 'updatedAt'>) => {
      const actor = getActorInfo();
      const entry: ScheduleEntry = {
        termId: activeTerm,
        ...payload,
        id: `sch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        uploadedBy: actor.actorName,
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        schedules: [...prev.schedules, entry],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Added Class Schedule',
          category: 'schedule',
          sectionId: payload.sectionId,
          subjectId: payload.subjectId,
          details: `Added ${payload.day} ${payload.startTime}–${payload.endTime} (${payload.room}).`,
        }),
      }));
      notify('Plotting successful! Schedule saved and synced to the teacher account.');
    },
    [getActorInfo, notify, activeTerm]
  );

  const deleteScheduleEntry = useCallback(
    (id: string) => {
      setState((prev) => {
        const schedules = prev.schedules.filter((s) => s.id !== id);
        return { ...prev, schedules, assignments: dropUnusedTags({ ...prev, schedules }) };
      });
      notify('Schedule slot removed.', 'info');
    },
    [notify]
  );

  const deleteTeacherSchedule = useCallback((teacherIds: string | string[], gradeLevel?: string) => {
    const ids = new Set(Array.isArray(teacherIds) ? teacherIds : [teacherIds, activeTerm]);
    setState((prev) => {
      const schedules = prev.schedules.filter((s) => !(ids.has(s.teacherId) && (!gradeLevel || s.gradeLevel === gradeLevel) && scheduleTerm(prev, s) === activeTerm));
      const cleared = new Set([...ids].filter((id) => !schedules.some((s) => s.teacherId === id)));
      const noTermClass = new Set([...ids].filter((id) => !schedules.some((s) => s.teacherId === id && scheduleTerm(prev, s) === activeTerm)));
      return {
        ...prev,
        schedules,
        assignments: dropUnusedTags({ ...prev, schedules }),
        itlPosts: prev.itlPosts.filter((p) => !(noTermClass.has(p.teacherId) && itlTerm(prev, p) === activeTerm)),
        itlMinutes: Object.fromEntries(Object.entries(prev.itlMinutes ?? {}).filter(([k]) => !cleared.has(k.split('|')[0]))),
      };
    });
    notify('Schedule deleted.', 'info');
  }, [notify, activeTerm]);

  const setItlMinutes = useCallback((key: string, value: string) => {
    setState((prev) => ({ ...prev, itlMinutes: { ...prev.itlMinutes, [key]: value } }));
  }, []);

  const importScheduleEntries = useCallback(
    (entries: Array<Omit<ScheduleEntry, 'id' | 'uploadedBy' | 'updatedAt'>>) => {
      const actor = getActorInfo();
      const now = new Date().toISOString();
      const created: ScheduleEntry[] = entries.map((e, i) => ({
        termId: activeTerm,
        ...e,
        id: `sch-imp-${Date.now()}-${i}`,
        uploadedBy: actor.actorName,
        updatedAt: now,
      }));
      setState((prev) => ({
        ...prev,
        schedules: [...prev.schedules, ...created],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Uploaded Class Schedule',
          category: 'schedule',
          details: `Uploaded ${created.length} class schedule slots — synced to assigned teachers.`,
        }),
      }));
      notify(`Uploaded ${created.length} schedule entries.`);
      return created.length;
    },
    [getActorInfo, notify, activeTerm]
  );

  const updateScheduleEntry = useCallback(
    (
      id: string,
      patch: Partial<Omit<ScheduleEntry, 'id' | 'uploadedBy' | 'updatedAt'>>
    ) => {
      setState((prev) => ({
        ...prev,
        schedules: prev.schedules.map((s) =>
          s.id === id ? { ...s, ...patch, tagged: false, updatedAt: new Date().toISOString() } : s
        ),
      }));
      notify('Schedule entry updated.');
    },
    [notify]
  );

  const addAdminLoad = useCallback(
    (payload: Omit<AdminLoadEntry, 'id'>) => {
      setState((prev) => ({
        ...prev,
        adminLoads: [...prev.adminLoads, { ...payload, id: `al-${Date.now()}` }],
      }));
      notify('Admin designation added to ITL.');
    },
    [notify]
  );

  const updateAdminLoad = useCallback(
    (id: string, patch: Partial<Omit<AdminLoadEntry, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        adminLoads: prev.adminLoads.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }));
    },
    []
  );

  const deleteAdminLoad = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        adminLoads: prev.adminLoads.filter((a) => a.id !== id),
      }));
      notify('Admin designation removed.', 'info');
    },
    [notify]
  );

  // Sync blank/missing scores in Class Record -> Learner Portal Lacking Activities
  const syncLackingFromClassRecord = useCallback(
    (assignmentId: string, termId: TermId) => {
      if (isTermLocked(termId)) {
        return { ok: false, error: `${termId} is closed by Admin.` };
      }
      const asgn = state.assignments.find((a) => a.id === assignmentId);
      if (!asgn) return { ok: false, error: 'Class not found.' };
      const termAssessments = state.assessments.filter(
        (a) => a.assignmentId === assignmentId && a.termId === termId
      );
      if (termAssessments.length === 0) {
        return { ok: false, error: `No ${termId} assignments in this class record yet.` };
      }
      const learners = state.learners.filter((l) => l.sectionId === asgn.sectionId);
      const actor = getActorInfo();
      const nowIso = new Date().toISOString();
      const defaultDue = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

      let created = 0;
      let cleared = 0;

      setState((prev) => {
        const nextLacking = [...prev.lackingItems];
        for (const learner of learners) {
          for (const asmt of termAssessments) {
            const label = `${asmt.category}: ${asmt.title}`;
            const scoreEntry = prev.scores.find(
              (s) => s.assessmentId === asmt.id && s.learnerId === learner.id
            );
            const hasScore = scoreEntry !== undefined && scoreEntry.score !== null;
            const existingIdx = nextLacking.findIndex(
              (lk) =>
                lk.assignmentId === assignmentId &&
                lk.termId === termId &&
                lk.learnerId === learner.id &&
                lk.title === label
            );

            if (!hasScore) {
              if (existingIdx === -1) {
                nextLacking.unshift({
                  id: `lk-sync-${asmt.id}-${learner.id}-${Date.now()}`,
                  assignmentId,
                  termId,
                  learnerId: learner.id,
                  title: label,
                  status: 'released',
                  dueDate: defaultDue,
                  updatedAt: nowIso,
                  updatedBy: actor.actorName,
                });
                created += 1;
              } else if (nextLacking[existingIdx].status === 'cleared') {
                nextLacking[existingIdx] = {
                  ...nextLacking[existingIdx],
                  status: 'released',
                  updatedAt: nowIso,
                  updatedBy: actor.actorName,
                };
                created += 1;
              }
            } else if (existingIdx !== -1 && nextLacking[existingIdx].status !== 'cleared') {
              nextLacking[existingIdx] = {
                ...nextLacking[existingIdx],
                status: 'cleared',
                updatedAt: nowIso,
                updatedBy: actor.actorName,
              };
              cleared += 1;
            }
          }
        }

        return {
          ...prev,
          lackingItems: nextLacking,
          activityLogs: appendLog(prev, {
            ...actor,
            action: 'Synced Lacking Activities',
            category: 'grading',
            termId,
            sectionId: asgn.sectionId,
            subjectId: asgn.subjectId,
            details: `Synced Class Record missing scores to Learner Portal (${created} released, ${cleared} cleared).`,
          }),
        };
      });

      if (created === 0 && cleared === 0) {
        notify('All missing scores are already synced with Learner Portals.', 'info');
      } else {
        notify(`Synced to Learner Portals: ${created} lacking released, ${cleared} cleared.`);
      }
      return { ok: true, created, cleared };
    },
    [isTermLocked, state.assignments, state.assessments, state.learners, getActorInfo, notify]
  );

  // Attendance
  const setAttendanceStatus = useCallback(
    (
      assignmentId: string,
      termId: TermId,
      date: string,
      learnerId: string,
      status: AttendanceStatus,
      note?: string
    ) => {
      setState((prev) => {
        const idx = prev.attendance.findIndex(
          (a) =>
            a.assignmentId === assignmentId &&
            a.date === date &&
            a.learnerId === learnerId
        );
        const next = [...prev.attendance];
        const entry = {
          id: idx !== -1 ? next[idx].id : `att-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          assignmentId,
          termId,
          date,
          learnerId,
          status,
          note: note !== undefined ? note : idx !== -1 ? next[idx].note : undefined,
        };
        if (idx !== -1) next[idx] = entry;
        else next.push(entry);
        return { ...prev, attendance: next };
      });
    },
    []
  );

  const clearAttendanceDay = useCallback(
    (assignmentId: string, date: string) => {
      setState((prev) => ({
        ...prev,
        attendance: prev.attendance.filter(
          (a) => !(a.assignmentId === assignmentId && a.date === date)
        ),
      }));
      notify(`Cleared attendance entries for ${date}.`, 'info');
    },
    [notify]
  );

  const bulkMarkPresent = useCallback(
    (assignmentId: string, termId: TermId, dates: string[], learnerIds: string[]) => {
      let added = 0;
      setState((prev) => {
        const existingKeys = new Set(
          prev.attendance
            .filter((a) => a.assignmentId === assignmentId)
            .map((a) => `${a.date}::${a.learnerId}`)
        );
        const additions = [...prev.attendance];
        for (const d of dates) {
          for (const lid of learnerIds) {
            const key = `${d}::${lid}`;
            if (!existingKeys.has(key)) {
              existingKeys.add(key);
              additions.push({
                id: `att-bulk-${d}-${lid}-${Math.random().toString(36).slice(2, 6)}`,
                assignmentId,
                termId,
                date: d,
                learnerId: lid,
                status: 'P',
              });
              added += 1;
            }
          }
        }
        return { ...prev, attendance: additions };
      });
      if (added > 0) {
        notify(`Marked ${added} blank entries Present (saved Late/Absent/Excused kept).`);
      } else {
        notify('No blank entries left to fill for this range.', 'info');
      }
      return added;
    },
    [notify]
  );

  const toggleFaceRegistered = useCallback(
    (learnerId: string) => {
      setState((prev) => {
        const exists = prev.faceRegisteredIds.includes(learnerId);
        return {
          ...prev,
          faceRegisteredIds: exists
            ? prev.faceRegisteredIds.filter((id) => id !== learnerId)
            : [...prev.faceRegisteredIds, learnerId],
        };
      });
    },
    []
  );

  const recordFaceScan = useCallback(
    (learnerId: string, sectionName: string, photoDataUrl?: string) => {
      const learner = state.learners.find((l) => l.id === learnerId);
      if (!learner) return;
      const now = new Date();
      setState((prev) => ({
        ...prev,
        faceScans: [
          {
            id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            learnerId,
            learnerName: `${learner.lastName}, ${learner.firstName}`,
            date: now.toLocaleDateString('en-CA'),
            time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            sectionName,
            photoDataUrl,
          },
          ...prev.faceScans,
        ].slice(0, 200),
      }));
    },
    [state.learners]
  );

  // Monitoring
  const addAnecdotalRecord = useCallback(
    (payload: Omit<AnecdotalRecord, 'id' | 'recordedBy'>) => {
      const actor = getActorInfo();
      const rec: AnecdotalRecord = {
        ...payload,
        id: `anec-${Date.now()}`,
        recordedBy: actor.actorName,
      };
      setState((prev) => ({
        ...prev,
        anecdotalRecords: [rec, ...prev.anecdotalRecords],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Logged Anecdotal Record',
          category: 'monitoring',
          termId: payload.termId,
          sectionId: payload.sectionId,
          details: `Recorded ${payload.type} note: "${payload.title}".`,
        }),
      }));
      notify('Anecdotal record saved.');
    },
    [getActorInfo, notify]
  );

  const toggleAnecdotalStatus = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      anecdotalRecords: prev.anecdotalRecords.map((r) =>
        r.id === id ? { ...r, status: r.status === 'open' ? 'resolved' : 'open' } : r
      ),
    }));
  }, []);

  const deleteAnecdotalRecord = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        anecdotalRecords: prev.anecdotalRecords.filter((r) => r.id !== id),
      }));
      notify('Anecdotal record deleted.', 'info');
    },
    [notify]
  );

  const addBehaviorRecord = useCallback(
    (payload: Omit<BehaviorRecord, 'id' | 'recordedBy'>) => {
      const actor = getActorInfo();
      const rec: BehaviorRecord = {
        ...payload,
        id: `beh-${Date.now()}`,
        recordedBy: actor.actorName,
      };
      setState((prev) => ({
        ...prev,
        behaviorRecords: [rec, ...prev.behaviorRecords],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Logged Behavior Rating',
          category: 'monitoring',
          termId: payload.termId,
          sectionId: payload.sectionId,
          details: `${payload.coreValue}: ${payload.rating}.`,
        }),
      }));
      notify('Behavior observation saved.');
    },
    [getActorInfo, notify]
  );

  const deleteBehaviorRecord = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        behaviorRecords: prev.behaviorRecords.filter((r) => r.id !== id),
      }));
      notify('Behavior entry removed.', 'info');
    },
    [notify]
  );

  const addGuidanceReport = useCallback(
    (payload: Omit<GuidanceReport, 'id'>) => {
      const actor = getActorInfo();
      const rep: GuidanceReport = { ...payload, id: `gui-${Date.now()}` };
      setState((prev) => ({
        ...prev,
        guidanceReports: [rep, ...prev.guidanceReports],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Filed Guidance Report',
          category: 'monitoring',
          termId: payload.termId,
          sectionId: payload.sectionId,
          details: `Guidance referral logged: ${payload.concern}`,
        }),
      }));
      notify('Guidance report filed.');
    },
    [getActorInfo, notify]
  );

  const updateGuidanceStatus = useCallback(
    (id: string, status: GuidanceReport['status'], counselorNotes?: string) => {
      setState((prev) => ({
        ...prev,
        guidanceReports: prev.guidanceReports.map((r) =>
          r.id === id
            ? {
                ...r,
                status,
                counselorNotes: counselorNotes !== undefined ? counselorNotes : r.counselorNotes,
              }
            : r
        ),
      }));
      notify('Guidance report updated.');
    },
    [notify]
  );

  const deleteGuidanceReport = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        guidanceReports: prev.guidanceReports.filter((r) => r.id !== id),
      }));
      notify('Guidance report removed.', 'info');
    },
    [notify]
  );

  // Tools
  const addSchoolEvent = useCallback(
    (payload: Omit<SchoolEvent, 'id'>) => {
      setState((prev) => ({
        ...prev,
        schoolEvents: [...prev.schoolEvents, { ...payload, id: `evt-${Date.now()}` }],
      }));
      notify('School event added to calendar.');
    },
    [notify]
  );

  const deleteSchoolEvent = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      schoolEvents: prev.schoolEvents.filter((e) => e.id !== id),
    }));
  }, []);

  const addHoliday = useCallback(
    (payload: Omit<HolidayEntry, 'id'>) => {
      setState((prev) => ({
        ...prev,
        holidays: [
          ...prev.holidays,
          { noClass: true, ...payload, id: `hol-${Date.now()}` },
        ].sort((a, b) => a.date.localeCompare(b.date)),
      }));
      notify('Holiday saved and synced to all calendars.');
    },
    [notify]
  );

  const updateHoliday = useCallback(
    (id: string, patch: Partial<Omit<HolidayEntry, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        holidays: prev.holidays
          .map((h) => (h.id === id ? { ...h, ...patch } : h))
          .sort((a, b) => a.date.localeCompare(b.date)),
      }));
      notify('Holiday updated.');
    },
    [notify]
  );

  const deleteHoliday = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        holidays: prev.holidays.filter((h) => h.id !== id),
      }));
      notify('Holiday removed.', 'info');
    },
    [notify]
  );

  const restoreDefaultPhHolidays = useCallback(() => {
    const seed = createSeedState();
    setState((prev) => ({
      ...prev,
      holidays: seed.holidays,
      depEdCalendar: seed.depEdCalendar ?? [],
    }));
    notify('Default PH holidays & DepEd academic calendar restored.');
  }, [notify]);

  const addDepEdCalendarEntry = useCallback(
    (payload: Omit<DepEdCalendarEntry, 'id'>) => {
      setState((prev) => ({
        ...prev,
        depEdCalendar: [
          ...(prev.depEdCalendar ?? []),
          { ...payload, id: `deped-${Date.now()}` },
        ].sort((a, b) => a.startDate.localeCompare(b.startDate)),
      }));
      notify('DepEd academic calendar entry added.');
    },
    [notify]
  );

  const deleteDepEdCalendarEntry = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        depEdCalendar: (prev.depEdCalendar ?? []).filter((e) => e.id !== id),
      }));
      notify('DepEd calendar entry removed.', 'info');
    },
    [notify]
  );

  const submitAttendanceToLis = useCallback(
    (
      payload: Omit<
        AttendanceSubmission,
        'id' | 'submittedBy' | 'submittedByName' | 'submittedAt' | 'status'
      >
    ) => {
      const actor = getActorInfo();
      const now = new Date().toISOString();
      setState((prev) => {
        const list = prev.attendanceSubmissions ?? [];
        const existingIdx = list.findIndex(
          (s) =>
            s.sectionId === payload.sectionId &&
            s.assignmentId === payload.assignmentId &&
            s.monthKey === payload.monthKey
        );
        const nextEntry: AttendanceSubmission = {
          ...payload,
          id: existingIdx >= 0 ? list[existingIdx].id : `att-sub-${Date.now()}`,
          submittedBy: actor.actorId,
          submittedByName: actor.actorName,
          submittedAt: now,
          status: 'submitted',
        };
        const updated =
          existingIdx >= 0
            ? list.map((s, i) => (i === existingIdx ? nextEntry : s))
            : [nextEntry, ...list];
        const secName = prev.sections.find((s) => s.id === payload.sectionId)?.name ?? 'Section';
        return {
          ...prev,
          attendanceSubmissions: updated,
          activityLogs: [
            {
              id: `log-${Date.now()}`,
              timestamp: now,
              actorName: actor.actorName,
              actorRole: actor.actorRole,
              actorId: actor.actorId,
              category: 'monitoring',
              action: `Submitted ${payload.monthKey} attendance to LIS / Admin`,
              details: `Section: ${secName} · Present: ${payload.summary.present}, Absent: ${payload.summary.absent}`,
              termId: payload.termId,
              sectionId: payload.sectionId,
            },
            ...prev.activityLogs,
          ],
        };
      });
      const month = new Date(`${payload.monthKey}-01T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      const asgn = state.assignments.find((a) => a.id === payload.assignmentId);
      const subject = (asgn && getSubjectById(asgn.subjectId)?.title) || 'Whole Day';
      notify(`${month} attendance submitted: ${subject}, Section ${getSectionName(payload.sectionId)}.`, 'success');
    },
    [getActorInfo, notify, state.assignments, getSubjectById, getSectionName]
  );

  // Removes the submitted sheet only. Daily attendance marks are not touched.
  const deleteAttendanceSubmissions = useCallback((ids: string[]) => {
    setState((prev) => ({ ...prev, attendanceSubmissions: (prev.attendanceSubmissions ?? []).filter((s) => !ids.includes(s.id)) }));
  }, []);

  const verifyAttendanceSubmission = useCallback(
    (id: string, remarks?: string) => {
      const actor = getActorInfo();
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        attendanceSubmissions: (prev.attendanceSubmissions ?? []).map((s) =>
          s.id === id
            ? {
                ...s,
                status: 'verified',
                verifiedBy: actor.actorName,
                verifiedAt: now,
                remarks: remarks?.trim() || s.remarks,
              }
            : s
        ),
      }));
      notify('Attendance submission marked verified.');
    },
    [getActorInfo, notify]
  );

  const submitDll = useCallback(
    (payload: {
      teacherId: string;
      termId: TermId;
      weekNumber: number;
      subjectCode?: string;
      topic: string;
      fileLink?: string;
    }) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const teacherName =
          prev.teachers.find((t) => t.id === payload.teacherId)?.name ?? 'Teacher';
        const list = prev.dllSubmissions ?? [];
        const existingIdx = list.findIndex(
          (d) =>
            d.teacherId === payload.teacherId &&
            d.termId === payload.termId &&
            d.weekNumber === payload.weekNumber
        );
        const entry: DllSubmission = {
          id: existingIdx >= 0 ? list[existingIdx].id : `dll-${Date.now()}`,
          teacherId: payload.teacherId,
          teacherName,
          termId: payload.termId,
          weekNumber: payload.weekNumber,
          subjectCode: payload.subjectCode?.trim() || undefined,
          topic: payload.topic.trim(),
          fileLink: payload.fileLink?.trim() || undefined,
          submittedAt: now,
          status: 'submitted',
        };
        const updated =
          existingIdx >= 0
            ? list.map((d, i) => (i === existingIdx ? entry : d))
            : [entry, ...list];
        return {
          ...prev,
          dllSubmissions: updated,
          // Auto-clear reminders for this teacher + term + week
          dllReminders: (prev.dllReminders ?? []).filter(
            (r) =>
              !(
                r.teacherId === payload.teacherId &&
                r.termId === payload.termId &&
                r.weekNumber === payload.weekNumber
              )
          ),
        };
      });
      notify(`DLL Week ${payload.weekNumber} (${payload.termId}) submitted!`);
    },
    [notify]
  );

  const setDllStatus = useCallback(
    (teacherId: string, termId: TermId, weekNumber: number, status: DllSubmission['status'] | 'none') => {
      const actor = getActorInfo();
      const same = (d: { teacherId: string; termId: TermId; weekNumber: number }) =>
        d.teacherId === teacherId && d.termId === termId && d.weekNumber === weekNumber;
      setState((prev) => {
        const rest = (prev.dllSubmissions ?? []).filter((d) => !same(d));
        const entry: DllSubmission = {
          id: `dll-${teacherId}-${termId}-w${weekNumber}`,
          teacherId,
          teacherName: prev.teachers.find((t) => t.id === teacherId)?.name ?? 'Teacher',
          termId,
          weekNumber,
          topic: 'Hard copy',
          submittedAt: new Date().toISOString(),
          status: status === 'none' ? 'submitted' : status,
          reviewedBy: actor.actorName,
        };
        return {
          ...prev,
          dllSubmissions: status === 'none' ? rest : [entry, ...rest],
          dllReminders: status === 'none' || status === 'returned' ? prev.dllReminders : (prev.dllReminders ?? []).filter((r) => !same(r)),
        };
      });
      notify('DLL status saved. The teacher will see it on the dashboard.');
    },
    [getActorInfo, notify]
  );

  const reviewDllSubmission = useCallback(
    (id: string, remarks?: string) => {
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        dllSubmissions: (prev.dllSubmissions ?? []).map((d) =>
          d.id === id
            ? {
                ...d,
                status: 'reviewed',
                reviewedBy: actor.actorName,
                remarks: remarks?.trim() || d.remarks,
              }
            : d
        ),
      }));
      notify('DLL marked as reviewed.');
    },
    [getActorInfo, notify]
  );

  const notifyMissingDllTeachers = useCallback(
    (termId: TermId, weekNumber: number, teacherIds: string[]) => {
      if (teacherIds.length === 0) return;
      const actor = getActorInfo();
      const now = new Date().toISOString();
      setState((prev) => {
        const existing = prev.dllReminders ?? [];
        const kept = existing.filter(
          (r) => !(r.termId === termId && r.weekNumber === weekNumber && teacherIds.includes(r.teacherId))
        );
        const created: DllReminder[] = teacherIds.map((tid) => ({
          id: `dll-rem-${tid}-${termId}-w${weekNumber}-${Date.now()}`,
          teacherId: tid,
          termId,
          weekNumber,
          sentByName: actor.actorName,
          sentAt: now,
          message: `Please submit your Daily Lesson Log (DLL) for ${termId} · Week ${weekNumber}.`,
        }));
        return {
          ...prev,
          dllReminders: [...created, ...kept],
        };
      });
      notify(
        `Sent DLL reminder (${termId} · Week ${weekNumber}) to ${teacherIds.length} teacher(s).`,
        'info'
      );
    },
    [getActorInfo, notify]
  );

  const sendFacultyChatMessage = useCallback(
    (payload: { channelType: 'group' | 'dm'; peerKey: string; text: string; image?: string }) => {
      const trimmed = payload.text.trim();
      if (!trimmed && !payload.image) return;
      const actor = getActorInfo();
      const msg: FacultyChatMessage = {
        ...(payload.image ? { image: payload.image } : {}),
        id: `fchat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        channelType: payload.channelType,
        peerKey: payload.peerKey,
        senderId: actor.actorId,
        senderName: actor.actorName,
        senderRole: actor.actorRole,
        text: trimmed,
        timestamp: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        facultyChatMessages: [...(prev.facultyChatMessages ?? []), msg],
      }));
    },
    [getActorInfo]
  );

  const submitMedicalRequest = useCallback(
    (payload: {
      learnerId: string;
      complaint: string;
      medicineRequested: string;
      urgency: MedicalUrgency;
      notes?: string;
    }) => {
      const actor = getActorInfo();
      const now = new Date().toISOString();
      setState((prev) => {
        const learner = prev.learners.find((l) => l.id === payload.learnerId);
        const sectionName =
          prev.sections.find((s) => s.id === learner?.sectionId)?.name ?? 'Section';
        const req: MedicalRequest = {
          id: `med-${Date.now()}`,
          learnerId: payload.learnerId,
          learnerName: learner ? `${learner.firstName} ${learner.lastName}` : 'Learner',
          sectionId: learner?.sectionId ?? '',
          sectionName,
          requestedById: actor.actorId,
          requestedByName: actor.actorName,
          complaint: payload.complaint.trim(),
          medicineRequested: payload.medicineRequested.trim(),
          urgency: payload.urgency,
          notes: payload.notes?.trim() || undefined,
          status: 'pending',
          createdAt: now,
        };
        return {
          ...prev,
          medicalRequests: [req, ...(prev.medicalRequests ?? [])],
        };
      });
      notify('Medical / medicine request sent to Clinic / Admin.');
    },
    [getActorInfo, notify]
  );

  const updateMedicalRequestStatus = useCallback(
    (id: string, status: MedicalRequestStatus, actionTaken?: string) => {
      const actor = getActorInfo();
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        medicalRequests: (prev.medicalRequests ?? []).map((m) =>
          m.id === id
            ? {
                ...m,
                status,
                handledByName: actor.actorName,
                handledAt: now,
                actionTaken: actionTaken?.trim() || m.actionTaken,
              }
            : m
        ),
      }));
      notify('Medical request status updated.');
    },
    [getActorInfo, notify]
  );

  const runAutoAttendanceSubmit = useCallback(
    (monthKeyOverride?: string): number => {
      const today = new Date();
      const targetMonthKey =
        monthKeyOverride ?? `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
      let count = 0;
      const now = new Date().toISOString();
      setState((prev) => {
        const list = prev.attendanceSubmissions ?? [];
        const existingKeys = new Set(
          list.map((s) => `${s.assignmentId}::${s.monthKey}`)
        );
        const created: AttendanceSubmission[] = [];
        onePerSection(prev.advisers)
          .map((adv) => ({ id: dailyId(adv.sectionId), sectionId: adv.sectionId }))
          .forEach((a) => {
            const k = `${a.id}::${targetMonthKey}`;
            if (existingKeys.has(k) || sectionSubmission(prev, a.sectionId, targetMonthKey)) return;
            const secLearners = prev.learners.filter((l) => l.sectionId === a.sectionId);
            const monthRecords = prev.attendance.filter(
              (r) => r.assignmentId === a.id && r.date.startsWith(targetMonthKey)
            );
            if (monthRecords.length === 0) return; // nothing to submit, so a deleted empty sheet stays deleted
            let present = 0;
            let late = 0;
            let excused = 0;
            let absent = 0;
            monthRecords.forEach((r) => {
              if (r.status === 'P') present += 1;
              else if (r.status === 'L') late += 1;
              else if (r.status === 'E') excused += 1;
              else if (r.status === 'A') absent += 1;
            });
            created.push({
              id: `att-auto-${a.id}-${targetMonthKey}`,
              sectionId: a.sectionId,
              assignmentId: a.id,
              monthKey: targetMonthKey,
              termId: activeTerm,
              submittedBy: 'system',
              submittedByName: 'Auto-Submit (Deadline)',
              submittedAt: now,
              status: 'submitted',
              autoSubmitted: true,
              remarks: `Automatically submitted on ${targetMonthKey} deadline.`,
              summary: {
                present,
                late,
                excused,
                absent,
                droppedOrTransferred: 0,
                totalLearners: secLearners.length,
              },
            });
          });
        if (created.length === 0) return prev;
        count = created.length;
        return {
          ...prev,
          attendanceSubmissions: [...created, ...list],
        };
      });
      // Pop-up only for the manual "Run Auto-Submit Now" button, not the on-load check.
      if (count > 0 && !monthKeyOverride) {
        notify(`Auto-submitted ${count} unsubmitted attendance sheet(s) for ${targetMonthKey}.`, 'info');
      }
      return count;
    },
    [activeTerm, notify]
  );

  // Automatic deadline check on mount (default 30th of the month)
  useEffect(() => {
    const deadlineDay = state.meta.attendanceDeadlineDay ?? 30;
    const autoEnabled = state.meta.attendanceAutoSubmit !== false;
    if (!autoEnabled) return;
    const today = new Date();
    if (today.getDate() > deadlineDay) {
      const mk = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
      const hasMissing = state.advisers.some((a) => !sectionSubmission(state, a.sectionId, mk));
      if (hasMissing) {
        runAutoAttendanceSubmit(mk);
      }
    }
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveNotebookEntry = useCallback(
    (payload: { id?: string; title: string; body: string; category: string; pinned?: boolean }) => {
      const actor = getActorInfo();
      const now = new Date().toISOString();
      setState((prev) => {
        if (payload.id) {
          return {
            ...prev,
            notebookEntries: prev.notebookEntries.map((n) =>
              n.id === payload.id
                ? {
                    ...n,
                    title: payload.title,
                    body: payload.body,
                    category: payload.category,
                    pinned: payload.pinned ?? n.pinned,
                    updatedAt: now,
                  }
                : n
            ),
          };
        }
        const entry: NotebookEntry = {
          id: `note-${Date.now()}`,
          ownerId: actor.actorId,
          title: payload.title.trim() || 'Untitled Note',
          body: payload.body,
          category: payload.category || 'General',
          pinned: Boolean(payload.pinned),
          updatedAt: now,
        };
        return { ...prev, notebookEntries: [entry, ...prev.notebookEntries] };
      });
      notify('Notebook note saved.');
    },
    [getActorInfo, notify]
  );

  const togglePinNotebook = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notebookEntries: prev.notebookEntries.map((n) =>
        n.id === id ? { ...n, pinned: !n.pinned } : n
      ),
    }));
  }, []);

  const deleteNotebookEntry = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        notebookEntries: prev.notebookEntries.filter((n) => n.id !== id),
      }));
      notify('Note deleted.', 'info');
    },
    [notify]
  );

  // Management
  const addLabInventoryItem = useCallback(
    (payload: Omit<LabInventoryItem, 'id'>) => {
      const actor = getActorInfo();
      const item: LabInventoryItem = { ...payload, id: `inv-${Date.now()}` };
      setState((prev) => ({
        ...prev,
        labInventory: [item, ...prev.labInventory],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Added Lab Inventory Item',
          category: 'settings',
          details: `Added ${item.assetTag} — ${item.name} (${item.labRoom}).`,
        }),
      }));
      notify('Inventory item added.');
    },
    [getActorInfo, notify]
  );

  const updateLabInventoryItem = useCallback(
    (id: string, patch: Partial<LabInventoryItem>) => {
      setState((prev) => ({
        ...prev,
        labInventory: prev.labInventory.map((i) => (i.id === id ? { ...i, ...patch } : i)),
      }));
      notify('Inventory updated.');
    },
    [notify]
  );

  const deleteLabInventoryItem = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        labInventory: prev.labInventory.filter((i) => i.id !== id),
      }));
      notify('Inventory item removed.', 'info');
    },
    [notify]
  );

  const updateSignatory = useCallback(
    (id: string, patch: Partial<Signatory>) => {
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        signatories: prev.signatories.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        meta:
          patch.name && prev.signatories.find((s) => s.id === id)?.role === 'School Principal'
            ? { ...prev.meta, principalName: patch.name }
            : prev.meta,
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Updated Signatory',
          category: 'settings',
          details: `Updated signatory record (${patch.name ?? id}).`,
        }),
      }));
      notify('Signatory updated.');
    },
    [getActorInfo, notify]
  );

  const addSignatory = useCallback(
    (payload: Omit<Signatory, 'id'>) => {
      setState((prev) => ({
        ...prev,
        signatories: [...prev.signatories, { ...payload, id: `sig-${Date.now()}` }],
      }));
      notify('Signatory added.');
    },
    [notify]
  );

  const recordGeneratedForm = useCallback(
    (payload: Omit<GeneratedFormRecord, 'id' | 'generatedAt' | 'generatedBy'>) => {
      const actor = getActorInfo();
      const rec: GeneratedFormRecord = {
        ...payload,
        id: `gf-${Date.now()}`,
        generatedBy: actor.actorName,
        generatedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        generatedForms: [rec, ...prev.generatedForms].slice(0, 120),
        activityLogs: appendLog(prev, {
          ...actor,
          action: `Generated ${payload.formType}`,
          category: 'report',
          termId: payload.termId,
          sectionId: payload.sectionId,
          details: payload.title,
        }),
      }));
    },
    [getActorInfo]
  );

  const acknowledgeReportCard = useCallback(
    (learnerId: string, termId: TermId, guardianName: string) => {
      const learner = state.learners.find((l) => l.id === learnerId);
      setState((prev) => {
        const filtered = prev.parentAcknowledgements.filter(
          (a) => !(a.learnerId === learnerId && a.termId === termId)
        );
        return {
          ...prev,
          parentAcknowledgements: [
            ...filtered,
            {
              learnerId,
              termId,
              guardianName: guardianName.trim() || learner?.guardianName || 'Parent / Guardian',
              acknowledgedAt: new Date().toISOString(),
            },
          ],
          activityLogs: appendLog(prev, {
            actorId: learnerId,
            actorName: guardianName.trim() || learner?.guardianName || 'Parent / Guardian',
            actorRole: 'learner',
            action: 'Parent Acknowledged Card',
            category: 'learner',
            termId,
            sectionId: learner?.sectionId,
            details: `Parent/guardian acknowledged ${termId} report card for ${
              learner ? `${learner.lastName}, ${learner.firstName}` : 'learner'
            }.`,
          }),
        };
      });
      notify(`${termId} report card acknowledged.`);
    },
    [state.learners, notify]
  );

  const importClassRecordBatch = useCallback(
    (payload: {
      assignmentId: string;
      termId: TermId;
      columns: Array<{
        tempId: string;
        existingAssessmentId?: string;
        category: ComponentCategory;
        title: string;
        maxScore: number;
        date: string;
      }>;
      scores: Array<{ colTempId: string; learnerId: string; score: number }>;
      overwriteExisting: boolean;
    }) => {
      if (isTermLocked(payload.termId)) {
        return { ok: false, error: `${payload.termId} is currently locked by Admin.` };
      }
      const asgn = state.assignments.find((a) => a.id === payload.assignmentId);
      if (!asgn) {
        return { ok: false, error: 'Selected class assignment was not found.' };
      }
      const actor = getActorInfo();
      const now = new Date().toISOString();
      const colToAssessmentId = new Map<string, string>();
      const newAssessments: Assessment[] = [];
      payload.columns.forEach((col, idx) => {
        if (col.existingAssessmentId) {
          colToAssessmentId.set(col.tempId, col.existingAssessmentId);
        } else {
          const newId = `as-xl-${Date.now()}-${idx}`;
          colToAssessmentId.set(col.tempId, newId);
          newAssessments.push({
            id: newId,
            assignmentId: payload.assignmentId,
            termId: payload.termId,
            category: col.category,
            title: col.title.trim() || `${col.category} ${idx + 1}`,
            maxScore: Math.max(1, col.maxScore),
            date: col.date || now.slice(0, 10),
          });
        }
      });

      let importedCount = 0;
      setState((prev) => {
        const scoreMap = new Map<string, number>();
        prev.scores.forEach((s, idx) => {
          scoreMap.set(`${s.assessmentId}::${s.learnerId}`, idx);
        });
        const nextScores = [...prev.scores];
        for (const item of payload.scores) {
          const asmtId = colToAssessmentId.get(item.colTempId);
          if (!asmtId) continue;
          const key = `${asmtId}::${item.learnerId}`;
          const existingIdx = scoreMap.get(key);
          if (existingIdx !== undefined) {
            if (!payload.overwriteExisting && nextScores[existingIdx].score !== null) {
              continue;
            }
            nextScores[existingIdx] = {
              ...nextScores[existingIdx],
              score: item.score,
              updatedAt: now,
              updatedBy: actor.actorId,
            };
          } else {
            scoreMap.set(key, nextScores.length);
            nextScores.push({
              assessmentId: asmtId,
              learnerId: item.learnerId,
              score: item.score,
              updatedAt: now,
              updatedBy: actor.actorId,
            });
          }
          importedCount += 1;
        }
        const subCode = prev.subjects.find((s) => s.id === asgn.subjectId)?.code ?? 'SUBJ';
        const secName = getSectionName(asgn.sectionId);
        return {
          ...prev,
          assessments: [...prev.assessments, ...newAssessments],
          scores: nextScores,
          activityLogs: appendLog(prev, {
            ...actor,
            action: 'Imported Excel Class Record',
            category: 'grading',
            termId: payload.termId,
            sectionId: asgn.sectionId,
            subjectId: asgn.subjectId,
            details: `Imported ${importedCount} score(s) and created ${newAssessments.length} new column(s) for ${secName} · ${subCode} (${payload.termId}).`,
          }),
        };
      });

      notify(
        `Imported ${importedCount} score(s)${
          newAssessments.length > 0 ? ` and ${newAssessments.length} new assignment(s)` : ''
        }.`,
        'success'
      );
      return {
        ok: true,
        createdAssessments: newAssessments.length,
        importedScores: importedCount,
      };
    },
    [state.assignments, isTermLocked, getActorInfo, getSectionName, notify]
  );

  const postTeacherItl = useCallback(
    (teacherId: string, remarks?: string) => {
      const actor = getActorInfo();
      const targetTeacher = state.teachers.find((t) => t.id === teacherId);
      const tName = targetTeacher?.name ?? 'Teacher';
      const actorTeacher = state.teachers.find((t) => t.id === actor.actorId);
      const actorRoleLabel =
        actor.actorRole === 'admin'
          ? 'School Admin'
          : [
              actorTeacher?.gradeLeaderLevel ? `${actorTeacher.gradeLeaderLevel} Leader` : null,
              actorTeacher?.isShsCoordinator ? 'SHS Coordinator' : null,
            ]
              .filter(Boolean)
              .join(' / ') || 'Grade Leader';

      const rec: ItlPostRecord = {
        teacherId,
        gradeLevel: targetTeacher?.gradeLeaderLevel || actorTeacher?.gradeLeaderLevel || 'SHS',
        status: 'posted',
        termId: activeTerm,
        postedById: actor.actorId,
        postedByName: actor.actorName,
        postedByRole: actorRoleLabel,
        postedAt: new Date().toISOString(),
        remarks: remarks?.trim() || undefined,
      };

      setState((prev) => ({
        ...prev,
        itlPosts: [
          ...prev.itlPosts.filter((p) => p.teacherId !== teacherId || itlTerm(prev, p) !== activeTerm),
          rec,
        ],
        generatedForms: [
          {
            id: `gf-${Date.now()}`,
            formType: 'ITL Form',
            title: `Posted ITL · ${tName}`,
            generatedBy: actor.actorName,
            generatedAt: new Date().toISOString(),
          },
          ...prev.generatedForms,
        ],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Posted Teacher ITL',
          category: 'schedule',
          details: `Posted Individual Teaching Load (ITL) for ${tName}. Now visible in teacher account.`,
        }),
      }));
      notify(`ITL posted to ${tName}'s account.`, 'success');
    },
    [state.teachers, getActorInfo, notify, activeTerm]
  );

  const unpostTeacherItl = useCallback(
    (teacherId: string) => {
      const actor = getActorInfo();
      const tName = getTeacherName(teacherId);
      setState((prev) => ({
        ...prev,
        itlPosts: prev.itlPosts.map((p) =>
          p.teacherId === teacherId && itlTerm(prev, p) === activeTerm ? { ...p, status: 'draft' as const } : p
        ),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Reverted ITL to Draft',
          category: 'schedule',
          details: `Moved ${tName}'s ITL back to draft.`,
        }),
      }));
      notify(`${tName}'s ITL moved back to draft.`);
    },
    [getActorInfo, getTeacherName, notify, activeTerm]
  );

  const upsertJdvpRecord = useCallback(
    (payload: Omit<JdvpRecord, 'id' | 'updatedAt' | 'updatedBy'> & { id?: string }) => {
      const actor = getActorInfo();
      const learner = state.learners.find((l) => l.id === payload.learnerId);
      const lName = learner ? `${learner.lastName}, ${learner.firstName}` : 'Learner';
      const now = new Date().toISOString();
      setState((prev) => {
        const existing = prev.jdvpRecords.find(
          (r) => (payload.id && r.id === payload.id) || r.learnerId === payload.learnerId
        );
        const record: JdvpRecord = {
          ...payload,
          id: existing?.id ?? `jdvp-${payload.learnerId}`,
          updatedAt: now,
          updatedBy: actor.actorName,
        };
        return {
          ...prev,
          jdvpRecords: existing
            ? prev.jdvpRecords.map((r) => (r.id === existing.id ? record : r))
            : [...prev.jdvpRecords, record],
          activityLogs: appendLog(prev, {
            ...actor,
            action: 'Updated JDVP / OJT Record',
            category: 'monitoring',
            sectionId: payload.sectionId,
            details: `${lName} (${payload.programType}) set to ${payload.status} (${payload.renderedHours}/${payload.requiredHours} hrs).`,
          }),
        };
      });
      notify(`Saved ${payload.programType} status for ${lName}.`, 'success');
    },
    [state.learners, getActorInfo, notify]
  );

  const deleteJdvpRecord = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        jdvpRecords: prev.jdvpRecords.filter((r) => r.id !== id),
      }));
      notify('Removed JDVP/OJT record.');
    },
    [notify]
  );

  const saveMonthlyEnrollment = useCallback(
    (payload: Omit<MonthlyEnrollmentRecord, 'id' | 'updatedAt' | 'updatedBy'>) => {
      const actor = getActorInfo();
      const now = new Date().toISOString();
      const key = `${payload.monthKey}::${payload.sectionId}`;
      setState((prev) => {
        const existing = prev.monthlyEnrollments.find(
          (m) => `${m.monthKey}::${m.sectionId}` === key
        );
        const record: MonthlyEnrollmentRecord = {
          ...payload,
          id: existing?.id ?? `me-${Date.now()}`,
          updatedAt: now,
          updatedBy: actor.actorName,
        };
        return {
          ...prev,
          monthlyEnrollments: existing
            ? prev.monthlyEnrollments.map((m) => (m.id === existing.id ? record : m))
            : [...prev.monthlyEnrollments, record],
          activityLogs: appendLog(prev, {
            ...actor,
            action: 'Updated Monthly Enrollment',
            category: 'report',
            sectionId: payload.sectionId,
            details: `Saved ${payload.monthKey} enrollment for ${getSectionName(payload.sectionId)} (${payload.track} · ${payload.specialization}).`,
          }),
        };
      });
      notify(`Saved ${payload.monthKey} enrollment count.`, 'success');
    },
    [getActorInfo, getSectionName, notify]
  );

  const getEffectivePermissions = useCallback(
    (teacherId: string): TeacherPermissions => {
      const t = state.teachers.find((x) => x.id === teacherId);
      const isLeader = Boolean(t?.gradeLeaderLevel);
      const isCoord = Boolean(t?.isShsCoordinator);
      const isG12 = t?.gradeLeaderLevel === 'Grade 12';
      const defaults: TeacherPermissions = {
        canEditAttendance: true,
        canImportExcel: true,
        canSyncLacking: true,
        canControlLearnerRelease: true,
        canPlotSchedule: isLeader || isCoord,
        canPostItl: isLeader || isCoord,
        canViewEnrollment: isLeader || isCoord,
        canViewJdvp: isG12 || isCoord,
      };
      return { ...defaults, ...(t?.permissions ?? {}) };
    },
    [state.teachers]
  );

  const updateTeacherPermissions = useCallback(
    (teacherId: string, patch: Partial<TeacherPermissions>) => {
      const actor = getActorInfo();
      const tName = getTeacherName(teacherId);
      setState((prev) => ({
        ...prev,
        teachers: prev.teachers.map((t) =>
          t.id === teacherId
            ? { ...t, permissions: { ...(t.permissions ?? {}), ...patch } }
            : t
        ),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Updated Teacher Permissions',
          category: 'settings',
          details: `Updated access permissions for ${tName}.`,
        }),
      }));
      notify(`Updated access permissions for ${tName}.`);
    },
    [getActorInfo, getTeacherName, notify]
  );

  const addTrackSpecialization = useCallback(
    (trackId: string, specialization: string) => {
      const clean = specialization.trim();
      if (!clean) return { ok: false, error: 'Enter a specialization name.' };
      const track = state.trackConfigs.find((t) => t.id === trackId);
      if (!track) return { ok: false, error: 'Track not found.' };
      if (track.specializations.some((s) => s.toLowerCase() === clean.toLowerCase())) {
        return { ok: false, error: 'Specialization already exists under this track.' };
      }
      setState((prev) => ({
        ...prev,
        trackConfigs: prev.trackConfigs.map((t) =>
          t.id === trackId
            ? { ...t, specializations: [...t.specializations, clean] }
            : t
        ),
      }));
      notify(`Added "${clean}" under ${track.name}.`);
      return { ok: true };
    },
    [state.trackConfigs, notify]
  );

  const removeTrackSpecialization = useCallback(
    (trackId: string, specialization: string) => {
      setState((prev) => ({
        ...prev,
        trackConfigs: prev.trackConfigs.map((t) =>
          t.id === trackId
            ? { ...t, specializations: t.specializations.filter((s) => s !== specialization) }
            : t
        ),
      }));
      notify(`Removed "${specialization}".`);
    },
    [notify]
  );

  const updateTrackName = useCallback(
    (trackId: string, name: string) => {
      const clean = name.trim();
      const track = state.trackConfigs.find((t) => t.id === trackId);
      if (!track || !clean || clean === track.name) return;
      if (tracksFor(state.trackConfigs, track.gradeLevel!).some((t) => t.id !== trackId && t.name.toLowerCase() === clean.toLowerCase()))
        return notify('That grade level already has a track with this name.', 'warning');
      setState((prev) => ({
        ...prev,
        trackConfigs: prev.trackConfigs.map((t) => (t.id === trackId ? { ...t, name: clean } : t)),
        sections: prev.sections.map((s) => (s.track === track.name && gradeOf(s.gradeLevel) === track.gradeLevel ? { ...s, track: clean } : s)),
      }));
      notify(`Track renamed to ${clean}.`);
    },
    [state.trackConfigs, notify]
  );

  const addTrack = useCallback(
    (gradeLevel: string, name: string) => {
      const clean = name.trim();
      if (!clean) return { ok: false, error: 'Enter a track name.' };
      if (tracksFor(state.trackConfigs, gradeLevel).some((t) => t.name.toLowerCase() === clean.toLowerCase()))
        return { ok: false, error: 'That grade level already has this track.' };
      setState((prev) => ({
        ...prev,
        trackConfigs: [...prev.trackConfigs, { id: `trk-${Date.now()}`, name: clean, gradeLevel, specializations: [] }],
      }));
      notify(`Added ${clean} to ${gradeLevel}.`);
      return { ok: true };
    },
    [state.trackConfigs, notify]
  );

  const removeTrack = useCallback(
    (trackId: string) => {
      const track = state.trackConfigs.find((t) => t.id === trackId);
      if (!track) return;
      if (state.sections.some((s) => s.track === track.name && gradeOf(s.gradeLevel) === track.gradeLevel))
        return notify('Cannot delete: a section is still on this track. Move it to another track first.', 'warning');
      setState((prev) => ({ ...prev, trackConfigs: prev.trackConfigs.filter((t) => t.id !== trackId) }));
      notify(`Deleted the ${track.name} track.`);
    },
    [state.trackConfigs, state.sections, notify]
  );

  const saveFeedbackBulk = useCallback(
    (
      assignmentId: string,
      termId: TermId,
      items: Array<{ learnerId: string; comment: string }>,
      label?: string
    ) => {
      if (isTermLocked(termId)) {
        return { ok: false, error: `${termId} is locked by Admin.` };
      }
      const actor = getActorInfo();
      const now = new Date().toISOString();
      const asgn = state.assignments.find((a) => a.id === assignmentId);
      setState((prev) => {
        const nextFeedbacks = [...prev.feedbacks];
        for (const item of items) {
          const idx = nextFeedbacks.findIndex(
            (f) =>
              f.assignmentId === assignmentId &&
              f.termId === termId &&
              f.learnerId === item.learnerId
          );
          if (idx >= 0) {
            nextFeedbacks[idx] = {
              ...nextFeedbacks[idx],
              comment: item.comment.trim(),
              updatedAt: now,
              updatedBy: actor.actorName,
            };
          } else {
            nextFeedbacks.push({
              id: `fb-${Date.now()}-${item.learnerId}`,
              assignmentId,
              termId,
              learnerId: item.learnerId,
              comment: item.comment.trim(),
              updatedAt: now,
              updatedBy: actor.actorName,
            });
          }
        }
        return {
          ...prev,
          feedbacks: nextFeedbacks,
          activityLogs: appendLog(prev, {
            ...actor,
            action: label || 'Bulk Feedback Updated',
            category: 'grading',
            termId,
            sectionId: asgn?.sectionId,
            subjectId: asgn?.subjectId,
            details: `Saved feedback for ${items.length} learner(s) in ${termId}.`,
          }),
        };
      });
      notify(`Saved feedback for ${items.length} learner(s).`, 'success');
      return { ok: true, count: items.length };
    },
    [state.assignments, isTermLocked, getActorInfo, notify]
  );

  const submitGradesForApproval = useCallback(
    (assignmentId: string, termId: TermId) => {
      if (isTermLocked(termId)) {
        return { ok: false, error: `${termId} is locked by Admin.` };
      }
      const asgn = state.assignments.find((a) => a.id === assignmentId);
      if (!asgn) return { ok: false, error: 'Class assignment not found.' };
      const actor = getActorInfo();
      const now = new Date().toISOString();
      const key = `${assignmentId}::${termId}`;
      setState((prev) => {
        const existing = prev.gradeApprovals.find(
          (g) => `${g.assignmentId}::${g.termId}` === key
        );
        const updated: GradeApprovalSubmission = {
          id: existing?.id ?? `ga-${assignmentId}-${termId}`,
          assignmentId,
          sectionId: asgn.sectionId,
          subjectId: asgn.subjectId,
          termId,
          teacherId: asgn.teacherId,
          status: 'submitted',
          submittedAt: now,
          visibleToLearners: existing?.visibleToLearners ?? false,
          adviserNotes: existing?.adviserNotes,
          comments: existing?.comments,
        };
        return {
          ...prev,
          gradeApprovals: existing
            ? prev.gradeApprovals.map((g) => (g.id === existing.id ? updated : g))
            : [...prev.gradeApprovals, updated],
          activityLogs: appendLog(prev, {
            ...actor,
            action: 'Submitted Term Grades to Adviser',
            category: 'posting',
            termId,
            sectionId: asgn.sectionId,
            subjectId: asgn.subjectId,
            details: `Sent ${termId} grades for ${getSectionName(asgn.sectionId)} to section adviser for approval.`,
          }),
        };
      });
      notify(`${termName(termId)} final grades submitted to the class adviser for approval.`, 'success');
      return { ok: true };
    },
    [state.assignments, isTermLocked, getActorInfo, getSectionName, notify]
  );

  const reviewGradeSubmission = useCallback(
    (submissionId: string, decision: 'approved' | 'returned' | 'submitted', adviserNotes?: string) => {
      const actor = getActorInfo();
      const now = new Date().toISOString();
      setState((prev) => {
        const target = prev.gradeApprovals.find((g) => g.id === submissionId);
        if (!target) return prev;
        return {
          ...prev,
          gradeApprovals: prev.gradeApprovals.map((g) =>
            g.id === submissionId
              ? {
                  ...g,
                  status: decision,
                  reviewedBy: actor.actorName,
                  reviewedAt: now,
                  adviserNotes: adviserNotes?.trim() || undefined,
                }
              : g
          ),
          activityLogs: appendLog(prev, {
            ...actor,
            action: decision === 'approved' ? 'Adviser Approved Grades' : decision === 'returned' ? 'Adviser Returned Grades' : 'Adviser Undid Approval',
            category: 'adviser',
            termId: target.termId,
            sectionId: target.sectionId,
            subjectId: target.subjectId,
            details: `${actor.actorName} ${decision} ${target.termId} grades${adviserNotes ? `: "${adviserNotes}"` : '.'}`,
          }),
        };
      });
      notify(
        decision === 'approved'
          ? 'Final grades approved.'
          : decision === 'returned'
          ? 'Final grades returned to the subject teacher for revision.'
          : 'Approval withdrawn. The grades are pending review and may be edited.',
        decision === 'approved' ? 'success' : 'warning'
      );
    },
    [getActorInfo, notify]
  );

  const setGradesVisibleToLearners = useCallback(
    (assignmentId: string, termId: TermId, visible: boolean) => {
      const asgn = state.assignments.find((a) => a.id === assignmentId);
      if (!asgn) return;
      const actor = getActorInfo();
      const key = `${assignmentId}::${termId}`;
      setState((prev) => {
        const existing = prev.gradeApprovals.find(
          (g) => `${g.assignmentId}::${g.termId}` === key
        );
        const updated: GradeApprovalSubmission = {
          id: existing?.id ?? `ga-${assignmentId}-${termId}`,
          assignmentId,
          sectionId: asgn.sectionId,
          subjectId: asgn.subjectId,
          termId,
          teacherId: asgn.teacherId,
          status: existing?.status ?? 'draft',
          submittedAt: existing?.submittedAt,
          reviewedBy: existing?.reviewedBy,
          reviewedAt: existing?.reviewedAt,
          adviserNotes: existing?.adviserNotes,
          comments: existing?.comments,
          visibleToLearners: visible,
        };
        return {
          ...prev,
          gradeApprovals: existing
            ? prev.gradeApprovals.map((g) => (g.id === existing.id ? updated : g))
            : [...prev.gradeApprovals, updated],
          activityLogs: appendLog(prev, {
            ...actor,
            action: visible ? 'Released Grades to Learners' : 'Hidden Grades from Learners',
            category: 'posting',
            termId,
            sectionId: asgn.sectionId,
            subjectId: asgn.subjectId,
            details: `${visible ? 'Reflected' : 'Hid'} ${termId} grades on learner/parent portals.`,
          }),
        };
      });
      notify(
        visible
          ? `${termId} grades are now visible on Learner & Parent Portals.`
          : `${termId} grades are now hidden from Learner & Parent Portals.`
      );
    },
    [state.assignments, getActorInfo, notify]
  );

  const postMultipleTeacherItls = useCallback(
    (teacherIds: string[], remarks?: string) => {
      if (teacherIds.length === 0) return;
      const actor = getActorInfo();
      const actorTeacher = state.teachers.find((t) => t.id === actor.actorId);
      const actorRoleLabel =
        actor.actorRole === 'admin'
          ? 'School Admin'
          : [
              actorTeacher?.gradeLeaderLevel ? `${actorTeacher.gradeLeaderLevel} Leader` : null,
              actorTeacher?.isShsCoordinator ? 'SHS Coordinator' : null,
            ]
              .filter(Boolean)
              .join(' / ') || 'Grade Leader';
      const now = new Date().toISOString();

      setState((prev) => {
        const idSet = new Set(teacherIds);
        const newPosts: ItlPostRecord[] = teacherIds.map((tid) => {
          const tt = prev.teachers.find((t) => t.id === tid);
          return {
            teacherId: tid,
            gradeLevel: tt?.gradeLeaderLevel || actorTeacher?.gradeLeaderLevel || 'SHS',
            status: 'posted',
            termId: activeTerm,
            postedById: actor.actorId,
            postedByName: actor.actorName,
            postedByRole: actorRoleLabel,
            postedAt: now,
            remarks: remarks?.trim() || undefined,
          };
        });
        return {
          ...prev,
          itlPosts: [
            ...prev.itlPosts.filter((p) => !idSet.has(p.teacherId) || itlTerm(prev, p) !== activeTerm),
            ...newPosts,
          ],
          generatedForms: [
            {
              id: `gf-${Date.now()}`,
              formType: 'ITL Form',
              title: `Posted ITL Batch (${teacherIds.length} teachers)`,
              generatedBy: actor.actorName,
              generatedAt: now,
            },
            ...prev.generatedForms,
          ],
          activityLogs: appendLog(prev, {
            ...actor,
            action: 'Posted ITLs (Batch)',
            category: 'schedule',
            details: `Sent Individual Teaching Load (ITL) to ${teacherIds.length} teacher account(s).`,
          }),
        };
      });
      notify(`Posted ITL to ${teacherIds.length} teacher account(s).`, 'success');
    },
    [state.teachers, getActorInfo, notify, activeTerm]
  );

  const syncMonthlyEnrollmentFromAttendance = useCallback(
    (monthKey: string, sectionIds?: string[]) => {
      const actor = getActorInfo();
      const now = new Date().toISOString();
      const targets = state.sections.filter((s) => !sectionIds || sectionIds.includes(s.id));
      let syncedCount = 0;

      setState((prev) => {
        const nextEnrollments = [...prev.monthlyEnrollments];
        for (const sec of targets) {
          // Find attendance records for this section in the selected month
          const secAsgnIds = new Set(
            prev.assignments.filter((a) => a.sectionId === sec.id).map((a) => a.id)
          );
          const monthAtt = prev.attendance.filter(
            (r) =>
              r.date.startsWith(monthKey) &&
              (secAsgnIds.has(r.assignmentId) || r.assignmentId.includes(sec.id))
          );
          const secLearners = prev.learners.filter((l) => l.sectionId === sec.id);
          // Count learners with P/L/E attendance in month, or fall back to full enrolled roster if no marks yet
          const activeIds = new Set(
            monthAtt.filter((r) => r.status !== 'A').map((r) => r.learnerId)
          );
          const source =
            monthAtt.length > 0 && activeIds.size > 0
              ? secLearners.filter((l) => activeIds.has(l.id))
              : secLearners;

          const maleEnrolled = source.filter((l) => l.gender === 'Male').length;
          const femaleEnrolled = source.filter((l) => l.gender === 'Female').length;
          // Also sync Dropped out & Transferred out Male/Female counts from Learner Status
          const secStatuses = secLearners
            .map((l) => ({ learner: l, rec: prev.learnerStatuses?.[l.id] }))
            .filter((x) => x.rec && x.rec.status !== 'active');
          const syncedMaleDropped = secStatuses.filter(
            (x) => x.learner.gender === 'Male' && x.rec?.status === 'dropped'
          ).length;
          const syncedFemaleDropped = secStatuses.filter(
            (x) => x.learner.gender === 'Female' && x.rec?.status === 'dropped'
          ).length;
          const syncedMaleTransferOut = secStatuses.filter(
            (x) => x.learner.gender === 'Male' && x.rec?.status === 'transferred'
          ).length;
          const syncedFemaleTransferOut = secStatuses.filter(
            (x) => x.learner.gender === 'Female' && x.rec?.status === 'transferred'
          ).length;
          const key = `${monthKey}::${sec.id}`;
          const existingIdx = nextEnrollments.findIndex(
            (m) => `${m.monthKey}::${m.sectionId}` === key
          );
          const existing = existingIdx >= 0 ? nextEnrollments[existingIdx] : undefined;
          const rec: MonthlyEnrollmentRecord = {
            id: existing?.id ?? `me-${monthKey}-${sec.id}`,
            monthKey,
            sectionId: sec.id,
            gradeLevel: sec.gradeLevel,
            track: sec.track,
            specialization: sec.specialization || sec.track,
            maleEnrolled,
            femaleEnrolled,
            maleTransferIn: existing?.maleTransferIn ?? 0,
            femaleTransferIn: existing?.femaleTransferIn ?? 0,
            maleTransferOut: syncedMaleTransferOut > 0 ? syncedMaleTransferOut : existing?.maleTransferOut ?? 0,
            femaleTransferOut: syncedFemaleTransferOut > 0 ? syncedFemaleTransferOut : existing?.femaleTransferOut ?? 0,
            maleDropped: syncedMaleDropped > 0 ? syncedMaleDropped : existing?.maleDropped ?? 0,
            femaleDropped: syncedFemaleDropped > 0 ? syncedFemaleDropped : existing?.femaleDropped ?? 0,
            updatedAt: now,
            updatedBy: actor.actorName,
          };
          if (existingIdx >= 0) nextEnrollments[existingIdx] = rec;
          else nextEnrollments.push(rec);
          syncedCount += 1;
        }
        return {
          ...prev,
          monthlyEnrollments: nextEnrollments,
          activityLogs: appendLog(prev, {
            ...actor,
            action: 'Synced Enrollment from Attendance',
            category: 'report',
            details: `Synced ${monthKey} Male/Female/Total counts from Adviser Attendance for ${syncedCount} section(s).`,
          }),
        };
      });
      notify(`Synced ${monthKey} enrollment from Attendance for ${syncedCount} section(s).`, 'success');
      return syncedCount;
    },
    [state.sections, getActorInfo, notify]
  );

  const deleteAssessmentsBulk = useCallback(
    (assessmentIds: string[]) => {
      if (assessmentIds.length === 0) return { ok: false, error: 'No columns selected.' };
      const targets = state.assessments.filter((a) => assessmentIds.includes(a.id));
      if (targets.length === 0) return { ok: false, error: 'Assessments not found.' };
      const lockedTerm = targets.find((a) => isTermLocked(a.termId));
      if (lockedTerm) {
        return { ok: false, error: `${lockedTerm.termId} is closed by Admin.` };
      }
      if (targets.some((a) => isApproved(a.assignmentId, a.termId))) return { ok: false, error: APPROVED_MSG };
      const idSet = new Set(assessmentIds);
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        assessments: prev.assessments.filter((a) => !idSet.has(a.id)),
        scores: prev.scores.filter((s) => !idSet.has(s.assessmentId)),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Removed Assessment Columns',
          category: 'grading',
          termId: targets[0].termId,
          details: `Removed ${targets.length} column(s) from Class Record.`,
        }),
      }));
      notify(`Removed ${targets.length} column(s).`, 'info');
      return { ok: true };
    },
    [state.assessments, isTermLocked, getActorInfo, notify]
  );

  const setScoreBatch = useCallback(
    (updates: Array<{ assessmentId: string; learnerId: string; score: number | null }>) => {
      if (updates.length === 0) return { ok: true, updated: 0 };
      const asmtMap = new Map(state.assessments.map((a) => [a.id, a]));
      for (const u of updates) {
        const asmt = asmtMap.get(u.assessmentId);
        if (asmt && isTermLocked(asmt.termId)) {
          return {
            ok: false,
            updated: 0,
            error: `${asmt.termId} is closed by Admin. Scores cannot be edited.`,
          };
        }
      }
      if (updates.some((u) => {
        const a = asmtMap.get(u.assessmentId);
        return a && isApproved(a.assignmentId, a.termId, u.learnerId);
      })) {
        return { ok: false, updated: 0, error: APPROVED_MSG };
      }
      const actor = getActorInfo();
      const now = new Date().toISOString();
      let updatedCount = 0;
      setState((prev) => {
        const scoreIndex = new Map<string, number>();
        const nextScores = [...prev.scores];
        nextScores.forEach((s, idx) => scoreIndex.set(`${s.assessmentId}::${s.learnerId}`, idx));

        for (const u of updates) {
          const asmt = asmtMap.get(u.assessmentId);
          if (!asmt) continue;
          const clamped =
            u.score === null || Number.isNaN(u.score)
              ? null
              : Math.max(0, Math.min(asmt.maxScore, u.score));
          const key = `${u.assessmentId}::${u.learnerId}`;
          const existingIdx = scoreIndex.get(key);
          if (clamped === null) {
            if (existingIdx !== undefined) {
              nextScores[existingIdx] = {
                ...nextScores[existingIdx],
                score: null,
                updatedAt: now,
                updatedBy: actor.actorId,
              };
              updatedCount += 1;
            }
          } else if (existingIdx !== undefined) {
            nextScores[existingIdx] = {
              ...nextScores[existingIdx],
              score: clamped,
              updatedAt: now,
              updatedBy: actor.actorId,
            };
            updatedCount += 1;
          } else {
            scoreIndex.set(key, nextScores.length);
            nextScores.push({
              assessmentId: u.assessmentId,
              learnerId: u.learnerId,
              score: clamped,
              updatedAt: now,
              updatedBy: actor.actorId,
            });
            updatedCount += 1;
          }
        }
        return {
          ...prev,
          scores: nextScores.filter((s) => s.score !== null),
        };
      });
      return { ok: true, updated: updatedCount };
    },
    [state.assessments, isTermLocked, getActorInfo]
  );

  const setPlusPoints = useCallback(
    (assignmentId: string, termId: TermId, learnerId: string, points: number) => {
      if (isTermLocked(termId)) {
        notify(`${termId} is closed by Admin.`, 'warning');
        return;
      }
      if (isApproved(assignmentId, termId)) {
        notify(APPROVED_MSG, 'warning');
        return;
      }
      const key = `${assignmentId}::${termId}::${learnerId}`;
      setState((prev) => ({
        ...prev,
        plusPoints: {
          ...(prev.plusPoints ?? {}),
          [key]: Number.isNaN(points) ? 0 : Math.round(points),
        },
          activityLogs: appendLog(prev, {
            ...getActorInfo(),
            action: 'Changed Plus Points',
            category: 'grading',
            termId,
            details: `Plus points ${prev.plusPoints?.[key] ?? 0} → ${Math.round(points) || 0} for ${
              prev.learners.find((l) => l.id === learnerId)?.lastName ?? 'learner'
            }.`,
          }),
      }));
    },
    [isTermLocked, notify]
  );

  const setPlusReason = useCallback(
    (assignmentId: string, termId: TermId, learnerId: string, reason: string) => {
      if (isTermLocked(termId)) {
        notify(`${termId} is closed by Admin.`, 'warning');
        return;
      }
      if (isApproved(assignmentId, termId)) {
        notify(APPROVED_MSG, 'warning');
        return;
      }
      const key = `${assignmentId}::${termId}::${learnerId}`;
      setState((prev) => ({
        ...prev,
        plusReasons: { ...(prev.plusReasons ?? {}), [key]: reason },
      }));
    },
    [isTermLocked, notify]
  );

  const updateLearnerAvatar = useCallback(
    (learnerId: string, avatarDataUrl: string | null) => {
      const learner = state.learners.find((l) => l.id === learnerId);
      const actor = getActorInfo();
      if (session?.role === 'learner' && supabase && learnerLoginRef.current) {
        learnerWritesRef.current++;
        void supabase.functions
          .invoke('learner-portal', { body: { ...learnerLoginRef.current, avatar: avatarDataUrl } })
          .then(({ data, error }) => {
            learnerWritesRef.current--;
            if (error || data?.error) notify('Photo was not saved. Please sign in again and retry.', 'warning');
          });
      }
      setState((prev) => ({
        ...prev,
        learners: prev.learners.map((l) =>
          l.id === learnerId ? { ...l, avatarDataUrl: avatarDataUrl ?? undefined } : l
        ),
        activityLogs: appendLog(prev, {
          ...actor,
          action: avatarDataUrl ? 'Updated Profile Photo' : 'Removed Profile Photo',
          category: 'learner',
          sectionId: learner?.sectionId,
          details: `${learner ? `${learner.lastName}, ${learner.firstName}` : 'Learner'} ${
            avatarDataUrl ? 'updated' : 'removed'
          } their profile photo (synced to faculty views).`,
        }),
      }));
      notify(avatarDataUrl ? 'Profile photo updated & synced!' : 'Profile photo removed.', 'success');
    },
    [state.learners, getActorInfo, notify, session]
  );

  const saveMyInformation = useCallback(
    async (patch: MyInformation) => {
      if (session?.role !== 'learner') return false;
      const id = session.userId;
      if (supabase && learnerLoginRef.current) {
        learnerWritesRef.current++;
        const { data, error } = await supabase.functions.invoke('learner-portal', {
          body: { ...learnerLoginRef.current, profile: patch },
        });
        learnerWritesRef.current--;
        if (error || !data?.saved) {
          notify(data?.error ?? 'Your information was not saved. Please try again.', 'warning');
          return false;
        }
      }
      const filled = Object.fromEntries(Object.entries(patch).filter(([, v]) => v));
      setState((prev) => ({
        ...prev,
        learners: prev.learners.map((l) => (l.id === id ? { ...l, ...filled, lrn: l.lrn || patch.lrn, ...(patch.middleName ? middleParts(patch.middleName) : {}) } : l)),
      }));
      notify('Your information was saved.', 'success');
      return true;
    },
    [session, notify]
  );

  const updateTeacherAvatar = useCallback(
    (teacherId: string, avatarDataUrl: string | null) => {
      setState((prev) => ({
        ...prev,
        teachers: prev.teachers.map((t) =>
          t.id === teacherId ? { ...t, avatarDataUrl: avatarDataUrl ?? undefined } : t
        ),
      }));
      notify(avatarDataUrl ? 'Chat photo updated.' : 'Chat photo removed.', 'success');
    },
    [notify]
  );

  const updateLearnerLrns = useCallback(
    (updates: Record<string, string>) => {
      const actor = getActorInfo();
      const count = Object.keys(updates).length;
      setState((prev) => ({
        ...prev,
        learners: prev.learners.map((l) => (updates[l.id] ? { ...l, lrn: updates[l.id] } : l)),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Bulk Updated LRNs',
          category: 'learner',
          details: `Updated the LRN of ${count} learner(s).`,
        }),
      }));
      notify(`Saved ${count} LRN(s).`);
    },
    [getActorInfo, notify]
  );

  // SF4 inputs are keyed maps, so two people saving different entries both keep theirs.
  const setSf4Move = useCallback((learnerId: string, key: 'transferIn' | 'nlpa', month: string) => {
    setState((prev) => ({ ...prev, sf4Moves: { ...prev.sf4Moves, [learnerId]: { ...prev.sf4Moves?.[learnerId], [key]: month } } }));
  }, []);
  const setSf4Manual = useCallback((key: string, value: Sf4Manual | null) => {
    setState((prev) => {
      const next = { ...prev.sf4Manual };
      if (value) next[key] = value;
      else delete next[key];
      return { ...prev, sf4Manual: next };
    });
  }, []);
  const setSf4Staff = useCallback((teacherId: string, key: 'position' | 'major' | 'ancillary' | 'residence', value: string) => {
    setState((prev) => ({ ...prev, sf4Staff: { ...prev.sf4Staff, [teacherId]: { ...prev.sf4Staff?.[teacherId], [key]: value } } }));
  }, []);
  const setSf4Settings = useCallback((patch: { district?: string; deaths?: Record<string, number> }) => {
    setState((prev) => ({ ...prev, sf4Settings: { ...prev.sf4Settings, ...patch, deaths: { ...prev.sf4Settings?.deaths, ...patch.deaths } } }));
  }, []);

  // Move untouched starter dates to the DepEd three-term calendar.
  useEffect(() => {
    if (!hasUnsetTermDates(state.terms)) return;
    setState((prev) => ({ ...prev, terms: prev.terms.map((t) => ({ ...t, ...DEPED_TERMS_2026[t.id] })) }));
  }, [state.terms]);

  // Staff start on the term that the calendar says is running.
  const termDates = state.terms.map((t) => t.startDate).join();
  useEffect(() => {
    if (session && session.role !== 'learner') setActiveTerm(termOn(state.terms, new Date().toLocaleDateString('en-CA')));
  }, [session?.userId, session?.role, termDates]);

  const confirmLearnerStatus = useCallback(
    (sectionId: string, month: string) => {
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        statusConfirmations: {
          ...prev.statusConfirmations,
          [`${sectionId}|${month}`]: { at: new Date().toISOString(), by: actor.actorName },
        },
      }));
      notify('Learner status confirmed for the month.');
    },
    [getActorInfo, notify]
  );

  const deleteFaceScans = useCallback(
    (ids: string[]) => {
      setState((prev) => ({ ...prev, faceScans: prev.faceScans.filter((s) => !ids.includes(s.id)) }));
      notify(`Deleted ${ids.length} photo(s).`, 'info');
    },
    [notify]
  );

  const createAnnouncement = useCallback(
    (payload: {
      title: string;
      body: string;
      audience: AnnouncementAudience;
      sectionId?: string;
      pinned?: boolean;
      untilDate?: string;
    }) => {
      if (!payload.title.trim() || !payload.body.trim()) return;
      const actor = getActorInfo();
      const entry: Announcement = {
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: payload.title.trim(),
        body: payload.body.trim(),
        audience: payload.audience,
        sectionId: payload.sectionId,
        authorId: actor.actorId,
        authorName: actor.actorName,
        authorRole: actor.actorRole,
        pinned: Boolean(payload.pinned),
        commentsEnabled: true,
        untilDate: payload.untilDate || undefined,
        createdAt: new Date().toISOString(),
        comments: [],
      };
      setState((prev) => ({
        ...prev,
        announcements: [entry, ...(prev.announcements ?? [])],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Posted Announcement',
          category: 'monitoring',
          sectionId: payload.sectionId,
          details: `"${entry.title}" (${entry.audience})`,
        }),
      }));
      notify('Announcement posted.', 'success');
    },
    [getActorInfo, notify]
  );

  const togglePinAnnouncement = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      announcements: (prev.announcements ?? []).map((a) =>
        a.id === id ? { ...a, pinned: !a.pinned } : a
      ),
    }));
  }, []);

  const toggleAnnouncementComments = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      announcements: (prev.announcements ?? []).map((a) =>
        a.id === id ? { ...a, commentsEnabled: !a.commentsEnabled } : a
      ),
    }));
  }, []);

  const deleteAnnouncement = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        announcements: (prev.announcements ?? []).filter((a) => a.id !== id),
      }));
      notify('Announcement deleted.', 'info');
    },
    [notify]
  );

  const addAnnouncementComment = useCallback(
    (id: string, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        announcements: (prev.announcements ?? []).map((a) =>
          a.id === id
            ? {
                ...a,
                comments: [
                  ...a.comments,
                  {
                    id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    authorId: actor.actorId,
                    authorName: actor.actorName,
                    authorRole: actor.actorRole,
                    text: clean,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : a
        ),
      }));
      if (session?.role === 'learner' && supabase && learnerLoginRef.current) {
        learnerWritesRef.current++;
        void supabase.functions
          .invoke('learner-portal', { body: { ...learnerLoginRef.current, comment: { announcementId: id, text: clean } } })
          .then(({ data, error }) => {
            learnerWritesRef.current--;
            if (error || !data?.saved) notify('Comment was not posted. Please try again.', 'warning');
          });
      }
    },
    [getActorInfo, session, notify]
  );

  const sendChatMessage = useCallback(
    (payload: {
      channelType: 'private' | 'group';
      assignmentId: string;
      teacherId?: string;
      learnerId?: string;
      text: string;
      image?: string;
    }) => {
      const clean = payload.text.trim();
      if (!clean && !payload.image) return;
      const actor = getActorInfo();
      const msg: ChatMessage = {
        image: payload.image,
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        channelType: payload.channelType,
        assignmentId: payload.assignmentId,
        teacherId: payload.teacherId,
        learnerId: payload.learnerId,
        senderId: actor.actorId,
        senderName: actor.actorName,
        senderRole: actor.actorRole,
        text: clean,
        timestamp: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        chatMessages: [...(prev.chatMessages ?? []), msg],
      }));
      if (session?.role === 'learner' && supabase && learnerLoginRef.current) {
        learnerWritesRef.current++;
        void supabase.functions
          .invoke('learner-portal', { body: { ...learnerLoginRef.current, chat: { ...payload, id: msg.id } } })
          .then(({ data, error }) => {
            learnerWritesRef.current--;
            if (error || !data?.saved) notify('Message was not delivered. Please send it again.', 'warning');
          });
      }
    },
    [getActorInfo, session, notify]
  );

  const unsendMessage = useCallback((id: string) => {
    const wipe = <T extends { id: string; text: string; image?: string; deleted?: boolean }>(list: T[] = []) =>
      list.map((m) => (m.id === id ? { ...m, text: '', image: '', deleted: true } : m));
    setState((prev) => ({ ...prev, chatMessages: wipe(prev.chatMessages), facultyChatMessages: wipe(prev.facultyChatMessages) }));
    if (session?.role === 'learner' && supabase && learnerLoginRef.current) {
      learnerWritesRef.current++;
      void supabase.functions
        .invoke('learner-portal', { body: { ...learnerLoginRef.current, unsend: id } })
        .then(({ data, error }) => {
          learnerWritesRef.current--;
          if (error || !data?.saved) notify('Message was not unsent. Please try again.', 'warning');
        });
    }
  }, [session, notify]);

  const termRank = (t: TermId) => (t === 'T1' ? 1 : t === 'T2' ? 2 : 3);

  const getLearnerStatusForTerm = useCallback(
    (learnerId: string, termId: TermId): LearnerStatusRecord | undefined => {
      const rec = state.learnerStatuses?.[learnerId];
      if (!rec) return undefined;
      if (rec.status === 'active') return rec;
      return termRank(termId) >= termRank(rec.effectiveTerm) ? rec : undefined;
    },
    [state.learnerStatuses]
  );

  const isLearnerExcludedInTerm = useCallback(
    (learnerId: string, termId: TermId): boolean => {
      const rec = getLearnerStatusForTerm(learnerId, termId);
      return Boolean(rec && (rec.status === 'dropped' || rec.status === 'transferred'));
    },
    [getLearnerStatusForTerm]
  );

  const setLearnerStatus = useCallback(
    (
      learnerId: string,
      status: LearnerStatusValue,
      effectiveTerm: TermId,
      reason?: string,
      reasonDetail?: string,
      effectiveMonth: string = new Date().toLocaleDateString('en-CA').slice(0, 7)
    ) => {
      const learner = state.learners.find((l) => l.id === learnerId);
      const actor = getActorInfo();
      const cleanReason = reason?.trim() || undefined;
      const cleanDetail = reasonDetail?.trim() || undefined;
      const reasonText =
        cleanReason === 'Others' && cleanDetail
          ? `Others: ${cleanDetail}`
          : cleanReason || '';
      setState((prev) => {
        const nextStatuses = { ...(prev.learnerStatuses ?? {}) };
        if (status === 'active') {
          delete nextStatuses[learnerId];
        } else {
          nextStatuses[learnerId] = {
            learnerId,
            status,
            effectiveTerm,
            effectiveMonth,
            reason: cleanReason,
            reasonDetail: cleanDetail,
            updatedAt: new Date().toISOString(),
            updatedBy: actor.actorName,
          };
        }
        return {
          ...prev,
          learnerStatuses: nextStatuses,
          activityLogs: appendLog(prev, {
            ...actor,
            action: 'Updated Learner Status',
            category: 'learner',
            termId: effectiveTerm,
            sectionId: learner?.sectionId,
            details: `${learner ? `${learner.lastName}, ${learner.firstName}` : 'Learner'} marked ${
              status === 'dropped'
                ? 'Dropped out'
                : status === 'transferred'
                ? 'Transferred out'
                : 'Active'
            } (${effectiveTerm} onward)${reasonText ? ` — Reason: ${reasonText}` : ''}.`,
          }),
        };
      });
      notify(
        status === 'active'
          ? 'Learner marked Active — visible in Class Record & Attendance.'
          : `Learner marked ${status === 'dropped' ? 'Dropped out' : 'Transferred out'} from ${effectiveTerm} onward.`,
        'success'
      );
    },
    [state.learners, getActorInfo, notify]
  );

  const addGradeApprovalComment = useCallback(
    (submissionId: string, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        gradeApprovals: prev.gradeApprovals.map((g) =>
          g.id === submissionId
            ? {
                ...g,
                comments: [
                  ...(g.comments ?? []),
                  {
                    id: `gac-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    authorId: actor.actorId,
                    authorName: actor.actorName,
                    authorRole: actor.actorRole,
                    text: clean,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : g
        ),
      }));
      notify('Comment added to grade submission.', 'success');
    },
    [getActorInfo, notify]
  );

  const deleteAssignment = useCallback(
    (assignmentId: string) => {
      const asgn = state.assignments.find((a) => a.id === assignmentId);
      const actor = getActorInfo();
      setState((prev) => ({
        ...prev,
        assignments: prev.assignments.filter((a) => a.id !== assignmentId),
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Removed Class Assignment',
          category: 'assignment',
          sectionId: asgn?.sectionId,
          subjectId: asgn?.subjectId,
          details: 'Removed subject assignment from section.',
        }),
      }));
      notify('Subject removed from section.', 'info');
    },
    [state.assignments, getActorInfo, notify]
  );

  const archiveCurrentSchoolYear = useCallback(
    (label: string) => {
      const actor = getActorInfo();
      const entry = {
        id: `arc-${Date.now()}`,
        label: label.trim() || `S.Y. ${state.meta.schoolYear} Snapshot`,
        schoolYear: state.meta.schoolYear,
        archivedAt: new Date().toISOString(),
        archivedBy: actor.actorName,
        summary: {
          learners: state.learners.length,
          sections: state.sections.length,
          teachers: state.teachers.length,
          postedGrades: state.postedGrades.length,
        },
      };
      setState((prev) => ({
        ...prev,
        schoolArchives: [entry, ...(prev.schoolArchives ?? [])],
        activityLogs: appendLog(prev, {
          ...actor,
          action: 'Created School Archive',
          category: 'backup',
          details: `Archived "${entry.label}" (${entry.summary.learners} learners, ${entry.summary.postedGrades} posted grades).`,
        }),
      }));
      notify(`Archive "${entry.label}" saved.`, 'success');
    },
    [state.meta.schoolYear, state.learners.length, state.sections.length, state.teachers.length, state.postedGrades.length, getActorInfo, notify]
  );

  // Screens only see the selected term's classes, so a new term starts blank.
  const scheduleView = session?.role === 'learner' ? termOn(state.terms, new Date().toLocaleDateString('en-CA')) : activeTerm;
  const termState = { ...state, schedules: state.schedules.filter((e) => scheduleTerm(state, e) === scheduleView), itlPosts: state.itlPosts.filter((p) => itlTerm(state, p) === scheduleView) };

  return (
    <SchoolContext.Provider
      value={{
        state: termState,
        allSchedules: state.schedules,
        allItlPosts: state.itlPosts,
        session,
        activeTerm,
        setActiveTerm,
        toasts,
        dismissToast,
        notify,
        signInAsRole,
        signInWithGoogle,
        signInStaffWithEmail,
        registerStaffWithEmail,
        signInTeacherWithCode,
        signInLearnerWithPin,
        setPortalAudience,
        signOut,
        cloudStatus,
        firebaseEmail,
        updateSchoolMeta,
        setGradingMode,
        toggleTermLock,
        updateTermConfig,
        addSection,
        addSubject,
        requestSubject,
        resolveSubjectRequest,
        updateSubject,
        organizeSubjects,
        deleteSubject,
        deleteSubjects,
        updateSection,
        deleteSection,
        removeAssignment,
        removeAssignments,
        purgeSubjects,
        addAssignment,
        reassignTeacher,
        addSectionAdviser,
        removeSectionAdviser,
        deleteTeacher,
        deleteTeachers,
        deleteLearners,
        addTrack,
        removeTrack,
        teacherDeleteBlock,
        deleteLearner,
        setLearnerSpecialization,
        setTeacherGradeLeader,
        setTeacherShsCoordinator,
        saveLeaveRequest,
        deleteLeaveRequest,
        saveLisRequest,
        saveCmss,
        saveCmssSubjects,
        deleteLisRequest,
        updateMyProfile,
        saveMyInformation,
        updateTeacherPermissions,
        getEffectivePermissions,
        addTrackSpecialization,
        removeTrackSpecialization,
        updateTrackName,
        addTeacher,
        addTeachersBulk,
        addLearner,
        addLearnersBulk,
        updateLearnerDetails,
        updateLearnerProfile,
        updateLearnerProfiles,
        getLearnerLogin,
        regenerateLearnerPin,
        regenerateLearnerCredentials,
        generateSectionPins,
        generateSectionCredentials,
        importBackupJson,
        resetDemoData,
        updateAssignmentWeights,
        addAssessment,
        updateAssessment,
        deleteAssessment,
        deleteAssessmentsBulk,
        setScore,
        setScoreBatch,
        setPlusPoints,
        setPlusReason,
        updateLearnerAvatar,
        unsendMessage,
        updateTeacherAvatar,
        createAnnouncement,
        togglePinAnnouncement,
        toggleAnnouncementComments,
        deleteAnnouncement,
        addAnnouncementComment,
        sendChatMessage,
        setLearnerStatus,
        setDllStatus,
        setSf4Move,
        setSf4Manual,
        setSf4Staff,
        setSf4Settings,
        addGradeApprovalComment,
        getLearnerStatusForTerm,
        isLearnerExcludedInTerm,
        deleteAssignment,
        archiveCurrentSchoolYear,
        saveFeedback,
        saveFeedbackBulk,
        addLackingItem,
        updateLackingStatus,
        deleteLackingItem,
        postFinalGrades,
        submitGradesForApproval,
        reviewGradeSubmission,
        setGradesVisibleToLearners,
        addScheduleEntry,
        updateScheduleEntry,
        deleteScheduleEntry,
        deleteTeacherSchedule,
        setItlMinutes,
        addSubjects,
        syncSubjectWeights,
        importScheduleEntries,
        addAdminLoad,
        updateAdminLoad,
        deleteAdminLoad,
        syncLackingFromClassRecord,
        importClassRecordBatch,
        postTeacherItl,
        postMultipleTeacherItls,
        unpostTeacherItl,
        upsertJdvpRecord,
        deleteJdvpRecord,
        saveMonthlyEnrollment,
        syncMonthlyEnrollmentFromAttendance,
        setAttendanceStatus,
        clearAttendanceDay,
        bulkMarkPresent,
        toggleFaceRegistered,
        recordFaceScan,
        addAnecdotalRecord,
        toggleAnecdotalStatus,
        deleteAnecdotalRecord,
        addBehaviorRecord,
        deleteBehaviorRecord,
        addGuidanceReport,
        updateGuidanceStatus,
        deleteGuidanceReport,
        addSchoolEvent,
        deleteSchoolEvent,
        addHoliday,
        updateHoliday,
        deleteHoliday,
        restoreDefaultPhHolidays,
        addDepEdCalendarEntry,
        deleteDepEdCalendarEntry,
        updateLearnerLrns,
        confirmLearnerStatus,
        deleteFaceScans,
        submitAttendanceToLis,
        verifyAttendanceSubmission,
        deleteAttendanceSubmissions,
        submitDll,
        reviewDllSubmission,
        notifyMissingDllTeachers,
        sendFacultyChatMessage,
        submitMedicalRequest,
        updateMedicalRequestStatus,
        runAutoAttendanceSubmit,
        saveNotebookEntry,
        togglePinNotebook,
        deleteNotebookEntry,
        addLabInventoryItem,
        updateLabInventoryItem,
        deleteLabInventoryItem,
        updateSignatory,
        addSignatory,
        recordGeneratedForm,
        acknowledgeReportCard,
        isTermLocked,
        getTeacherName,
        getSectionName,
        getSubjectById,
        logEvent,
      }}
    >
      {children}
    </SchoolContext.Provider>
  );
};

export function useSchool() {
  const ctx = useContext(SchoolContext);
  if (!ctx) throw new Error('useSchool must be used inside SchoolProvider');
  return ctx;
}
