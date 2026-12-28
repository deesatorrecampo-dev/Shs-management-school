import { groupLearners } from './tracks';
import * as XLSX from 'xlsx';
import { Assessment, ComponentCategory, Learner, ScoreEntry, TermId , Section } from '../types/school';
import { formatLearnerFullName } from './grading';

export interface ParsedColumn {
  tempId: string;
  colIndex: number;
  rawHeader: string;
  category: ComponentCategory;
  title: string;
  maxScore: number;
  date: string;
  existingAssessmentId?: string;
  include: boolean;
}

export interface ParsedScoreCell {
  colTempId: string;
  learnerId: string;
  rawValue: string;
  score: number | null;
  status: 'valid' | 'out_of_range' | 'invalid' | 'blank';
  warning?: string;
}

export interface ParsedLearnerRow {
  rowNumber: number;
  rawLrn: string;
  rawName: string;
  matchedLearnerId?: string;
  matchMethod?: 'lrn' | 'name';
  cells: ParsedScoreCell[];
}

export interface ClassRecordParseResult {
  sheetName: string;
  formatDetected: 'gradepoint' | 'deped' | 'generic';
  headerRowNumber: number;
  columns: ParsedColumn[];
  rows: ParsedLearnerRow[];
  unmatchedRowCount: number;
  validScoreCount: number;
  warningCount: number;
}

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanDigits(value: unknown): string {
  return String(value ?? '').replace(/\D/g, '');
}

function inferCategory(text: string): ComponentCategory | null {
  const lower = text.toLowerCase();
  if (
    lower.startsWith('ww') ||
    lower.includes('written work') ||
    lower.includes('written') ||
    lower.includes('quiz')
  ) {
    return 'WW';
  }
  if (
    lower.startsWith('pt') ||
    lower.includes('performance task') ||
    lower.includes('performance') ||
    lower.includes('project') ||
    lower.includes('output')
  ) {
    return 'PT';
  }
  if (
    lower.startsWith('qa') ||
    lower.startsWith('ta') ||
    lower.includes('quarterly') ||
    lower.includes('term assessment') ||
    lower.includes('exam') ||
    lower.includes('periodical')
  ) {
    return 'QA';
  }
  return null;
}

function parseTitleAndMax(rawHeader: string, hpsCell: unknown): {
  category: ComponentCategory;
  title: string;
  maxScore: number;
} {
  const trimmed = rawHeader.trim();
  const cat = inferCategory(trimmed) ?? 'WW';

  // Extract (/25) or (25) or /25
  let maxFromHeader: number | null = null;
  const maxMatch = trimmed.match(/\(\s*\/?\s*(\d+(?:\.\d+)?)\s*\)/);
  if (maxMatch) {
    maxFromHeader = Number(maxMatch[1]);
  }
  const hpsNum = Number(String(hpsCell ?? '').trim());
  const maxScore =
    !Number.isNaN(hpsNum) && hpsNum > 0
      ? Math.round(hpsNum)
      : maxFromHeader && maxFromHeader > 0
      ? Math.round(maxFromHeader)
      : 20;

  let cleanTitle = trimmed
    .replace(/^(WW|PT|QA|TA)\s*[:\-]\s*/i, '')
    .replace(/\(\s*\/?\s*\d+(?:\.\d+)?\s*\)/g, '')
    .trim();

  if (!cleanTitle) {
    cleanTitle = trimmed || `${cat} Item`;
  }

  return { category: cat, title: cleanTitle, maxScore };
}

export function downloadClassRecordTemplate(params: {
  schoolName: string;
  schoolYear: string;
  sectionName: string;
  subjectCode: string;
  subjectTitle: string;
  termId: TermId;
  learners: Learner[];
  sections?: Section[];
  assessments: Assessment[];
  scores: ScoreEntry[];
  weights: { WW: number; PT: number; QA: number };
}): string {
  const {
    schoolName,
    schoolYear,
    sectionName,
    subjectCode,
    subjectTitle,
    termId,
    learners,
    assessments,
    scores,
    weights,
  } = params;

  const scoreLookup = new Map<string, number>();
  for (const s of scores) {
    if (s.score !== null) {
      scoreLookup.set(`${s.assessmentId}::${s.learnerId}`, s.score);
    }
  }

  // Always include existing assessments + blank starter slots when sparse
  const order: Record<ComponentCategory, number> = { WW: 1, PT: 2, QA: 3 };
  const sortedAssessments = [...assessments].sort(
    (a, b) => order[a.category] - order[b.category] || a.date.localeCompare(b.date)
  );

  const templateCols: Array<{
    header: string;
    hps: number;
    assessmentId?: string;
    category: ComponentCategory;
  }> = sortedAssessments.map((a) => ({
    header: `${a.category}: ${a.title} (/${a.maxScore})`,
    hps: a.maxScore,
    assessmentId: a.id,
    category: a.category,
  }));

  // Add convenient blank starter columns if fewer than 2 exist so teachers can fill straight in Excel
  const hasWW = templateCols.some((c) => c.category === 'WW');
  const hasPT = templateCols.some((c) => c.category === 'PT');
  const hasQA = templateCols.some((c) => c.category === 'QA');
  if (!hasWW) {
    templateCols.push({ header: 'WW: Written Work 1 (/20)', hps: 20, category: 'WW' });
    templateCols.push({ header: 'WW: Written Work 2 (/25)', hps: 25, category: 'WW' });
  }
  if (!hasPT) {
    templateCols.push({ header: 'PT: Performance Task 1 (/50)', hps: 50, category: 'PT' });
  }
  if (!hasQA) {
    templateCols.push({ header: `QA: ${termId} Exam (/50)`, hps: 50, category: 'QA' });
  }

  const sheetData: (string | number)[][] = [
    [`GRADEPOINT CLASS RECORD TEMPLATE — ${schoolName.toUpperCase()}`],
    [
      `Section: ${sectionName}`,
      `Subject: ${subjectCode} — ${subjectTitle}`,
      `Term: ${termId}`,
      `S.Y. ${schoolYear}`,
      `Weights: WW ${weights.WW}% | PT ${weights.PT}% | QA ${weights.QA}%`,
    ],
    [],
    ['LRN', 'Learner Name', 'Gender', ...templateCols.map((c) => c.header)],
    ['', 'HPS (Highest Possible Score)', '', ...templateCols.map((c) => c.hps)],
  ];

  const sortedLearners = groupLearners(learners, params.sections ?? []).flatMap((g) => g.learners);
  sortedLearners.forEach((l) => {
    sheetData.push([
      l.lrn,
      formatLearnerFullName(l),
      l.gender,
      ...templateCols.map((c) =>
        c.assessmentId ? scoreLookup.get(`${c.assessmentId}::${l.id}`) ?? '' : ''
      ),
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = [
    { wch: 16 },
    { wch: 30 },
    { wch: 9 },
    ...templateCols.map(() => ({ wch: 24 })),
  ];

  const instructionsData = [
    ['GRADEPOINT EXCEL CLASS RECORD GUIDE'],
    [],
    ['1. Keep the LRN and Learner Name columns intact so GradePoint matches each student automatically.'],
    ['2. Column header prefixes determine the grading component:'],
    ['   • WW: Title (/max)  → Written Work'],
    ['   • PT: Title (/max)  → Performance Task'],
    ['   • QA: Title (/max)  → Term / Quarterly Assessment'],
    ['3. Row 5 ("HPS") defines the Highest Possible Score for each column.'],
    ['4. Leave a cell blank if a learner has not submitted the activity yet (blank scores stay unset).'],
    ['5. You can also upload a standard DepEd E-Class Record (.xlsx) — GradePoint auto-detects its sheet and WW/PT/QA columns.'],
    ['6. Save your file as .xlsx, .xls, or .csv and upload via "Import Excel" inside the Class Record toolbar.'],
  ];
  const wsInfo = XLSX.utils.aoa_to_sheet(instructionsData);
  wsInfo['!cols'] = [{ wch: 92 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Class Record');
  XLSX.utils.book_append_sheet(wb, wsInfo, 'Instructions');

  const safeSec = sectionName.replace(/[^a-zA-Z0-9]+/g, '_');
  const filename = `ClassRecord_Template_${safeSec}_${subjectCode}_${termId}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

export async function readExcelWorkbook(file: File): Promise<{
  workbook: XLSX.WorkBook;
  sheetNames: string[];
}> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  return {
    workbook,
    sheetNames: workbook.SheetNames,
  };
}

export function parseClassRecordSheet(
  workbook: XLSX.WorkBook,
  sheetName: string,
  learners: Learner[],
  existingAssessments: Assessment[]
): ClassRecordParseResult {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    return {
      sheetName,
      formatDetected: 'generic',
      headerRowNumber: 0,
      columns: [],
      rows: [],
      unmatchedRowCount: 0,
      validScoreCount: 0,
      warningCount: 0,
    };
  }

  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (grid.length === 0) {
    return {
      sheetName,
      formatDetected: 'generic',
      headerRowNumber: 0,
      columns: [],
      rows: [],
      unmatchedRowCount: 0,
      validScoreCount: 0,
      warningCount: 0,
    };
  }

  // Detect format and header row
  let headerRowIdx = -1;
  let formatDetected: 'gradepoint' | 'deped' | 'generic' = 'generic';
  let lrnCol = -1;
  let nameCol = -1;
  let hpsRowIdx = -1;

  for (let r = 0; r < Math.min(grid.length, 25); r++) {
    const row = grid[r].map((c) => String(c ?? '').trim());
    const joined = row.join(' ').toLowerCase();

    if (joined.includes('written work') && (joined.includes('performance task') || joined.includes('quarterly'))) {
      formatDetected = 'deped';
    }
    if (joined.includes('lrn') && (joined.includes('learner name') || joined.includes('name'))) {
      headerRowIdx = r;
      lrnCol = row.findIndex((c) => c.toLowerCase().includes('lrn'));
      nameCol = row.findIndex((c) => {
        const l = c.toLowerCase();
        return l.includes('learner') || l.includes('name');
      });
      if (row.some((c) => /^(WW|PT|QA)\s*:/i.test(c))) {
        formatDetected = 'gradepoint';
      }
      break;
    }
    if (row.some((c) => normalizeText(c) === 'learners names' || normalizeText(c) === 'name')) {
      headerRowIdx = r;
      nameCol = row.findIndex((c) => normalizeText(c).includes('name'));
      lrnCol = row.findIndex((c) => normalizeText(c).includes('lrn'));
      break;
    }
  }

  if (headerRowIdx === -1) {
    // Fallback to row 0
    headerRowIdx = 0;
    const firstRow = grid[0].map((c) => String(c ?? '').trim());
    lrnCol = firstRow.findIndex((c) => c.toLowerCase().includes('lrn'));
    nameCol = firstRow.findIndex((c) => c.toLowerCase().includes('name'));
    if (nameCol === -1) nameCol = lrnCol === 0 ? 1 : 0;
  }

  // Locate HPS row (within next 3 rows after header)
  for (let r = headerRowIdx + 1; r < Math.min(grid.length, headerRowIdx + 5); r++) {
    const rowText = grid[r].map((c) => String(c ?? '').toLowerCase()).join(' ');
    if (rowText.includes('highest possible score') || rowText.includes('hps')) {
      hpsRowIdx = r;
      break;
    }
  }

  const headerRow = grid[headerRowIdx].map((c) => String(c ?? '').trim());
  const hpsRow = hpsRowIdx >= 0 ? grid[hpsRowIdx] : [];
  const parentCatRow =
    formatDetected === 'deped' && headerRowIdx > 0
      ? grid[headerRowIdx - 1].map((c) => String(c ?? '').trim())
      : [];

  // Build assessment lookup for matching existing columns
  const existingByNorm = new Map<string, Assessment>();
  for (const a of existingAssessments) {
    existingByNorm.set(`${a.category}::${normalizeText(a.title)}`, a);
  }

  const skipHeaderWords = ['lrn', 'name', 'gender', 'sex', 'total', 'ps', 'ws', 'initial', 'quarterly grade', 'final', 'remarks'];
  let activeDepEdCat: ComponentCategory = 'WW';
  const today = new Date().toISOString().slice(0, 10);
  const columns: ParsedColumn[] = [];

  for (let c = 0; c < headerRow.length; c++) {
    if (c === lrnCol || c === nameCol) continue;
    const raw = headerRow[c];
    const norm = normalizeText(raw);
    const parentCell = parentCatRow[c] ?? '';
    const parentCat = inferCategory(parentCell);
    if (parentCat) activeDepEdCat = parentCat;

    if (!raw && formatDetected !== 'deped') continue;
    if (skipHeaderWords.some((w) => norm === w || (w === 'gender' && norm.includes('gender')) || (w === 'sex' && norm === 'sex'))) {
      continue;
    }
    if (
      norm.includes('initial grade') ||
      norm.includes('final grade') ||
      norm.includes('weighted score') ||
      norm.includes('percentage score') ||
      norm === 'total' ||
      norm === 'ps' ||
      norm === 'ws' ||
      norm === 'remarks'
    ) {
      continue;
    }

    const headerForParse =
      formatDetected === 'deped' && !inferCategory(raw)
        ? `${activeDepEdCat}: ${raw || `Item ${c}`}`
        : raw;

    const { category, title, maxScore } = parseTitleAndMax(headerForParse, hpsRow[c]);

    // Check if there is at least one numeric HPS or data value below
    const hasData = grid
      .slice((hpsRowIdx >= 0 ? hpsRowIdx : headerRowIdx) + 1)
      .some((r) => String(r[c] ?? '').trim() !== '');
    if (!raw && !hasData) continue;

    const matchedAsmt = existingByNorm.get(`${category}::${normalizeText(title)}`);

    columns.push({
      tempId: `xl-col-${c}`,
      colIndex: c,
      rawHeader: raw || title,
      category,
      title,
      maxScore,
      date: matchedAsmt?.date ?? today,
      existingAssessmentId: matchedAsmt?.id,
      include: true,
    });
  }

  // Build learner lookup maps
  const byLrn = new Map<string, Learner>();
  const byName = new Map<string, Learner>();
  for (const l of learners) {
    if (l.lrn) byLrn.set(cleanDigits(l.lrn), l);
    byName.set(normalizeText(`${l.lastName} ${l.firstName}`), l);
    byName.set(normalizeText(`${l.firstName} ${l.lastName}`), l);
    byName.set(normalizeText(formatLearnerFullName(l)), l);
  }

  const dataStartIdx = (hpsRowIdx >= 0 ? hpsRowIdx : headerRowIdx) + 1;
  const rows: ParsedLearnerRow[] = [];
  let unmatchedRowCount = 0;
  let validScoreCount = 0;
  let warningCount = 0;

  for (let r = dataStartIdx; r < grid.length; r++) {
    const row = grid[r];
    const rawLrn = lrnCol >= 0 ? String(row[lrnCol] ?? '').trim() : '';
    const rawName = nameCol >= 0 ? String(row[nameCol] ?? '').trim() : '';
    const lowerName = rawName.toLowerCase();

    if (!rawLrn && !rawName) continue;
    if (
      lowerName === 'male' ||
      lowerName === 'female' ||
      lowerName.includes('highest possible') ||
      lowerName.startsWith('section:') ||
      lowerName.startsWith('total')
    ) {
      continue;
    }

    let matchedLearner: Learner | undefined;
    let matchMethod: 'lrn' | 'name' | undefined;

    const digits = cleanDigits(rawLrn);
    if (digits && byLrn.has(digits)) {
      matchedLearner = byLrn.get(digits);
      matchMethod = 'lrn';
    } else if (rawName) {
      const normName = normalizeText(rawName);
      // Try direct match first, then strip middle initial token
      matchedLearner = byName.get(normName);
      if (!matchedLearner) {
        const tokens = normName.split(' ').filter((t) => t.length > 1);
        matchedLearner = learners.find((l) => {
          const ln = normalizeText(l.lastName);
          const fn = normalizeText(l.firstName);
          return tokens.includes(ln) && tokens.includes(fn.split(' ')[0]);
        });
      }
      if (matchedLearner) matchMethod = 'name';
    }

    if (!matchedLearner) unmatchedRowCount += 1;

    const cells: ParsedScoreCell[] = columns.map((col) => {
      const rawVal = String(row[col.colIndex] ?? '').trim();
      if (rawVal === '' || rawVal === '—' || rawVal === '-') {
        return {
          colTempId: col.tempId,
          learnerId: matchedLearner?.id ?? '',
          rawValue: '',
          score: null,
          status: 'blank',
        };
      }
      const num = Number(rawVal);
      if (Number.isNaN(num)) {
        warningCount += 1;
        return {
          colTempId: col.tempId,
          learnerId: matchedLearner?.id ?? '',
          rawValue: rawVal,
          score: null,
          status: 'invalid',
          warning: 'Not a number',
        };
      }
      if (num < 0 || num > col.maxScore) {
        warningCount += 1;
        return {
          colTempId: col.tempId,
          learnerId: matchedLearner?.id ?? '',
          rawValue: rawVal,
          score: num,
          status: 'out_of_range',
          warning: `Must be 0–${col.maxScore}`,
        };
      }
      if (matchedLearner) validScoreCount += 1;
      return {
        colTempId: col.tempId,
        learnerId: matchedLearner?.id ?? '',
        rawValue: rawVal,
        score: num,
        status: 'valid',
      };
    });

    rows.push({
      rowNumber: r + 1,
      rawLrn,
      rawName,
      matchedLearnerId: matchedLearner?.id,
      matchMethod,
      cells,
    });
  }

  return {
    sheetName,
    formatDetected,
    headerRowNumber: headerRowIdx + 1,
    columns,
    rows,
    unmatchedRowCount,
    validScoreCount,
    warningCount,
  };
}
