import { MyTeachingLoad } from '../MyTeachingLoad';
import { ScheduleFlow } from '../ScheduleFlow';
import { DeleteScheduleButton } from '../DeleteScheduleButton';
import type { Section } from '../../types/school';
import { officialSubject } from '../../utils/ecrWeights';
import { scheduleConflicts } from '../../utils/scheduleTags';
import { principalName } from '../../utils/signatories';
import { onePerSection } from '../../utils/tracks';
import { todayIso as currentDate } from '../../utils/today';
import type { Assignment } from '../../types/school';
import { dailyId, sectionSubmission } from '../../utils/monthAttendance';
import { AncillaryInput, SubjectOptions } from '../Extras';
import { printA4, downloadA4 } from '../../utils/a4';
import { AttendanceRecordSheet } from '../AttendanceRecordSheet';
import { supabase } from '../../supabase';
import { ScanPhotos } from '../ScanPhotos';
import { FaceAttendance } from '../FaceAttendance';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  Images,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  ScanFace,
  Send,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { Modal } from '../Modal';
import { SchoolSeals } from '../SchoolSeals';
import { ClassRecordExcelModal } from '../ClassRecordExcelModal';
import {
  AttendanceStatus,
  ComponentCategory,
  ScheduleEntry,
  TermId,
} from '../../types/school';
import {
  calculateLearnerGrade,
  COMPONENT_LABELS,
  downloadCsv,
  formatLearnerFullName,
  getGradeRemarks,
} from '../../utils/grading';

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const DAY_SHORT_BY_INDEX = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function expandScheduleDays(entry: Pick<ScheduleEntry, 'day' | 'days'>): string[] {
  if (Array.isArray(entry.days) && entry.days.length > 0) return entry.days;
  const d = entry.day || '';
  if (d === 'Mon–Thu' || d === 'Mon-Thu') return ['Mon', 'Tue', 'Wed', 'Thu'];
  if (d === 'Tue–Fri' || d === 'Tue-Fri') return ['Tue', 'Wed', 'Thu', 'Fri'];
  if (d === 'Mon–Fri' || d === 'Mon-Fri') return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const found = ALL_DAYS.filter((name) => d.includes(name));
  return found.length > 0 ? [...found] : ['Mon', 'Tue', 'Wed', 'Thu'];
}

function parseTimeToMinutes(timeStr: string): number | null {
  if (!timeStr) return null;
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  let hh = Number(m[1]);
  const mm = Number(m[2]);
  const ap = m[3].toUpperCase();
  if (ap === 'PM' && hh < 12) hh += 12;
  if (ap === 'AM' && hh === 12) hh = 0;
  return hh * 60 + mm;
}

function calcHoursPerMeeting(startTime: string, endTime: string): number {
  const s = parseTimeToMinutes(startTime);
  const e = parseTimeToMinutes(endTime);
  if (s === null || e === null || e <= s) return 1;
  return Math.round(((e - s) / 60) * 100) / 100;
}

function buildTimeLabel(hour: string, minute: string, ampm: string): string {
  if (!hour || hour === '--') return '';
  return `${hour}:${minute || '00'} ${ampm}`;
}

function splitTimeParts(timeStr: string): { h: string; m: string; ap: string } {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return { h: '08', m: '00', ap: 'AM' };
  return { h: match[1].padStart(2, '0'), m: match[2], ap: match[3].toUpperCase() };
}

function countMeetingDaysInRange(
  startIso: string,
  endIso: string,
  allowedDays: string[],
  holidayDates: Set<string>
): number {
  if (!startIso || !endIso || endIso < startIso) return 0;
  const allowed = new Set(allowedDays);
  let count = 0;
  const cursor = new Date(`${startIso}T12:00:00`);
  const end = new Date(`${endIso}T12:00:00`);
  let guard = 0;
  while (cursor <= end && guard < 450) {
    const key = cursor.toISOString().slice(0, 10);
    const dayName = DAY_SHORT_BY_INDEX[cursor.getDay()];
    if (allowed.has(dayName) && !holidayDates.has(key)) {
      count += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return count;
}

function listClassDatesInMonth(
  year: number,
  monthIndex: number,
  syStart: string,
  syEnd: string,
  includeFuture: boolean,
  todayIso: string,
  allowedDays: string[],
  holidayDates: Set<string>
): string[] {
  const result: string[] = [];
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const allowed = new Set(allowedDays);
  for (let d = 1; d <= daysInMonth; d++) {
    const mStr = String(monthIndex + 1).padStart(2, '0');
    const dStr = String(d).padStart(2, '0');
    const iso = `${year}-${mStr}-${dStr}`;
    if (iso < syStart || iso > syEnd) continue;
    if (!includeFuture && iso > todayIso) continue;
    const dow = new Date(`${iso}T12:00:00`).getDay();
    if (dow === 0 || dow === 6) continue;
    if (!allowed.has(DAY_SHORT_BY_INDEX[dow])) continue;
    if (holidayDates.has(iso)) continue;
    result.push(iso);
  }
  return result;
}

function formatLongDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatHrs(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

interface LnhsSlotDef {
  id: string;
  label: string;
  minLabel: string;
  minutes: number;
  startMin: number;
  endMin: number;
  startParts: { h: string; m: string; ap: string };
  endParts: { h: string; m: string; ap: string };
  fixedBanner?: string;
  isPink?: boolean;
  exact?: boolean; // built from the plotted times, so only those exact times belong here
}

const ITL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;

const LNHS_ITL_SLOTS: LnhsSlotDef[] = [
  {
    id: 'flag',
    label: '7:15 - 7:30',
    minLabel: '.(15)',
    minutes: 15,
    startMin: 435,
    endMin: 450,
    startParts: { h: '07', m: '15', ap: 'AM' },
    endParts: { h: '07', m: '30', ap: 'AM' },
    fixedBanner: 'FLAG RAISING CEREMONY',
  },
  {
    id: 'raeg',
    label: '7:30 - 8:00',
    minLabel: '30',
    minutes: 30,
    startMin: 450,
    endMin: 480,
    startParts: { h: '07', m: '30', ap: 'AM' },
    endParts: { h: '08', m: '00', ap: 'AM' },
    fixedBanner: 'RAEG / NMP',
  },
  {
    id: 'p1',
    label: '8:00 - 8:45',
    minLabel: '45',
    minutes: 45,
    startMin: 480,
    endMin: 525,
    startParts: { h: '08', m: '00', ap: 'AM' },
    endParts: { h: '08', m: '45', ap: 'AM' },
  },
  {
    id: 'p2',
    label: '8:45 - 9:30',
    minLabel: '45',
    minutes: 45,
    startMin: 525,
    endMin: 570,
    startParts: { h: '08', m: '45', ap: 'AM' },
    endParts: { h: '09', m: '30', ap: 'AM' },
  },
  {
    id: 'health',
    label: '9:30 - 9:45',
    minLabel: '.(15)',
    minutes: 15,
    startMin: 570,
    endMin: 585,
    startParts: { h: '09', m: '30', ap: 'AM' },
    endParts: { h: '09', m: '45', ap: 'AM' },
    fixedBanner: 'HEALTH BREAK',
    isPink: true,
  },
  {
    id: 'p3',
    label: '9:45 - 10:30',
    minLabel: '45',
    minutes: 45,
    startMin: 585,
    endMin: 630,
    startParts: { h: '09', m: '45', ap: 'AM' },
    endParts: { h: '10', m: '30', ap: 'AM' },
  },
  {
    id: 'p4',
    label: '10:30 - 11:15',
    minLabel: '45',
    minutes: 45,
    startMin: 630,
    endMin: 675,
    startParts: { h: '10', m: '30', ap: 'AM' },
    endParts: { h: '11', m: '15', ap: 'AM' },
  },
  {
    id: 'p5',
    label: '11:15 - 12:00',
    minLabel: '45',
    minutes: 45,
    startMin: 675,
    endMin: 720,
    startParts: { h: '11', m: '15', ap: 'AM' },
    endParts: { h: '12', m: '00', ap: 'PM' },
  },
  {
    id: 'lunch',
    label: '12:00 - 1:00',
    minLabel: '60',
    minutes: 60,
    startMin: 720,
    endMin: 780,
    startParts: { h: '12', m: '00', ap: 'PM' },
    endParts: { h: '01', m: '00', ap: 'PM' },
    fixedBanner: 'LUNCH BREAK',
    isPink: true,
  },
  {
    id: 'p6',
    label: '1:00 - 1:45',
    minLabel: '45',
    minutes: 45,
    startMin: 780,
    endMin: 825,
    startParts: { h: '01', m: '00', ap: 'PM' },
    endParts: { h: '01', m: '45', ap: 'PM' },
  },
  {
    id: 'p7',
    label: '1:45 - 2:30',
    minLabel: '45',
    minutes: 45,
    startMin: 825,
    endMin: 870,
    startParts: { h: '01', m: '45', ap: 'PM' },
    endParts: { h: '02', m: '30', ap: 'PM' },
  },
  {
    id: 'p8',
    label: '2:30 - 3:15',
    minLabel: '45',
    minutes: 45,
    startMin: 870,
    endMin: 915,
    startParts: { h: '02', m: '30', ap: 'PM' },
    endParts: { h: '03', m: '15', ap: 'PM' },
  },
  {
    id: 'p9',
    label: '3:15 - 4:00',
    minLabel: '45',
    minutes: 45,
    startMin: 915,
    endMin: 960,
    startParts: { h: '03', m: '15', ap: 'PM' },
    endParts: { h: '04', m: '00', ap: 'PM' },
  },
];

function slotMatchesEntry(slot: LnhsSlotDef, day: string, entry: ScheduleEntry): boolean {
  const days = expandScheduleDays(entry);
  if (!days.includes(day)) return false;
  const s = parseTimeToMinutes(entry.startTime);
  const e = parseTimeToMinutes(entry.endTime);
  if (s === null || e === null || e <= s) return false;
  return slot.exact ? s === slot.startMin && e === slot.endMin : s < slot.endMin && e > slot.startMin;
}

/** The default LNHS blocks, or rows taken from the teacher's own times when they do not fit those blocks. */
function itlSlotsFor(scheds: ScheduleEntry[]): LnhsSlotDef[] {
  const times = scheds
    .map((x) => [parseTimeToMinutes(x.startTime), parseTimeToMinutes(x.endTime)])
    .filter((t): t is [number, number] => t[0] !== null && t[1] !== null && t[1] > t[0]);
  const classSlots = LNHS_ITL_SLOTS.filter((s) => !s.fixedBanner);
  const fits = times.every(([from, to]) =>
    classSlots.some((s) => s.startMin === from) && classSlots.some((s) => s.endMin === to)
    && !LNHS_ITL_SLOTS.some((s) => s.fixedBanner && from < s.endMin && to > s.startMin));
  if (fits) return LNHS_ITL_SLOTS;
  const parts = (n: number) => ({ h: String(Math.floor(n / 60) % 12 || 12).padStart(2, '0'), m: String(n % 60).padStart(2, '0'), ap: n >= 720 ? 'PM' : 'AM' });
  const make = (startMin: number, endMin: number, extra: Partial<LnhsSlotDef>): LnhsSlotDef => {
    const a = parts(startMin);
    const b = parts(endMin);
    return {
      id: `${startMin}-${endMin}`, label: `${Number(a.h)}:${a.m} - ${Number(b.h)}:${b.m}`, minLabel: String(endMin - startMin),
      minutes: endMin - startMin, startMin, endMin, startParts: a, endParts: b, ...extra,
    };
  };
  const free = (from: number, to: number) => !times.some(([a, b]) => a < to && b > from);
  const slots = [...new Set(times.map(([a, b]) => `${a}-${b}`))].map((k) => {
    const [a, b] = k.split('-').map(Number);
    return make(a, b, { exact: true });
  });
  if (free(570, 600)) slots.push(make(570, 600, { id: 'health', fixedBanner: 'HEALTH BREAK', isPink: true }));
  if (free(720, 780)) slots.push(make(720, 780, { id: 'lunch', fixedBanner: 'LUNCH BREAK', isPink: true }));
  else if (free(720, 750)) slots.push(make(720, 750, { id: 'lunch', fixedBanner: 'LUNCH BREAK', isPink: true }));
  return slots.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
}

function timesOverlap(s1: number, e1: number, s2: number, e2: number): boolean {
  return s1 < e2 && e1 > s2;
}

/* ============================================================
   1. CLASS SCHEDULE & INDIVIDUAL TEACHING LOAD (ITL)
   ============================================================ */
/** Type part of a name or employee ID and the first match is selected right away. */
const TeacherSearch: React.FC<{ teachers: { id: string; name: string; employeeId?: string }[]; onPick: (id: string) => void; className?: string }> = ({ teachers, onPick, className = '' }) => {
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const find = (q: string[]) => teachers.filter((t) => q.every((w) => `${t.name} ${t.employeeId ?? ''}`.toLowerCase().includes(w)));
  const matches = words.length ? find(words) : [];
  return (
    <span className={`inline-block ${className}`}>
      <input type="search" value={query} placeholder="Search teacher name…" aria-label="Search teacher"
        onChange={(e) => {
          setQuery(e.target.value);
          const q = e.target.value.toLowerCase().split(/[\s,]+/).filter(Boolean);
          const first = q.length ? find(q)[0] : undefined;
          if (first) onPick(first.id);
        }}
        className="w-full rounded-xl border border-[#cfdceb] bg-white px-3.5 py-2 text-xs font-bold text-[#0f2748]" />
      {words.length > 0 && matches.length !== 1 && (
        <span role="status" className="mt-1 block text-[11px] font-bold text-amber-800">
          {matches.length ? `${matches.length} matches. Showing ${matches[0].name}. Keep typing.` : 'No teacher found.'}
        </span>
      )}
    </span>
  );
};

interface ClassScheduleModuleProps {
  mode: 'admin' | 'teacher' | 'teacher-own' | 'leader';
  teacherId?: string;
}

export const ClassScheduleModule: React.FC<ClassScheduleModuleProps> = ({
  mode,
  teacherId,
}) => {
  const {
    state,
    getSectionName,
    getSubjectById,
    getTeacherName,
    getEffectivePermissions,
    addScheduleEntry,
    updateScheduleEntry,
    deleteScheduleEntry,
    setItlMinutes,
    importScheduleEntries,
    addAdminLoad,
    updateAdminLoad,
    deleteAdminLoad,
    activeTerm,
    postTeacherItl,
    recordGeneratedForm,
    notify,
    requestSubject,
  } = useSchool();

  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    teacherId ?? state.teachers[0]?.id ?? ''
  );
  const actorTeacher = teacherId ? state.teachers.find((t) => t.id === teacherId) : undefined;
  const actorPerms = teacherId ? getEffectivePermissions(teacherId) : undefined;
  const isGradeLeader = Boolean(actorTeacher?.gradeLeaderLevel);
  const isShsCoordinator = Boolean(actorTeacher?.isShsCoordinator);
  const isPersonalOnly = mode === 'teacher-own';
  // Only the School Admin and grade leaders may add or change designations.
  const canEditLoads = mode === 'admin' || isGradeLeader;
  const canUpload =
    !isPersonalOnly &&
    (mode === 'admin' ||
      mode === 'leader' ||
      isGradeLeader ||
      isShsCoordinator ||
      Boolean(actorPerms?.canPlotSchedule));
  const currentTeacherId = isPersonalOnly
    ? teacherId || ''
    : canUpload
    ? selectedTeacherId || teacherId || state.teachers[0]?.id || ''
    : teacherId || selectedTeacherId;
  const teacher = state.teachers.find((t) => t.id === currentTeacherId);
  const itlPost = state.itlPosts.find((p) => p.teacherId === currentTeacherId);

  // Add / Edit class schedule inline form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [secId, setSecId] = useState(state.sections[0]?.id ?? '');
  const [subId, setSubId] = useState<string>(state.subjects[0]?.id ?? 'homeroom');
  const [startH, setStartH] = useState('08');
  const [startM, setStartM] = useState('00');
  const [startAp, setStartAp] = useState('AM');
  const [endH, setEndH] = useState('08');
  const [endM, setEndM] = useState('45');
  const [endAp, setEndAp] = useState('AM');
  const [room, setRoom] = useState('');
  const [selectedDays, setSelectedDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu']);
  const [overrideConflict, setOverrideConflict] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');

  // A grade leader sees only the subjects of their own grade level and asks the LIS Coordinator for missing ones.
  const leaderGrade = mode !== 'admin' && !isShsCoordinator ? actorTeacher?.gradeLeaderLevel : undefined;
  const [subjectSearch, setSubjectSearch] = useState('');
  const gradesOf = (s: (typeof state.subjects)[number]): string[] => {
    const used = state.assignments.filter((a) => a.subjectId === s.id && a.active)
      .map((a) => state.sections.find((x) => x.id === a.sectionId)?.gradeLevel).filter((g): g is Section['gradeLevel'] => !!g);
    if (used.length) return used;
    const suffix = /(11|12)\s*$/.exec(s.code)?.[1];
    if (suffix) return [`Grade ${suffix}`];
    return officialSubject(s.title) ? ['Grade 11'] : ['Grade 11', 'Grade 12'];
  };
  const needle = subjectSearch.trim().toLowerCase();
  const gradeSubjects = state.subjects.filter((s) => !leaderGrade || gradesOf(s).includes(leaderGrade));
  const foundSubjects = needle ? gradeSubjects.filter((s) => `${s.code} ${s.title}`.toLowerCase().includes(needle)) : gradeSubjects;

  // Schedule and designation share one builder card, so nobody has to scroll down to add either.
  const designHere = canUpload && canEditLoads;
  const [builderTab, setBuilderTab] = useState<'class' | 'admin'>('class');
  const builderRef = useRef<HTMLElement | null>(null);
  const onDesignTab = designHere && builderTab === 'admin';

  // Admin load modal
  const [showAddAdminLoad, setShowAddAdminLoad] = useState(false);
  const [alDesignation, setAlDesignation] = useState('');
  const [alHours, setAlHours] = useState('60');

  // ITL Preview / Print Modal
  const [showItlModal, setShowItlModal] = useState(false);

  const itlRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const syStart = state.meta.schoolYearStart ?? '2026-06-08';
  const syEnd = state.meta.schoolYearEnd ?? '2027-04-08';
  const todayIso = currentDate();

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    state.holidays.forEach((h) => map.set(h.date, h.name));
    return map;
  }, [state.holidays]);

  const holidayDates = useMemo(() => new Set(holidayMap.keys()), [holidayMap]);

  const teacherSchedules = useMemo(
    () => state.schedules.filter((s) => s.teacherId === currentTeacherId),
    [state.schedules, currentTeacherId]
  );

  const teacherAdminLoads = useMemo(
    () => state.adminLoads.filter((a) => a.teacherId === currentTeacherId),
    [state.adminLoads, currentTeacherId]
  );

  // Month bounds for "This month (hrs)"
  const monthStart = `${todayIso.slice(0, 7)}-01`;
  const monthEndObj = new Date(Number(todayIso.slice(0, 4)), Number(todayIso.slice(5, 7)), 0);
  const monthEnd = `${todayIso.slice(0, 7)}-${String(monthEndObj.getDate()).padStart(2, '0')}`;

  const workloadRows = useMemo(() => {
    return teacherSchedules.map((slot) => {
      const daysList = expandScheduleDays(slot);
      const hrsPerMeeting = calcHoursPerMeeting(slot.startTime, slot.endTime);
      const hrsPerWeek = Math.round(hrsPerMeeting * daysList.length * 100) / 100;
      const monthMeetings = countMeetingDaysInRange(monthStart, monthEnd, daysList, holidayDates);
      const syToDateMeetings = countMeetingDaysInRange(syStart, todayIso, daysList, holidayDates);
      const syTotalMeetings = countMeetingDaysInRange(syStart, syEnd, daysList, holidayDates);

      return {
        slot,
        daysList,
        hrsPerMeeting,
        hrsPerWeek,
        thisMonthHrs: Math.round(hrsPerMeeting * monthMeetings * 100) / 100,
        syToDateHrs: Math.round(hrsPerMeeting * syToDateMeetings * 100) / 100,
        syTotalHrs: Math.round(hrsPerMeeting * syTotalMeetings * 100) / 100,
      };
    });
  }, [teacherSchedules, monthStart, monthEnd, syStart, syEnd, todayIso, holidayDates]);

  const totals = useMemo(() => {
    const hrsPerWeek = workloadRows.reduce((s, r) => s + r.hrsPerWeek, 0);
    const thisMonthHrs = workloadRows.reduce((s, r) => s + r.thisMonthHrs, 0);
    const syToDateHrs = workloadRows.reduce((s, r) => s + r.syToDateHrs, 0);
    const syTotalHrs = workloadRows.reduce((s, r) => s + r.syTotalHrs, 0);
    const adminHrs = teacherAdminLoads.reduce((s, a) => s + Number(a.syHours || 0), 0);
    return {
      hrsPerWeek: Math.round(hrsPerWeek * 100) / 100,
      thisMonthHrs: Math.round(thisMonthHrs * 100) / 100,
      syToDateHrs: Math.round(syToDateHrs * 100) / 100,
      syTotalHrs: Math.round(syTotalHrs * 100) / 100,
      adminHrs: Math.round(adminHrs * 100) / 100,
      grandTotal: Math.round((syTotalHrs + adminHrs) * 100) / 100,
    };
  }, [workloadRows, teacherAdminLoads]);

  // One card per subject and section, its time slots in the order of the school day.
  const loadGroups = useMemo(() => {
    const at = (t: string) => {
      const p = splitTimeParts(t);
      return ((Number(p.h) % 12) + (p.ap === 'PM' ? 12 : 0)) * 60 + Number(p.m);
    };
    const map = new Map<string, typeof workloadRows>();
    [...workloadRows]
      .sort((a, b) => at(a.slot.startTime) - at(b.slot.startTime))
      .forEach((r) => {
        const key = `${r.slot.sectionId}|${r.slot.subjectId}`;
        map.set(key, [...(map.get(key) ?? []), r]);
      });
    return [...map.entries()];
  }, [workloadRows]);

  const todayHoliday = holidayMap.get(todayIso);
  const todayDayName = DAY_SHORT_BY_INDEX[new Date(`${todayIso}T12:00:00`).getDay()];
  const todaysClasses = todayHoliday
    ? []
    : workloadRows.filter((r) => r.daysList.includes(todayDayName));

  const toggleDay = (d: string) => {
    setSelectedDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setRoom('');
    setSelectedDays(['Mon', 'Tue', 'Wed', 'Thu']);
    setOverrideConflict(false);
    setOverrideReason('');
  };

  // Cross-grade conflict check (checks BOTH Grade 11 and Grade 12!)
  const draftStartLabel = buildTimeLabel(startH, startM, startAp) || '08:00 AM';
  const draftEndLabel = buildTimeLabel(endH, endM, endAp) || '08:45 AM';
  // The form keeps its values after saving, so the slot just saved must not count as a conflict with itself.
  const alreadySaved = !editingId
    ? state.schedules.find(
        (x) =>
          x.teacherId === currentTeacherId &&
          x.sectionId === secId &&
          x.subjectId === subId &&
          parseTimeToMinutes(x.startTime) === parseTimeToMinutes(draftStartLabel) &&
          parseTimeToMinutes(x.endTime) === parseTimeToMinutes(draftEndLabel) &&
          [...expandScheduleDays(x)].sort().join() === [...selectedDays].sort().join()
      )
    : undefined;
  const detectedConflicts = useMemo(() => {
    const sMin = parseTimeToMinutes(draftStartLabel);
    const eMin = parseTimeToMinutes(draftEndLabel);
    if (sMin === null || eMin === null || eMin <= sMin || selectedDays.length === 0) return [];
    const results: Array<{ kind: 'teacher' | 'section'; entry: ScheduleEntry; overlapDays: string[] }> = [];
    for (const entry of state.schedules) {
      if ((editingId && entry.id === editingId) || entry.id === alreadySaved?.id) continue;
      const es = parseTimeToMinutes(entry.startTime);
      const ee = parseTimeToMinutes(entry.endTime);
      if (es === null || ee === null || !timesOverlap(sMin, eMin, es, ee)) continue;
      const eDays = expandScheduleDays(entry);
      const overlapDays = selectedDays.filter((d) => eDays.includes(d));
      if (overlapDays.length === 0) continue;
      if (entry.teacherId === currentTeacherId) {
        results.push({ kind: 'teacher', entry, overlapDays });
      } else if (entry.sectionId === secId) {
        results.push({ kind: 'section', entry, overlapDays });
      }
    }
    return results;
  }, [state.schedules, editingId, draftStartLabel, draftEndLabel, selectedDays, currentTeacherId, secId, alreadySaved?.id]);

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedDays.length === 0) {
      notify('Select at least one class day.', 'warning');
      return;
    }
    const sMin = parseTimeToMinutes(draftStartLabel);
    const eMin = parseTimeToMinutes(draftEndLabel);
    if (sMin === null || eMin === null || eMin <= sMin) {
      notify('End time must be after start time.', 'warning');
      return;
    }
    if (alreadySaved) {
      notify('This schedule is already saved.', 'info');
      return;
    }
    if (detectedConflicts.length > 0 && !overrideConflict) {
      const lines = detectedConflicts.map(({ kind, entry, overlapDays }) => {
        const who = state.teachers.find((x) => x.id === entry.teacherId)?.name ?? 'another teacher';
        const where = state.sections.find((x) => x.id === entry.sectionId)?.name ?? 'a section';
        return `• ${kind === 'teacher' ? 'Teacher already has a class' : 'Section is taken'}\n  Teacher: ${who}\n  Subject: ${getSubjectById(entry.subjectId)?.title ?? 'Daily / Homeroom'}\n  Section: ${where}\n  Day: ${overlapDays.join(', ')}\n  Time: ${entry.startTime}-${entry.endTime}`;
      });
      window.alert(`SCHEDULE CONFLICT\n\n${lines.join('\n')}\n\nTo resolve: change the time or day, or tick Override (leaders/admin only).`);
      notify('Schedule not saved because of a conflict.', 'warning');
      return;
    }
    const sec = state.sections.find((s) => s.id === secId);
    const orderedDays = ALL_DAYS.filter((d) => selectedDays.includes(d));
    const dayLabel = orderedDays.join(', ');
    const overrideFields =
      detectedConflicts.length > 0 && overrideConflict
        ? {
            isOverride: true,
            overrideReason: overrideReason.trim() || 'Approved schedule override',
          }
        : { isOverride: false, overrideReason: undefined };

    if (editingId) {
      updateScheduleEntry(editingId, {
        gradeLevel: sec?.gradeLevel ?? 'Grade 11',
        sectionId: secId,
        subjectId: subId,
        teacherId: currentTeacherId,
        day: dayLabel,
        days: orderedDays,
        startTime: draftStartLabel,
        endTime: draftEndLabel,
        room: room.trim() || sec?.room || 'TBD',
        ...overrideFields,
      });
      resetForm();
      return;
    }

    addScheduleEntry({
      gradeLevel: sec?.gradeLevel ?? 'Grade 11',
      sectionId: secId,
      subjectId: subId,
      teacherId: currentTeacherId,
      day: dayLabel,
      days: orderedDays,
      startTime: draftStartLabel,
      endTime: draftEndLabel,
      room: room.trim() || sec?.room || 'TBD',
      ...overrideFields,
    });
    resetForm();
  };

  const handleEditSlot = (slot: ScheduleEntry) => {
    setBuilderTab('class');
    document.getElementById('schedule-flow')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setEditingId(slot.id);
    setSecId(slot.sectionId);
    setSubId(slot.subjectId);
    const s = splitTimeParts(slot.startTime);
    const en = splitTimeParts(slot.endTime);
    setStartH(s.h);
    setStartM(s.m);
    setStartAp(s.ap);
    setEndH(en.h);
    setEndM(en.m);
    setEndAp(en.ap);
    setRoom(slot.room);
    setSelectedDays(expandScheduleDays(slot));
    setOverrideConflict(Boolean(slot.isOverride));
    setOverrideReason(slot.overrideReason ?? '');
  };

  const handleQuickPlotCell = (slot: LnhsSlotDef, day: string) => {
    if (!canUpload || slot.fixedBanner) return;
    setBuilderTab('class');
    setEditingId(null);
    setStartH(slot.startParts.h);
    setStartM(slot.startParts.m);
    setStartAp(slot.startParts.ap);
    setEndH(slot.endParts.h);
    setEndM(slot.endParts.m);
    setEndAp(slot.endParts.ap);
    setSelectedDays([day]); document.getElementById('schedule-flow')?.scrollIntoView({ behavior: 'smooth' });
    notify(`Prefilled ${day} · ${slot.label}. Pick section & subject then click Save.`, 'info');
  };

  const handleDownloadTemplate = () => {
    downloadCsv(
      'GradePoint_ClassSchedule_Template.csv',
      ['GradeLevel', 'Section', 'SubjectCode', 'TeacherCode', 'Day', 'StartTime', 'EndTime', 'Room'],
      [
        ['Grade 11', 'Grade 11 Duterte', 'LCS', 'LNHS-1042', 'Mon–Thu', '08:00 AM', '09:00 AM', 'Bldg. A · Rm. 201'],
        ['Grade 11', 'Grade 11 GAS', 'LCS', 'LNHS-1088', 'Mon–Thu', '10:00 AM', '11:00 AM', 'Bldg. B · Rm. 104'],
      ]
    );
    notify('Schedule CSV template downloaded.');
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        notify('CSV file needs a header row and at least one schedule row.', 'warning');
        return;
      }
      const imported: Array<Omit<ScheduleEntry, 'id' | 'uploadedBy' | 'updatedAt'>> = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        if (cols.length < 7) continue;
        const [gradeLevel, secName, subCode, empId, dayVal, st, et, rm] = cols;
        const sec =
          state.sections.find((s) => s.name.toLowerCase() === secName.toLowerCase()) ??
          state.sections[0];
        const sub =
          subCode.toLowerCase().includes('homeroom')
            ? undefined
            : state.subjects.find((s) => s.code.toLowerCase() === subCode.toLowerCase()) ??
              state.subjects[0];
        const tch =
          state.teachers.find(
            (t) =>
              t.employeeId.toLowerCase() === empId.toLowerCase() ||
              t.name.toLowerCase().includes(empId.toLowerCase())
          ) ?? state.teachers[0];
        if (!sec || !tch) continue;
        imported.push({
          gradeLevel: gradeLevel || sec.gradeLevel,
          sectionId: sec.id,
          subjectId: sub ? sub.id : 'homeroom',
          teacherId: tch.id,
          day: dayVal || 'Mon–Thu',
          days: expandScheduleDays({ day: dayVal || 'Mon–Thu' }),
          startTime: st || '08:00 AM',
          endTime: et || '09:00 AM',
          room: rm || sec.room,
        });
      }
      if (imported.length === 0) {
        notify('No valid rows found in CSV.', 'warning');
        return;
      }
      importScheduleEntries(imported);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePrintItl = () => {
    recordGeneratedForm({
      formType: 'ITL Form',
      title: `Individual Teaching Load (ITL) — ${teacher?.name ?? 'Teacher'} (${state.meta.schoolYear})`,
    });
    if (itlRef.current) printA4(itlRef.current);
  };

  const handleDownloadItl = async () => {
    if (!itlRef.current) return;
    try {
      await downloadA4(itlRef.current, `ITL-${(teacher?.name ?? 'Teacher').replace(/[^A-Za-z0-9]+/g, '-')}.pdf`);
    } catch {
      notify('Could not create the PDF. Use Print, then Save as PDF.', 'warning');
    }
  };

  const getSubjectLabel = (id: string) => {
    if (id === 'homeroom') return 'Daily / Homeroom';
    const sub = getSubjectById(id);
    return sub ? sub.title : id;
  };

  const getSubjectShort = (id: string) => {
    if (id === 'homeroom') return 'Homeroom';
    const sub = getSubjectById(id);
    return sub ? sub.code : id;
  };

  // Compute ITL grid grade levels & total weekly minutes for any teacher
  const computeTeacherItlMinutes = (scheds: ScheduleEntry[]) => {
    let grand = 0;
    const slots = itlSlotsFor(scheds);
    const perSlot = slots.map((slot) => {
      if (slot.fixedBanner) return slot.id === 'health' || slot.id === 'lunch' ? 0 : slot.minutes * 5;
      let count = 0;
      ITL_DAYS.forEach((d) => {
        if (scheds.some((en) => slotMatchesEntry(slot, d, en))) count += 1;
      });
      const totalMin = count * slot.minutes;
      grand += totalMin;
      return totalMin;
    });
    // Include fixed non-break routine minutes (Flag + RAEG/NMP) in displayed total
    const fixedRoutineMin = slots === LNHS_ITL_SLOTS ? (15 + 30) * 5 : 0;
    return { slots, perSlot, teachingMin: grand, grandTotalMin: grand + fixedRoutineMin };
  };

  const currentItlMins = useMemo(
    () => computeTeacherItlMinutes(teacherSchedules),
    [teacherSchedules]
  );
  // "No. of Minutes" is typed by hand. Advisory and ancillary rows start at 300.
  const typedMinutes = (teacherId: string, row: string, fallback = '') => state.itlMinutes?.[`${teacherId}|${row}`] ?? fallback;
  const minutesCell = (row: string, fallback = '') => (canUpload ? (
    <input type="text" inputMode="numeric" aria-label={`Number of minutes, ${row}`} value={typedMinutes(currentTeacherId, row, fallback)}
      onChange={(e) => setItlMinutes(`${currentTeacherId}|${row}`, e.target.value.replace(/\D/g, ''))}
      className="w-16 rounded border border-[#cfdceb] bg-white px-1 py-0.5 text-center font-mono font-bold text-black" />
  ) : typedMinutes(currentTeacherId, row, fallback));
  // Grand total = the sum of the typed minute cells shown on that teacher's ITL.
  const itlTotal = (teacherId: string) => {
    const slots = itlSlotsFor(state.schedules.filter((x) => x.teacherId === teacherId)).filter((x) => !x.isPink);
    return [
      ...slots.map((x) => typedMinutes(teacherId, x.id)),
      ...(state.advisers.some((a) => a.teacherId === teacherId) ? [typedMinutes(teacherId, 'adviser', '300')] : []),
      ...state.adminLoads.filter((a) => a.teacherId === teacherId).map((a) => typedMinutes(teacherId, `anc-${a.id}`, '300')),
    ].reduce((sum, v) => sum + (Number(v) || 0), 0);
  };

  const currentAdvisories = state.advisers.filter((a) => a.teacherId === currentTeacherId);
  const currentGradeLevels = useMemo(() => {
    const set = new Set<string>();
    teacherSchedules.forEach((s) => {
      if (s.gradeLevel) set.add(s.gradeLevel.toUpperCase());
    });
    if (set.size === 0 && teacher?.gradeLeaderLevel) set.add(teacher.gradeLeaderLevel.toUpperCase());
    return Array.from(set).join(' / ') || 'SHS';
  }, [teacherSchedules, teacher]);

  const ownSchedules = useMemo(
    () => (teacherId ? state.schedules.filter((s) => s.teacherId === teacherId) : []),
    [state.schedules, teacherId]
  );
  const ownItlMins = useMemo(() => computeTeacherItlMinutes(ownSchedules), [ownSchedules]);
  const ownItlPost = teacherId ? state.itlPosts.find((p) => p.teacherId === teacherId) : undefined;

  return (
    <div className="gp-sched space-y-4">
      {/* Teachers see the Individual Teaching Load page; leaders and admin see the builder below. */}
      {isPersonalOnly && (
        <MyTeachingLoad
          state={state} teacherId={currentTeacherId} term={activeTerm} onOfficialItl={() => setShowItlModal(true)}
          rows={ALL_DAYS.flatMap((day) => state.schedules
            .filter((x) => x.teacherId === currentTeacherId && expandScheduleDays(x).includes(day))
            .sort((a, b) => (parseTimeToMinutes(a.startTime) ?? 0) - (parseTimeToMinutes(b.startTime) ?? 0))
            .map((x) => ({
              day, time: `${x.startTime} – ${x.endTime}`, room: x.room,
              subject: getSubjectById(x.subjectId)?.title ?? 'Daily / Homeroom',
              section: getSectionName(x.sectionId), hours: calcHoursPerMeeting(x.startTime, x.endTime),
            })))}
        />
      )}
      <div className={isPersonalOnly ? 'hidden' : 'space-y-4'}>
      {!isPersonalOnly && scheduleConflicts(state).length > 0 && (
        <div role="alert" className="no-print rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="font-extrabold">Schedule and Teacher Tagging do not match. The class record stays with the tagged teacher until the Admin changes the tagging.</div>
          <ul className="mt-2 space-y-1">
            {scheduleConflicts(state).map((e) => (
              <li key={e.id}>{getSectionName(e.sectionId)} · {getSubjectById(e.subjectId)?.title}: plotted for {getTeacherName(e.teacherId)}</li>
            ))}
          </ul>
        </div>
      )}
      {/* Highlighted Today's Classes card (prominent at the top of My Class Schedule) */}
      {isPersonalOnly && (
        <section className="no-print overflow-hidden rounded-2xl border-2 border-[#e8b93a] bg-gradient-to-r from-[#0f2748] via-[#163664] to-[#1e4680] p-5 text-white shadow-[0_12px_28px_rgba(15,39,72,0.18)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e8b93a] text-[#0f2748] shadow-sm">
                <CalendarDays className="h-5 w-5" />
              </span>
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#fae28c]">
                  Today&apos;s Classes · {todayDayName}
                </div>
                <h2 className="font-display text-lg font-extrabold text-white">
                  {todayHoliday
                    ? `No Classes Today — ${todayHoliday}`
                    : todaysClasses.length > 0
                    ? `${todaysClasses.length} ${todaysClasses.length === 1 ? 'class' : 'classes'} scheduled today`
                    : `No classes scheduled on ${todayDayName}`}
                </h2>
              </div>
            </div>
            <span className="rounded-full border border-[#e8b93a]/50 bg-white/10 px-3 py-1 font-mono text-xs font-bold text-[#fae28c]">
              {new Date(`${todayIso}T12:00:00`).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
          </div>
          {!todayHoliday && todaysClasses.length > 0 && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {todaysClasses.map((r) => (
                <div
                  key={r.slot.id}
                  className="rounded-xl border border-white/20 bg-white/10 px-4 py-3 backdrop-blur-sm"
                >
                  <div className="font-mono text-xs font-extrabold text-[#fae28c]">
                    {r.slot.startTime} – {r.slot.endTime}
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-white">
                    {getSubjectLabel(r.slot.subjectId)}
                  </div>
                  <div className="mt-0.5 text-xs text-blue-100/90">
                    {getSectionName(r.slot.sectionId)} · {r.slot.room}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {canUpload && currentTeacherId && (
        <ScheduleFlow
          state={state} teacherId={currentTeacherId} onTeacher={setSelectedTeacherId}
          search={<TeacherSearch teachers={state.teachers} onPick={setSelectedTeacherId} className="w-full" />}
          weeklyHours={totals.hrsPerWeek}
          sectionId={secId} onSection={setSecId} subjectId={subId} onSubject={setSubId}
          days={selectedDays} onDay={toggleDay}
          start={[startH, startM, startAp]} onStart={([h, m, ap]) => { setStartH(h); setStartM(m); setStartAp(ap); }}
          end={[endH, endM, endAp]} onEnd={([h, m, ap]) => { setEndH(h); setEndM(m); setEndAp(ap); }}
          room={room} onRoom={setRoom} editing={Boolean(editingId)} conflicts={detectedConflicts.length}
          override={detectedConflicts.length > 0 && (
            <label className="flex items-center gap-2 text-rose-800"><input type="checkbox" checked={overrideConflict} onChange={(e) => setOverrideConflict(e.target.checked)} /> Override conflict and save anyway</label>
          )}
          onSave={handleSaveSchedule} onCancel={resetForm} onEdit={handleEditSlot} onDelete={deleteScheduleEntry}
          posted={itlPost?.status === 'posted'} onPreview={() => setShowItlModal(true)} onPost={() => postTeacherItl(currentTeacherId)}
          extras={<div className="mt-auto flex flex-wrap justify-center gap-2 border-t border-[#dbe4f3] pt-3 text-xs font-bold">
            <button type="button" onClick={handleDownloadTemplate} className="gp-btn-line rounded-full px-3.5 py-2">CSV Template</button>
            <button type="button" onClick={() => fileRef.current?.click()} className="gp-btn-line rounded-full px-3.5 py-2">Upload CSV</button>
            {designHere && (
              <button type="button" className="gp-btn-line rounded-full px-3.5 py-2"
                onClick={() => { setBuilderTab('admin'); setTimeout(() => builderRef.current?.scrollIntoView({ behavior: 'smooth' }), 100); }}>
                Designations{teacherAdminLoads.length ? ` (${teacherAdminLoads.length})` : ''}
              </button>
            )}
            <DeleteScheduleButton teacherId={currentTeacherId} actorTeacherId={mode === 'admin' ? undefined : teacherId} />
          </div>}
        />
      )}

      {/* ITL Hero Strip (matches screenshot #3) */}
      <div className={`no-print gp-card flex-wrap items-center justify-between gap-4 border-l-4 border-l-[#e8b93a] bg-gradient-to-r from-[#f2f6ff] to-white px-5 py-4 ${canUpload ? 'hidden' : 'flex'}`}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-block rounded bg-[#fae596] px-2 py-0.5 text-xs font-extrabold text-[#0f2748]">
              Individual Teaching Load (ITL)
            </span>
            {itlPost?.status === 'posted' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                <CheckCircle2 className="h-3 w-3" />
                Posted by {itlPost.postedByName}
              </span>
            ) : (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                Draft ITL
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#4d6282]">
            {itlPost?.status === 'posted' && itlPost.remarks
              ? itlPost.remarks
              : `Generate the DepEd ITL form from ${
                  canUpload ? 'any teacher’s' : 'your'
                } schedule with Teaching Load + Admin Load totals.`}
          </p>
        </div>

        <div className="gp-itl-actions flex flex-wrap items-center gap-2">
          {canUpload && <TeacherSearch teachers={state.teachers} onPick={setSelectedTeacherId} className="w-full sm:w-56" />}
          {canUpload && (
            <select
              aria-label="Select teacher for schedule and ITL"
              value={currentTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              className="rounded-xl border border-[#cfdceb] bg-white px-3.5 py-2 text-xs font-extrabold text-[#0f2748]"
            >
              {state.teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.employeeId})
                </option>
              ))}
            </select>
          )}
          {canUpload && currentTeacherId && (
            <button
              type="button"
              onClick={() => postTeacherItl(currentTeacherId)}
              className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold"
            >
              <Send className="h-3.5 w-3.5" />
              {itlPost?.status === 'posted' ? 'Re-Post ITL' : 'Post ITL'}
            </button>
          )}
          {canUpload && (
            <>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold"
              >
                <Download className="h-3.5 w-3.5" />
                Template
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload CSV
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={handleCsvUpload}
              />
            </>
          )}
          <button
            type="button"
            onClick={() => setShowItlModal(true)}
            className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
          >
            <Printer className="h-3.5 w-3.5" />
            Generate ITL
          </button>
        </div>
      </div>

      {/* Add / Edit Class Schedule Form (exclusively in Leader / Admin Schedule Builder) */}
      {/* Class entry now lives in the cards above; this stays only for designations. */}
      {canUpload && builderTab === 'admin' && (
      <section ref={builderRef} className="no-print gp-card scroll-mt-24 p-5">
        {designHere && (
          <div role="tablist" aria-label="What to add" className="mb-4 grid grid-cols-2 gap-1 rounded-full border border-[#d9e3f0] bg-[#f4f6fa] p-1">
            {([['class', 'Class schedule'], ['admin', `Designation${teacherAdminLoads.length ? ` (${teacherAdminLoads.length})` : ''}`]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={builderTab === id} onClick={() => setBuilderTab(id)}
                className={`rounded-full px-3 py-2.5 text-xs font-extrabold ${builderTab === id ? 'bg-[#0f2748] text-white shadow-sm' : 'text-[#5a6a86] hover:text-[#0f2748]'}`}>
                {label}
              </button>
            ))}
          </div>
        )}

        {onDesignTab && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!alDesignation.trim()) return;
                addAdminLoad({ teacherId: currentTeacherId, designation: alDesignation.trim(), syHours: Number(alHours) || 0 });
                setAlDesignation('');
              }}
              className="flex flex-wrap items-end gap-3"
            >
              <label className="w-full text-[11px] font-bold text-[#334b6b] sm:w-56">
                Teacher
                <TeacherSearch teachers={state.teachers} onPick={setSelectedTeacherId} className="mt-1 w-full" />
                <select value={currentTeacherId} onChange={(e) => setSelectedTeacherId(e.target.value)} className="mt-1 w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2.5 text-xs font-bold text-[#0f2748]">
                  {state.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
              <label className="min-w-[180px] flex-1 text-[11px] font-bold text-[#334b6b]">
                Designation / Admin work
                <input required value={alDesignation} onChange={(e) => setAlDesignation(e.target.value)} placeholder="e.g. ICT Coordinator / Club Adviser" className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm" />
              </label>
              <label className="w-32 text-[11px] font-bold text-[#334b6b]">
                Hours (school year)
                <input required type="number" min={0} value={alHours} onChange={(e) => setAlHours(e.target.value)} className="mt-1 w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm" />
              </label>
              <button type="submit" disabled={!currentTeacherId} className="gp-btn-navy rounded-xl px-5 py-2.5 text-xs font-extrabold disabled:opacity-45">
                + Add Designation
              </button>
            </form>

            <div className="overflow-hidden rounded-2xl border border-[#ebd7a4]">
              {teacherAdminLoads.map((al) => (
                <div key={al.id} className="flex items-center gap-2 border-b border-[#f2ead3] px-3 py-2">
                  <input aria-label="Designation" value={al.designation} onChange={(e) => updateAdminLoad(al.id, { designation: e.target.value })} className="min-w-0 flex-1 rounded-lg border border-transparent px-2 py-1.5 text-xs font-semibold text-[#0f2748] hover:border-[#cfdceb] focus:border-[#14308f] focus:outline-none" />
                  <input aria-label={`Hours for ${al.designation}`} type="number" min={0} value={al.syHours} onChange={(e) => updateAdminLoad(al.id, { syHours: Number(e.target.value) })} className="w-20 rounded-lg border border-[#cfdceb] px-2 py-1.5 text-right font-mono text-xs font-bold text-[#0f2748]" />
                  <button type="button" aria-label={`Remove ${al.designation}`} onClick={() => window.confirm(`Remove "${al.designation}" from ${teacher?.name}?`) && deleteAdminLoad(al.id)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {teacherAdminLoads.length === 0 && (
                <p className="px-4 py-5 text-center text-xs text-[#5a6a86]">No admin designations added yet.</p>
              )}
              <div className="flex justify-between bg-[#fff9e8] px-4 py-2.5 text-xs font-extrabold text-[#6c4807]">
                <span className="uppercase tracking-wide">Total Admin Load</span>
                <span className="font-mono">{formatHrs(totals.adminHrs)} hrs</span>
              </div>
            </div>
          </div>
        )}

        <div className={onDesignTab ? 'hidden' : ''}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-4 w-1 rounded-full bg-[#e8b93a]" />
            <h2 className="font-display text-base font-extrabold text-[#0f2748]">
              {editingId ? 'Edit class schedule' : 'Add class schedule'}
            </h2>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold text-[#5a6a86] hover:text-[#0f2748]"
            >
              Cancel edit
            </button>
          )}
        </div>

        <form onSubmit={handleSaveSchedule} className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#334b6b]">Section</label>
              <select
                value={secId}
                onChange={(e) => setSecId(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
              >
                {state.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#334b6b]">Subject</label>
              <input
                type="search"
                aria-label="Search subject"
                placeholder="Search subject code or title"
                value={subjectSearch}
                onChange={(e) => {
                  setSubjectSearch(e.target.value);
                  const k = e.target.value.trim().toLowerCase();
                  const first = k && gradeSubjects.find((x) => `${x.code} ${x.title}`.toLowerCase().includes(k));
                  if (first) setSubId(first.id);
                }}
                className="mb-1 w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs text-[#0f2748]"
              />
              <select
                value={subId}
                onChange={(e) => setSubId(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
              >
                <option value="homeroom">Daily / Homeroom (no subject)</option>
                <SubjectOptions subjects={foundSubjects.some((x) => x.id === subId) || !state.subjects.some((x) => x.id === subId) ? foundSubjects : [...foundSubjects, state.subjects.find((x) => x.id === subId)!]} />
              </select>
              {needle !== '' && !foundSubjects.length && (
                <button type="button" className="gp-btn-line mt-1 rounded-full px-3 py-1.5 text-xs font-bold"
                  onClick={() => {
                    requestSubject(subjectSearch.trim(), leaderGrade ?? state.sections.find((x) => x.id === secId)?.gradeLevel ?? '', actorTeacher?.name ?? 'Admin');
                    setSubjectSearch('');
                  }}>
                  Request “{subjectSearch.trim()}” from LIS Coordinator
                </button>
              )}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#334b6b]">
                Start time <span className="font-normal text-[#5a6a86]">(optional)</span>
              </label>
              <div className="flex items-center gap-1">
                <select value={startH} onChange={(e) => setStartH(e.target.value)} className="flex-1 rounded-xl border border-[#cfdceb] px-2 py-2 text-xs font-mono">
                  {['07', '08', '09', '10', '11', '12', '01', '02', '03', '04', '05'].map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
                <select value={startM} onChange={(e) => setStartM(e.target.value)} className="flex-1 rounded-xl border border-[#cfdceb] px-2 py-2 text-xs font-mono">
                  {['00', '15', '30', '45'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <select value={startAp} onChange={(e) => setStartAp(e.target.value)} className="rounded-xl border border-[#cfdceb] px-2 py-2 text-xs font-bold">
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#334b6b]">
                End time <span className="font-normal text-[#5a6a86]">(optional)</span>
              </label>
              <div className="flex items-center gap-1">
                <select value={endH} onChange={(e) => setEndH(e.target.value)} className="flex-1 rounded-xl border border-[#cfdceb] px-2 py-2 text-xs font-mono">
                  {['07', '08', '09', '10', '11', '12', '01', '02', '03', '04', '05', '06'].map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
                <select value={endM} onChange={(e) => setEndM(e.target.value)} className="flex-1 rounded-xl border border-[#cfdceb] px-2 py-2 text-xs font-mono">
                  {['00', '15', '30', '45'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <select value={endAp} onChange={(e) => setEndAp(e.target.value)} className="rounded-xl border border-[#cfdceb] px-2 py-2 text-xs font-bold">
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="mb-1.5 text-[11px] font-bold text-[#334b6b]">
                Class days (days you meet this section)
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {ALL_DAYS.map((d) => (
                  <label
                    key={d}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#0f2748]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedDays.includes(d)}
                      onChange={() => toggleDay(d)}
                      className="h-3.5 w-3.5 rounded border-[#cfdceb] text-[#14308f]"
                    />
                    {d}
                  </label>
                ))}
              </div>
              <div className="mt-1.5 text-[11px] text-[#5a6a86]">
                <strong className="text-[#0f2748]">{selectedDays.length}</strong> meetings per week
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="Room (optional)"
                className="w-40 rounded-xl border border-[#cfdceb] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={Boolean(alreadySaved) || (detectedConflicts.length > 0 && !overrideConflict)}
                className="gp-btn-navy rounded-xl px-5 py-2 text-xs font-extrabold whitespace-nowrap disabled:opacity-45"
              >
                {alreadySaved ? 'Saved ✓' : editingId ? 'Update schedule' : 'Save schedule'}
              </button>
            </div>
          </div>

          {/* Cross-Grade (G11 & G12) Conflict Warning + Override */}
          {detectedConflicts.length > 0 && (
            <div className="space-y-2.5 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-950">
              <div className="flex items-center gap-2 font-extrabold text-rose-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Cross-Grade Schedule Conflict Detected ({detectedConflicts.length}) — Checked across Grade 11 &amp; Grade 12
              </div>
              <ul className="space-y-1 pl-6 list-disc text-rose-900">
                {detectedConflicts.map((c, idx) => (
                  <li key={`${c.entry.id}-${idx}`}>
                    <strong>
                      {c.kind === 'teacher' ? 'Teacher double-booked' : 'Section double-booked'}
                    </strong>{' '}
                    <span className="block break-words">Teacher: {getTeacherName(c.entry.teacherId)}</span>
                    <span className="block break-words">Subject: {getSubjectById(c.entry.subjectId)?.title ?? 'Daily / Homeroom'} · {c.entry.gradeLevel} {getSectionName(c.entry.sectionId)}</span>
                    <span className="block">Day and time: {c.overlapDays.join(', ')} · {c.entry.startTime}–{c.entry.endTime}</span>
                  </li>
                ))}
              </ul>
              {canUpload ? (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-extrabold text-rose-800">
                    <input
                      type="checkbox"
                      checked={overrideConflict}
                      onChange={(e) => setOverrideConflict(e.target.checked)}
                      className="h-3.5 w-3.5 accent-rose-700"
                    />
                    Override conflict &amp; save anyway
                  </label>
                  {overrideConflict && (
                    <input
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Reason for override (e.g. split lab, co-teaching, approved by principal)"
                      className="min-w-[260px] flex-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs text-[#0f2748]"
                    />
                  )}
                </div>
              ) : (
                <div className="font-semibold text-rose-800">
                  Only a Grade Leader, SHS Coordinator, or Admin can override schedule conflicts.
                </div>
              )}
            </div>
          )}
        </form>
        </div>
      </section>
      )}

      {/* Interactive LNHS Time-Block Scheduler Grid (Only shown in Schedule Builder / Leadership / ITL Management — omitted from personal My Class Schedule) */}
      {!isPersonalOnly && (
      <section className="no-print gp-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5ecf5] bg-[#f6f9fe] px-5 py-3">
          <div>
            <h2 className="font-display text-sm font-extrabold text-[#0f2748]">
              Weekly Time-Block Scheduler — {teacher?.name} ({currentGradeLevels})
            </h2>
            <p className="text-[11px] text-[#5a6a86]">
              {canUpload
                ? 'Click any open cell to plot a class quickly. Overlaps across Grade 11 & 12 are flagged automatically.'
                : 'Read-only view of your assigned LNHS weekly teaching blocks.'}
            </p>
          </div>
          <span className="rounded-full bg-[#fce7f3] px-3 py-1 text-[11px] font-extrabold text-[#be185d]">
            Total Load: {itlTotal(currentTeacherId)} min
          </span>
        </div>
        <div className="overflow-x-auto p-3">
          <table className="w-full min-w-[780px] border-collapse border border-slate-700 text-[11px]">
            <thead>
              <tr className="bg-[#ff2ea6] text-black">
                <th colSpan={7} className="border border-slate-700 px-3 py-1.5 text-left font-extrabold uppercase tracking-wide">
                  GRADE LEVEL: {currentGradeLevels}
                </th>
                <th rowSpan={2} className="border border-slate-700 bg-white px-2 py-1.5 text-center font-extrabold text-black">
                  No. of<br />Minutes
                </th>
              </tr>
              <tr className="bg-slate-100 text-black font-extrabold">
                <th className="w-28 border border-slate-700 px-2 py-1">Time</th>
                <th className="w-14 border border-slate-700 px-2 py-1">Min.</th>
                {ITL_DAYS.map((d) => (
                  <th key={d} className="border border-slate-700 px-2 py-1 uppercase">
                    {d}.
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {currentItlMins.slots.map((slot, idx) => (
                <tr key={slot.id}>
                  <td className="border border-slate-700 bg-white px-2 py-1.5 text-center font-mono font-bold text-black whitespace-nowrap">
                    {slot.label}
                  </td>
                  <td className="border border-slate-700 bg-white px-2 py-1.5 text-center font-mono font-bold text-black">
                    {slot.minLabel}
                  </td>
                  {slot.fixedBanner ? (
                    <td
                      colSpan={5}
                      className={`border border-slate-700 px-2 py-1.5 text-center font-extrabold tracking-wide ${
                        slot.isPink ? 'bg-[#ff2ea6] text-black' : 'bg-slate-50 text-black'
                      }`}
                    >
                      {slot.fixedBanner}
                    </td>
                  ) : (
                    ITL_DAYS.map((day) => {
                      const matches = teacherSchedules.filter((en) => !en.isOverride && slotMatchesEntry(slot, day, en));
                      return (
                        <td
                          key={day}
                          onClick={() => matches.length === 0 && handleQuickPlotCell(slot, day)}
                          className={`border border-slate-700 px-1.5 py-1.5 align-middle text-center transition-colors ${
                            matches.length > 0
                              ? matches.length > 1
                                ? 'bg-rose-100'
                                : 'bg-[#eef4ff]'
                              : canUpload
                              ? 'cursor-pointer bg-white hover:bg-[#fff6da]'
                              : 'bg-white'
                          }`}
                        >
                          {matches.length === 0 ? (
                            <span className="text-[10px] text-slate-300">
                              {canUpload ? '+' : ''}
                            </span>
                          ) : (
                            <div className="space-y-1">
                              {matches.map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => canUpload && handleEditSlot(m)}
                                  className="block w-full rounded px-1 py-0.5 text-center leading-tight hover:bg-white/80"
                                >
                                  <div className="font-extrabold text-[#0f2748]">
                                    {getSubjectShort(m.subjectId)}
                                  </div>
                                  <div className="text-[10px] text-[#334b6b]">
                                    {getSectionName(m.sectionId)}
                                  </div>
                                  {m.isOverride && (
                                    <span className="inline-block rounded bg-amber-200 px-1 text-[9px] font-extrabold text-amber-900">
                                      OVERRIDE
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })
                  )}
                  <td className="border border-slate-700 bg-white px-2 py-1.5 text-center font-mono font-bold text-black">
                    {slot.isPink ? '' : minutesCell(slot.id)}
                  </td>
                </tr>
              ))}
              <tr>
                <td colSpan={2} className="border border-slate-700 px-2 py-1.5 text-center font-extrabold text-black">
                  ADVISER
                </td>
                <td colSpan={5} className="border border-slate-700 px-2 py-1.5 font-semibold text-[#0f2748]">
                  {currentAdvisories.map((a) => getSectionName(a.sectionId)).join(', ')}
                </td>
                <td className="border border-slate-700 px-2 py-1.5 text-center">{currentAdvisories.length > 0 && minutesCell('adviser', '300')}</td>
              </tr>
              {Array.from({ length: Math.max(3, teacherAdminLoads.length + (canUpload ? 1 : 0)) }, (_, i) => i).map((i) => (
                <tr key={`anc-${i}`}>
                  <td colSpan={2} className="border border-slate-700 px-2 py-1 text-center text-[10.5px] italic text-black">
                    {i === 0 ? 'ANCILLARY:' : ''}
                  </td>
                  <td colSpan={5} className="border border-slate-700 px-2 py-1 text-black">
                    {canUpload && canEditLoads && i <= teacherAdminLoads.length ? (
                      <AncillaryInput teacherId={currentTeacherId} load={teacherAdminLoads[i]} />
                    ) : teacherAdminLoads[i] ? (
                      `${teacherAdminLoads[i].designation} (${teacherAdminLoads[i].syHours} hrs/SY)`
                    ) : (
                      ''
                    )}
                  </td>
                  <td className="border border-slate-700 px-2 py-1 text-center">{teacherAdminLoads[i] && minutesCell(`anc-${teacherAdminLoads[i].id}`, '300')}</td>
                </tr>
              ))}
              <tr className="bg-[#ff2ea6] font-extrabold text-black">
                <td colSpan={7} className="border border-slate-700 px-3 py-1.5 text-right uppercase tracking-wide">
                  GRAND TOTAL
                </td>
                <td className="border border-slate-700 px-2 py-1.5 text-center font-mono">
                  {itlTotal(currentTeacherId)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      )}

      {/* Today's Classes (shown here for admin/leader views; personal view displays highlighted version at top) */}
      {!isPersonalOnly && (
      <section className={`no-print gp-card p-5 ${canUpload ? 'hidden' : ''}`}>
        <div className="flex items-center gap-2">
          <span className="h-4 w-1 rounded-full bg-[#e8b93a]" />
          <h2 className="font-display text-base font-extrabold text-[#0f2748]">
            Today&apos;s classes
          </h2>
        </div>
        {todayHoliday ? (
          <p className="mt-3 text-center text-xs font-semibold text-[#5a6a86]">
            No class scheduled today ({todayHoliday})
          </p>
        ) : todaysClasses.length === 0 ? (
          <p className="mt-3 text-center text-xs text-[#5a6a86]">
            No classes scheduled on {todayDayName}.
          </p>
        ) : (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {todaysClasses.map((r) => (
              <div key={r.slot.id} className="rounded-xl border border-[#dce6f5] bg-[#f8fbff] p-3 text-xs">
                <div className="font-extrabold text-[#0f2748]">
                  {getSectionName(r.slot.sectionId)} · {getSubjectLabel(r.slot.subjectId)}
                </div>
                <div className="mt-0.5 font-mono text-[#14308f]">
                  {r.slot.startTime} – {r.slot.endTime} · {r.slot.room}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {/* Work Load Formula + A. Teaching load + B. Admin load (matches screenshot #4) */}
      <section className={`gp-card space-y-5 p-5 ${canUpload ? 'hidden print:block' : ''}`}>
        <div className="flex items-center gap-2">
          <span className="h-4 w-1 rounded-full bg-[#e8b93a]" />
          <h2 className="font-display text-base font-extrabold text-[#0f2748]">Work load</h2>
          <span className="ml-auto text-xs font-semibold text-[#5a6a86]">
            {teacher?.name}
          </span>
          {canEditLoads && currentTeacherId && <DeleteScheduleButton teacherId={currentTeacherId} actorTeacherId={mode === 'admin' ? undefined : teacherId} />}
        </div>

        {/* Formula boxes: A + B = GRAND TOTAL */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[165px] rounded-2xl border border-[#d5e0f0] bg-white px-5 py-3.5 text-center shadow-sm">
            <div className="font-display text-2xl font-extrabold text-[#14308f] tabular-nums">
              {formatHrs(totals.syTotalHrs)}
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-[#5a6a86]">
              A. Teaching load (SY hrs)
            </div>
          </div>
          <span className="text-xl font-bold text-[#5a6a86]">+</span>
          <div className="min-w-[165px] rounded-2xl border border-[#d5e0f0] bg-white px-5 py-3.5 text-center shadow-sm">
            <div className="font-display text-2xl font-extrabold text-[#14308f] tabular-nums">
              {formatHrs(totals.adminHrs)}
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-[#5a6a86]">
              B. Admin load (hrs)
            </div>
          </div>
          <span className="text-xl font-bold text-[#5a6a86]">=</span>
          <div className="min-w-[215px] rounded-2xl border-2 border-[#14308f] bg-[#f4f8ff] px-6 py-3.5 text-center shadow-sm">
            <div className="font-display text-2xl font-extrabold text-[#14308f] tabular-nums">
              {formatHrs(totals.grandTotal)}
            </div>
            <div className="mt-0.5 text-[11px] font-extrabold uppercase tracking-wide text-[#334b6b]">
              Grand Total Work Load (SY hrs)
            </div>
          </div>
        </div>

        <p className="text-xs text-[#5a6a86]">
          Whole school year <strong className="font-mono text-[#0f2748]">{syStart}</strong> to{' '}
          <strong className="font-mono text-[#0f2748]">{syEnd}</strong>. Teaching ={' '}
          <strong className="text-[#0f2748]">{formatHrs(totals.hrsPerWeek)} hrs per week</strong> ·{' '}
          <strong className="text-[#0f2748]">{formatHrs(totals.syToDateHrs)} hrs</strong> done so far.
        </p>

        {/* A. Teaching load on screen: clear days per class. The full table below is for printing. */}
        <div className="space-y-3 print:hidden">
          <h3 className="text-sm font-extrabold text-[#0f2748]">A. Teaching load</h3>
          {loadGroups.length === 0 && (
            <p className="rounded-2xl border border-dashed border-[#cfdceb] px-4 py-8 text-center text-xs text-[#5a6a86]">
              No teaching load entries for {teacher?.name} yet.
            </p>
          )}
          <div className="grid gap-3 xl:grid-cols-2">
            {loadGroups.map(([key, rows]) => (
              <article key={key} className="overflow-hidden rounded-2xl border border-[#d9e3f0] bg-white">
                <header className="flex items-start justify-between gap-3 bg-[#eef4fd] px-4 py-3">
                  <div className="min-w-0">
                    <h4 className="text-sm font-extrabold text-[#0f2748]">{getSubjectLabel(rows[0].slot.subjectId)}</h4>
                    <p className="text-xs font-semibold text-[#5a6a86]">{getSectionName(rows[0].slot.sectionId)}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#14308f] px-3 py-1 text-[11px] font-extrabold text-white">
                    {formatHrs(rows.reduce((n, r) => n + r.hrsPerWeek, 0))} hrs / week
                  </span>
                </header>
                <ul className="divide-y divide-[#eef2f8]">
                  {rows.map((r) => (
                    <li key={r.slot.id} className="space-y-2 px-4 py-3">
                      <div className="flex flex-wrap gap-1.5" aria-label={`Days: ${r.daysList.join(', ')}`}>
                        {ALL_DAYS.filter((d, i) => i < 5 || r.daysList.includes(d)).map((d) => (
                          <span key={d} aria-hidden="true" className={`w-11 rounded-lg py-1.5 text-center text-[11px] font-extrabold ${r.daysList.includes(d) ? 'bg-[#0f2748] text-white' : 'bg-[#f1f4f9] text-[#a3afc2]'}`}>
                            {d}
                          </span>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-[#0f2748] tabular-nums">{r.slot.startTime} – {r.slot.endTime}</span>
                        {canUpload && (
                          <span className="flex gap-1.5">
                            <button type="button" onClick={() => handleEditSlot(r.slot)} className="gp-btn-line inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold">
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            <button type="button" aria-label="Delete this time slot" onClick={() => window.confirm('Delete this class schedule?') && deleteScheduleEntry(r.slot.id)} className="rounded-full p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
          {workloadRows.length > 0 && (
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([['Per week', totals.hrsPerWeek], ['This month', totals.thisMonthHrs], ['SY to date', totals.syToDateHrs], ['SY total', totals.syTotalHrs]] as const).map(([label, hrs]) => (
                <div key={label} className="rounded-xl bg-[#f1f5fb] px-3 py-2">
                  <dt className="text-[11px] font-semibold text-[#5a6a86]">{label}</dt>
                  <dd className="text-base font-extrabold text-[#0f2748] tabular-nums">{formatHrs(hrs)} hrs</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="hidden overflow-hidden rounded-2xl border border-[#d9e3f0] print:block">
          <div className="bg-[#dce9fb] px-4 py-2 text-xs font-extrabold text-[#0f2748]">
            A. Teaching load
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#0f2748] bg-white font-extrabold text-[#1b2f52]">
                  <th className="px-4 py-2.5">Section</th>
                  <th className="px-3 py-2.5">Subject</th>
                  <th className="px-3 py-2.5">Days</th>
                  <th className="px-3 py-2.5">Time</th>
                  <th className="px-3 py-2.5 text-right">Hrs / meeting</th>
                  <th className="px-3 py-2.5 text-right">Hrs / week</th>
                  <th className="px-3 py-2.5 text-right">This month (hrs)</th>
                  <th className="px-3 py-2.5 text-right">SY to date (hrs)</th>
                  <th className="px-3 py-2.5 text-right">SY total (hrs)</th>
                  <th className="no-print px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f8]">
                {workloadRows.map((r) => (
                  <tr key={r.slot.id} className="hover:bg-[#f7faff]">
                    <td className="px-4 py-3 font-bold text-[#0f2748]">
                      {getSectionName(r.slot.sectionId)}
                    </td>
                    <td className="px-3 py-3 text-[#334b6b]">
                      {getSubjectLabel(r.slot.subjectId)}
                    </td>
                    <td className="px-3 py-3 text-[#334b6b]">{r.daysList.join(', ')}</td>
                    <td className="px-3 py-3 font-mono text-[11px] text-[#0f2748] whitespace-nowrap">
                      {r.slot.startTime}–{r.slot.endTime}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {formatHrs(r.hrsPerMeeting)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      <span className="font-extrabold text-[#0f2748]">{formatHrs(r.hrsPerWeek)}</span>
                      <div className="text-[10px] text-[#5a6a86]">({r.daysList.length}×/wk)</div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {formatHrs(r.thisMonthHrs)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {formatHrs(r.syToDateHrs)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-extrabold text-[#0f2748] tabular-nums">
                      {formatHrs(r.syTotalHrs)}
                    </td>
                    <td className="no-print px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEditSlot(r.slot)}
                        className="mr-1.5 inline-flex items-center gap-1 rounded-lg bg-[#0f2748] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1a3d73]"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteScheduleEntry(r.slot.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {workloadRows.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-[#5a6a86]">
                      No teaching load entries for {teacher?.name} yet. Add one above or upload CSV.
                    </td>
                  </tr>
                )}
                <tr className="bg-[#f1f5fb] font-extrabold text-[#0f2748]">
                  <td colSpan={5} className="px-4 py-3 uppercase tracking-wide">
                    Total Teaching Load
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {formatHrs(totals.hrsPerWeek)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {formatHrs(totals.thisMonthHrs)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {formatHrs(totals.syToDateHrs)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {formatHrs(totals.syTotalHrs)}
                  </td>
                  <td className="no-print" />
                </tr>
              </tbody>
            </table>
          </div>
          <div className="border-t border-[#e5ecf5] bg-white px-4 py-2 text-[10.5px] text-[#5a6a86]">
            Hours = class length × meetings. Weekends, PH holidays, and no-class days are skipped.
          </div>
        </div>

        {/* B. Admin load (designations) */}
        <div className={`overflow-hidden rounded-2xl border border-[#ebd7a4] ${designHere ? 'hidden print:block' : ''}`}>
          <div className="flex items-center justify-between bg-[#faecc5] px-4 py-2 text-xs font-extrabold text-[#6c4807]">
            <span>B. Admin load (designations)</span>
            {canEditLoads && <button
              type="button"
              onClick={() => {
                setAlDesignation('');
                setAlHours('60');
                setShowAddAdminLoad(true);
              }}
              className="no-print inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0f2748] shadow-sm hover:bg-[#fff9e8]"
            >
              <Plus className="h-3 w-3" />
              Add Designation
            </button>}
          </div>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#eadcb5] bg-white font-extrabold text-[#1b2f52]">
                <th className="px-4 py-2.5">Designation / Admin work</th>
                <th className="px-4 py-2.5 text-right">Hours (school year total)</th>
                <th className="no-print px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2ead3]">
              {teacherAdminLoads.map((al) => (
                <tr key={al.id}>
                  <td className="px-4 py-2.5">
                    <input
                      value={al.designation}
                      readOnly={!canEditLoads}
                      onChange={(e) => updateAdminLoad(al.id, { designation: e.target.value })}
                      className="w-full rounded-lg border border-transparent px-2 py-1 font-semibold text-[#0f2748] hover:border-[#cfdceb] focus:border-[#14308f] focus:outline-none"
                    />
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <input
                      type="number"
                      min={0}
                      value={al.syHours}
                      readOnly={!canEditLoads}
                      onChange={(e) => updateAdminLoad(al.id, { syHours: Number(e.target.value) })}
                      className="w-24 rounded-lg border border-[#cfdceb] px-2 py-1 text-right font-mono font-bold text-[#0f2748]"
                    />
                  </td>
                  <td className="no-print px-4 py-2.5 text-right">
                    {canEditLoads && <button
                      type="button"
                      onClick={() => deleteAdminLoad(al.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>}
                  </td>
                </tr>
              ))}
              {teacherAdminLoads.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-5 text-center text-[#5a6a86]">
                    No admin designations added yet.
                  </td>
                </tr>
              )}
              <tr className="bg-[#fff9e8] font-extrabold text-[#6c4807]">
                <td className="px-4 py-2.5 uppercase tracking-wide">Total Admin Load</td>
                <td className="px-4 py-2.5 text-right font-mono">{formatHrs(totals.adminHrs)} hrs</td>
                <td className="no-print" />
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Admin Designation Modal */}
      <Modal
        open={showAddAdminLoad}
        title="Add Admin Load Designation"
        onClose={() => setShowAddAdminLoad(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addAdminLoad({
              teacherId: currentTeacherId,
              designation: alDesignation.trim(),
              syHours: Number(alHours) || 0,
            });
            setShowAddAdminLoad(false);
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Designation</label>
            <input
              required
              value={alDesignation}
              onChange={(e) => setAlDesignation(e.target.value)}
              placeholder="e.g. ICT Coordinator / Club Adviser"
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">
              Hours (School Year Total)
            </label>
            <input
              type="number"
              required
              min={0}
              value={alHours}
              onChange={(e) => setAlHours(e.target.value)}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddAdminLoad(false)} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">
              Cancel
            </button>
            <button type="submit" className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold">
              Add Designation
            </button>
          </div>
        </form>
      </Modal>

      {/* My Class Schedule — Always shows the logged-in teacher's own schedule */}
      {mode === 'teacher' && teacherId && (
        <section className="no-print gp-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5ecf5] bg-[#0f2748] px-5 py-3 text-white">
            <div>
              <h2 className="font-display text-sm font-extrabold">
                My Class Schedule ({actorTeacher?.name})
              </h2>
              <p className="text-[11px] text-blue-200">
                Your personal teaching load &amp; schedule posted by Grade Leader / Admin.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                  ownItlPost?.status === 'posted'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-amber-300 text-[#0f2748]'
                }`}
              >
                {ownItlPost?.status === 'posted' ? 'ITL Posted' : 'Draft Load'}
              </span>
              {currentTeacherId !== teacherId && (
                <button
                  type="button"
                  onClick={() => setSelectedTeacherId(teacherId)}
                  className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white hover:bg-white/25"
                >
                  Open My ITL
                </button>
              )}
            </div>
          </div>
          {ownSchedules.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#5a6a86]">
              No classes plotted for your account yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-[#f1f5fb] text-[10.5px] font-extrabold uppercase text-[#1b2f52]">
                  <tr>
                    <th className="px-4 py-2.5">Section</th>
                    <th className="px-3 py-2.5">Subject</th>
                    <th className="px-3 py-2.5">Days</th>
                    <th className="px-3 py-2.5">Time</th>
                    <th className="px-3 py-2.5">Room</th>
                    <th className="px-4 py-2.5 text-right">Weekly Min</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2f8]">
                  {ownSchedules.map((s) => {
                    const daysList = expandScheduleDays(s);
                    const minPerMeeting = Math.round(calcHoursPerMeeting(s.startTime, s.endTime) * 60);
                    return (
                      <tr key={s.id} className="hover:bg-[#f8fbff]">
                        <td className="px-4 py-2.5 font-bold text-[#0f2748]">
                          {getSectionName(s.sectionId)}
                        </td>
                        <td className="px-3 py-2.5 text-[#334b6b]">
                          {getSubjectLabel(s.subjectId)}
                        </td>
                        <td className="px-3 py-2.5">{daysList.join(', ')}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px]">
                          {s.startTime} – {s.endTime}
                        </td>
                        <td className="px-3 py-2.5 text-[#5a6a86]">{s.room}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-[#14308f]">
                          {minPerMeeting * daysList.length} min
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-[#f8fafd] font-extrabold text-[#0f2748]">
                    <td colSpan={5} className="px-4 py-2.5 text-right uppercase">
                      My Total Teaching Minutes (incl. Flag &amp; RAEG/NMP)
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#be185d]">
                      {itlTotal(actorTeacher?.id ?? currentTeacherId)} min
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      </div>

      {/* Printable Exact LNHS Individual Teaching Load (ITL) Form Modal */}
      <Modal
        open={showItlModal}
        title="LNHS Individual Teaching Load (ITL)"
        subtitle={`${teacher?.name ?? 'Teacher'} · S.Y. ${state.meta.schoolYear}`}
        onClose={() => setShowItlModal(false)}
        maxWidthClass="max-w-4xl"
      >
        <div ref={itlRef} className="print-surface space-y-3 bg-white p-2 text-black">
          {/* Official LNHS Header (exact match to template) */}
          <div className="text-center leading-snug">
            <div className="text-sm font-extrabold uppercase tracking-wide">
              {state.meta.name.toUpperCase()}
            </div>
            <div className="text-[11px]">Sta. Cruz, Lapasan, Cagayan de Oro City</div>
            <div className="text-[11px] font-bold">School ID No. {state.meta.schoolId || '304118'}</div>
            <div className="mt-2 font-serif text-sm font-bold">SY {state.meta.schoolYear}</div>
            <div className="text-sm font-extrabold uppercase tracking-wider">
              INDIVIDUAL TEACHING LOAD
            </div>
          </div>

          <div className="flex items-end gap-2 px-1 pt-1 text-xs font-extrabold">
            <span>Teacher:</span>
            <span className="flex-1 border-b-2 border-black pb-0.5 text-sm font-bold">
              {teacher?.name}
            </span>
          </div>

          {/* Exact Magenta-Header Grid */}
          <table className="w-full border-collapse border-2 border-black text-[11px]">
            <thead>
              <tr>
                <th
                  colSpan={7}
                  className="border border-black bg-[#ff2ea6] px-3 py-1 text-left text-xs font-extrabold uppercase tracking-wide text-black"
                >
                  GRADE LEVEL: <span className="underline decoration-black/70">{currentGradeLevels}</span>
                </th>
                <th
                  rowSpan={2}
                  className="w-20 border border-black bg-white px-2 py-1 text-center text-[10.5px] font-bold leading-tight text-black"
                >
                  No. of<br />Minutes
                </th>
              </tr>
              <tr className="bg-white font-extrabold text-black">
                <th className="w-24 border border-black px-1.5 py-1 text-center">Time</th>
                <th className="w-12 border border-black px-1 py-1 text-center">Min.</th>
                {ITL_DAYS.map((d) => (
                  <th key={d} className="border border-black px-1 py-1 text-center uppercase">
                    {d}.
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {currentItlMins.slots.map((slot, idx) => (
                <tr key={slot.id}>
                  <td className="border border-black px-1.5 py-1.5 text-center font-bold whitespace-nowrap">
                    {slot.label}
                  </td>
                  <td className="border border-black px-1 py-1.5 text-center font-bold">
                    {slot.minLabel}
                  </td>
                  {slot.fixedBanner ? (
                    <td
                      colSpan={5}
                      className={`border border-black px-2 py-1.5 text-center font-extrabold tracking-wide ${
                        slot.isPink ? 'bg-[#ff2ea6]' : 'bg-white'
                      }`}
                    >
                      {slot.fixedBanner}
                    </td>
                  ) : (
                    ITL_DAYS.map((day) => {
                      const matches = teacherSchedules.filter((en) => !en.isOverride && slotMatchesEntry(slot, day, en));
                      return (
                        <td
                          key={day}
                          className="border border-black px-1 py-1 text-center align-middle leading-tight"
                        >
                          {matches.map((m) => (
                            <div key={m.id} className="text-[10px]">
                              <div className="font-extrabold">{getSubjectShort(m.subjectId)}</div>
                              <div>{getSectionName(m.sectionId)}</div>
                            </div>
                          ))}
                        </td>
                      );
                    })
                  )}
                  <td className="border border-black px-1.5 py-1.5 text-center font-mono font-bold">
                    {slot.isPink ? '' : typedMinutes(currentTeacherId, slot.id)}
                  </td>
                </tr>
              ))}
              <tr>
                <td colSpan={2} className="border border-black px-2 py-1.5 text-center font-extrabold">
                  ADVISER
                </td>
                <td colSpan={5} className="border border-black px-2 py-1.5 font-bold">
                  {currentAdvisories.map((a) => getSectionName(a.sectionId)).join(', ')}
                </td>
                <td className="border border-black px-1.5 py-1.5 text-center font-mono font-bold">{currentAdvisories.length > 0 && typedMinutes(currentTeacherId, 'adviser', '300')}</td>
              </tr>
              {Array.from({ length: Math.max(3, teacherAdminLoads.length) }, (_, i) => i).map((i) => (
                <tr key={`print-anc-${i}`}>
                  <td colSpan={2} className="border border-black px-2 py-1 text-center text-[10.5px] italic">
                    {i === 0 ? 'ANCILLARY:' : ''}
                  </td>
                  <td colSpan={5} className="border border-black px-2 py-1">
                    {teacherAdminLoads[i]
                      ? `${teacherAdminLoads[i].designation} (${teacherAdminLoads[i].syHours} hrs/SY)`
                      : ''}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-center font-mono">{teacherAdminLoads[i] && typedMinutes(currentTeacherId, `anc-${teacherAdminLoads[i].id}`, '300')}</td>
                </tr>
              ))}
              <tr className="bg-[#ff2ea6] font-extrabold text-black">
                <td colSpan={7} className="border border-black px-3 py-1.5 text-right text-xs uppercase tracking-wide">
                  GRAND TOTAL
                </td>
                <td className="border border-black px-1.5 py-1.5 text-center font-mono text-xs">
                  {itlTotal(currentTeacherId)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Signature Footer (exact match to template) */}
          <div className="space-y-6 pt-3 text-xs">
            <div>
              <div className="font-bold">Prepared by:</div>
              <div className="mt-7 w-72 mx-auto text-center">
                <div className="border-b border-black pb-0.5 font-bold uppercase">
                  {teacher?.name}
                </div>
                <div className="pt-0.5 italic">Signature over printed Name of Teacher</div>
              </div>
            </div>
            <div>
              <div className="font-bold">Attested by</div>
              <div className="mt-7 w-72 mx-auto text-center">
                <div className="border-b border-black pb-0.5 font-bold uppercase">
                  {principalName(state)}
                </div>
                <div className="pt-0.5 italic">Secondary School Principal</div>
              </div>
            </div>
          </div>

          <div className="no-print flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setShowItlModal(false)} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">
              Close
            </button>
            <button type="button" onClick={handlePrintItl} className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold">
              <Printer className="h-3.5 w-3.5" />
              Print on A4
            </button>
            <button type="button" onClick={handleDownloadItl} className="gp-btn-gold rounded-full px-5 py-2 text-xs font-extrabold">
              Download PDF
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

/* ============================================================
   2. ENHANCED ATTENDANCE MODULE (Teachers, Advisers & Admin)
      Includes Face Biometrics, Holiday check, Bulk Present, Male/Female Count, Daily Report
   ============================================================ */
interface AttendanceModuleProps {
  mode?: 'admin' | 'teacher';
  teacherId?: string;
}

export const AttendanceModule: React.FC<AttendanceModuleProps> = ({
  mode = 'admin',
  teacherId,
}) => {
  const {
    state,
    activeTerm,
    getSectionName,
    getSubjectById,
    setAttendanceStatus: setAttendanceStatusRaw,
    clearAttendanceDay: clearAttendanceDayRaw,
    bulkMarkPresent: bulkMarkPresentRaw,
    toggleFaceRegistered,
    recordFaceScan,
    recordGeneratedForm,
    getLearnerStatusForTerm,
    isLearnerExcludedInTerm,
    setLearnerStatus: setLearnerStatusRaw,
    submitAttendanceToLis: submitAttendanceToLisRaw,
    verifyAttendanceSubmission,
    notify,
  } = useSchool();

  // School Admin views attendance only; advisers and subject teachers do the marking
  const viewOnly: boolean = false;
  const guard =
    <A extends unknown[], R>(fn: (...args: A) => R) =>
    (...args: A): R => {
      if (!viewOnly) return fn(...args);
      notify('Admin view only. Attendance is marked by the teacher or adviser.', 'info');
      return { ok: false, error: 'View only.' } as R;
    };
  const setAttendanceStatus = guard(setAttendanceStatusRaw);
  const clearAttendanceDay = guard(clearAttendanceDayRaw);
  const bulkMarkPresent = guard(bulkMarkPresentRaw);
  const setLearnerStatus = guard(setLearnerStatusRaw);
  const submitAttendanceToLis = guard(submitAttendanceToLisRaw);

  const availableAssignments = useMemo(() => {
    const wholeDay = (a: { sectionId: string; teacherId: string }): Assignment => ({
      id: dailyId(a.sectionId),
      sectionId: a.sectionId,
      subjectId: 'daily',
      teacherId: a.teacherId,
      schedule: '',
      weights: { WW: 0, PT: 0, QA: 0 },
      active: true,
      createdAt: '',
    });
    if (mode === 'teacher' && teacherId) {
      // Advisers get one whole-day sheet for their section, plus the subjects they teach
      const own = state.assignments.filter((a) => a.teacherId === teacherId && a.active);
      return [...state.advisers.filter((a) => a.teacherId === teacherId).map(wholeDay), ...own];
    }
    return [...onePerSection(state.advisers).map(wholeDay), ...state.assignments];
  }, [state.assignments, state.advisers, mode, teacherId]);

  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [asgnId, setAsgnId] = useState<string>(availableAssignments[0]?.id ?? '');
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [autoMarkAbsent, setAutoMarkAbsent] = useState(true);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [classesStart, setClassesStart] = useState(state.meta.schoolYearStart ?? '2026-06-08');
  const [includeFuture, setIncludeFuture] = useState(false);

  // Face Biometrics Modals
  const [showScanModal, setShowScanModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showPhotosModal, setShowPhotosModal] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [dropPromptLearnerId, setDropPromptLearnerId] = useState<string | null>(null);
  const [dropReason, setDropReason] = useState('Attendance / Lack of interest');
  const [dropReasonDetail, setDropReasonDetail] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const filteredAssignments = useMemo(() => {
    if (sectionFilter === 'all') return availableAssignments;
    return availableAssignments.filter((a) => a.sectionId === sectionFilter);
  }, [availableAssignments, sectionFilter]);

  const activeAsgn =
    filteredAssignments.find((a) => a.id === asgnId) ??
    filteredAssignments[0] ??
    availableAssignments[0];

  const isWholeDay = activeAsgn?.id === dailyId(activeAsgn?.sectionId ?? '');
  const subjectName = (a: Assignment) =>
    a.id === dailyId(a.sectionId) ? 'Whole Day (Advisory)' : getSubjectById(a.subjectId)?.title ?? 'Subject';

  // Only the selected class's section, so counts never mix sections
  const learners = useMemo(() => {
    if (!activeAsgn) return [];
    return state.learners
      .filter((l) => l.sectionId === activeAsgn.sectionId)
      .sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [state.learners, activeAsgn]);

  const statusMap = useMemo(() => {
    const map = new Map<string, { status: AttendanceStatus; note?: string }>();
    if (!activeAsgn) return map;
    state.attendance
      .filter((a) => a.assignmentId === activeAsgn.id && a.date === date)
      .forEach((a) => map.set(a.learnerId, { status: a.status, note: a.note }));
    return map;
  }, [state.attendance, activeAsgn, date]);

  const holidayOnDate = useMemo(
    () => state.holidays.find((h) => h.date === date),
    [state.holidays, date]
  );
  const holidayDates = useMemo(() => new Set(state.holidays.map((h) => h.date)), [state.holidays]);

  // Gender breakdown counts (syncs Dropped / Transferred from Learner Status)
  const breakdown = useMemo(() => {
    const empty = () => ({ P: 0, L: 0, E: 0, A: 0, D: 0, NM: 0, T: 0 });
    const male = empty();
    const female = empty();
    learners.forEach((l) => {
      const bucket = l.gender === 'Male' ? male : female;
      bucket.T += 1;
      if (isLearnerExcludedInTerm(l.id, activeTerm)) {
        bucket.D += 1;
        return;
      }
      const st = statusMap.get(l.id)?.status;
      if (!st) bucket.NM += 1;
      else bucket[st] += 1;
    });
    const total = {
      P: male.P + female.P,
      L: male.L + female.L,
      E: male.E + female.E,
      A: male.A + female.A,
      D: male.D + female.D,
      NM: male.NM + female.NM,
      T: male.T + female.T,
    };
    return { male, female, total };
  }, [learners, statusMap, isLearnerExcludedInTerm, activeTerm]);

  // Scheduled days for Bulk Present
  const activeDays = useMemo(() => {
    if (!activeAsgn) return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const slot = state.schedules.find(
      (s) => s.sectionId === activeAsgn.sectionId && s.subjectId === activeAsgn.subjectId
    );
    return slot ? expandScheduleDays(slot) : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  }, [state.schedules, activeAsgn]);

  const syEnd = state.meta.schoolYearEnd ?? '2027-04-08';
  const todayIso = new Date().toLocaleDateString('en-CA');

  // Existing keys lookup for fast blank counts
  const existingKeys = useMemo(() => {
    const set = new Set<string>();
    if (!activeAsgn) return set;
    state.attendance
      .filter((a) => a.assignmentId === activeAsgn.id)
      .forEach((a) => set.add(`${a.date}::${a.learnerId}`));
    return set;
  }, [state.attendance, activeAsgn]);

  const bulkMonths = useMemo(() => {
    const months: Array<{ label: string; dates: string[]; blankCount: number }> = [];
    const startYear = 2026;
    const startMonth = 5; // June (0-indexed)
    for (let i = 0; i < 11; i++) {
      const dt = new Date(startYear, startMonth + i, 1);
      const y = dt.getFullYear();
      const m = dt.getMonth();
      const dates = listClassDatesInMonth(
        y,
        m,
        classesStart,
        syEnd,
        includeFuture,
        todayIso,
        activeDays,
        holidayDates
      );
      let blankCount = 0;
      dates.forEach((d) => {
        learners.forEach((l) => {
          if (!existingKeys.has(`${d}::${l.id}`)) blankCount += 1;
        });
      });
      months.push({
        label: dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        dates,
        blankCount,
      });
    }
    return months;
  }, [classesStart, syEnd, includeFuture, todayIso, activeDays, holidayDates, learners, existingKeys]);

  const totalWholeYearBlank = bulkMonths.reduce((s, m) => s + m.blankCount, 0);

  const selectedMonthKey = date.slice(0, 7);
  const selectedMonthLabel = useMemo(() => {
    const dt = new Date(`${selectedMonthKey}-01T12:00:00`);
    return Number.isNaN(dt.getTime())
      ? selectedMonthKey
      : dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [selectedMonthKey]);

  const monthlyAbsencesByLearner = useMemo(() => {
    const map = new Map<string, number>();
    if (!activeAsgn) return map;
    state.attendance.forEach((a) => {
      if (
        a.assignmentId === activeAsgn.id &&
        a.date.slice(0, 7) === selectedMonthKey &&
        a.status === 'A'
      ) {
        map.set(a.learnerId, (map.get(a.learnerId) ?? 0) + 1);
      }
    });
    return map;
  }, [state.attendance, activeAsgn, selectedMonthKey]);

  const flaggedAbsentLearners = useMemo(
    () =>
      learners.filter((l) => {
        if (isLearnerExcludedInTerm(l.id, activeTerm)) return false;
        return (monthlyAbsencesByLearner.get(l.id) ?? 0) > 4;
      }),
    [learners, isLearnerExcludedInTerm, activeTerm, monthlyAbsencesByLearner]
  );

  const currentSubmission = useMemo(() => {
    if (!activeAsgn) return undefined;
    if (activeAsgn.id === dailyId(activeAsgn.sectionId)) return sectionSubmission(state, activeAsgn.sectionId, selectedMonthKey);
    return (state.attendanceSubmissions ?? []).find(
      (s) =>
        s.sectionId === activeAsgn.sectionId &&
        s.assignmentId === activeAsgn.id &&
        s.monthKey === selectedMonthKey
    );
  }, [state, activeAsgn, selectedMonthKey]);

  const allSubmissions = useMemo(
    () => state.attendanceSubmissions ?? [],
    [state.attendanceSubmissions]
  );

  const subTitle = activeAsgn ? subjectName(activeAsgn) : 'Subject';
  const sectionLabel = activeAsgn ? getSectionName(activeAsgn.sectionId) : 'Section';

  const dailyReportText = useMemo(() => {
    const lines = [
      'ATTENDANCE REPORT',
      formatLongDate(date),
      `Section: ${sectionLabel}`,
      `Subject: ${subTitle}`,
      `Total learners: ${breakdown.total.T}`,
      `Present: ${breakdown.total.P}  |  Late: ${breakdown.total.L}  |  Excused: ${breakdown.total.E}  |  Absent: ${breakdown.total.A}`,
      `Male: P ${breakdown.male.P}, L ${breakdown.male.L}, A ${breakdown.male.A} / ${breakdown.male.T}`,
      `Female: P ${breakdown.female.P}, L ${breakdown.female.L}, A ${breakdown.female.A} / ${breakdown.female.T}`,
    ];
    if (holidayOnDate) {
      lines.push('');
      lines.push(`Note: ${holidayOnDate.name} (no class)`);
    }
    return lines.join('\n');
  }, [date, sectionLabel, subTitle, breakdown, holidayOnDate]);

  // Camera handling for Face Biometrics scan modal
  useEffect(() => {
    if (!showScanModal) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }
    let mounted = true;
    setCameraError('');
    if (navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: 'user' } })
        .then((stream) => {
          if (!mounted) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          if (videoRef.current) videoRef.current.srcObject = stream;
        })
        .catch(() => {
          if (mounted) {
            setCameraError('Camera unavailable — you can still tap any registered learner below to simulate a biometric check-in.');
          }
        });
    } else {
      setCameraError('Browser camera access unavailable — tap any registered learner below to record check-in.');
    }
    return () => {
      mounted = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [showScanModal]);

  const registeredCount = learners.filter((l) => state.faceRegisteredIds.includes(l.id)).length;

  const handleScanLearner = (learnerId: string) => {
    if (!activeAsgn) return;
    let photo: string | undefined;
    if (videoRef.current && streamRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 180;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, 240, 180);
        photo = canvas.toDataURL('image/jpeg', 0.65);
      }
    }
    const learner = state.learners.find((l) => l.id === learnerId);
    setAttendanceStatus(activeAsgn.id, activeTerm, date, learnerId, 'P', 'Face biometric check-in');
    recordFaceScan(learnerId, learner ? getSectionName(learner.sectionId) : sectionLabel, photo);
    notify(`Biometric scan marked ${learner?.firstName ?? 'learner'} Present.`);
  };

  const markAllPresent = () => {
    if (!activeAsgn) return;
    let skipped = 0;
    learners.forEach((l) => {
      if (isLearnerExcludedInTerm(l.id, activeTerm)) {
        skipped += 1;
        return;
      }
      setAttendanceStatus(activeAsgn.id, activeTerm, date, l.id, 'P');
    });
    notify(
      skipped > 0
        ? `Marked active learners present (${skipped} dropped/transferred skipped).`
        : 'Marked all learners present.'
    );
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(dailyReportText);
      notify('Daily attendance report copied.');
    } catch {
      notify('Select and copy the report text.', 'info');
    }
  };

  const handleExport = () => {
    if (!activeAsgn) return;
    const subCode = getSubjectById(activeAsgn.subjectId)?.code ?? 'SUBJ';
    downloadCsv(
      `Attendance_${sectionLabel.replace(/\s+/g, '_')}_${subCode}_${date}.csv`,
      ['LRN', 'Learner', 'Gender', 'Section', 'Date', 'Term', 'Status', 'Remarks'],
      learners.map((l) => {
        const entry = statusMap.get(l.id);
        return [
          l.lrn,
          formatLearnerFullName(l),
          l.gender,
          getSectionName(l.sectionId),
          date,
          activeTerm,
          entry?.status ?? (autoMarkAbsent ? 'A' : 'Unmarked'),
          entry?.note ?? '',
        ];
      })
    );
    recordGeneratedForm({
      formType: 'Attendance Sheet',
      title: `${sectionLabel} · ${subCode} Attendance (${date})`,
      termId: activeTerm,
      sectionId: sectionFilter !== 'all' ? sectionFilter : undefined,
    });
    notify('Attendance sheet CSV exported.');
  };

  const btnCls = (active: boolean, tone: string) =>
    `rounded-lg px-2.5 py-1 text-xs font-extrabold transition-all ${
      active ? tone : 'bg-[#f4f6fa] text-[#5a6a86] hover:bg-[#e5ecf5]'
    }`;

  const uniqueSections = useMemo(() => {
    const ids = new Set(availableAssignments.map((a) => a.sectionId));
    return state.sections.filter((s) => ids.has(s.id));
  }, [availableAssignments, state.sections]);

  return (
    <div className="space-y-4">
      {viewOnly && (
        <div className="rounded-2xl border border-[#cfdceb] bg-white px-4 py-2 text-xs font-bold text-[#14308f]">
          Admin view only: attendance records cannot be edited here.
        </div>
      )}
      {/* Face Biometrics Card (matches screenshot #1) */}
      <section className="gp-card flex flex-wrap items-center justify-between gap-4 border-l-4 border-l-[#e8b93a] px-5 py-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#19479c] text-white shadow-md">
            <ScanFace className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold text-[#0f2748]">
              Face biometrics
            </h2>
            <p className="text-xs text-[#5a6a86]">
              <strong>{registeredCount}</strong> of <strong>{learners.length}</strong> learners registered. Scan to mark attendance automatically.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!viewOnly && activeAsgn && (
            <FaceAttendance
              learners={learners}
              date={date}
              present={new Set(state.attendance.filter((r) => r.assignmentId === activeAsgn.id && r.date === date && (r.status === 'P' || r.status === 'L')).map((r) => r.learnerId))}
              onPresent={(id, status, photo) => {
                const who = learners.find((l) => l.id === id);
                recordFaceScan(id, `${who ? getSectionName(who.sectionId) : sectionLabel} · ${getSubjectById(activeAsgn.subjectId)?.title ?? ''}`, photo);
                if (!state.attendance.some((r) => r.assignmentId === activeAsgn.id && r.date === date && r.learnerId === id && r.status !== 'A'))
                  setAttendanceStatus(activeAsgn.id, activeTerm, date, id, status, 'Face scan');
              }}
            />
          )}
          <button
            type="button"
            onClick={() => setShowPhotosModal(true)}
            className="gp-btn-line inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
          >
            <Images className="h-3.5 w-3.5" />
            View scan photos ({state.faceScans.filter((sc) => learners.some((l) => l.id === sc.learnerId)).length})
          </button>
        </div>
      </section>

      {/* Teachers submit from the Dashboard; this bar is for Admin */}
      {mode === 'admin' && <section className="gp-card flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-[#14308f] bg-gradient-to-r from-[#f3f7ff] to-white px-5 py-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-extrabold text-[#0f2748]">
              Monthly Attendance Submission — {selectedMonthLabel}
            </span>
            <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-amber-900">
              Deadline: {state.meta.attendanceDeadlineDay ?? 30}th of month
              {state.meta.attendanceAutoSubmit !== false ? ' · Auto-submit ON' : ''}
            </span>
            {isWholeDay && (currentSubmission ? (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                  currentSubmission.status === 'verified'
                    ? 'bg-emerald-100 text-emerald-800'
                    : currentSubmission.autoSubmitted
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-blue-100 text-[#14308f]'
                }`}
              >
                {currentSubmission.status === 'verified'
                  ? `Verified by ${currentSubmission.verifiedBy ?? 'Admin'}`
                  : currentSubmission.autoSubmitted
                  ? 'Auto-Submitted (Deadline)'
                  : `Submitted to LIS / Admin`}
              </span>
            ) : (
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10.5px] font-extrabold text-rose-800">
                Not yet submitted
              </span>
            ))}
          </div>
          {isWholeDay && (
            <p className="mt-0.5 text-xs text-[#5a6a86]">
            {currentSubmission
              ? `Last sent by ${currentSubmission.submittedByName} · ${currentSubmission.summary.present} Present, ${currentSubmission.summary.absent} Absent, ${currentSubmission.summary.droppedOrTransferred} Drop/Trans`
              : `Please submit before the ${state.meta.attendanceDeadlineDay ?? 30}th. If not submitted on time, attendance auto-submits automatically to the LIS Coordinator / Admin.`}
          </p>
          )}
        </div>
        {isWholeDay ? (
        <button
          type="button"
          disabled={!activeAsgn}
          onClick={() => {
            if (!activeAsgn) return;
            submitAttendanceToLis({
              sectionId: activeAsgn.sectionId,
              assignmentId: activeAsgn.id,
              monthKey: selectedMonthKey,
              termId: activeTerm,
              summary: {
                present: breakdown.total.P,
                late: breakdown.total.L,
                excused: breakdown.total.E,
                absent: breakdown.total.A,
                droppedOrTransferred: breakdown.total.D,
                totalLearners: breakdown.total.T,
              },
            });
          }}
          className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" />
          {currentSubmission ? 'Re-Submit to LIS / Admin' : 'Submit Attendance to LIS / Admin'}
        </button>
        ) : (
          <p className="max-w-xs text-xs font-semibold text-[#5a6a86]">
            Subject attendance is kept for your class record. The class adviser submits the Whole Day attendance once per section.
          </p>
        )}
      </section>}

      {/* Admin Verification Queue for Submitted Attendance Sheets */}
      {mode === 'admin' && allSubmissions.length > 0 && (
        <section className="gp-card overflow-hidden">
          <div className="border-b border-[#e5ecf5] bg-[#fff9e8] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wide text-[#7a4a05]">
            Submitted Attendance Sheets ({allSubmissions.length})
          </div>
          <div className="divide-y divide-[#eef2f8]">
            {allSubmissions.slice(0, 6).map((sub) => (
              <div
                key={sub.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div>
                  <span className="font-extrabold text-[#0f2748]">
                    {getSectionName(sub.sectionId)} · {sub.monthKey} ({sub.termId})
                  </span>{' '}
                  <span className="text-[#5a6a86]">
                    by {sub.submittedByName} · P:{sub.summary.present} · A:{sub.summary.absent} · D/T:{sub.summary.droppedOrTransferred}
                  </span>
                </div>
                {sub.status === 'verified' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verified
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => verifyAttendanceSubmission(sub.id)}
                    className="rounded-full bg-[#0f2748] px-3.5 py-1 text-[11px] font-extrabold text-[#fae28c] hover:bg-[#193b6b]"
                  >
                    Mark Verified
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* >4 Absences Per Month Auto-Alert Banner */}
      {flaggedAbsentLearners.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-rose-300 bg-rose-50 px-5 py-3.5 text-xs text-rose-950">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
            <div>
              <div className="font-extrabold text-rose-800">
                Absence Alert: {flaggedAbsentLearners.length}{' '}
                {flaggedAbsentLearners.length === 1 ? 'learner has' : 'learners have'} exceeded 4 absences in {selectedMonthLabel}
              </div>
              <p className="mt-0.5 text-rose-900">
                Review whether to mark them as <strong>Dropped out</strong> below — confirming will automatically sync to <strong>Learner Status</strong>, hide them from the Class Record from {activeTerm} onward, and update Monthly Enrollment.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Date / Section / Subject Controls Card (matches screenshot #1) */}
      <section className="gp-card space-y-3 p-5">
        <div className="text-xs text-[#334b6b]">
          <strong>Scheduled on {formatLongDate(date)}:</strong>{' '}
          {holidayOnDate ? (
            <span className="font-semibold text-[#5a6a86]">No class ({holidayOnDate.name})</span>
          ) : (
            <span className="font-semibold text-emerald-700">
              Regular class day ({activeDays.join(', ')})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[#334b6b]">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-semibold text-[#0f2748]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[#334b6b]">Section</label>
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
            >
              <option value="all">All sections</option>
              {uniqueSections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-[#334b6b]">Subject</label>
            <select
              value={activeAsgn?.id ?? ''}
              onChange={(e) => setAsgnId(e.target.value)}
              className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
            >
              {filteredAssignments.map((a) => (
                <option key={a.id} value={a.id}>
                  {subjectName(a)} · {getSectionName(a.sectionId)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={markAllPresent}
            className="gp-btn-line rounded-xl px-4 py-2 text-xs font-extrabold text-[#0f2748]"
          >
            Mark all Present
          </button>
          <button
            type="button"
            onClick={() => {
              if (!activeAsgn) return;
              if (window.confirm(`Clear all attendance marks for ${subjectName(activeAsgn)}, Section ${getSectionName(activeAsgn.sectionId)} on ${formatLongDate(date)}? This cannot be undone.`)) clearAttendanceDay(activeAsgn.id, date);
            }}
            className="rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-extrabold text-rose-700 hover:bg-rose-50"
          >
            Clear this day
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 pb-2 text-xs font-bold text-[#0f2748]">
            <input
              type="checkbox"
              checked={autoMarkAbsent}
              onChange={(e) => setAutoMarkAbsent(e.target.checked)}
              className="h-3.5 w-3.5 rounded text-[#14308f]"
            />
            Auto-mark Absent
          </label>
        </div>
      </section>

      {/* Collapsible Bulk Present (matches screenshot #2) */}
      <section className="gp-card overflow-hidden">
        <button
          type="button"
          onClick={() => setBulkOpen((v) => !v)}
          className="flex w-full items-center gap-2 bg-[#f5f8fd] px-5 py-3 text-left text-xs font-extrabold text-[#0f2748] hover:bg-[#eaf1fc]"
        >
          {bulkOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          <span>Bulk Present (per month or whole school year)</span>
        </button>

        {bulkOpen && (
          <div className="space-y-4 border-t border-[#e5ecf5] p-5">
            <p className="text-xs text-[#4d6282]">
              For: <strong>{sectionLabel} · {subTitle}</strong>, <strong>{learners.length}</strong> learner(s). Only blank entries are filled. Saved Late, Absent, and Excused stay as they are. Weekends, holidays, and no-class days are skipped, and only your Class Schedule days ({activeDays.join(', ')}) are marked.
            </p>

            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#334b6b]">
                  Classes started on
                </label>
                <input
                  type="date"
                  value={classesStart}
                  onChange={(e) => setClassesStart(e.target.value)}
                  className="rounded-xl border border-[#cfdceb] px-3 py-1.5 text-xs font-semibold text-[#0f2748]"
                />
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 pb-1.5 text-xs font-bold text-[#0f2748]">
                <input
                  type="checkbox"
                  checked={includeFuture}
                  onChange={(e) => setIncludeFuture(e.target.checked)}
                  className="h-3.5 w-3.5 rounded text-[#14308f]"
                />
                Include future dates
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7">
              {bulkMonths.map((bm) => (
                <button
                  key={bm.label}
                  type="button"
                  disabled={bm.blankCount === 0 || !activeAsgn}
                  onClick={() =>
                    activeAsgn &&
                    bulkMarkPresent(
                      activeAsgn.id,
                      activeTerm,
                      bm.dates,
                      learners.map((l) => l.id)
                    )
                  }
                  className={`rounded-xl border px-3 py-2.5 text-center text-xs transition-all ${
                    bm.blankCount > 0
                      ? 'border-[#cfdceb] bg-[#eef3fb] font-bold text-[#0f2748] hover:border-[#14308f] hover:bg-[#dfeaff]'
                      : 'border-[#eef2f8] bg-[#f8fafc] text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <div className="font-extrabold">{bm.label}</div>
                  <div className="mt-0.5 text-[10.5px]">
                    {bm.blankCount > 0 ? `${bm.blankCount} blank` : 'nothing blank'}
                  </div>
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={totalWholeYearBlank === 0 || !activeAsgn}
              onClick={() => {
                if (!activeAsgn) return;
                const allDates = bulkMonths.flatMap((m) => m.dates);
                bulkMarkPresent(
                  activeAsgn.id,
                  activeTerm,
                  allDates,
                  learners.filter((l) => !isLearnerExcludedInTerm(l.id, activeTerm)).map((l) => l.id)
                );
              }}
              className="gp-btn-navy rounded-xl px-5 py-2.5 text-xs font-extrabold disabled:opacity-45"
            >
              Mark whole school year Present ({totalWholeYearBlank})
            </button>
          </div>
        )}
      </section>

      {/* Bottom 2-Col: Attendance Count (Male/Female/Total) + Daily Report (Copy) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="gp-card overflow-hidden p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-[#e8b93a]" />
              <h2 className="font-display text-base font-extrabold text-[#0f2748]">
                Attendance count
              </h2>
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="gp-btn-line inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold"
            >
              <Download className="h-3 w-3" />
              Export CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-center text-xs">
              <thead>
                <tr className="border-b-2 border-[#0f2748] font-extrabold text-[#334b6b]">
                  <th className="py-2 text-left" />
                  <th className="px-2 py-2">Present</th>
                  <th className="px-2 py-2">Late</th>
                  <th className="px-2 py-2">Excused</th>
                  <th className="px-2 py-2">Absent</th>
                  <th className="px-2 py-2">Drop/Trans</th>
                  <th className="px-2 py-2">Not marked</th>
                  <th className="px-2 py-2">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f8] font-mono tabular-nums">
                <tr>
                  <td className="bg-[#dce8fb] px-3 py-2.5 text-left font-sans text-xs font-extrabold text-[#0f2748]">
                    MALE
                  </td>
                  <td className="font-extrabold text-emerald-700">{breakdown.male.P}</td>
                  <td>{breakdown.male.L}</td>
                  <td>{breakdown.male.E}</td>
                  <td className="font-extrabold text-rose-700">{breakdown.male.A}</td>
                  <td className="font-bold text-rose-600">{breakdown.male.D}</td>
                  <td className="text-[#5a6a86]">{breakdown.male.NM}</td>
                  <td className="font-extrabold text-[#0f2748]">{breakdown.male.T}</td>
                </tr>
                <tr>
                  <td className="bg-[#fce4ec] px-3 py-2.5 text-left font-sans text-xs font-extrabold text-[#7a1e3e]">
                    FEMALE
                  </td>
                  <td className="font-extrabold text-emerald-700">{breakdown.female.P}</td>
                  <td>{breakdown.female.L}</td>
                  <td>{breakdown.female.E}</td>
                  <td className="font-extrabold text-rose-700">{breakdown.female.A}</td>
                  <td className="font-bold text-rose-600">{breakdown.female.D}</td>
                  <td className="text-[#5a6a86]">{breakdown.female.NM}</td>
                  <td className="font-extrabold text-[#0f2748]">{breakdown.female.T}</td>
                </tr>
                <tr className="bg-[#f5f8fd] font-extrabold text-[#0f2748]">
                  <td className="px-3 py-2.5 text-left font-sans text-xs">TOTAL</td>
                  <td className="text-emerald-700">{breakdown.total.P}</td>
                  <td>{breakdown.total.L}</td>
                  <td>{breakdown.total.E}</td>
                  <td className="text-rose-700">{breakdown.total.A}</td>
                  <td className="text-rose-600">{breakdown.total.D}</td>
                  <td>{breakdown.total.NM}</td>
                  <td>{breakdown.total.T}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="gp-card flex flex-col p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-[#e8b93a]" />
              <h2 className="font-display text-base font-extrabold text-[#0f2748]">
                Daily report (copy)
              </h2>
            </div>
            <button
              type="button"
              onClick={handleCopyReport}
              className="gp-btn-navy inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold"
            >
              <Copy className="h-3 w-3" />
              Copy
            </button>
          </div>
          <pre className="flex-1 whitespace-pre-wrap rounded-xl border border-[#d9e3f0] bg-[#f8fbff] p-3 font-mono text-[11px] leading-relaxed text-[#1b2f52]">
            {dailyReportText}
          </pre>
        </section>
      </div>

      {/* Individual Learner Attendance Roll Call Table */}
      <section className="gp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-xs font-extrabold text-[#1b2f52]">
                <th className="px-5 py-3">Learner</th>
                <th className="px-3 py-3">Sex</th>
                <th className="px-4 py-3 text-center">Mark Attendance</th>
                <th className="px-5 py-3">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f8]">
              {learners.map((l) => {
                const entry = statusMap.get(l.id);
                const cur = entry?.status;
                const registered = state.faceRegisteredIds.includes(l.id);
                const statusRec = getLearnerStatusForTerm(l.id, activeTerm);
                const isDroppedOrTransferred = Boolean(
                  statusRec && (statusRec.status === 'dropped' || statusRec.status === 'transferred')
                );
                const monthAbsences = monthlyAbsencesByLearner.get(l.id) ?? 0;
                const exceedsAbsenceLimit = !isDroppedOrTransferred && monthAbsences > 4;
                return (
                  <tr
                    key={l.id}
                    className={
                      isDroppedOrTransferred
                        ? 'bg-rose-50/40'
                        : exceedsAbsenceLimit
                        ? 'bg-amber-50/60'
                        : 'hover:bg-[#f7faff]'
                    }
                  >
                    <td className="px-5 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {l.avatarDataUrl && (
                          <img
                            src={l.avatarDataUrl}
                            alt={formatLearnerFullName(l)}
                            className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-[#d5deee]"
                          />
                        )}
                        <span
                          className={`font-bold ${
                            isDroppedOrTransferred ? 'text-rose-800 line-through' : 'text-[#0f2748]'
                          }`}
                        >
                          {formatLearnerFullName(l)}
                        </span>
                        {registered && !isDroppedOrTransferred && (
                          <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10px] font-bold text-[#14308f]">
                            Face ID
                          </span>
                        )}
                        {exceedsAbsenceLimit && (
                          <>
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-800 ring-1 ring-rose-300">
                              <AlertTriangle className="h-3 w-3" />
                              {monthAbsences} absences in {selectedMonthLabel.split(' ')[0]}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setDropPromptLearnerId(l.id);
                                setDropReason('Attendance / Lack of interest');
                                setDropReasonDetail('');
                              }}
                              className="rounded-full bg-rose-700 px-2.5 py-0.5 text-[10px] font-extrabold text-white hover:bg-rose-800"
                            >
                              Mark Dropped?
                            </button>
                          </>
                        )}
                      </div>
                      <div className="font-mono text-[10.5px] text-[#5a6a86]">
                        {getSectionName(l.sectionId)} · {l.lrn}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs font-semibold text-[#5a6a86]">
                      {l.gender === 'Male' ? 'M' : 'F'}
                    </td>
                    <td className="px-4 py-2.5">
                      {isDroppedOrTransferred && statusRec ? (
                        <div className="flex items-center justify-center">
                          <span
                            className={`rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide ${
                              statusRec.status === 'dropped'
                                ? 'bg-rose-100 text-rose-800 ring-1 ring-rose-300'
                                : 'bg-amber-100 text-amber-800 ring-1 ring-amber-300'
                            }`}
                          >
                            {statusRec.status === 'dropped' ? 'DROPPED' : 'TRANSFERRED'} ({statusRec.effectiveTerm}+)
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center gap-1.5">
                          {(['P', 'L', 'A', 'E'] as AttendanceStatus[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() =>
                                activeAsgn &&
                                setAttendanceStatus(activeAsgn.id, activeTerm, date, l.id, st)
                              }
                              className={btnCls(
                                cur === st,
                                st === 'P'
                                  ? 'bg-emerald-600 text-white shadow-sm'
                                  : st === 'L'
                                  ? 'bg-amber-500 text-white shadow-sm'
                                  : st === 'A'
                                  ? 'bg-rose-600 text-white shadow-sm'
                                  : 'bg-[#14308f] text-white shadow-sm'
                              )}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-2.5">
                      {isDroppedOrTransferred && statusRec ? (
                        <div className="text-[11px] font-semibold italic text-rose-700">
                          <div>
                            Synced from Learner Status ({statusRec.effectiveTerm} onward)
                          </div>
                          {statusRec.reason && (
                            <div className="mt-0.5 not-italic font-bold text-[#0f2748]">
                              Reason:{' '}
                              {statusRec.reason === 'Others' && statusRec.reasonDetail?.trim()
                                ? `Others — ${statusRec.reasonDetail.trim()}`
                                : statusRec.reason}
                            </div>
                          )}
                        </div>
                      ) : (
                        <input
                          type="text"
                          value={entry?.note ?? ''}
                          onChange={(e) =>
                            activeAsgn &&
                            setAttendanceStatus(
                              activeAsgn.id,
                              activeTerm,
                              date,
                              l.id,
                              cur ?? 'P',
                              e.target.value
                            )
                          }
                          placeholder="Optional note..."
                          className="w-full max-w-xs rounded-lg border border-[#d5deee] px-3 py-1 text-xs text-[#0f2748]"
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Attendance Record (SF9 workbook format) for the whole-day sheet */}
      {isWholeDay && state.sections.some((s) => s.id === activeAsgn?.sectionId) && (
        <AttendanceRecordSheet section={state.sections.find((s) => s.id === activeAsgn?.sectionId)!} />
      )}

      {/* Confirm Drop from 4+ Monthly Absences Modal (syncs directly to Learner Status) */}
      <Modal
        open={Boolean(dropPromptLearnerId)}
        title="Confirm Learner Drop Status"
        subtitle="More than 4 absences recorded this month. Saving will sync directly to Learner Status, Class Record, and Monthly Enrollment."
        onClose={() => setDropPromptLearnerId(null)}
      >
        {(() => {
          const target = learners.find((x) => x.id === dropPromptLearnerId);
          if (!target) return null;
          const absCount = monthlyAbsencesByLearner.get(target.id) ?? 0;
          return (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLearnerStatus(
                  target.id,
                  'dropped',
                  activeTerm,
                  dropReason,
                  dropReason === 'Others' ? dropReasonDetail.trim() : undefined
                );
                setDropPromptLearnerId(null);
              }}
              className="space-y-4 text-xs"
            >
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-950">
                <div className="font-extrabold text-[#0f2748]">
                  {formatLearnerFullName(target)}
                </div>
                <div className="mt-0.5 font-semibold text-rose-800">
                  {absCount} absences recorded in {selectedMonthLabel} · Effective {activeTerm} onward
                </div>
              </div>
              <div>
                <label className="mb-1 block font-bold text-[#334b6b]">
                  Reason for Dropping
                </label>
                <select
                  value={dropReason}
                  onChange={(e) => setDropReason(e.target.value)}
                  className="w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-semibold text-[#0f2748]"
                >
                  <option value="Attendance / Lack of interest">Attendance / Lack of interest</option>
                  <option value="Financial constraint">Financial constraint</option>
                  <option value="Illness / Health">Illness / Health</option>
                  <option value="Work / Employment">Work / Employment</option>
                  <option value="Family relocation">Family relocation</option>
                  <option value="Others">Others</option>
                </select>
              </div>
              {dropReason === 'Others' && (
                <div>
                  <label className="mb-1 block font-bold text-[#334b6b]">Specify Reason</label>
                  <input
                    type="text"
                    required
                    value={dropReasonDetail}
                    onChange={(e) => setDropReasonDetail(e.target.value)}
                    placeholder="Enter specific reason..."
                    className="w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs text-[#0f2748]"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDropPromptLearnerId(null)}
                  className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
                >
                  Keep Active
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-rose-700 px-5 py-2 text-xs font-extrabold text-white hover:bg-rose-800"
                >
                  Confirm Dropped &amp; Sync Status
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Face Scan Modal */}
      <Modal
        open={showScanModal}
        title="Scan Faces (Biometric Check-In)"
        subtitle="Marks matched learners Present automatically for the selected date."
        onClose={() => setShowScanModal(false)}
      >
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-2xl border border-[#cfdceb] bg-[#0f2748]">
            <video ref={videoRef} autoPlay muted playsInline className="h-48 w-full object-cover" />
            {cameraError && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#0f2748]/90 px-6 text-center text-xs font-semibold text-blue-100">
                {cameraError}
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#334b6b]">
              Registered Learners ({registeredCount}) — click to record scan:
            </div>
            <div className="max-h-48 space-y-1.5 overflow-y-auto">
              {learners
                .filter((l) => state.faceRegisteredIds.includes(l.id))
                .map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => handleScanLearner(l.id)}
                    className="flex w-full items-center justify-between rounded-xl border border-[#d5deee] bg-[#f8fbff] px-3.5 py-2 text-left text-xs font-bold text-[#0f2748] hover:border-[#14308f] hover:bg-[#eef4ff]"
                  >
                    <span>{formatLearnerFullName(l)}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                      <CheckCircle2 className="h-3 w-3" />
                      Scan &amp; Mark P
                    </span>
                  </button>
                ))}
              {registeredCount === 0 && (
                <p className="text-xs text-[#5a6a86]">
                  No faces registered yet. Click &ldquo;Register face&rdquo; first.
                </p>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {/* Register Face Modal */}
      <Modal
        open={showRegisterModal}
        title="Register Learner Faces"
        subtitle="Enable biometric face check-in per learner."
        onClose={() => setShowRegisterModal(false)}
      >
        <div className="max-h-80 divide-y divide-[#eef2f8] overflow-y-auto">
          {learners.map((l) => {
            const reg = state.faceRegisteredIds.includes(l.id);
            return (
              <div key={l.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <div className="font-bold text-[#0f2748]">{formatLearnerFullName(l)}</div>
                  <div className="text-[#5a6a86]">{getSectionName(l.sectionId)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleFaceRegistered(l.id)}
                  className={`rounded-full px-3.5 py-1 text-[11px] font-extrabold ${
                    reg
                      ? 'bg-emerald-100 text-emerald-800 hover:bg-rose-50 hover:text-rose-700'
                      : 'bg-[#0f2748] text-white hover:bg-[#1a3d73]'
                  }`}
                >
                  {reg ? 'Registered' : 'Register'}
                </button>
              </div>
            );
          })}
        </div>
      </Modal>

      {/* View Scan Photos Modal */}
      <Modal
        open={showPhotosModal}
        title="Attendance photos"
        onClose={() => setShowPhotosModal(false)}
      >
        {showPhotosModal && (
          <ScanPhotos scans={state.faceScans.filter((sc) => learners.some((l) => l.id === sc.learnerId))} initialDate={date} />
        )}
      </Modal>
    </div>
  );
};

/* ============================================================
   3. ADMIN CLASS RECORD (Full edit + Sync Lacking to Learners)
   ============================================================ */
export const AdminClassRecordModule: React.FC = () => {
  const {
    state,
    activeTerm,
    setActiveTerm,
    isTermLocked,
    getSectionName,
    getSubjectById,
    getTeacherName,
    addAssessment,
    deleteAssessment,
    setScore,
    updateAssignmentWeights,
    postFinalGrades,
    syncLackingFromClassRecord,
    recordGeneratedForm,
    isLearnerExcludedInTerm,
    notify,
  } = useSchool();

  const [asgnId, setAsgnId] = useState(state.assignments[0]?.id ?? '');
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [asmtCat, setAsmtCat] = useState<ComponentCategory>('WW');
  const [asmtTitle, setAsmtTitle] = useState('');
  const [asmtMax, setAsmtMax] = useState('25');
  const [asmtDate, setAsmtDate] = useState(currentDate);

  const [showWeights, setShowWeights] = useState(false);
  const [showExcelModal, setShowExcelModal] = useState(false);
  const [wWW, setWWW] = useState(25);
  const [wPT, setWPT] = useState(50);
  const [wQA, setWQA] = useState(25);

  const activeAsgn = state.assignments.find((a) => a.id === asgnId) ?? state.assignments[0];
  // Scores are editable only in classes tagged to the signed-in user; all others are view only
  const boxRef = useRef<HTMLDivElement | null>(null);
  const viewOnly: boolean = false;
  const locked = isTermLocked(activeTerm) || viewOnly;
  const toggleFull = () =>
    document.fullscreenElement ? void document.exitFullscreen() : void boxRef.current?.requestFullscreen?.();

  const learners = useMemo(() => {
    if (!activeAsgn) return [];
    return state.learners
      .filter((l) => l.sectionId === activeAsgn.sectionId && !isLearnerExcludedInTerm(l.id, activeTerm))
      .sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [state.learners, activeAsgn, isLearnerExcludedInTerm, activeTerm]);

  const termAssessments = useMemo(() => {
    if (!activeAsgn) return [];
    const order: Record<ComponentCategory, number> = { WW: 1, PT: 2, QA: 3 };
    return state.assessments
      .filter((a) => a.assignmentId === activeAsgn.id && a.termId === activeTerm)
      .sort((a, b) => order[a.category] - order[b.category] || a.date.localeCompare(b.date));
  }, [state.assessments, activeAsgn, activeTerm]);

  const scoreLookup = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of state.scores) {
      if (s.score !== null) map.set(`${s.assessmentId}::${s.learnerId}`, s.score);
    }
    return map;
  }, [state.scores]);

  if (!activeAsgn) {
    return (
      <div className="gp-card p-10 text-center text-sm text-[#5a6a86]">
        No tagged classes yet. Set up assignments under Class Setup.
      </div>
    );
  }

  const sub = getSubjectById(activeAsgn.subjectId);
  const hdrCls = (c: ComponentCategory) =>
    c === 'WW' ? 'gp-cr-ww' : c === 'PT' ? 'gp-cr-pt' : 'gp-cr-qa';

  const handleExport = () => {
    const secName = getSectionName(activeAsgn.sectionId);
    downloadCsv(
      `Admin_ClassRecord_${secName.replace(/\s+/g, '_')}_${sub?.code}_${activeTerm}.csv`,
      [
        'LRN',
        'Learner',
        ...termAssessments.map((a) => `${a.category}: ${a.title} (/${a.maxScore})`),
        'Initial',
        'Final',
        'Remarks',
      ],
      learners.map((l) => {
        const calc = calculateLearnerGrade(
          l.id,
          termAssessments,
          state.scores,
          activeAsgn.weights,
          state.gradingMode
        );
        return [
          l.lrn,
          formatLearnerFullName(l),
          ...termAssessments.map((a) => scoreLookup.get(`${a.id}::${l.id}`) ?? ''),
          calc.initialGrade ?? '',
          calc.finalGrade ?? '',
          getGradeRemarks(calc.finalGrade),
        ];
      })
    );
    recordGeneratedForm({
      formType: 'Grade Summary',
      title: `${secName} · ${sub?.code} Class Record (${activeTerm})`,
      termId: activeTerm,
      sectionId: activeAsgn.sectionId,
    });
    notify('Class record CSV exported.');
  };

  return (
    <div ref={boxRef} className="space-y-5">
      <button type="button" onClick={toggleFull} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">
        ⛶ Full screen
      </button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Class Record (Admin Access)
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Inspect and update scores, sync missing scores straight to learners&apos; Lacking Activities, and post grades.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              const res = syncLackingFromClassRecord(activeAsgn.id, activeTerm);
              if (!res.ok) notify(res.error ?? 'Could not sync lacking activities.', 'warning');
            }}
            className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold text-[#c2570c]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Lacking to Learners
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              setAsmtTitle('');
              setShowAdd(true);
            }}
            className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Assignment
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              const res = postFinalGrades(activeAsgn.id, activeTerm);
              if (!res.ok) notify(res.error ?? 'Could not post grades.', 'warning');
            }}
            className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
          >
            <Send className="h-3.5 w-3.5" />
            Post {activeTerm} Grades
          </button>
        </div>
      </div>

      {/* Dark Navy Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-[#0f2a52] px-3.5 py-3 shadow-[0_8px_22px_rgba(15,42,82,0.18)]">
        <select
          value={activeAsgn.id}
          onChange={(e) => setAsgnId(e.target.value)}
          className="h-10 min-w-[230px] rounded-xl border-0 bg-white px-3.5 text-sm font-extrabold text-[#0f2748]"
        >
          {state.assignments.map((a) => (
            <option key={a.id} value={a.id}>
              {getSectionName(a.sectionId)} · {getSubjectById(a.subjectId)?.code} (
              {getTeacherName(a.teacherId).split(' ').slice(-1)[0]})
            </option>
          ))}
        </select>

        <div className="inline-flex items-center gap-0.5 rounded-xl bg-white/10 p-1">
          {state.terms.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTerm(t.id as TermId)}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                t.id === activeTerm
                  ? 'bg-[#e8b93a] text-[#0f2748]'
                  : 'text-blue-100 hover:bg-white/10'
              }`}
            >
              {t.shortLabel}
            </button>
          ))}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={locked}
            onClick={() => setShowExcelModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-45"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              setWWW(activeAsgn.weights.WW);
              setWPT(activeAsgn.weights.PT);
              setWQA(activeAsgn.weights.QA);
              setShowWeights(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Weights
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
        </div>
      </div>

      {locked && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-xs font-bold text-amber-900">
          <Lock className="h-4 w-4 text-amber-700" />
          {viewOnly ? 'View only: this class is tagged to another teacher.' : `${activeTerm} is currently closed. Reopen it under Settings → Term Configuration to edit scores.`}
        </div>
      )}

      <section className="gp-card overflow-hidden">
        <div className="grid-scroll overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#cfd8e6] text-xs font-extrabold">
                <th className="sticky left-0 z-10 min-w-[220px] border-r border-[#cfd8e6] bg-[#f1f5fb] px-4 py-3 text-[#1b2f52]">
                  Learner ({getSectionName(activeAsgn.sectionId)})
                </th>
                {termAssessments.map((asmt) => (
                  <th
                    key={asmt.id}
                    className={`min-w-[116px] border-r border-[#d5deee] px-3 py-2.5 text-center ${hdrCls(
                      asmt.category
                    )}`}
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span className="font-mono text-[10.5px]">{asmt.category}</span>
                      {!locked && (
                        <button
                          type="button"
                          onClick={() => deleteAssessment(asmt.id)}
                          className="opacity-60 hover:text-rose-700 hover:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[11px]">{asmt.title}</div>
                    <div className="mt-0.5 font-mono text-[10px]">/{asmt.maxScore}</div>
                  </th>
                ))}
                <th className="gp-cr-init min-w-[80px] border-r border-[#d5deee] px-3 py-3 text-right">
                  Initial
                </th>
                <th className="gp-cr-final min-w-[82px] px-3 py-3 text-right">Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e1e7f0]">
              {learners.map((learner) => {
                const calc = calculateLearnerGrade(
                  learner.id,
                  termAssessments,
                  state.scores,
                  activeAsgn.weights,
                  state.gradingMode
                );
                return (
                  <tr
                    key={learner.id}
                    onClick={() => setActiveRowId(learner.id)}
                    className={activeRowId === learner.id ? 'gp-cr-row-active' : 'hover:bg-[#f7faff]'}
                  >
                    <td className="gp-cr-sticky sticky left-0 z-10 border-r border-[#cfd8e6] bg-white px-4 py-2.5">
                      <div className="font-bold text-[#0f2748]">{formatLearnerFullName(learner)}</div>
                      <div className="font-mono text-[10.5px] text-[#5a6a86]">{learner.portalUsername}</div>
                    </td>
                    {termAssessments.map((asmt) => {
                      const val = scoreLookup.get(`${asmt.id}::${learner.id}`);
                      return (
                        <td key={asmt.id} className="border-r border-[#e1e7f0] px-2 py-2 text-center">
                          <input
                            type="number"
                            min={0}
                            max={asmt.maxScore}
                            disabled={locked}
                            value={val !== undefined ? val : ''}
                            placeholder="—"
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              if (raw === '') setScore(asmt.id, learner.id, null);
                              else {
                                const num = Number(raw);
                                if (!Number.isNaN(num) && num >= 0 && num <= asmt.maxScore) {
                                  setScore(asmt.id, learner.id, num);
                                }
                              }
                            }}
                            className="w-16 rounded-lg border border-[#cdd7e6] bg-white px-2 py-1 text-center font-mono text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#e8b93a]"
                          />
                        </td>
                      );
                    })}
                    <td className="border-r border-[#e1e7f0] bg-[#fff8e6] px-3 py-2.5 text-right font-mono text-xs font-bold text-[#7a4a05] tabular-nums">
                      {calc.initialGrade !== null ? calc.initialGrade.toFixed(2) : '—'}
                    </td>
                    <td className="bg-[#eaf8ee] px-3 py-2.5 text-right font-mono text-[15px] font-extrabold text-[#14532d] tabular-nums">
                      {calc.finalGrade ?? '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={showAdd} title="Add Assessment Item" onClose={() => setShowAdd(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const res = addAssessment({
              assignmentId: activeAsgn.id,
              termId: activeTerm,
              category: asmtCat,
              title: asmtTitle,
              maxScore: Number(asmtMax),
              date: asmtDate,
            });
            if (res.ok) setShowAdd(false);
            else notify(res.error ?? 'Error adding item.', 'warning');
          }}
          className="space-y-3.5"
        >
          <select
            value={asmtCat}
            onChange={(e) => setAsmtCat(e.target.value as ComponentCategory)}
            className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
          >
            {(['WW', 'PT', 'QA'] as ComponentCategory[]).map((c) => (
              <option key={c} value={c}>
                {COMPONENT_LABELS[c]} ({activeAsgn.weights[c]}%)
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Assignment title"
            value={asmtTitle}
            onChange={(e) => setAsmtTitle(e.target.value)}
            className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              min={1}
              max={500}
              value={asmtMax}
              onChange={(e) => setAsmtMax(e.target.value)}
              className="rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm"
            />
            <input
              type="date"
              value={asmtDate}
              onChange={(e) => setAsmtDate(e.target.value)}
              className="rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">
              Cancel
            </button>
            <button type="submit" className="gp-btn-navy rounded-full px-5 py-2 text-xs font-bold">
              Add Item
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={showWeights} title="Update Component Weights" onClose={() => setShowWeights(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const res = updateAssignmentWeights(activeAsgn.id, { WW: wWW, PT: wPT, QA: wQA });
            if (res.ok) setShowWeights(false);
            else notify(res.error ?? 'Weights must equal 100%', 'warning');
          }}
          className="space-y-3.5"
        >
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1d4f91]">WW %</label>
              <input type="number" value={wWW} onChange={(e) => setWWW(Number(e.target.value))} className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1b6b3a]">PT %</label>
              <input type="number" value={wPT} onChange={(e) => setWPT(Number(e.target.value))} className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#5b3a9a]">QA %</label>
              <input type="number" value={wQA} onChange={(e) => setWQA(Number(e.target.value))} className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 font-mono text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowWeights(false)} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">
              Cancel
            </button>
            <button type="submit" className="gp-btn-navy rounded-full px-5 py-2 text-xs font-bold">
              Save
            </button>
          </div>
        </form>
      </Modal>

      <ClassRecordExcelModal
        open={showExcelModal}
        onClose={() => setShowExcelModal(false)}
        assignmentId={activeAsgn.id}
        sectionId={activeAsgn.sectionId}
        sectionName={getSectionName(activeAsgn.sectionId)}
        subjectCode={sub?.code ?? 'SUBJ'}
        subjectTitle={sub?.title ?? ''}
        termId={activeTerm}
        learners={learners}
        assessments={termAssessments}
        weights={activeAsgn.weights}
      />
    </div>
  );
};

/* ============================================================
   4. ASSESSMENT RECORD OVERVIEW
   ============================================================ */
export const AssessmentRecordModule: React.FC = () => {
  const { state, activeTerm, getSectionName, getSubjectById, getTeacherName, notify } =
    useSchool();
  const [catFilter, setCatFilter] = useState<'all' | ComponentCategory>('all');
  const [sectionFilter, setSectionFilter] = useState('all');

  const items = useMemo(() => {
    return state.assessments
      .filter((a) => {
        if (a.termId !== activeTerm) return false;
        if (catFilter !== 'all' && a.category !== catFilter) return false;
        const asgn = state.assignments.find((x) => x.id === a.assignmentId);
        if (sectionFilter !== 'all' && asgn?.sectionId !== sectionFilter) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.assessments, state.assignments, activeTerm, catFilter, sectionFilter]);

  const exportCsv = () => {
    downloadCsv(
      `Assessment_Record_${activeTerm}.csv`,
      ['Date', 'Term', 'Category', 'Title', 'Section', 'Subject', 'Teacher', 'Max Score'],
      items.map((a) => {
        const asgn = state.assignments.find((x) => x.id === a.assignmentId);
        return [
          a.date,
          a.termId,
          a.category,
          a.title,
          asgn ? getSectionName(asgn.sectionId) : '',
          asgn ? getSubjectById(asgn.subjectId)?.code ?? '' : '',
          asgn ? getTeacherName(asgn.teacherId) : '',
          a.maxScore,
        ];
      })
    );
    notify('Assessment record CSV exported.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Assessment Record ({activeTerm})
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Consolidated tracker of Written Works, Performance Tasks, and Term Assessments across all classes.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'WW', 'PT', 'QA'] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCatFilter(c)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
              catFilter === c
                ? 'bg-[#0f2748] text-white'
                : 'border border-[#d5deee] bg-white text-[#5a6a86]'
            }`}
          >
            {c === 'all' ? 'All Components' : COMPONENT_LABELS[c]}
          </button>
        ))}
        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="ml-auto rounded-full border border-[#cfdceb] bg-white px-4 py-1.5 text-xs font-bold text-[#0f2748]"
        >
          <option value="all">All Sections</option>
          {state.sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <section className="gp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-xs font-extrabold text-[#1b2f52]">
                <th className="px-5 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Assessment Title</th>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3 text-right">HPS</th>
                <th className="px-5 py-3 text-right">Encoded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f8]">
              {items.map((a) => {
                const asgn = state.assignments.find((x) => x.id === a.assignmentId);
                const totalLearners = asgn
                  ? state.learners.filter((l) => l.sectionId === asgn.sectionId).length
                  : 0;
                const scored = state.scores.filter(
                  (s) => s.assessmentId === a.id && s.score !== null
                ).length;
                const cls =
                  a.category === 'WW'
                    ? 'gp-cr-ww'
                    : a.category === 'PT'
                    ? 'gp-cr-pt'
                    : 'gp-cr-qa';
                return (
                  <tr key={a.id} className="hover:bg-[#f7faff]">
                    <td className="px-5 py-3 font-mono text-xs text-[#5a6a86] whitespace-nowrap">
                      {a.date}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-extrabold ${cls}`}>
                        {a.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-[#0f2748]">{a.title}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#334b6b]">
                      {asgn
                        ? `${getSectionName(asgn.sectionId)} · ${getSubjectById(asgn.subjectId)?.code}`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5a6a86]">
                      {asgn ? getTeacherName(asgn.teacherId) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                      {a.maxScore}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs font-bold text-[#14308f] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        {scored === totalLearners && totalLearners > 0 ? (
                          <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <ClipboardCheck className="h-3.5 w-3.5 text-amber-600" />
                        )}
                        {scored}/{totalLearners}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {items.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-[#5a6a86]">
                    No assessments recorded for {activeTerm}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
