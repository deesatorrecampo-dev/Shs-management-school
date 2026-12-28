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
// Upper bounds from the official DepEd ECR (HELPER!C7:D47, DO 15 s. 2026): grades 60..100.
const ECR_BOUNDS = [4.67, 9.34, 14, 18.67, 23.34, 28, 32.67, 37.33, 42, 46.66, 51.33, 56, 60.66, 65.33, 69.99,
  71.17, 72.35, 73.53, 74.71, 75.89, 77.07, 78.25, 79.43, 80.61, 81.79, 82.97, 84.15, 85.33, 86.51, 87.69,
  88.87, 90.05, 91.23, 92.41, 93.59, 94.77, 95.95, 97.13, 98.31, 99.49, 100];

// Same as XLOOKUP(initial, bounds, grades, , 1): exact match or next larger.
export function transmuteDepEdGrade(initial: number): number {
  const i = ECR_BOUNDS.findIndex((bound) => bound >= initial - 1e-9);
  return i < 0 ? 100 : 60 + i;
}

// Official exam split: ST1 30, ST2 30, TE 40. Returns null for other column names.
function examPercentage(items: Assessment[], scoreMap: Map<string, number>): number | null {
  const part = (title: string) => (/^(SA|ST) ?1\b/i.test(title) ? 30 : /^(SA|ST) ?2\b/i.test(title) ? 30 : /^TE\b/i.test(title) ? 40 : 0);
  if (!items.length || items.some((a) => !part(a.title) || a.maxScore <= 0)) return null;
  let points = 0;
  let total = 0;
  for (const a of items) {
    total += part(a.title);
    if (scoreMap.has(a.id)) points += round2((Math.min(a.maxScore, Math.max(0, scoreMap.get(a.id)!)) / a.maxScore) * part(a.title));
  }
  return (points / total) * 100;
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
    const official = mode === 'deped_transmuted';
    const exam = official && cat === 'QA' ? examPercentage(catItems, scoreMap) : null;
    let percentageScore = exam ?? (possible > 0 ? (earned / possible) * 100 : 0);
    if (official) percentageScore = round2(percentageScore);
    const weight = weights[cat] ?? 0;
    let weightedScore = possible > 0 ? (percentageScore * weight) / 100 : 0;
    if (official) weightedScore = round2(weightedScore);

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

  // Official ECR: no grade until every weighted component has a score.
  const ready = mode !== 'deped_transmuted' ||
    categories.every((c) => !(weights[c] > 0) || components[c].scoredCount > 0);

  if (ready && hasAnyScore && activeWeightSum > 0) {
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

// ASRS rule: with plus points the highest grade is 99; a 100 earned without them stays 100.
export function addPlusPoints(base: number, points: number): number {
  return points > 0 && base < 100 ? Math.min(99, Math.round(base + points)) : base;
}

export function getGradeRemarks(grade: number | null): string {
  if (grade === null) return 'Pending';
  return grade >= 75 ? 'Passed' : 'For Remediation';
}

export function getGradeDescriptor(grade: number | null): string {
  if (grade === null) return 'No Grade Yet';
  if (grade >= 90) return 'Advancing';
  if (grade >= 80) return 'Benchmarking';
  if (grade >= 75) return 'Connecting';
  if (grade >= 65) return 'Developing';
  return 'Emerging';
}

export function getHonorsLabel(average: number | null): string | null {
  if (average === null) return null;
  if (average >= 98) return 'With Highest Honors';
  if (average >= 95) return 'With High Honors';
  if (average >= 90) return 'With Honors';
  return null;
}

export interface DepEdDescriptor412 {
  key: 'adv' | 'bm' | 'cn' | 'dv' | 'em';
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
    range: '65–74',
    note: 'Needs targeted teacher support and remediation activities.',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  {
    key: 'em',
    en: 'Emerging',
    fil: 'Nagsisimula',
    range: '0–64',
    note: 'Needs intensive support to build foundational skills.',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
];

export function getDepEdDescriptor412(grade: number | null): DepEdDescriptor412 | null {
  if (grade === null) return null;
  if (grade >= 90) return DEPED_DESCRIPTORS_412[0];
  if (grade >= 80) return DEPED_DESCRIPTORS_412[1];
  if (grade >= 75) return DEPED_DESCRIPTORS_412[2];
  if (grade >= 65) return DEPED_DESCRIPTORS_412[3];
  return DEPED_DESCRIPTORS_412[4];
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
