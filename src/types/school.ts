export type Role = 'admin' | 'teacher' | 'adviser' | 'learner';

export type TermId = 'T1' | 'T2' | 'T3';

/** SF4 columns an adviser can type in; each pair is [male, female]. */
export const SF4_MANUAL_KEYS = ['registered', 'daily', 'nlpaPrev', 'nlpaMonth', 'dropPrev', 'dropMonth', 'outPrev', 'outMonth', 'inPrev', 'inMonth'] as const;
export type Sf4Manual = Record<(typeof SF4_MANUAL_KEYS)[number], [number, number]> & { remarks: string };

export type ComponentCategory = 'WW' | 'PT' | 'QA';

export type GradingMode = 'deped_transmuted' | 'weighted_raw';

export interface GradeWeights {
  WW: number; // Written Works %
  PT: number; // Performance Tasks %
  QA: number; // Term Assessment %
}

export interface TeacherPermissions {
  canEditAttendance: boolean;
  canImportExcel: boolean;
  canSyncLacking: boolean;
  canControlLearnerRelease: boolean;
  canPlotSchedule: boolean;
  canPostItl: boolean;
  canViewEnrollment: boolean;
  canViewJdvp: boolean;
}

export interface TrackConfig {
  id: string;
  name: string; // e.g. 'Academic' | 'TechPro'
  gradeLevel?: string; // 'Grade 11' | 'Grade 12'
  specializations: string[];
}

export interface GradeApprovalSubmission {
  id: string;
  assignmentId: string;
  sectionId: string;
  subjectId: string;
  termId: TermId;
  teacherId: string;
  status: 'draft' | 'submitted' | 'approved' | 'returned';
  submittedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  adviserNotes?: string;
  comments?: GradeApprovalComment[];
  visibleToLearners: boolean;
}

export interface GradeApprovalComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: Role;
  text: string;
  createdAt: string;
}

export interface Teacher {
  id: string;
  name: string;
  employeeId: string;
  birthDate?: string; // YYYY-MM-DD
  department: string;
  position?: string; // e.g. 'Teacher I'
  email: string;
  gradeLeaderLevel?: string; // e.g. 'Grade 11' | 'Grade 12'
  isShsCoordinator?: boolean; // Can hold simultaneously with Subject Teacher, Adviser, Grade Leader
  permissions?: Partial<TeacherPermissions>;
  avatarDataUrl?: string; // Chat & header profile photo
}

export interface Section {
  id: string;
  name: string;
  gradeLevel: string;
  track: string;
  specialization?: string; // set only when the section has exactly one
  specializations?: string[]; // everything offered in this section
  room: string;
}

export interface Subject {
  id: string;
  code: string;
  title: string;
  category: 'Core' | 'Applied' | 'Specialized';
  defaultWeights: GradeWeights;
  // Prospectus details
  gradeLevel?: 'Grade 11' | 'Grade 12';
  offeredTo?: string[]; // ASSH, BE, GAS, ABM, EIM, ...
  terms?: TermId[];
  schoolYear?: string; // blank = every school year
  hours?: number; // required number of hours, shown on the prospectus
  prerequisite?: string;
}

export interface Assignment {
  id: string;
  sectionId: string;
  subjectId: string;
  teacherId: string;
  schedule: string;
  weights: GradeWeights;
  active: boolean;
  createdAt: string;
}

export interface AdviserAssignment {
  id: string;
  sectionId: string;
  teacherId: string;
  assignedAt: string;
}

export interface LisLearner {
  name?: string; // requests filed before names were split
  lastName?: string;
  firstName?: string;
  middleName?: string;
  extName?: string;
  lrn: string;
  birthDate?: string;
  gender?: string;
  motherName?: string;
  term: string;
  file?: { name: string; path: string };
}

export interface LisRequest {
  id: string;
  code: string;
  teacherId: string;
  adviserName: string;
  sectionName: string;
  gradeLevel: string;
  schoolYear: string;
  type: string;
  details: string;
  learners: LisLearner[];
  files: { name: string; path: string }[];
  status: string;
  remarks?: string;
  divisionReference?: string;
  createdAt: string;
  history: { status: string; note: string; at: string }[];
}

export interface Learner {
  id: string;
  lrn: string; // 12-digit official DepEd Learner Reference Number (NOT used as login username)
  lastName: string;
  firstName: string;
  middleInitial: string;
  middleName?: string; // full middle name, printed on school forms
  birthDate?: string; // YYYY-MM-DD
  sf9Comments?: Partial<Record<TermId, string>>; // adviser's remarks on the report card
  gender: 'Male' | 'Female';
  sectionId: string;
  specialization?: string;
  guardianName: string;
  guardianRelation: string;
  guardianContact: string;
  portalUsername: string; // Auto-generated unique username (e.g. andrea.al42)
  portalPin: string; // Auto-generated password/PIN
  pinUpdatedAt: string;
  pinUpdatedBy: string;
  avatarDataUrl?: string; // Synced profile photo (data URL)
}

export interface Assessment {
  id: string;
  assignmentId: string;
  termId: TermId;
  category: ComponentCategory;
  title: string;
  maxScore: number;
  date: string;
}

export interface ScoreEntry {
  assessmentId: string;
  learnerId: string;
  score: number | null;
  updatedAt: string;
  updatedBy: string;
}

export interface LearnerFeedback {
  id: string;
  assignmentId: string;
  termId: TermId;
  learnerId: string;
  comment: string;
  updatedAt: string;
  updatedBy: string;
}

export interface LackingItem {
  id: string;
  assignmentId: string;
  termId: TermId;
  learnerId: string;
  title: string;
  status: 'pending' | 'released' | 'cleared';
  dueDate: string;
  updatedAt: string;
  updatedBy: string;
}

export interface PostedGrade {
  id: string;
  assignmentId: string;
  termId: TermId;
  learnerId: string;
  initialGrade: number;
  finalGrade: number;
  gradingMode: GradingMode;
  postedAt: string;
  postedByTeacherId: string;
  manual?: boolean;
}

export interface TermInfo {
  id: TermId;
  label: string;
  shortLabel: string;
  semester: string;
  startDate: string;
  endDate: string;
  description?: string;
  locked: boolean;
  lockedAt?: string;
  lockedBy?: string;
}

export interface ParentAcknowledgement {
  learnerId: string;
  termId: TermId;
  guardianName: string;
  acknowledgedAt: string;
}

export interface ActivityLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  action: string;
  category:
    | 'assignment'
    | 'grading'
    | 'posting'
    | 'term_lock'
    | 'adviser'
    | 'learner'
    | 'schedule'
    | 'monitoring'
    | 'report'
    | 'settings'
    | 'backup';
  details: string;
  termId?: TermId;
  sectionId?: string;
  subjectId?: string;
  timestamp: string;
}

export interface ScheduleEntry {
  termId?: TermId; // each term has its own schedule
  id: string;
  gradeLevel: string;
  sectionId: string;
  subjectId: string; // or 'homeroom' for Daily / Homeroom
  teacherId: string;
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Mon–Thu' | 'Tue–Fri' | 'Mon–Fri' | string;
  days?: string[]; // e.g. ['Mon', 'Tue', 'Wed', 'Thu']
  startTime: string; // e.g. "08:00 AM"
  endTime: string; // e.g. "09:00 AM"
  room: string;
  uploadedBy: string;
  updatedAt: string;
  isOverride?: boolean;
  overrideReason?: string;
  tagged?: boolean; // already copied to Teacher Tagging
}

export interface AdminLoadEntry {
  id: string;
  teacherId: string;
  designation: string;
  syHours: number;
}

export interface ItlPostRecord {
  teacherId: string;
  gradeLevel: string;
  status: 'draft' | 'posted';
  postedById: string;
  postedByName: string;
  postedByRole: string;
  postedAt: string;
  remarks?: string;
  termId?: TermId; // an ITL is posted per term
}

export type JdvpProgramType = 'JDVP' | 'OJT';
export type JdvpStatus =
  | 'Passed'
  | 'Ongoing'
  | 'Needs Completion'
  | 'At Risk'
  | 'Not Yet Deployed';

export type NcStatus = 'Not Taking' | 'For Assessment' | 'Competent' | 'Not Yet Competent';

export interface JdvpRecord {
  id: string;
  learnerId: string;
  sectionId: string;
  programType: JdvpProgramType;
  partnerName: string;
  supervisorName: string;
  supervisorContact: string;
  requiredHours: number;
  renderedHours: number;
  rating: number | null;
  status: JdvpStatus;
  remarks: string;
  ncStatus?: NcStatus;
  ncTitle?: string;
  ncDate?: string;
  /** Grade leader's decision. An adviser's edit sets it back to Pending. */
  approval?: 'Pending' | 'Approved' | 'Returned';
  returnNote?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface MonthlyEnrollmentRecord {
  id: string;
  monthKey: string; // 'YYYY-MM'
  sectionId: string;
  gradeLevel: string;
  track: string;
  specialization: string;
  maleEnrolled: number;
  femaleEnrolled: number;
  maleTransferIn: number;
  femaleTransferIn: number;
  maleTransferOut: number;
  femaleTransferOut: number;
  maleDropped: number;
  femaleDropped: number;
  updatedAt: string;
  updatedBy: string;
}

export interface FaceScanLog {
  id: string;
  learnerId: string;
  learnerName: string;
  date: string;
  time: string;
  sectionName: string;
  photoDataUrl?: string;
}

export type AttendanceStatus = 'P' | 'L' | 'A' | 'E';

export interface AttendanceRecord {
  id: string;
  assignmentId: string;
  termId: TermId;
  date: string; // YYYY-MM-DD
  learnerId: string;
  status: AttendanceStatus;
  note?: string;
}

export interface AnecdotalRecord {
  id: string;
  learnerId: string;
  sectionId: string;
  termId: TermId;
  date: string;
  type: 'positive' | 'concern' | 'intervention';
  title: string;
  details: string;
  actionTaken: string;
  recordedBy: string;
  status: 'open' | 'resolved';
}

export type DepEdCoreValue = 'Maka-Diyos' | 'Makatao' | 'Makakalikasan' | 'Makabansa';
export type ConductRating = 'AO' | 'SO' | 'RO' | 'NO';

export interface BehaviorRecord {
  id: string;
  learnerId: string;
  sectionId: string;
  termId: TermId;
  date: string;
  coreValue: DepEdCoreValue;
  rating: ConductRating;
  remarks: string;
  recordedBy: string;
}

export interface GuidanceReport {
  id: string;
  learnerId: string;
  sectionId: string;
  termId: TermId;
  date: string;
  concern: string;
  referredBy: string;
  counselorNotes: string;
  parentNotified: boolean;
  status: 'scheduled' | 'in_progress' | 'resolved';
  nextFollowUp?: string;
}

export interface SchoolEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  category: 'academic' | 'exam' | 'meeting' | 'activity';
  description?: string;
}

export interface HolidayEntry {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD (start date)
  endDate?: string; // Optional YYYY-MM-DD (for multi-day holidays/breaks)
  type: 'Regular' | 'Special Non-Working' | 'School Holiday';
  noClass?: boolean; // Defaults to true
  description?: string;
}

export type DepEdBlockKind = 'instructional' | 'end_of_term' | 'break';

export interface DepEdCalendarEntry {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  kind: DepEdBlockKind;
}

export interface AttendanceSubmission {
  id: string;
  sectionId: string;
  assignmentId: string;
  monthKey: string; // YYYY-MM
  termId: TermId;
  submittedBy: string;
  submittedByName: string;
  submittedAt: string;
  status: 'submitted' | 'verified';
  autoSubmitted?: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  remarks?: string;
  summary: {
    present: number;
    late: number;
    excused: number;
    absent: number;
    droppedOrTransferred: number;
    totalLearners: number;
  };
}

export interface DllSubmission {
  id: string;
  teacherId: string;
  teacherName: string;
  termId: TermId;
  weekNumber: number;
  subjectCode?: string;
  topic: string;
  fileLink?: string;
  submittedAt: string;
  status: 'submitted' | 'reviewed' | 'returned';
  reviewedBy?: string;
  remarks?: string;
}

export interface DllReminder {
  id: string;
  teacherId: string;
  termId: TermId;
  weekNumber: number;
  sentByName: string;
  sentAt: string;
  message: string;
}

export interface FacultyChatMessage {
  image?: string;
  deleted?: boolean;
  id: string;
  channelType: 'group' | 'dm';
  peerKey: string; // 'faculty-all' or sorted 'idA::idB'
  senderId: string;
  senderName: string;
  senderRole: Role;
  text: string;
  timestamp: string;
}

export type MedicalRequestStatus = 'pending' | 'attended' | 'sent_home' | 'referred';
export type MedicalUrgency = 'low' | 'normal' | 'urgent';

export interface MedicalRequest {
  id: string;
  learnerId: string;
  learnerName: string;
  sectionId: string;
  sectionName: string;
  requestedById: string;
  requestedByName: string;
  complaint: string;
  medicineRequested: string;
  urgency: MedicalUrgency;
  notes?: string;
  status: MedicalRequestStatus;
  handledByName?: string;
  handledAt?: string;
  actionTaken?: string;
  createdAt: string;
}

export interface NotebookEntry {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  category: string;
  pinned: boolean;
  updatedAt: string;
}

export interface LabInventoryItem {
  id: string;
  assetTag: string;
  name: string;
  category: 'Desktop' | 'Laptop' | 'Peripheral' | 'Network' | 'Furniture' | 'Software';
  labRoom: string;
  quantity: number;
  workingCount: number;
  status: 'Operational' | 'For Repair' | 'Condemned';
  remarks: string;
  lastChecked: string;
}

export interface Signatory {
  id: string;
  role: string;
  name: string;
  title: string;
  scope: string;
}

export interface GeneratedFormRecord {
  id: string;
  formType:
    | 'SF9 Report Card'
    | 'SF2 Daily Attendance'
    | 'SF5 Promotion Report'
    | 'SF10 Permanent Record'
    | 'Mastersheet'
    | 'Grade Sheet'
    | 'Class Schedule'
    | 'ITL Form'
    | 'Grade Summary'
    | 'Learner Credentials'
    | 'ID Cards'
    | 'Attendance Sheet'
    | 'Guidance Report'
    | 'Lab Inventory'
    | 'School Backup'
    | 'Class Record Template'
    | 'JDVP / OJT Report'
    | 'Monthly Enrollment';
  title: string;
  generatedBy: string;
  termId?: TermId;
  sectionId?: string;
  generatedAt: string;
}

export type SchoolFormKey = 'SF2' | 'SF5' | 'SF9';

export interface FormSignatories {
  headName: string;
  headTitle: string;
  reviewers: string[]; // SF5A: SCC members
  coChair: string;
}

export interface SchoolMeta {
  sf4Mode?: 'manual' | 'auto'; // admin switch; empty = auto
  name: string;
  division: string;
  region: string;
  schoolId: string;
  schoolYear: string;
  schoolYearStart?: string;
  schoolYearEnd?: string;
  principalName: string;
  address?: string;
  contactEmail?: string;
  adminAvatarDataUrl?: string;
  classProgramSignatories?: string[][]; // [label, name, position]
  signers?: { principal?: string; hrmo?: string; asds?: string };
  formSignatories?: Partial<Record<SchoolFormKey, FormSignatories>>;
  submissionHidden?: string[]; // items the admin switched off under Submissions
  lisPreparedBy?: string[]; // [name, position] on the LIS enrollment report
  topCutoff?: number; // lowest grade listed in Top Performing Students
  topLimit?: number; // highest rank listed, 0 = everyone
  sf9Map?: Record<string, Record<string, string>>; // sectionId → SF9 row → assignment id
  attendanceDeadlineDay?: number; // 1–31 (default 30)
  attendanceAutoSubmit?: boolean; // default true
  currentWeekNumber?: number; // 1–12 (default 6)
}

export type LeaveStatus = 'pending' | 'noted' | 'recommended' | 'approved' | 'disapproved' | 'cancelled';

export interface LeaveRequest {
  id: string;
  teacherId: string;
  gradeLevel: string;
  type: string;
  otherType?: string;
  dates: string[]; // YYYY-MM-DD working days
  filedAt: string;
  status: LeaveStatus;
  noted?: { by: string; at: string };
  recommended?: { by: string; at: string };
  approved?: { by: string; at: string };
  forwarded?: { by: string; at: string }; // sent to the ADAS for Form 6
  substitutes?: { date: string; scheduleId: string; teacherId: string }[]; // who covers each class
  acknowledged?: string[]; // "who|status" of those who have seen it
  correction?: { dates: string[]; note: string; at: string }; // change the filer is asking for
}

export interface CmssEntry {
  id: string; // section|term|schoolYear
  sectionId: string;
  sectionName: string;
  gradeLevel: string;
  termId: TermId;
  schoolYear: string;
  adviserId: string;
  rows: { subject: string; counts: number[]; skipped?: boolean }[]; // M,F for each of the five rating ranges
  status: 'Draft' | 'Submitted';
  updatedAt: string;
}

export interface SchoolState {
  subjectRequests?: { id: string; title: string; gradeLevel: string; requestedBy: string; at: string }[];
  cmssEntries?: CmssEntry[];
  cmssSubjects?: { id: string; subjects: string[]; removed?: string[] }[]; // id is the section
  lisRequests?: LisRequest[];
  leaveRequests?: LeaveRequest[];
  meta: SchoolMeta;
  gradingMode: GradingMode;
  teachers: Teacher[];
  sections: Section[];
  subjects: Subject[];
  assignments: Assignment[];
  advisers: AdviserAssignment[];
  learners: Learner[];
  assessments: Assessment[];
  scores: ScoreEntry[];
  feedbacks: LearnerFeedback[];
  lackingItems: LackingItem[];
  postedGrades: PostedGrade[];
  terms: TermInfo[];
  parentAcknowledgements: ParentAcknowledgement[];
  activityLogs: ActivityLog[];
  // New v2 modules
  schedules: ScheduleEntry[];
  attendance: AttendanceRecord[];
  anecdotalRecords: AnecdotalRecord[];
  behaviorRecords: BehaviorRecord[];
  guidanceReports: GuidanceReport[];
  schoolEvents: SchoolEvent[];
  holidays: HolidayEntry[];
  notebookEntries: NotebookEntry[];
  labInventory: LabInventoryItem[];
  signatories: Signatory[];
  generatedForms: GeneratedFormRecord[];
  // ITL Admin Load & Face Biometrics Attendance
  adminLoads: AdminLoadEntry[];
  faceRegisteredIds: string[];
  faceScans: FaceScanLog[];
  // Grade Leader / SHS Coordinator modules
  itlPosts: ItlPostRecord[];
  itlMinutes?: Record<string, string>; // typed "No. of Minutes" cells, keyed teacherId|row
  jdvpRecords: JdvpRecord[];
  monthlyEnrollments: MonthlyEnrollmentRecord[];
  // Grade Approval & Learner Release + Configurable Tracks (Academic & TechPro)
  gradeApprovals: GradeApprovalSubmission[];
  trackConfigs: TrackConfig[];
  // Optional Class Record plus-points adjustments: key = `${assignmentId}::${termId}::${learnerId}`
  plusPoints?: Record<string, number>;
  plusReasons?: Record<string, string>;
  // Announcements (Admin / Adviser / Subject Teacher -> Learners / Teachers)
  announcements?: Announcement[];
  // Private & Group Chat Messages per subject
  chatMessages?: ChatMessage[];
  // Learner Status (Active / Dropped out / Transferred out) synced to Class Record & Attendance
  learnerStatuses?: Record<string, LearnerStatusRecord>;
  // "<sectionId>|<YYYY-MM>" -> adviser confirmed learner status for that month
  statusConfirmations?: Record<string, { at: string; by: string }>;
  // SF4: transfer-in / NLPA month per learner, personnel details per teacher, report settings
  sf4Moves?: Record<string, { transferIn?: string; nlpa?: string }>;
  // "<sectionId>|<YYYY-MM>" -> SF4 figures typed by the adviser
  sf4Manual?: Record<string, Sf4Manual>;
  sf4Staff?: Record<string, { position?: string; major?: string; ancillary?: string; residence?: string }>;
  sf4Settings?: { district?: string; deaths?: Record<string, number> };
  // School Archives (Admin only)
  schoolArchives?: SchoolArchiveEntry[];
  // DepEd Academic Calendar blocks & Adviser Attendance Submissions to LIS / Admin
  depEdCalendar?: DepEdCalendarEntry[];
  attendanceSubmissions?: AttendanceSubmission[];
  // DLL Monitoring, Reminders, Teacher Chat, and Medical/Clinic Requests
  dllSubmissions?: DllSubmission[];
  dllReminders?: DllReminder[];
  facultyChatMessages?: FacultyChatMessage[];
  medicalRequests?: MedicalRequest[];
}

export type AnnouncementAudience = 'all_learners' | 'section' | 'all_teachers' | 'everyone';

export interface AnnouncementComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: Role;
  text: string;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  sectionId?: string;
  authorId: string;
  authorName: string;
  authorRole: Role;
  pinned: boolean;
  commentsEnabled: boolean;
  untilDate?: string;
  createdAt: string;
  comments: AnnouncementComment[];
}

export interface ChatMessage {
  image?: string;
  deleted?: boolean;
  id: string;
  channelType: 'private' | 'group';
  assignmentId: string;
  teacherId?: string;
  learnerId?: string;
  senderId: string;
  senderName: string;
  senderRole: Role;
  senderAvatar?: string; // Sent to the learner portal for classmates' messages
  text: string;
  timestamp: string;
}

export type LearnerStatusValue = 'active' | 'dropped' | 'transferred';

export interface LearnerStatusRecord {
  learnerId: string;
  status: LearnerStatusValue;
  effectiveTerm: TermId;
  effectiveMonth?: string; // YYYY-MM
  reason?: string;
  reasonDetail?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SchoolArchiveEntry {
  id: string;
  label: string;
  schoolYear: string;
  archivedAt: string;
  archivedBy: string;
  summary: {
    learners: number;
    sections: number;
    teachers: number;
    postedGrades: number;
  };
}

export interface SessionUser {
  role: Role;
  userId: string; // 'admin' | teacher.id | learner.id
  portalAudience?: 'student' | 'parent';
}
