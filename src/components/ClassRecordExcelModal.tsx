import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { Modal } from './Modal';
import { useSchool } from '../context/SchoolContext';
import {
  Assessment,
  ComponentCategory,
  Learner,
  TermId,
} from '../types/school';
import {
  ClassRecordParseResult,
  downloadClassRecordTemplate,
  parseClassRecordSheet,
  ParsedColumn,
  readExcelWorkbook,
} from '../utils/excelClassRecord';
import { formatLearnerFullName } from '../utils/grading';

interface ClassRecordExcelModalProps {
  open: boolean;
  onClose: () => void;
  assignmentId: string;
  sectionId: string;
  sectionName: string;
  subjectCode: string;
  subjectTitle: string;
  termId: TermId;
  learners: Learner[];
  assessments: Assessment[];
  weights: { WW: number; PT: number; QA: number };
}

export const ClassRecordExcelModal: React.FC<ClassRecordExcelModalProps> = ({
  open,
  onClose,
  assignmentId,
  sectionId,
  sectionName,
  subjectCode,
  subjectTitle,
  termId,
  learners,
  assessments,
  weights,
}) => {
  const { state: school } = useSchool();
  const { state, importClassRecordBatch, recordGeneratedForm, notify } = useSchool();
  const fileRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [parsed, setParsed] = useState<ClassRecordParseResult | null>(null);
  const [editableCols, setEditableCols] = useState<ParsedColumn[]>([]);
  const [overwriteExisting, setOverwriteExisting] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const resetState = () => {
    setFileName('');
    setWorkbook(null);
    setSheetNames([]);
    setSelectedSheet('');
    setParsed(null);
    setEditableCols([]);
    setErrorMsg('');
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleDownloadTemplate = () => {
    const fn = downloadClassRecordTemplate({
      schoolName: state.meta.name,
      schoolYear: state.meta.schoolYear,
      sectionName,
      subjectCode,
      subjectTitle,
      termId,
      learners,
      sections: school.sections,
      assessments,
      scores: state.scores,
      weights,
    });
    recordGeneratedForm({
      formType: 'Class Record Template',
      title: `${sectionName} · ${subjectCode} (${termId}) Excel Template`,
      termId,
      sectionId,
    });
    notify(`Downloaded ${fn}`);
  };

  const runParse = (wb: XLSX.WorkBook, sheet: string) => {
    const res = parseClassRecordSheet(wb, sheet, learners, assessments);
    setParsed(res);
    setEditableCols(res.columns);
    if (res.columns.length === 0) {
      setErrorMsg('No WW/PT/QA score columns were detected on this sheet. Try another tab or use the GradePoint Excel template.');
    } else {
      setErrorMsg('');
    }
  };

  const handleFile = async (file: File) => {
    try {
      setErrorMsg('');
      const { workbook: wb, sheetNames: names } = await readExcelWorkbook(file);
      if (names.length === 0) {
        setErrorMsg('This workbook appears to be empty.');
        return;
      }
      setFileName(file.name);
      setWorkbook(wb);
      setSheetNames(names);
      // Prefer "Class Record" or active term match if present
      const preferred =
        names.find((n) => n.toLowerCase().includes('class record')) ??
        names.find((n) => n.toLowerCase().includes(termId.toLowerCase())) ??
        names[0];
      setSelectedSheet(preferred);
      runParse(wb, preferred);
    } catch {
      setErrorMsg('Could not read that file. Please upload a valid .xlsx, .xls, or .csv spreadsheet.');
    }
  };

  const handleSheetChange = (nextSheet: string) => {
    setSelectedSheet(nextSheet);
    if (workbook) runParse(workbook, nextSheet);
  };

  const updateCol = (tempId: string, patch: Partial<ParsedColumn>) => {
    setEditableCols((prev) => prev.map((c) => (c.tempId === tempId ? { ...c, ...patch } : c)));
  };

  const previewStats = useMemo(() => {
    if (!parsed) return { matchedLearners: 0, includedCols: 0, newCols: 0, validScores: 0, warnings: 0 };
    const colMap = new Map(editableCols.map((c) => [c.tempId, c]));
    let validScores = 0;
    let warnings = 0;
    let matchedLearners = 0;

    for (const row of parsed.rows) {
      if (row.matchedLearnerId) matchedLearners += 1;
      for (const cell of row.cells) {
        const col = colMap.get(cell.colTempId);
        if (!col || !col.include || cell.status === 'blank') continue;
        if (cell.score === null || Number.isNaN(cell.score)) {
          warnings += 1;
        } else if (cell.score < 0 || cell.score > col.maxScore) {
          warnings += 1;
        } else if (row.matchedLearnerId) {
          validScores += 1;
        }
      }
    }
    const includedCols = editableCols.filter((c) => c.include);
    return {
      matchedLearners,
      includedCols: includedCols.length,
      newCols: includedCols.filter((c) => !c.existingAssessmentId).length,
      validScores,
      warnings,
    };
  }, [parsed, editableCols]);

  const handleConfirmImport = () => {
    if (!parsed) return;
    const included = editableCols.filter((c) => c.include);
    if (included.length === 0) {
      notify('Select at least one column to import.', 'warning');
      return;
    }
    const colMap = new Map(included.map((c) => [c.tempId, c]));
    const scoresToCommit: Array<{ colTempId: string; learnerId: string; score: number }> = [];
    for (const row of parsed.rows) {
      if (!row.matchedLearnerId) continue;
      for (const cell of row.cells) {
        const col = colMap.get(cell.colTempId);
        if (!col || cell.score === null || Number.isNaN(cell.score)) continue;
        if (cell.score < 0 || cell.score > col.maxScore) continue;
        scoresToCommit.push({
          colTempId: cell.colTempId,
          learnerId: row.matchedLearnerId,
          score: cell.score,
        });
      }
    }

    const res = importClassRecordBatch({
      assignmentId,
      termId,
      columns: included.map((c) => ({
        tempId: c.tempId,
        existingAssessmentId: c.existingAssessmentId,
        category: c.category,
        title: c.title,
        maxScore: c.maxScore,
        date: c.date,
      })),
      scores: scoresToCommit,
      overwriteExisting,
    });
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not import Excel scores.');
      return;
    }
    handleClose();
  };

  const catBadge = (cat: ComponentCategory) =>
    cat === 'WW' ? 'gp-cr-ww' : cat === 'PT' ? 'gp-cr-pt' : 'gp-cr-qa';

  return (
    <Modal
      open={open}
      onClose={handleClose}
      maxWidthClass="max-w-4xl"
      title="Import Class Record Excel (.xlsx / .csv)"
      subtitle={`${sectionName} · ${subjectCode} · ${termId}`}
    >
      <div className="space-y-4">
        {/* Step 1: Template shortcut + Dropzone */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dce6f5] bg-[#f4f8ff] px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-[#264168]">
            <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <div className="font-extrabold text-[#0f2748]">Need a blank or pre-filled Excel file?</div>
              <div>Download this section&apos;s formatted <strong>.xlsx</strong> workbook (or upload your DepEd E-Class Record).</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Download Template (.xlsx)
          </button>
        </div>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void handleFile(dropped);
          }}
          onClick={() => fileRef.current?.click()}
          className={`cursor-pointer rounded-2xl border-2 border-dashed px-6 py-7 text-center transition-colors ${
            dragging
              ? 'border-[#14308f] bg-[#eef4ff]'
              : 'border-[#c8d6ea] bg-white hover:border-[#14308f] hover:bg-[#f8fbff]'
          }`}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              e.target.value = '';
            }}
          />
          <Upload className="mx-auto h-7 w-7 text-[#14308f]" />
          <div className="mt-2 text-sm font-extrabold text-[#0f2748]">
            {fileName ? `Loaded: ${fileName}` : 'Click to choose Excel file or drag & drop here'}
          </div>
          <div className="mt-0.5 text-xs text-[#5a6a86]">
            Supports <strong>.xlsx</strong>, <strong>.xls</strong>, and <strong>.csv</strong> (GradePoint Template &amp; DepEd E-Class Record)
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Sheet Selector + Preview */}
        {parsed && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e3eaf4] bg-[#f8fbff] px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                {sheetNames.length > 1 && (
                  <label className="flex items-center gap-2 text-xs font-bold text-[#0f2748]">
                    Sheet:
                    <select
                      value={selectedSheet}
                      onChange={(e) => handleSheetChange(e.target.value)}
                      className="rounded-lg border border-[#cfdceb] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0f2748]"
                    >
                      {sheetNames.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <span className="rounded-full bg-[#e6eefc] px-2.5 py-1 text-[11px] font-extrabold uppercase text-[#14308f]">
                  {parsed.formatDetected === 'gradepoint'
                    ? 'GradePoint Template'
                    : parsed.formatDetected === 'deped'
                    ? 'DepEd E-Class Record'
                    : 'Generic Spreadsheet'}
                </span>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#0f2748]">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#14308f]"
                />
                Overwrite existing scores (unchecked = fill blanks only)
              </label>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#e3eaf4] bg-white px-3.5 py-2.5">
                <div className="text-[10.5px] font-bold uppercase text-[#5a6a86]">Matched Learners</div>
                <div className="font-mono text-lg font-extrabold text-[#0f2748]">
                  {previewStats.matchedLearners}
                  <span className="text-xs font-semibold text-[#5a6a86]"> / {learners.length}</span>
                </div>
              </div>
              <div className="rounded-xl border border-[#e3eaf4] bg-white px-3.5 py-2.5">
                <div className="text-[10.5px] font-bold uppercase text-[#5a6a86]">Columns Selected</div>
                <div className="font-mono text-lg font-extrabold text-[#14308f]">
                  {previewStats.includedCols}{' '}
                  <span className="text-[11px] font-semibold text-emerald-700">
                    ({previewStats.newCols} new)
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-[#e3eaf4] bg-white px-3.5 py-2.5">
                <div className="text-[10.5px] font-bold uppercase text-[#5a6a86]">Valid Scores</div>
                <div className="font-mono text-lg font-extrabold text-emerald-700">
                  {previewStats.validScores}
                </div>
              </div>
              <div className="rounded-xl border border-[#e3eaf4] bg-white px-3.5 py-2.5">
                <div className="text-[10.5px] font-bold uppercase text-[#5a6a86]">Warnings / Unmatched</div>
                <div className="font-mono text-lg font-extrabold text-amber-700">
                  {previewStats.warnings + parsed.unmatchedRowCount}
                </div>
              </div>
            </div>

            {/* Editable Detected Columns */}
            {editableCols.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-extrabold text-[#0f2748]">
                  Detected Assignment Columns (adjust category, title, or HPS if needed)
                </div>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-[#dce6f5]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#f1f5fb] text-[10.5px] font-extrabold uppercase text-[#334b6b]">
                      <tr>
                        <th className="px-3 py-2 w-8">Use</th>
                        <th className="px-3 py-2 w-24">Component</th>
                        <th className="px-3 py-2">Title</th>
                        <th className="px-3 py-2 w-20">HPS</th>
                        <th className="px-3 py-2 w-28">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef2f8]">
                      {editableCols.map((col) => (
                        <tr key={col.tempId} className={col.include ? 'bg-white' : 'bg-slate-50 opacity-60'}>
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={col.include}
                              onChange={(e) => updateCol(col.tempId, { include: e.target.checked })}
                              className="h-3.5 w-3.5 accent-[#14308f]"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={col.category}
                              onChange={(e) =>
                                updateCol(col.tempId, {
                                  category: e.target.value as ComponentCategory,
                                })
                              }
                              className={`rounded-lg border border-transparent px-2 py-1 text-[11px] font-extrabold ${catBadge(col.category)}`}
                            >
                              <option value="WW">WW</option>
                              <option value="PT">PT</option>
                              <option value="QA">QA</option>
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={col.title}
                              onChange={(e) => updateCol(col.tempId, { title: e.target.value })}
                              className="w-full rounded-lg border border-[#d5deee] px-2 py-1 text-xs font-semibold text-[#0f2748]"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={1}
                              value={col.maxScore}
                              onChange={(e) =>
                                updateCol(col.tempId, { maxScore: Math.max(1, Number(e.target.value) || 1) })
                              }
                              className="w-16 rounded-lg border border-[#d5deee] px-2 py-1 text-center font-mono text-xs font-bold text-[#0f2748]"
                            />
                          </td>
                          <td className="px-3 py-2 text-[11px] font-bold">
                            {col.existingAssessmentId ? (
                              <span className="text-[#14308f]">Update existing</span>
                            ) : (
                              <span className="text-emerald-700">+ Create column</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Preview Learner Rows */}
            {parsed.rows.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-extrabold text-[#0f2748]">
                  Preview Rows ({parsed.rows.length} found)
                </div>
                <div className="max-h-52 overflow-auto rounded-xl border border-[#dce6f5]">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="sticky top-0 bg-[#f1f5fb] text-[10.5px] font-extrabold text-[#334b6b]">
                      <tr>
                        <th className="px-3 py-2">Excel Learner</th>
                        <th className="px-3 py-2">Matched Record</th>
                        {editableCols
                          .filter((c) => c.include)
                          .slice(0, 6)
                          .map((c) => (
                            <th key={c.tempId} className="px-2 py-2 text-center">
                              <span className={`rounded px-1.5 py-0.5 text-[10px] ${catBadge(c.category)}`}>
                                {c.category}
                              </span>{' '}
                              <span className="font-mono">/{c.maxScore}</span>
                            </th>
                          ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef2f8]">
                      {parsed.rows.slice(0, 15).map((row) => {
                        const matched = learners.find((l) => l.id === row.matchedLearnerId);
                        return (
                          <tr key={row.rowNumber} className={matched ? 'bg-white' : 'bg-amber-50/60'}>
                            <td className="px-3 py-1.5">
                              <div className="font-bold text-[#0f2748]">{row.rawName || '—'}</div>
                              <div className="font-mono text-[10px] text-[#5a6a86]">{row.rawLrn || 'No LRN'}</div>
                            </td>
                            <td className="px-3 py-1.5">
                              {matched ? (
                                <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {formatLearnerFullName(matched)}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  No match (skipped)
                                </span>
                              )}
                            </td>
                            {editableCols
                              .filter((c) => c.include)
                              .slice(0, 6)
                              .map((col) => {
                                const cell = row.cells.find((ce) => ce.colTempId === col.tempId);
                                const bad =
                                  cell &&
                                  cell.status !== 'blank' &&
                                  (cell.score === null ||
                                    Number.isNaN(cell.score) ||
                                    cell.score < 0 ||
                                    cell.score > col.maxScore);
                                return (
                                  <td
                                    key={col.tempId}
                                    title={bad ? `Out of range (0–${col.maxScore}) or invalid` : undefined}
                                    className={`px-2 py-1.5 text-center font-mono font-bold ${
                                      bad ? 'bg-rose-50 text-rose-700' : 'text-[#0f2748]'
                                    }`}
                                  >
                                    {cell?.rawValue || '—'}
                                  </td>
                                );
                              })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#e5ecf5] pt-3">
              <button
                type="button"
                onClick={handleClose}
                className="gp-btn-line rounded-full px-5 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={previewStats.validScores === 0}
                onClick={handleConfirmImport}
                className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold disabled:opacity-45"
              >
                <CheckCircle2 className="h-4 w-4" />
                Import {previewStats.validScores} Score{previewStats.validScores === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
