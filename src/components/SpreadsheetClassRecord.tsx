import { useSchool } from '../context/SchoolContext';
import { groupLearners } from '../utils/tracks';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ClipboardPaste,
  Copy,
  FileSpreadsheet,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  Assessment,
  ComponentCategory,
  GradeWeights,
  GradingMode,
  Learner,
  ScoreEntry,
  TermId,
} from '../types/school';
import { Modal } from './Modal';
import {
  addPlusPoints, calculateLearnerGrade,
  formatLearnerFullName,
  round2,
} from '../utils/grading';

interface SpreadsheetClassRecordProps {
  assignmentId: string;
  termId: TermId;
  subjectTitle: string;
  sectionName: string;
  weights: GradeWeights;
  gradingMode: GradingMode;
  locked: boolean;
  openIds?: Set<string>;
  learners: Learner[];
  assessments: Assessment[];
  scores: ScoreEntry[];
  plusPointsMap: Record<string, number>;
  plusReasonsMap: Record<string, string>;
  onSetPlusReason: (learnerId: string, reason: string) => void;
  canImportExcel: boolean;
  fullscreen: boolean;
  onToggleFullscreen?: () => void;
  topBar?: React.ReactNode; // shown only in fullscreen
  onAddAssessment: (category: ComponentCategory, title: string, maxScore: number) => void;
  onUpdateAssessment: (
    assessmentId: string,
    patch: Partial<Pick<Assessment, 'title' | 'maxScore' | 'date'>>
  ) => void;
  onDeleteAssessmentsBulk: (assessmentIds: string[]) => void;
  onSetScore: (assessmentId: string, learnerId: string, score: number | null) => void;
  onSetScoreBatch: (
    updates: Array<{ assessmentId: string; learnerId: string; score: number | null }>
  ) => void;
  onSetPlusPoints: (learnerId: string, points: number) => void;
  onOpenWeights?: () => void; // admin only: weights are locked for teachers
  onOpenExcel: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warning') => void;
}

function getLetterGrade(grade: number | null): string {
  if (grade === null) return '';
  if (grade >= 90) return 'A';
  if (grade >= 80) return 'B';
  if (grade >= 75) return 'C';
  return 'D';
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getInitial(learner: Learner): string {
  return (learner.lastName?.[0] || learner.firstName?.[0] || '?').toUpperCase();
}

export const SpreadsheetClassRecord: React.FC<SpreadsheetClassRecordProps> = ({
  assignmentId,
  termId,
  subjectTitle,
  sectionName,
  weights,
  gradingMode,
  locked,
  openIds,
  learners,
  assessments,
  scores,
  plusPointsMap,
  plusReasonsMap,
  onSetPlusReason,
  canImportExcel,
  fullscreen,
  onToggleFullscreen,
  topBar,
  onAddAssessment,
  onUpdateAssessment,
  onDeleteAssessmentsBulk,
  onSetScore,
  onSetScoreBatch,
  onSetPlusPoints,
  onOpenWeights,
  onOpenExcel,
  onNotify,
}) => {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState(false);
  const [selectedColIds, setSelectedColIds] = useState<string[]>([]);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteDirection, setPasteDirection] = useState<'auto' | 'vertical' | 'horizontal'>('auto');

  const toolsRef = useRef<HTMLDivElement | null>(null);

  // Split assessments by category in consistent order
  const wwItems = useMemo(
    () => assessments.filter((a) => a.category === 'WW'),
    [assessments]
  );
  const ptItems = useMemo(
    () => assessments.filter((a) => a.category === 'PT'),
    [assessments]
  );
  const qaItems = useMemo(
    () => assessments.filter((a) => a.category === 'QA'),
    [assessments]
  );
  const orderedColumns = useMemo(
    () => [...wwItems, ...ptItems, ...qaItems],
    [wwItems, ptItems, qaItems]
  );

  // Specialization A–Z, then Male / Female, each alphabetical
  const { state } = useSchool();
  const groups = useMemo(() => groupLearners(learners, state.sections), [learners, state.sections]);
  const orderedLearners = useMemo(() => groups.flatMap((g) => g.learners), [groups]);

  const scoreLookup = useMemo(() => {
    const map = new Map<string, number>();
    scores.forEach((s) => {
      if (s.score !== null && !Number.isNaN(s.score)) {
        map.set(`${s.assessmentId}::${s.learnerId}`, s.score);
      }
    });
    return map;
  }, [scores]);

  // Selection range (by rowIdx in orderedLearners & colIdx in orderedColumns)
  const [selStart, setSelStart] = useState<{ r: number; c: number } | null>(null);
  const [selEnd, setSelEnd] = useState<{ r: number; c: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const normalizedRange = useMemo(() => {
    if (!selStart || !selEnd) return null;
    return {
      rMin: Math.min(selStart.r, selEnd.r),
      rMax: Math.max(selStart.r, selEnd.r),
      cMin: Math.min(selStart.c, selEnd.c),
      cMax: Math.max(selStart.c, selEnd.c),
    };
  }, [selStart, selEnd]);

  const isCellSelected = useCallback(
    (r: number, c: number) => {
      if (!normalizedRange) return false;
      return (
        r >= normalizedRange.rMin &&
        r <= normalizedRange.rMax &&
        c >= normalizedRange.cMin &&
        c <= normalizedRange.cMax
      );
    },
    [normalizedRange]
  );

  const selectedCellCount = normalizedRange
    ? (normalizedRange.rMax - normalizedRange.rMin + 1) *
      (normalizedRange.cMax - normalizedRange.cMin + 1)
    : 0;

  // Stop mouse dragging on global mouseup
  useEffect(() => {
    const handleUp = () => setIsDragging(false);
    window.addEventListener('mouseup', handleUp);
    return () => window.removeEventListener('mouseup', handleUp);
  }, []);

  // Close tools menu on outside click
  useEffect(() => {
    if (!toolsOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [toolsOpen]);

  // Allow Escape key to exit fullscreen focus mode
  useEffect(() => {
    if (!fullscreen || !onToggleFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onToggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen, onToggleFullscreen]);

  const handleCopySelection = useCallback(async () => {
    if (!normalizedRange) {
      onNotify('Drag or click to select cells first.', 'warning');
      return;
    }
    const lines: string[] = [];
    for (let r = normalizedRange.rMin; r <= normalizedRange.rMax; r++) {
      const learner = orderedLearners[r];
      if (!learner) continue;
      const vals: string[] = [];
      for (let c = normalizedRange.cMin; c <= normalizedRange.cMax; c++) {
        const col = orderedColumns[c];
        if (!col) continue;
        const v = scoreLookup.get(`${col.id}::${learner.id}`);
        vals.push(v !== undefined ? String(v) : '');
      }
      lines.push(vals.join('\t'));
    }
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Copied ${selectedCellCount} cell(s) to clipboard.`);
    } catch {
      onNotify('Copy ready — press Ctrl+C again if clipboard was blocked.', 'info');
    }
  }, [normalizedRange, orderedLearners, orderedColumns, scoreLookup, selectedCellCount, onNotify]);

  const applyPastedMatrix = useCallback(
    (rawText: string, anchor: { r: number; c: number }, dir: 'auto' | 'vertical' | 'horizontal') => {
      if (locked && !openIds?.size) {
        onNotify(`${termId} is closed by Admin.`, 'warning');
        return;
      }
      const clean = rawText.replace(/\r/g, '').replace(/\n+$/, '');
      if (!clean.trim()) {
        onNotify('Clipboard is empty.', 'warning');
        return;
      }
      let rowsMatrix = clean.split('\n').map((line) => line.split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)/));
      // If single row of space/tab values or user forced direction on a 1D list
      if (dir === 'vertical' && rowsMatrix.length === 1 && rowsMatrix[0].length > 1) {
        rowsMatrix = rowsMatrix[0].map((cell) => [cell]);
      } else if (dir === 'horizontal' && rowsMatrix.every((r) => r.length === 1) && rowsMatrix.length > 1) {
        rowsMatrix = [rowsMatrix.map((r) => r[0])];
      }

      const updates: Array<{ assessmentId: string; learnerId: string; score: number | null }> = [];
      for (let ri = 0; ri < rowsMatrix.length; ri++) {
        const learner = orderedLearners[anchor.r + ri];
        if (!learner) continue;
        for (let ci = 0; ci < rowsMatrix[ri].length; ci++) {
          const col = orderedColumns[anchor.c + ci];
          if (!col) continue;
          const rawVal = rowsMatrix[ri][ci].trim();
          if (rawVal === '' || rawVal === '-' || rawVal === '—') {
            updates.push({ assessmentId: col.id, learnerId: learner.id, score: null });
          } else {
            const num = Number(rawVal);
            if (!Number.isNaN(num)) {
              updates.push({
                assessmentId: col.id,
                learnerId: learner.id,
                score: Math.max(0, Math.min(col.maxScore, num)),
              });
            }
          }
        }
      }
      if (updates.length === 0) {
        onNotify('No valid numeric scores found to paste.', 'warning');
        return;
      }
      onSetScoreBatch(locked ? updates.filter((u) => openIds?.has(u.learnerId)) : updates);
      setSelStart(anchor);
      setSelEnd({
        r: Math.min(orderedLearners.length - 1, anchor.r + rowsMatrix.length - 1),
        c: Math.min(orderedColumns.length - 1, anchor.c + (rowsMatrix[0]?.length ?? 1) - 1),
      });
      onNotify(`Pasted ${updates.length} score(s) into the grid.`);
    },
    [locked, openIds, termId, orderedLearners, orderedColumns, onSetScoreBatch, onNotify]
  );

  // Tap a header for one column; drag across headers or Shift+click for several.
  const startColumns = (c: number, extend: boolean) => {
    if (orderedLearners.length === 0) return;
    setSelStart((prev) => ({ r: 0, c: extend && prev ? prev.c : c }));
    setSelEnd({ r: orderedLearners.length - 1, c });
    setIsDragging(true);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const dragColumns = (c: number) => {
    if (isDragging) setSelEnd({ r: orderedLearners.length - 1, c });
  };

  const selectColumn = (c: number) => {
    if (orderedLearners.length === 0) return;
    setSelStart({ r: 0, c });
    setSelEnd({ r: orderedLearners.length - 1, c });
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const selectAll = () => {
    if (orderedLearners.length === 0 || orderedColumns.length === 0) return;
    setSelStart({ r: 0, c: 0 });
    setSelEnd({ r: orderedLearners.length - 1, c: orderedColumns.length - 1 });
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const selectRow = (r: number) => {
    if (orderedColumns.length === 0) return;
    setSelStart({ r, c: 0 });
    setSelEnd({ r, c: orderedColumns.length - 1 });
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const clearSelection = () => {
    setSelStart(null);
    setSelEnd(null);
  };

  const pasteAnchor = normalizedRange
    ? { r: normalizedRange.rMin, c: normalizedRange.cMin }
    : { r: 0, c: 0 };

  // What is copied repeats to fill the whole selection, like Excel.
  const pasteIntoSelection = (text: string) => {
    const clip = text.replace(/\r/g, '').replace(/\n+$/, '');
    if (normalizedRange && selectedCellCount > 1 && clip.trim()) {
      const src = clip.split('\n').map((line) => line.split('\t'));
      const width = Math.max(...src.map((row) => row.length));
      const rows = normalizedRange.rMax - normalizedRange.rMin + 1;
      const cols = normalizedRange.cMax - normalizedRange.cMin + 1;
      if (rows % src.length === 0 && cols % width === 0) {
        const block = Array.from({ length: rows }, (_, r) =>
          Array.from({ length: cols }, (_, c) => src[r % src.length][c % width] ?? '').join('\t')
        );
        // A trailing blank row must survive the trim in applyPastedMatrix.
        applyPastedMatrix(block.join('\n'), pasteAnchor, 'auto');
        return;
      }
    }
    applyPastedMatrix(text, pasteAnchor, 'auto');
  };

  const handlePasteButton = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) return pasteIntoSelection(text);
    } catch {
      // Browser blocked clipboard reading: use the paste box instead.
    }
    setShowPasteModal(true);
  };

  // Ctrl+C / Ctrl+V also work after selecting a whole row or column.
  useEffect(() => {
    if (!normalizedRange || showPasteModal) return;
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;
    const onCopy = (e: ClipboardEvent) => {
      if (typing(e.target)) return;
      e.preventDefault();
      void handleCopySelection();
    };
    const onPaste = (e: ClipboardEvent) => {
      if (typing(e.target)) return;
      e.preventDefault();
      pasteIntoSelection(e.clipboardData?.getData('text/plain') ?? '');
    };
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'a') return;
      e.preventDefault();
      selectAll();
    };
    document.addEventListener('copy', onCopy);
    document.addEventListener('paste', onPaste);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('paste', onPaste);
    };
  });

  const handleGridPaste = (e: React.ClipboardEvent, r: number, c: number) => {
    const text = e.clipboardData.getData('text/plain');
    if (selectedCellCount > 1 && isCellSelected(r, c)) {
      e.preventDefault();
      pasteIntoSelection(text);
      return;
    }
    // Only intercept multi-cell pastes (tab, newline, or comma)
    if (text && (text.includes('\t') || text.includes('\n') || text.includes(','))) {
      e.preventDefault();
      applyPastedMatrix(text, { r, c }, 'auto');
    }
  };

  const handleGridKeyDown = (e: React.KeyboardEvent, r: number, c: number) => {
    // Arrow keys move between score cells, skipping locked ones.
    const step = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, number[]>)[e.key];
    if (step && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const table = e.currentTarget.closest('table');
      for (let nr = r + step[0], nc = c + step[1]; ; nr += step[0], nc += step[1]) {
        const cell = table?.querySelector<HTMLInputElement>(`input[data-cell="${nr}-${nc}"]`);
        if (!cell) return;
        if (cell.disabled) continue;
        setSelStart({ r: nr, c: nc });
        setSelEnd({ r: nr, c: nc });
        cell.focus();
        cell.select();
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && selectedCellCount > 1) {
      e.preventDefault();
      handleCopySelection();
    }
  };

  // At least 5 WW and 5 PT columns, filled in once per class and term
  const seeded = useRef(new Set<string>());
  useEffect(() => {
    const key = `${assignmentId}::${termId}`;
    if (locked || seeded.current.has(key)) return;
    seeded.current.add(key);
    for (let n = wwItems.length + 1; n <= 5; n++) onAddAssessment('WW', `WW ${n}`, 20);
    for (let n = ptItems.length + 1; n <= 5; n++) onAddAssessment('PT', `PT ${n}`, 50);
    if (qaItems.length === 0) {
      onAddAssessment('QA', 'SA1', 40);
      onAddAssessment('QA', 'SA2', 40);
      onAddAssessment('QA', 'TE', 60);
    }
  }, [assignmentId, termId, locked, wwItems.length, ptItems.length, qaItems.length]);

  const handleAddColumn = (category: ComponentCategory) => {
    const nextNum =
      category === 'WW'
        ? wwItems.length + 1
        : category === 'PT'
        ? ptItems.length + 1
        : qaItems.length + 1;
    const today = new Date().toISOString().slice(0, 10);
    const defaultTitle =
      category === 'WW'
        ? `Quiz ${nextNum}`
        : category === 'PT'
        ? `Task ${nextNum}`
        : nextNum === 1
        ? 'SA1'
        : nextNum === 2
        ? 'SA2'
        : nextNum === 3
        ? 'TE'
        : `SA ${nextNum}`;
    const defaultMax = category === 'WW' ? 20 : category === 'PT' ? 50 : nextNum === 3 ? 60 : 40;
    onAddAssessment(category, defaultTitle, defaultMax);
    setToolsOpen(false);
    void today;
  };

  const handleEnsureSa1Sa2Te = () => {
    if (locked) return;
    const existingUpper = qaItems.map((q) => q.title.trim().toUpperCase());
    const needed: Array<{ title: string; max: number }> = [
      { title: 'SA1', max: 40 },
      { title: 'SA2', max: 40 },
      { title: 'TE', max: 60 },
    ];
    let added = 0;
    if (qaItems.length < 3) {
      needed.forEach((n, idx) => {
        const hasLabel =
          existingUpper.some((t) => t === n.title || t.startsWith(`${n.title} `)) ||
          qaItems.length > idx;
        if (!hasLabel) {
          onAddAssessment('QA', n.title, n.max);
          added += 1;
        }
      });
    }
    setToolsOpen(false);
    if (added > 0) {
      onNotify(`Added ${added} examination column(s) for SA1, SA2, and TE.`);
    } else {
      onNotify('SA1, SA2, and TE columns are already present.', 'info');
    }
  };

  const handleRemoveLast = (category: ComponentCategory) => {
    const list = category === 'WW' ? wwItems : category === 'PT' ? ptItems : qaItems;
    const last = list[list.length - 1];
    if (!last) {
      onNotify(`No ${category} column to remove.`, 'warning');
      return;
    }
    onDeleteAssessmentsBulk([last.id]);
    setToolsOpen(false);
  };

  const calcByLearner = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof calculateLearnerGrade> & {
        plusPts: number;
        finalWithPlus: number | null;
        partial: boolean;
        letter: string;
      }
    >();
    orderedLearners.forEach((l) => {
      const calc = calculateLearnerGrade(l.id, assessments, scores, weights, gradingMode);
      const plusKey = `${assignmentId}::${termId}::${l.id}`;
      const plusPts = plusPointsMap[plusKey] ?? 0;
      const finalWithPlus =
        calc.finalGrade !== null ? addPlusPoints(calc.finalGrade, plusPts) : null;
      map.set(l.id, {
        ...calc,
        plusPts,
        finalWithPlus,
        partial:
          calc.finalGrade !== null &&
          Object.values(calc.components).some((c) => c.scoredCount < c.totalItems),
        letter: getLetterGrade(finalWithPlus),
      });
    });
    return map;
  }, [orderedLearners, assessments, scores, weights, gradingMode, assignmentId, termId, plusPointsMap]);

  const summaryStats = useMemo(() => {
    const vals = orderedLearners
      .map((l) => calcByLearner.get(l.id)?.finalWithPlus ?? null)
      .filter((v): v is number => v !== null);
    const complete = orderedLearners.filter((l) => calcByLearner.get(l.id)?.isComplete).length;
    const avg = vals.length > 0 ? round2(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
    return { total: orderedLearners.length, complete, avg };
  }, [orderedLearners, calcByLearner]);

  const wwTotalHps = wwItems.reduce((s, a) => s + a.maxScore, 0);
  const ptTotalHps = ptItems.reduce((s, a) => s + a.maxScore, 0);
  const qaTotalHps = qaItems.reduce((s, a) => s + a.maxScore, 0);

  const toggleColCheck = (id: string) => {
    setSelectedColIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const renderGroupSection = (label: string, groupLearners: Learner[], startRowOffset: number) => {
    if (groupLearners.length === 0) return null;
    const totalColSpan =
      2 +
      wwItems.length +
      3 +
      ptItems.length +
      3 +
      qaItems.length +
      3 +
      6;
    return (
      <React.Fragment>
        <tr>
          <td
            colSpan={totalColSpan}
            className="border-y border-[#c7d4e6] bg-[#e9f0fa] px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#14308f]"
          >
            <span className="sticky left-4 inline-block">{label} ({groupLearners.length})</span>
          </td>
        </tr>
        {groupLearners.map((learner, localIdx) => {
          const rIdx = startRowOffset + localIdx;
          const info = calcByLearner.get(learner.id)!;
          return (
            <tr key={learner.id} className="group transition-colors hover:bg-[#f6faff]">
              {/* # Index */}
              <td className="sticky left-0 z-10 w-10 min-w-10 max-w-10 border-b border-r border-[#dce4f0] bg-white p-0 text-center font-mono text-[11px] font-bold text-[#5a6a86] group-hover:bg-[#f6faff]">
                <button
                  type="button"
                  onClick={() => selectRow(rIdx)}
                  aria-label={`Select all scores of ${learner.lastName}`}
                  title="Select whole row"
                  className="h-11 w-full hover:bg-[#dbeafe]"
                >
                  {localIdx + 1}
                </button>
              </td>
              {/* Learner Avatar + Name */}
              <td className="sticky left-10 z-10 min-w-[210px] border-b border-r-2 border-[#cbd6e7] bg-white px-3 py-1.5 group-hover:bg-[#f6faff]">
                <div className="flex items-center gap-2.5">
                  {learner.avatarDataUrl ? (
                    <img
                      src={learner.avatarDataUrl}
                      alt={formatLearnerFullName(learner)}
                      className="h-8 w-8 shrink-0 rounded-full border border-[#d0dcef] object-cover shadow-sm"
                    />
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#133262] text-xs font-extrabold text-white shadow-sm">
                      {getInitial(learner)}
                    </div>
                  )}
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-xs font-extrabold uppercase tracking-wide text-[#0f2748]">
                      {learner.lastName}
                    </div>
                    <div className="truncate text-[10.5px] font-medium text-[#5a6a86]">
                      {learner.firstName} {learner.middleInitial ? `${learner.middleInitial}.` : ''} ·{' '}
                      <span className="font-mono">{learner.lrn.slice(-4)}</span>
                    </div>
                  </div>
                </div>
              </td>

              {/* WW Scores + Summary */}
              {wwItems.map((col, i) => {
                const cIdx = i;
                const val = scoreLookup.get(`${col.id}::${learner.id}`);
                const selected = isCellSelected(rIdx, cIdx);
                const blank = val === undefined;
                return (
                  <td
                    key={col.id}
                    onMouseDown={(e) => {
                      if (e.shiftKey && selStart) {
                        e.preventDefault();
                        (document.activeElement as HTMLElement | null)?.blur();
                      } else {
                        setSelStart({ r: rIdx, c: cIdx });
                      }
                      setSelEnd({ r: rIdx, c: cIdx });
                      setIsDragging(true);
                    }}
                    onMouseEnter={() => {
                      if (!isDragging) return;
                      if (selStart && (selStart.r !== rIdx || selStart.c !== cIdx)) {
                        (document.activeElement as HTMLElement | null)?.blur();
                      }
                      setSelEnd({ r: rIdx, c: cIdx });
                    }}
                    className={`border-b border-r border-[#dce4f0] p-1 text-center ${
                      selected ? 'bg-[#dbeafe]/80 ring-2 ring-inset ring-[#1d4ed8]' : ''
                    }`}
                  >
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={locked && !openIds?.has(learner.id)}
                      value={val !== undefined ? val : ''}
                      onPaste={(e) => handleGridPaste(e, rIdx, cIdx)}
                      data-cell={`${rIdx}-${cIdx}`}
                      onKeyDown={(e) => handleGridKeyDown(e, rIdx, cIdx)}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (raw === '') {
                          onSetScore(col.id, learner.id, null);
                          return;
                        }
                        if (!/^\d*\.?\d*$/.test(raw)) return;
                        const num = Number(raw);
                        if (Number.isNaN(num)) return;
                        if (num < 0 || num > col.maxScore) {
                          onNotify(`Score must be 0 to ${col.maxScore}.`, 'warning');
                          return;
                        }
                        onSetScore(col.id, learner.id, num);
                      }}
                      className={`no-spinner h-8 w-16 rounded-lg border px-1.5 text-center font-mono text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#14308f]/50 ${
                        blank
                          ? 'border-rose-300 bg-rose-100/75 text-rose-900 placeholder:text-rose-400'
                          : 'border-[#cdd7e6] bg-white text-[#0f2748]'
                      }`}
                    />
                  </td>
                );
              })}
              <td className="border-b border-r border-[#dce4f0] bg-[#fef9e7] px-2.5 py-2 text-center font-mono text-xs font-extrabold text-[#0f2748] tabular-nums">
                {info.components.WW.possible > 0 ? info.components.WW.earned : '—'}
              </td>
              <td className="border-b border-r border-[#dce4f0] bg-[#f8fbff] px-2.5 py-2 text-center font-mono text-xs font-semibold text-[#334b6b] tabular-nums">
                {info.components.WW.possible > 0 ? info.components.WW.percentageScore.toFixed(2) : '—'}
              </td>
              <td className="border-b border-r-2 border-[#c3d3ea] bg-[#eef5ff] px-2.5 py-2 text-center font-mono text-xs font-extrabold text-[#14308f] tabular-nums">
                {info.components.WW.possible > 0 ? info.components.WW.weightedScore.toFixed(2) : '—'}
              </td>

              {/* PT Scores + Summary */}
              {ptItems.map((col, i) => {
                const cIdx = wwItems.length + i;
                const val = scoreLookup.get(`${col.id}::${learner.id}`);
                const selected = isCellSelected(rIdx, cIdx);
                const blank = val === undefined;
                return (
                  <td
                    key={col.id}
                    onMouseDown={(e) => {
                      if (e.shiftKey && selStart) {
                        e.preventDefault();
                        (document.activeElement as HTMLElement | null)?.blur();
                      } else {
                        setSelStart({ r: rIdx, c: cIdx });
                      }
                      setSelEnd({ r: rIdx, c: cIdx });
                      setIsDragging(true);
                    }}
                    onMouseEnter={() => {
                      if (!isDragging) return;
                      if (selStart && (selStart.r !== rIdx || selStart.c !== cIdx)) {
                        (document.activeElement as HTMLElement | null)?.blur();
                      }
                      setSelEnd({ r: rIdx, c: cIdx });
                    }}
                    className={`border-b border-r border-[#dce4f0] p-1 text-center ${
                      selected ? 'bg-[#dcfce7]/90 ring-2 ring-inset ring-emerald-700' : ''
                    }`}
                  >
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={locked && !openIds?.has(learner.id)}
                      value={val !== undefined ? val : ''}
                      onPaste={(e) => handleGridPaste(e, rIdx, cIdx)}
                      data-cell={`${rIdx}-${cIdx}`}
                      onKeyDown={(e) => handleGridKeyDown(e, rIdx, cIdx)}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (raw === '') {
                          onSetScore(col.id, learner.id, null);
                          return;
                        }
                        if (!/^\d*\.?\d*$/.test(raw)) return;
                        const num = Number(raw);
                        if (Number.isNaN(num)) return;
                        if (num < 0 || num > col.maxScore) {
                          onNotify(`Score must be 0 to ${col.maxScore}.`, 'warning');
                          return;
                        }
                        onSetScore(col.id, learner.id, num);
                      }}
                      className={`no-spinner h-8 w-16 rounded-lg border px-1.5 text-center font-mono text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/50 ${
                        blank
                          ? 'border-rose-300 bg-rose-100/75 text-rose-900'
                          : 'border-[#cdd7e6] bg-white text-[#0f2748]'
                      }`}
                    />
                  </td>
                );
              })}
              <td className="border-b border-r border-[#dce4f0] bg-[#fef9e7] px-2.5 py-2 text-center font-mono text-xs font-extrabold text-[#0f2748] tabular-nums">
                {info.components.PT.possible > 0 ? info.components.PT.earned : '—'}
              </td>
              <td className="border-b border-r border-[#dce4f0] bg-[#f4fbf6] px-2.5 py-2 text-center font-mono text-xs font-semibold text-[#334b6b] tabular-nums">
                {info.components.PT.possible > 0 ? info.components.PT.percentageScore.toFixed(2) : '—'}
              </td>
              <td className="border-b border-r-2 border-[#b7dcc3] bg-[#eaf8ee] px-2.5 py-2 text-center font-mono text-xs font-extrabold text-emerald-800 tabular-nums">
                {info.components.PT.possible > 0 ? info.components.PT.weightedScore.toFixed(2) : '—'}
              </td>

              {/* QA Scores + Summary */}
              {qaItems.map((col, i) => {
                const cIdx = wwItems.length + ptItems.length + i;
                const val = scoreLookup.get(`${col.id}::${learner.id}`);
                const selected = isCellSelected(rIdx, cIdx);
                const blank = val === undefined;
                return (
                  <td
                    key={col.id}
                    onMouseDown={(e) => {
                      if (e.shiftKey && selStart) {
                        e.preventDefault();
                        (document.activeElement as HTMLElement | null)?.blur();
                      } else {
                        setSelStart({ r: rIdx, c: cIdx });
                      }
                      setSelEnd({ r: rIdx, c: cIdx });
                      setIsDragging(true);
                    }}
                    onMouseEnter={() => {
                      if (!isDragging) return;
                      if (selStart && (selStart.r !== rIdx || selStart.c !== cIdx)) {
                        (document.activeElement as HTMLElement | null)?.blur();
                      }
                      setSelEnd({ r: rIdx, c: cIdx });
                    }}
                    className={`border-b border-r border-[#dce4f0] p-1 text-center ${
                      selected ? 'bg-[#ede9fe]/90 ring-2 ring-inset ring-purple-700' : ''
                    }`}
                  >
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={locked && !openIds?.has(learner.id)}
                      value={val !== undefined ? val : ''}
                      onPaste={(e) => handleGridPaste(e, rIdx, cIdx)}
                      data-cell={`${rIdx}-${cIdx}`}
                      onKeyDown={(e) => handleGridKeyDown(e, rIdx, cIdx)}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (raw === '') {
                          onSetScore(col.id, learner.id, null);
                          return;
                        }
                        if (!/^\d*\.?\d*$/.test(raw)) return;
                        const num = Number(raw);
                        if (Number.isNaN(num)) return;
                        if (num < 0 || num > col.maxScore) {
                          onNotify(`Score must be 0 to ${col.maxScore}.`, 'warning');
                          return;
                        }
                        onSetScore(col.id, learner.id, num);
                      }}
                      className={`no-spinner h-8 w-16 rounded-lg border px-1.5 text-center font-mono text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-purple-600/50 ${
                        blank
                          ? 'border-rose-300 bg-rose-100/75 text-rose-900'
                          : 'border-[#cdd7e6] bg-white text-[#0f2748]'
                      }`}
                    />
                  </td>
                );
              })}
              <td className="border-b border-r border-[#dce4f0] bg-[#fef9e7] px-2.5 py-2 text-center font-mono text-xs font-extrabold text-[#0f2748] tabular-nums">
                {info.components.QA.possible > 0 ? info.components.QA.earned : '—'}
              </td>
              <td className="border-b border-r border-[#dce4f0] bg-[#faf7ff] px-2.5 py-2 text-center font-mono text-xs font-semibold text-[#334b6b] tabular-nums">
                {info.components.QA.possible > 0 ? info.components.QA.percentageScore.toFixed(2) : '—'}
              </td>
              <td className="border-b border-r-2 border-[#cfc2eb] bg-[#f2ecff] px-2.5 py-2 text-center font-mono text-xs font-extrabold text-purple-800 tabular-nums">
                {info.components.QA.possible > 0 ? info.components.QA.weightedScore.toFixed(2) : '—'}
              </td>

              {/* Initial Grade */}
              <td className="border-b border-r border-[#ead8aa] bg-[#fff5db] px-3 py-2 text-center font-mono text-xs font-extrabold text-[#7a4a05] tabular-nums">
                {info.initialGrade !== null ? info.initialGrade.toFixed(2) : ''}
              </td>
              {/* Term Grade */}
              <td className="border-b border-r border-[#c8e3d0] bg-[#eaf8ee] px-3 py-2 text-center font-mono text-sm font-extrabold text-[#14532d] tabular-nums">
                <span className={info.finalGrade !== null && info.finalGrade < 75 ? 'text-rose-700' : ''}>
                  {info.finalGrade ?? ''}
                  {info.partial && <small className="block text-[9px] font-bold uppercase text-amber-700">Partial</small>}
                </span>
              </td>
              {/* Letter */}
              <td className="border-b border-r border-[#dce4f0] bg-[#f8fafd] px-3 py-2 text-center font-display text-sm font-extrabold text-[#0f2748]">
                {info.letter}
              </td>
              {/* Plus Points */}
              <td className="border-b border-r border-[#ead8aa] bg-[#fffbeb] p-1 text-center">
                <input
                  key={info.plusPts}
                  type="text"
                  inputMode="numeric"
                  disabled={locked}
                  defaultValue={info.plusPts || ''}
                  placeholder="+pts"
                  aria-label={`Plus points of ${learner.lastName}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  onBlur={(e) => {
                    const raw = e.target.value.trim();
                    if (raw === String(info.plusPts || '')) return;
                    if (raw === '') onSetPlusPoints(learner.id, 0);
                    else if (/^\+?\d+$/.test(raw) && Number(raw) <= 20) onSetPlusPoints(learner.id, Number(raw));
                    else {
                      onNotify('Plus points must be 0 to 20.', 'warning');
                      e.target.value = String(info.plusPts || '');
                    }
                  }}
                  className="no-spinner h-8 w-16 rounded-lg border border-[#e3cd8f] bg-white px-1.5 text-center font-mono text-xs font-extrabold text-[#0f2748] tabular-nums disabled:opacity-50"
                />
              </td>
              {/* Reason (extra-curricular) */}
              <td className="border-b border-r border-[#ead8aa] bg-[#fffbeb] p-1">
                <input
                  type="text"
                  disabled={locked}
                  value={plusReasonsMap[`${assignmentId}::${termId}::${learner.id}`] ?? ''}
                  placeholder="Quiz Bee, Dance..."
                  aria-label={`Reason for plus points of ${learner.lastName}`}
                  onChange={(e) => onSetPlusReason(learner.id, e.target.value)}
                  className={`h-8 w-40 rounded-lg border bg-white px-2 text-xs font-semibold text-[#0f2748] disabled:opacity-50 ${
                    info.plusPts && !plusReasonsMap[`${assignmentId}::${termId}::${learner.id}`]?.trim()
                      ? 'border-rose-500'
                      : 'border-[#e3cd8f]'
                  }`}
                />
              </td>
              {/* Term Grade w/ Plus */}
              <td className="border-b border-[#ead8aa] bg-[#fff5db] px-3 py-2 text-center font-mono text-sm font-extrabold text-[#14532d] tabular-nums">
                {info.plusPts ? info.finalWithPlus ?? '' : ''}
              </td>
            </tr>
          );
        })}
      </React.Fragment>
    );
  };

  return (
    <section
      className={
        fullscreen
          ? 'fixed inset-0 z-50 flex flex-col overflow-auto bg-[#f4f6fa] p-3 sm:p-5'
          : 'gp-card overflow-visible'
      }
    >
      <div className={fullscreen ? 'gp-card flex flex-1 flex-col overflow-visible shadow-2xl ring-2 ring-[#0f2a52]/20' : ''}>
      {fullscreen && topBar}
      {/* Top KPI Pills + Tools Dropdown (matches screenshots) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5ecf5] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          {fullscreen && (
            <div className="mr-1 rounded-xl bg-[#0f2748] px-3 py-1.5 text-white">
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#f6dc82]">
                Focus Mode · {termId}
              </div>
              <div className="text-xs font-extrabold">{sectionName}</div>
            </div>
          )}
          <div className="rounded-xl border border-[#e0e8f4] bg-[#f8fbff] px-3.5 py-1.5">
            <div className="text-[10px] font-bold uppercase text-[#5a6a86]">Learners</div>
            <div className="font-mono text-base font-extrabold text-[#0f2748] tabular-nums">
              {summaryStats.total}
            </div>
          </div>
          <div className="rounded-xl border border-[#e0e8f4] bg-[#f8fbff] px-3.5 py-1.5">
            <div className="text-[10px] font-bold uppercase text-[#5a6a86]">Complete</div>
            <div className="font-mono text-base font-extrabold text-emerald-700 tabular-nums">
              {summaryStats.complete}
            </div>
          </div>
          <div className="rounded-xl border border-[#e0e8f4] bg-[#f8fbff] px-3.5 py-1.5">
            <div className="text-[10px] font-bold uppercase text-[#5a6a86]">Class average</div>
            <div className="font-mono text-base font-extrabold text-[#14308f] tabular-nums">
              {summaryStats.avg !== null ? summaryStats.avg.toFixed(1) : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-[#e0e8f4] bg-[#f8fbff] px-3.5 py-1.5">
            <div className="text-[10px] font-bold uppercase text-[#5a6a86]">Subject</div>
            <div className="max-w-[200px] truncate text-sm font-extrabold text-[#0f2748]">
              {subjectTitle}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                fullscreen
                  ? 'bg-[#0f2748] text-[#fae28c] hover:bg-[#1a3d73]'
                  : 'border border-[#cfdceb] bg-white text-[#0f2748] hover:bg-[#eef4ff]'
              }`}
            >
              {fullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  Exit Fullscreen
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  Fullscreen
                </>
              )}
            </button>
          )}
          {deleteMode && (
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-extrabold text-rose-800">
              <span>{selectedColIds.length} col(s)</span>
              <button
                type="button"
                disabled={selectedColIds.length === 0 || locked}
                onClick={() => {
                  onDeleteAssessmentsBulk(selectedColIds);
                  setSelectedColIds([]);
                  setDeleteMode(false);
                }}
                className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] text-white hover:bg-rose-700 disabled:opacity-40"
              >
                Delete Selected
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteMode(false);
                  setSelectedColIds([]);
                }}
                aria-label="Cancel column delete mode"
                className="rounded-full p-0.5 hover:bg-rose-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Tools Dropdown (matching screenshot #1) */}
          <div ref={toolsRef} className="relative">
            <button
              type="button"
              onClick={() => setToolsOpen((v) => !v)}
              className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold shadow-sm"
            >
              Tools
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {toolsOpen && (
              <div className="absolute right-0 z-40 mt-2 w-64 rounded-2xl border border-[#d6e0f0] bg-white p-2 text-xs shadow-xl">
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => handleAddColumn('WW')}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-bold text-[#0f2748] hover:bg-[#f1f6ff] disabled:opacity-45"
                >
                  <Plus className="h-4 w-4 text-[#14308f]" />
                  Add written/oral work column
                </button>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => handleAddColumn('PT')}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-bold text-[#0f2748] hover:bg-[#f1f6ff] disabled:opacity-45"
                >
                  <Plus className="h-4 w-4 text-emerald-700" />
                  Add performance task column
                </button>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => handleAddColumn('QA')}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-bold text-[#0f2748] hover:bg-[#f1f6ff] disabled:opacity-45"
                >
                  <Plus className="h-4 w-4 text-purple-700" />
                  Add examination column (SA/TE)
                </button>
                <button
                  type="button"
                  disabled={locked || qaItems.length >= 3}
                  onClick={handleEnsureSa1Sa2Te}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-bold text-purple-800 hover:bg-purple-50 disabled:opacity-45"
                >
                  <Plus className="h-4 w-4 text-purple-700" />
                  Quick add SA1 / SA2 / TE
                </button>
                <div className="my-1 border-t border-[#eef2f8]" />
                <button
                  type="button"
                  disabled={locked || wwItems.length === 0}
                  onClick={() => handleRemoveLast('WW')}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold text-[#334b6b] hover:bg-rose-50 hover:text-rose-700 disabled:opacity-45"
                >
                  <Minus className="h-4 w-4" />
                  Remove last written work
                </button>
                <button
                  type="button"
                  disabled={locked || ptItems.length === 0}
                  onClick={() => handleRemoveLast('PT')}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold text-[#334b6b] hover:bg-rose-50 hover:text-rose-700 disabled:opacity-45"
                >
                  <Minus className="h-4 w-4" />
                  Remove last performance task
                </button>
                <button
                  type="button"
                  disabled={locked || assessments.length === 0}
                  onClick={() => {
                    setDeleteMode(true);
                    setToolsOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-45"
                >
                  <Trash2 className="h-4 w-4" />
                  Select columns to delete
                </button>
                <div className="my-1 border-t border-[#eef2f8]" />
                {onOpenWeights && (
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    setToolsOpen(false);
                    onOpenWeights();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-bold text-[#0f2748] hover:bg-[#f1f6ff] disabled:opacity-45"
                >
                  <SlidersHorizontal className="h-4 w-4 text-[#14308f]" />
                  Set component weights
                </button>
                )}
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    setToolsOpen(false);
                    setShowPasteModal(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-bold text-[#0f2748] hover:bg-[#f1f6ff] disabled:opacity-45"
                >
                  <ClipboardPaste className="h-4 w-4 text-[#14308f]" />
                  Paste / import scores
                </button>
                {canImportExcel && (
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      setToolsOpen(false);
                      onOpenExcel();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-45"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    Paste from Excel / upload .xlsx
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Helper hint strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5ecf5] bg-[#f6f9fe] px-5 py-1.5 text-[11px] text-[#4d6282]">
        <span>
          Typing-only score entry (arrows disabled to protect against accidental trackpad shifts). Tap a column header or row number; drag or Shift+click for more, then <strong>Copy / Paste</strong>.
        </span>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={selectAll}
            className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#14308f] hover:bg-blue-200"
          >
            Select all scores
          </button>
          {!locked && qaItems.length < 3 && (
            <button
              type="button"
              onClick={handleEnsureSa1Sa2Te}
              className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10.5px] font-extrabold text-purple-800 hover:bg-purple-200"
            >
              + Add SA1 / SA2 / TE
            </button>
          )}
          <span className="font-mono font-bold text-[#14308f]">
            {sectionName} · {termId}
          </span>
        </div>
      </div>

      {/* Spreadsheet Grid */}
      <div className="grid-scroll max-h-[75dvh] overflow-auto overscroll-x-none select-none">
        <table className="w-full min-w-[980px] border-separate border-spacing-0 text-left text-xs">
          <thead className="sticky top-0 z-30 bg-white">
            {/* Row 1: Category Group Headers */}
            <tr>
              <th
                rowSpan={2}
                className="sticky left-0 z-20 w-10 min-w-10 max-w-10 border-b border-r border-[#cbd6e7] bg-[#f1f5fb] px-2 py-2 text-center font-extrabold text-[#1b2f52]"
              >
                #
              </th>
              <th
                rowSpan={2}
                className="sticky left-10 z-20 min-w-[210px] border-b border-r-2 border-[#cbd6e7] bg-[#f1f5fb] px-3 py-2 text-xs font-extrabold uppercase tracking-wide text-[#1b2f52]"
              >
                Learner
              </th>
              <th
                colSpan={wwItems.length + 3}
                className="border-b border-r-2 border-[#c3d3ea] bg-[#dce9fb] px-3 py-2 text-center text-[11px] font-extrabold uppercase tracking-wider text-[#14308f]"
              >
                Written / Oral Works ({weights.WW}%)
              </th>
              <th
                colSpan={ptItems.length + 3}
                className="border-b border-r-2 border-[#b7dcc3] bg-[#d9f3e0] px-3 py-2 text-center text-[11px] font-extrabold uppercase tracking-wider text-emerald-800"
              >
                Product / Performance Tasks ({weights.PT}%)
              </th>
              <th
                colSpan={qaItems.length + 3}
                className="border-b border-r-2 border-[#cfc2eb] bg-[#e9e0fb] px-3 py-2 text-center text-[11px] font-extrabold uppercase tracking-wider text-purple-800"
              >
                Examinations ({weights.QA}%)
              </th>
              <th
                rowSpan={2}
                className="min-w-[82px] border-b border-r border-[#ead8aa] bg-[#fde9ba] px-2 py-2 text-center text-[10.5px] font-extrabold uppercase text-[#7a4a05]"
              >
                Initial Grade
              </th>
              <th
                rowSpan={2}
                className="min-w-[82px] border-b border-r border-[#c8e3d0] bg-[#d4f1dd] px-2 py-2 text-center text-[10.5px] font-extrabold uppercase text-[#14532d]"
              >
                Term Grade
              </th>
              <th
                rowSpan={2}
                className="min-w-[60px] border-b border-r border-[#cbd6e7] bg-[#eef2f9] text-[#1b2f52] px-2 py-2 text-center text-[10.5px] font-extrabold uppercase"
              >
                Letter
              </th>
              <th
                rowSpan={2}
                className="min-w-[82px] border-b border-r border-[#cbd6e7] bg-[#fdf0c8] text-[#7a4a05] px-2 py-2 text-center text-[10.5px] font-extrabold uppercase"
              >
                Plus Points
              </th>
              <th
                rowSpan={2}
                className="min-w-[176px] border-b border-r border-[#cbd6e7] bg-[#fdf0c8] text-[#7a4a05] px-2 py-2 text-center text-[10.5px] font-extrabold uppercase"
              >
                Reason (extra-curricular)
              </th>
              <th
                rowSpan={2}
                className="min-w-[96px] border-b border-r border-[#cbd6e7] bg-[#fde9ba] text-[#7a4a05] px-2 py-2 text-center text-[10.5px] font-extrabold uppercase"
              >
                Term Grade w/ Plus
              </th>
            </tr>

            {/* Row 2: Numbered Columns + TOTAL / PS / WS */}
            <tr>
              {wwItems.map((col, idx) => (
                <th
                  key={col.id}
                  className="min-w-[82px] border-b border-r border-[#c3d3ea] bg-[#edf4ff] px-2 py-1.5 text-center font-extrabold text-[#14308f]"
                >
                  <div className="flex items-center justify-center gap-1">
                    {deleteMode && (
                      <input
                        type="checkbox"
                        checked={selectedColIds.includes(col.id)}
                        onChange={() => toggleColCheck(col.id)}
                        className="h-3.5 w-3.5 accent-rose-600"
                      />
                    )}
                    <button
                        type="button"
                        onMouseDown={(e) => startColumns(idx, e.shiftKey)}
                        onMouseEnter={() => dragColumns(idx)}
                        onClick={(e) => {
                          if (e.detail === 0) selectColumn(idx); // keyboard
                        }}
                        title="Click a column; drag or Shift+click for more"
                        className="w-full rounded-md py-1 underline decoration-dotted underline-offset-4 hover:bg-white"
                      >
                        WW{idx + 1}
                      </button>
                  </div>
                </th>
              ))}
              <th className="w-14 border-b border-r border-[#c3d3ea] bg-[#fef3c7] px-1 py-1.5 text-center text-[10px] font-extrabold text-[#7a4a05]">TOTAL</th>
              <th className="w-14 border-b border-r border-[#c3d3ea] bg-[#edf4ff] px-1 py-1.5 text-center text-[10px] font-extrabold text-[#14308f]">PS</th>
              <th className="w-14 border-b border-r-2 border-[#c3d3ea] bg-[#dce9fb] px-1 py-1.5 text-center text-[10px] font-extrabold text-[#14308f]">WS</th>

              {ptItems.map((col, idx) => (
                <th
                  key={col.id}
                  className="min-w-[82px] border-b border-r border-[#b7dcc3] bg-[#edf9f1] px-2 py-1.5 text-center font-extrabold text-emerald-800"
                >
                  <div className="flex items-center justify-center gap-1">
                    {deleteMode && (
                      <input
                        type="checkbox"
                        checked={selectedColIds.includes(col.id)}
                        onChange={() => toggleColCheck(col.id)}
                        className="h-3.5 w-3.5 accent-rose-600"
                      />
                    )}
                    <button
                        type="button"
                        onMouseDown={(e) => startColumns(wwItems.length + idx, e.shiftKey)}
                        onMouseEnter={() => dragColumns(wwItems.length + idx)}
                        onClick={(e) => {
                          if (e.detail === 0) selectColumn(wwItems.length + idx); // keyboard
                        }}
                        title="Click a column; drag or Shift+click for more"
                        className="w-full rounded-md py-1 underline decoration-dotted underline-offset-4 hover:bg-white"
                      >
                        PT{idx + 1}
                      </button>
                  </div>
                </th>
              ))}
              <th className="w-14 border-b border-r border-[#b7dcc3] bg-[#fef3c7] px-1 py-1.5 text-center text-[10px] font-extrabold text-[#7a4a05]">TOTAL</th>
              <th className="w-14 border-b border-r border-[#b7dcc3] bg-[#edf9f1] px-1 py-1.5 text-center text-[10px] font-extrabold text-emerald-800">PS</th>
              <th className="w-14 border-b border-r-2 border-[#b7dcc3] bg-[#d9f3e0] px-1 py-1.5 text-center text-[10px] font-extrabold text-emerald-800">WS</th>

              {qaItems.map((col, idx) => {
                const upper = col.title.trim().toUpperCase();
                const badge =
                  upper === 'SA1' || upper.startsWith('SA1 ')
                    ? 'SA1'
                    : upper === 'SA2' || upper.startsWith('SA2 ')
                    ? 'SA2'
                    : upper === 'TE' || upper.startsWith('TE ') || upper.includes('TERM EXAM')
                    ? 'TE'
                    : idx === 0
                    ? 'SA1'
                    : idx === 1
                    ? 'SA2'
                    : idx === 2
                    ? 'TE'
                    : `SA${idx + 1}`;
                return (
                <th
                  key={col.id}
                  className="min-w-[82px] border-b border-r border-[#cfc2eb] bg-[#f6f2ff] px-2 py-1.5 text-center font-extrabold text-purple-800"
                >
                  <div className="flex items-center justify-center gap-1">
                    {deleteMode && (
                      <input
                        type="checkbox"
                        checked={selectedColIds.includes(col.id)}
                        onChange={() => toggleColCheck(col.id)}
                        className="h-3.5 w-3.5 accent-rose-600"
                      />
                    )}
                    <button
                        type="button"
                        onMouseDown={(e) => startColumns(wwItems.length + ptItems.length + idx, e.shiftKey)}
                        onMouseEnter={() => dragColumns(wwItems.length + ptItems.length + idx)}
                        onClick={(e) => {
                          if (e.detail === 0) selectColumn(wwItems.length + ptItems.length + idx); // keyboard
                        }}
                        title="Click a column; drag or Shift+click for more"
                        className="w-full rounded-md py-1 underline decoration-dotted underline-offset-4 hover:bg-white"
                      >
                        {badge}
                      </button>
                  </div>
                </th>
                );
              })}
              <th className="w-14 border-b border-r border-[#cfc2eb] bg-[#fef3c7] px-1 py-1.5 text-center text-[10px] font-extrabold text-[#7a4a05]">TOTAL</th>
              <th className="w-14 border-b border-r border-[#cfc2eb] bg-[#f6f2ff] px-1 py-1.5 text-center text-[10px] font-extrabold text-purple-800">PS</th>
              <th className="w-14 border-b border-r-2 border-[#cfc2eb] bg-[#e9e0fb] px-1 py-1.5 text-center text-[10px] font-extrabold text-purple-800">WS</th>
            </tr>

            {/* Row 3: DATE / TOPIC Labels (inline editable) */}
            <tr className="bg-[#fffbeb]">
              <th className="sticky left-0 z-20 w-10 min-w-10 max-w-10 border-b border-r border-[#e8d9a8] bg-[#fffbeb]" />
              <th className="sticky left-10 z-20 border-b border-r-2 border-[#cbd6e7] bg-[#fffbeb] px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-wide text-[#7a5b18]">
                Date / Topic
              </th>
              {wwItems.map((col) => (
                <th key={`lbl-${col.id}`} className="border-b border-r border-[#e8d9a8] p-1">
                  <input
                    type="text"
                    disabled={locked}
                    value={col.title}
                    title={`${col.title}${col.date ? ` / ${formatShortDate(col.date)}` : ''}`}
                    placeholder="date, topic"
                    onChange={(e) => onUpdateAssessment(col.id, { title: e.target.value })}
                    className="w-full rounded-md border border-dashed border-[#c7d4e6] bg-white px-1.5 py-1 text-center text-[10px] font-semibold text-[#334b6b] focus:border-[#14308f] focus:border-solid focus:outline-none"
                  />
                  {col.date && (
                    <div className="mt-0.5 text-center text-[9px] font-medium text-[#7a5b18]">
                      {formatShortDate(col.date)}
                    </div>
                  )}
                </th>
              ))}
              <th colSpan={3} className="border-b border-r-2 border-[#c3d3ea] bg-[#fffbeb]" />

              {ptItems.map((col) => (
                <th key={`lbl-${col.id}`} className="border-b border-r border-[#e8d9a8] p-1">
                  <input
                    type="text"
                    disabled={locked}
                    value={col.title}
                    title={`${col.title}${col.date ? ` / ${formatShortDate(col.date)}` : ''}`}
                    placeholder="date, topic"
                    onChange={(e) => onUpdateAssessment(col.id, { title: e.target.value })}
                    className="w-full rounded-md border border-dashed border-[#c7d4e6] bg-white px-1.5 py-1 text-center text-[10px] font-semibold text-[#334b6b] focus:border-emerald-700 focus:border-solid focus:outline-none"
                  />
                  {col.date && (
                    <div className="mt-0.5 text-center text-[9px] font-medium text-[#7a5b18]">
                      {formatShortDate(col.date)}
                    </div>
                  )}
                </th>
              ))}
              <th colSpan={3} className="border-b border-r-2 border-[#b7dcc3] bg-[#fffbeb]" />

              {qaItems.map((col) => (
                <th key={`lbl-${col.id}`} className="border-b border-r border-[#e8d9a8] p-1">
                  <input
                    type="text"
                    disabled={locked}
                    value={col.title}
                    title={`${col.title}${col.date ? ` / ${formatShortDate(col.date)}` : ''}`}
                    placeholder="date, topic"
                    onChange={(e) => onUpdateAssessment(col.id, { title: e.target.value })}
                    className="w-full rounded-md border border-dashed border-[#c7d4e6] bg-white px-1.5 py-1 text-center text-[10px] font-semibold text-[#334b6b] focus:border-purple-700 focus:border-solid focus:outline-none"
                  />
                  {col.date && (
                    <div className="mt-0.5 text-center text-[9px] font-medium text-[#7a5b18]">
                      {formatShortDate(col.date)}
                    </div>
                  )}
                </th>
              ))}
              <th colSpan={3} className="border-b border-r-2 border-[#cfc2eb] bg-[#fffbeb]" />
              <th colSpan={6} className="border-b border-[#e8d9a8] bg-[#fffbeb]" />
            </tr>

            {/* Row 4: HIGHEST POSSIBLE SCORE (inline editable) */}
            <tr className="border-b-2 border-[#0f2748] bg-white">
              <th className="sticky left-0 z-20 w-10 min-w-10 max-w-10 border-b-2 border-r border-[#0f2748] bg-white" />
              <th className="sticky left-10 z-20 border-b-2 border-r-2 border-[#0f2748] bg-white px-3 py-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-[#0f2748]">
                Highest Possible Score
              </th>
              {wwItems.map((col) => (
                <th key={`hps-${col.id}`} className="border-r border-[#dce4f0] p-1 text-center">
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={locked}
                    value={col.maxScore}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (!/^\d+$/.test(raw)) return;
                      const val = Number(raw);
                      if (!Number.isNaN(val) && val >= 1 && val <= 500) {
                        onUpdateAssessment(col.id, { maxScore: val });
                      }
                    }}
                    className="no-spinner h-7 w-14 rounded-lg border border-[#b9c8de] bg-[#f8fbff] text-center font-mono text-xs font-extrabold text-[#0f2748] tabular-nums"
                  />
                </th>
              ))}
              <th className="border-r border-[#dce4f0] text-center font-mono text-xs font-extrabold text-[#0f2748]">
                {wwTotalHps}
              </th>
              <th className="border-r border-[#dce4f0] text-center font-mono text-xs font-bold text-[#5a6a86]">
                100
              </th>
              <th className="border-r-2 border-[#c3d3ea] text-center font-mono text-xs font-extrabold text-[#14308f]">
                {(weights.WW / 100).toFixed(2)}
              </th>

              {ptItems.map((col) => (
                <th key={`hps-${col.id}`} className="border-r border-[#dce4f0] p-1 text-center">
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={locked}
                    value={col.maxScore}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (!/^\d+$/.test(raw)) return;
                      const val = Number(raw);
                      if (!Number.isNaN(val) && val >= 1 && val <= 500) {
                        onUpdateAssessment(col.id, { maxScore: val });
                      }
                    }}
                    className="no-spinner h-7 w-14 rounded-lg border border-[#b9c8de] bg-[#f4fbf6] text-center font-mono text-xs font-extrabold text-[#0f2748] tabular-nums"
                  />
                </th>
              ))}
              <th className="border-r border-[#dce4f0] text-center font-mono text-xs font-extrabold text-[#0f2748]">
                {ptTotalHps}
              </th>
              <th className="border-r border-[#dce4f0] text-center font-mono text-xs font-bold text-[#5a6a86]">
                100
              </th>
              <th className="border-r-2 border-[#b7dcc3] text-center font-mono text-xs font-extrabold text-emerald-800">
                {(weights.PT / 100).toFixed(2)}
              </th>

              {qaItems.map((col) => (
                <th key={`hps-${col.id}`} className="border-r border-[#dce4f0] p-1 text-center">
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={locked}
                    value={col.maxScore}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (!/^\d+$/.test(raw)) return;
                      const val = Number(raw);
                      if (!Number.isNaN(val) && val >= 1 && val <= 500) {
                        onUpdateAssessment(col.id, { maxScore: val });
                      }
                    }}
                    className="no-spinner h-7 w-14 rounded-lg border border-[#b9c8de] bg-[#f7f3ff] text-center font-mono text-xs font-extrabold text-[#0f2748] tabular-nums"
                  />
                </th>
              ))}
              <th className="border-r border-[#dce4f0] text-center font-mono text-xs font-extrabold text-[#0f2748]">
                {qaTotalHps}
              </th>
              <th className="border-r border-[#dce4f0] text-center font-mono text-xs font-bold text-[#5a6a86]">
                100
              </th>
              <th className="border-r-2 border-[#cfc2eb] text-center font-mono text-xs font-extrabold text-purple-800">
                {(weights.QA / 100).toFixed(2)}
              </th>

              <th colSpan={6} className="border-b-2 border-[#0f2748] bg-white" />
            </tr>
          </thead>

          <tbody>
            {assessments.length === 0 ? (
              <tr>
                <td colSpan={18} className="p-10 text-center text-sm text-[#5a6a86]">
                  No assessment columns yet for {termId}. Open the <strong>Tools</strong> menu above to add Written Work, Performance Task, or Examination columns.
                </td>
              </tr>
            ) : (
              <>
                {groups.map((g) => (
                  <React.Fragment key={g.label}>
                    {renderGroupSection(g.label, g.learners, orderedLearners.indexOf(g.learners[0]))}
                  </React.Fragment>
                ))}
              </>
            )}
          </tbody>
        </table>
      </div>

      {selectedCellCount > 0 && !showPasteModal && (
        <div className="fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-blue-200 bg-white px-3 py-2 text-xs font-extrabold text-[#14308f] shadow-2xl">
          <span>{selectedCellCount} cell{selectedCellCount > 1 ? 's' : ''}</span>
          <button type="button" onClick={() => void handleCopySelection()} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-4 py-2.5">
            <Copy className="h-4 w-4" />
            Copy
          </button>
          <button type="button" disabled={locked} onClick={() => void handlePasteButton()} className="inline-flex items-center gap-1 rounded-full bg-[#14308f] px-4 py-2.5 text-white disabled:opacity-40">
            <ClipboardPaste className="h-4 w-4" />
            Paste
          </button>
          <button type="button" onClick={clearSelection} aria-label="Clear selection" className="rounded-full p-2 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Paste / Import Scores Modal (Horizontal or Vertical) */}
      <Modal
        open={showPasteModal}
        onClose={() => setShowPasteModal(false)}
        title="Paste / Import Scores"
        subtitle={
          selStart
            ? `Starts at row ${selStart.r + 1} (${orderedLearners[selStart.r]?.lastName ?? ''}), column ${selStart.c + 1}`
            : 'Starts at the first learner, first column'
        }
      >
        <div className="space-y-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[#334b6b]">Paste Direction:</span>
            {(['auto', 'vertical', 'horizontal'] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setPasteDirection(dir)}
                className={`rounded-full px-3 py-1 font-extrabold capitalize ${
                  pasteDirection === dir
                    ? 'bg-[#0f2748] text-[#fae28c]'
                    : 'border border-[#d5deee] bg-white text-[#4d6282]'
                }`}
              >
                {dir}
              </button>
            ))}
          </div>
          <textarea
            rows={7}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'Paste scores from Excel, Google Sheets, or copied cells...\nExample (vertical):\n18\n20\n17\nExample (horizontal):\n18\t20\t17'}
            className="w-full rounded-xl border border-[#cfdceb] p-3 font-mono text-xs text-[#0f2748]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowPasteModal(false)}
              className="gp-btn-line rounded-full px-4 py-2 font-bold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                applyPastedMatrix(pasteText, pasteAnchor, pasteDirection);
                setPasteText('');
                setShowPasteModal(false);
              }}
              className="gp-btn-gold rounded-full px-5 py-2 font-extrabold"
            >
              Apply Scores
            </button>
          </div>
        </div>
      </Modal>
      </div>
    </section>
  );
};
