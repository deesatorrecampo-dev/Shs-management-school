import {
  Assessment,
  ComponentCategory,
  GradeWeights,
  GradingMode,
  ScoreEntry,
} from '../types/school';

export const COMPONENT_LABELS: Record<ComponentCategory, string> = {
  WW: 'Written Works',
  PT: 'Performance Tasks',
  QA: 'Term Assessment',
};

export const COMPONENT_SHORT: Record<ComponentCategory, string> = {
  WW: 'WW',
  PT: 'PT',
  QA: 'QA',
};

/**
 * Official DepEd K–12 Transmutation Table (DO No. 8, s. 2015).
 * Converts weighted initial grade (0–100) into final report card grade (60–100).
 */
export function transmuteDepEdGrade(initial: number): number {
  const g = Math.max(0, Math.min(100, initial));
  if (g === 100) return 100;
  if (g >= 98.4) return 99;
  if (g >= 96.8) return 98;
  if (g >= 95.2) return 97;
  if (g >= 93.6) return 96;
  if (g >= 92.0) return 95;
  if (g >= 90.4) return 94;
  if (g >= 88.8) return 93;
  if (g >= 87.2) return 92;
  if (g >= 85.6) return 91;
  if (g >= 84.0) return 90;
  if (g >= 82.4) return 89;
  if (g >= 80.8) return 88;
  if (g >= 79.2) return 87;
  if (g >= 77.6) return 86;
  if (g >= 76.0) return 85;
  if (g >= 74.4) return 84;
  if (g >= 72.8) return 83;
  if (g >= 71.2) return 82;
  if (g >= 69.6) return 81;
  if (g >= 68.0) return 80;
  if (g >= 66.4) return 79;
  if (g >= 64.8) return 78;
  if (g >= 63.2) return 77;
  if (g >= 61.6) return 76;
  if (g >= 60.0) return 75;
  if (g >= 56.0) return 74;
  if (g >= 52.0) return 73;
  if (g >= 48.0) return 72;
  if (g >= 44.0) return 71;
  if (g >= 40.0) return 70;
  if (g >= 36.0) return 69;
  if (g >= 32.0) return 68;
  if (g >= 28.0) return 67;
  if (g >= 24.0) return 66;
  if (g >= 20.0) return 65;
  if (g >= 16.0) return 64;
  if (g >= 12.0) return 63;
  if (g >= 8.0) return 62;
  if (g >= 4.0) return 61;
  return 60;
}

export interface ComponentBreakdown {
  category: ComponentCategory;
  earned: number;
  possible: number;
  percentageScore: number; // PS (0-100)
  weight: number;
  weightedScore: number; // WS
  scoredCount: number;
  totalItems: number;
}

export interface LearnerGradeCalculation {
  components: Record<ComponentCategory, ComponentBreakdown>;
  initialGrade: number | null; // null if zero items scored
  finalGrade: number | null;
  hasAnyScore: boolean;
  isComplete: boolean;
  scoredAssessments: number;
  totalAssessments: number;
}

export function calculateLearnerGrade(
  learnerId: string,
  assessments: Assessment[],
  scores: ScoreEntry[],
  weights: GradeWeights,
  mode: GradingMode
): LearnerGradeCalculation {
  const scoreMap = new Map<string, number>();
  for (const s of scores) {
    if (s.learnerId === learnerId && s.score !== null && !Number.isNaN(s.score)) {
      scoreMap.set(s.assessmentId, s.score);
    }
  }

  const categories: ComponentCategory[] = ['WW', 'PT', 'QA'];
  const components = {} as Record<ComponentCategory, ComponentBreakdown>;

  let activeWeightSum = 0;
  let weightedSum = 0;
  let totalScored = 0;

  for (const cat of categories) {
    // Unused automatic columns (no score from anyone) do not count against the grade
    const catItems = assessments.filter(
      (a) =>
        a.category === cat &&
        (!/^(WW|PT) \d+$/.test(a.title) || scores.some((s) => s.assessmentId === a.id && s.score !== null))
    );
    const possible = catItems.reduce((sum, a) => sum + a.maxScore, 0);
    let earned = 0;
    let scoredCount = 0;

    for (const item of catItems) {
      if (scoreMap.has(item.id)) {
        earned += Math.max(0, Math.min(item.maxScore, scoreMap.get(item.id)!));
        scoredCount += 1;
      }
    }

    totalScored += scoredCount;
    const percentageScore = possible > 0 ? (earned / possible) * 100 : 0;
    const weight = weights[cat] ?? 0;
    const weightedScore = possible > 0 ? (percentageScore * weight) / 100 : 0;

    if (possible > 0) {
      activeWeightSum += weight;
      weightedSum += weightedScore;
    }

    components[cat] = {
      category: cat,
      earned: round2(earned),
      possible,
      percentageScore: round2(percentageScore),
      weight,
      weightedScore: round2(weightedScore),
      scoredCount,
      totalItems: catItems.length,
    };
  }

  const hasAnyScore = totalScored > 0;
  const isComplete = assessments.length > 0 && totalScored === assessments.length;

  let initialGrade: number | null = null;
  let finalGrade: number | null = null;

  if (hasAnyScore && activeWeightSum > 0) {
    // Normalize if one component has no assessments yet so live previews stay meaningful
    const normalized = activeWeightSum === 100 ? weightedSum : (weightedSum / activeWeightSum) * 100;
    initialGrade = round2(Math.max(0, Math.min(100, normalized)));
    finalGrade =
      mode === 'deped_transmuted'
        ? transmuteDepEdGrade(initialGrade)
        : Math.round(initialGrade);
  }

  return {
    components,
    initialGrade,
    finalGrade,
    hasAnyScore,
    isComplete,
    scoredAssessments: totalScored,
    totalAssessments: assessments.length,
  };
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function getGradeRemarks(grade: number | null): string {
  if (grade === null) return 'Pending';
  return grade >= 75 ? 'Passed' : 'For Remediation';
}

export function getGradeDescriptor(grade: number | null): string {
  if (grade === null) return 'No Grade Yet';
  if (grade >= 90) return 'Outstanding';
  if (grade >= 85) return 'Very Satisfactory';
  if (grade >= 80) return 'Satisfactory';
  if (grade >= 75) return 'Fairly Satisfactory';
  return 'Did Not Meet Expectations';
}

export function getHonorsLabel(average: number | null): string | null {
  if (average === null) return null;
  if (average >= 98) return 'With Highest Honors';
  if (average >= 95) return 'With High Honors';
  if (average >= 90) return 'With Honors';
  return null;
}

export interface DepEdDescriptor412 {
  key: 'adv' | 'bm' | 'cn' | 'dv';
  en: string;
  fil: string;
  range: string;
  note: string;
  badgeClass: string;
}

export const DEPED_DESCRIPTORS_412: DepEdDescriptor412[] = [
  {
    key: 'adv',
    en: 'Advancing',
    fil: 'Namumukod-tangi',
    range: '90–100',
    note: 'Exceeds grade-level mastery consistently across tasks.',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  {
    key: 'bm',
    en: 'Benchmarking',
    fil: 'Napamamalas',
    range: '80–89',
    note: 'Demonstrates solid understanding of required competencies.',
    badgeClass: 'bg-blue-50 text-[#14308f] border-blue-200',
  },
  {
    key: 'cn',
    en: 'Connecting',
    fil: 'Natutungo',
    range: '75–79',
    note: 'Meets core expectations with steady guided practice.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    key: 'dv',
    en: 'Developing',
    fil: 'Napauunlad',
    range: 'Below 75',
    note: 'Needs targeted teacher support and remediation activities.',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
];

export function getDepEdDescriptor412(grade: number | null): DepEdDescriptor412 | null {
  if (grade === null) return null;
  if (grade >= 90) return DEPED_DESCRIPTORS_412[0];
  if (grade >= 80) return DEPED_DESCRIPTORS_412[1];
  if (grade >= 75) return DEPED_DESCRIPTORS_412[2];
  return DEPED_DESCRIPTORS_412[3];
}

export function getPhilippineTimeInfo(now: Date = new Date()): {
  greeting: string;
  dateLabel: string;
  timeLabel: string;
  hour: number;
  isNight: boolean;
} {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    hour12: false,
  }).format(now);
  const hour = Number(hourStr) % 24;
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const dateLabel = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(now);
  const timeLabel = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(now);

  return {
    greeting,
    dateLabel,
    timeLabel,
    hour,
    isNight: hour >= 18 || hour < 6,
  };
}

export function generatePortalPin(): string {
  // 6-character readable password excluding ambiguous O/0/I/1
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export function generatePortalUsername(
  firstName: string,
  lastName: string,
  existingUsernames: string[] = []
): string {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const f = clean(firstName).slice(0, 6) || 'user';
  const l = clean(lastName).slice(0, 3) || 'gp';
  const existing = new Set(existingUsernames.map((u) => u.toLowerCase()));

  for (let attempt = 0; attempt < 25; attempt++) {
    const num = Math.floor(10 + Math.random() * 89);
    const candidate = `${f}.${l}${num}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `${f}.${l}${Math.floor(1000 + Math.random() * 8999)}`;
}

export function formatLearnerFullName(learner: {
  lastName: string;
  firstName: string;
  middleInitial?: string;
}): string {
  const mi = learner.middleInitial ? ` ${learner.middleInitial}.` : '';
  return `${learner.lastName}, ${learner.firstName}${mi}`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | null)[][]): void {
  const escape = (val: string | number | null) => {
    const s = val === null || val === undefined ? '' : String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
