import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Eraser,
  Info,
  Redo2,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  COUPON_EMPTY_TOKENS,
  defaultNumericRuleForHeader,
  isCouponHeader,
  isFormulaTrigger,
  isMissingValue,
  isValidEmailSyntax,
  parseDateValue,
  validateAndFormatPhone,
  validateNumericValue,
  type ColumnProfile,
  type DatasetInspection,
} from '../lib/cleaner';

interface InspectionPanelProps {
  inspection: DatasetInspection;
  onDelimiterOverride: (delimiter: ',' | ';' | '\t' | '|') => void;
  onSheetChange?: (sheetName: string) => void;
  onEditCell?: (rowIndex: number, colIndex: number, nextValue: string) => void;
  onDeleteRows?: (rowIndices: number[]) => void;
  onTrimSelectedRows?: (rowIndices: number[]) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

type CellIssueSeverity = 'none' | 'warning' | 'error' | 'info';

interface CellDiagnosis {
  severity: CellIssueSeverity;
  code: string;
  label: string;
  suggestion: string;
}

const DELIMITER_LABELS: Record<',' | ';' | '\t' | '|', string> = {
  ',': 'Comma (,)',
  ';': 'Semicolon (;)',
  '\t': 'Tab (\\t)',
  '|': 'Pipe (|)',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function diagnoseCell(
  raw: string,
  header: string,
  profile?: ColumnProfile,
): CellDiagnosis {
  const val = raw ?? '';
  const trimmed = val.trim();
  const isCouponCol = isCouponHeader(header);
  const isNumericCol =
    profile?.detectedType === 'integer' || profile?.detectedType === 'decimal';

  if (isCouponCol && trimmed === '') {
    if (val !== '') {
      return {
        severity: 'warning',
        code: 'WHITESPACE',
        label: 'Whitespace-only coupon cell',
        suggestion: 'Trim whitespace to canonical empty coupon',
      };
    }
    return { severity: 'none', code: 'OK', label: '', suggestion: '' };
  }

  if (isCouponCol && COUPON_EMPTY_TOKENS.has(trimmed.toLowerCase())) {
    return {
      severity: 'info',
      code: 'COUPON_SENTINEL',
      label: `Sentinel coupon "${trimmed}"`,
      suggestion: 'Canonicalize Coupon Codes converts "NONE"/null to empty',
    };
  }

  if (isFormulaTrigger(val, isNumericCol)) {
    return {
      severity: 'error',
      code: 'FORMULA',
      label: 'Formula-injection trigger (=, +, -, @)',
      suggestion: 'Protected by Formula Guard on export',
    };
  }

  if (isMissingValue(val)) {
    return {
      severity: 'warning',
      code: 'MISSING',
      label: trimmed === '' ? 'Empty cell' : `Placeholder token "${trimmed}"`,
      suggestion:
        trimmed === ''
          ? 'Configure Missing Value strategy or fill inline'
          : 'Placeholder-to-Null cleans sentinel text to empty',
    };
  }

  if (val !== trimmed || / {2,}|\t/.test(val)) {
    return {
      severity: 'info',
      code: 'WHITESPACE',
      label: 'Leading, trailing, or repeated spaces',
      suggestion: 'Trim Whitespace removes extra spaces automatically',
    };
  }

  if (profile?.detectedType === 'email') {
    if (!isValidEmailSyntax(val)) {
      return {
        severity: 'error',
        code: 'INVALID_EMAIL',
        label: 'Invalid email syntax',
        suggestion: 'Fix inline or clear with Normalize Emails',
      };
    }
    if (trimmed !== trimmed.toLowerCase()) {
      return {
        severity: 'info',
        code: 'EMAIL_CASE',
        label: 'Uppercase characters in email',
        suggestion: 'Normalize Emails lowercases addresses cleanly',
      };
    }
  }

  if (profile?.detectedType === 'date') {
    const parsed = parseDateValue(val, true);
    if (!parsed.valid) {
      return {
        severity: 'error',
        code: 'INVALID_DATE',
        label: 'Unparseable or out-of-range date',
        suggestion: 'Edit date inline or enable Clear invalid dates',
      };
    }
    if (parsed.ambiguous) {
      return {
        severity: 'warning',
        code: 'AMBIGUOUS_DATE',
        label: 'Ambiguous date (DD/MM vs MM/DD)',
        suggestion: 'Confirm Day-first or Month-first explicitly in rules',
      };
    }
  }

  if (profile?.detectedType === 'phone') {
    const phoneCheck = validateAndFormatPhone(val, 'IN', 'E.164');
    if (!phoneCheck.valid) {
      return {
        severity: 'error',
        code: 'INVALID_PHONE',
        label: 'Invalid or junk phone number',
        suggestion: 'Select correct phone region or clear invalid phones',
      };
    }
  }

  const numericRule = defaultNumericRuleForHeader(header);
  if (numericRule && !validateNumericValue(val, numericRule).valid) {
    return {
      severity: 'error',
      code: 'INVALID_NUMBER',
      label: 'Out-of-range or invalid numeric value',
      suggestion: 'Edit value inline or enable Validate Numeric Fields',
    };
  }

  return { severity: 'none', code: 'OK', label: '', suggestion: '' };
}

export const InspectionPanel: React.FC<InspectionPanelProps> = ({
  inspection,
  onDelimiterOverride,
  onSheetChange,
  onEditCell,
  onDeleteRows,
  onTrimSelectedRows,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
}) => {
  const [viewTab, setViewTab] = useState<'preview' | 'columns'>('preview');
  const [issueOnlyFilter, setIssueOnlyFilter] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [editingCell, setEditingCell] = useState<{
    rowIdx: number;
    colIdx: number;
    draft: string;
  } | null>(null);

  const { problems } = inspection;

  const detectedIssues = [
    { label: 'Blank rows', count: problems.emptyRows },
    { label: 'Exact duplicates', count: problems.duplicateRows },
    { label: 'Missing cells', count: problems.missingCells },
    { label: 'Whitespace', count: problems.whitespaceCells },
    { label: 'Invalid emails', count: problems.invalidEmails },
    { label: 'Invalid phones', count: problems.invalidPhones },
    { label: 'Ambiguous dates', count: problems.ambiguousDates },
    { label: 'Unparseable dates', count: problems.unparseableDates },
    { label: 'Formula triggers', count: problems.formulaCells },
  ].filter((item) => item.count > 0);

  const analyzedRows = useMemo(() => {
    const slice = inspection.rows.slice(0, 100);
    const seenKeys = new Set<string>();
    return slice.map((row, rowIdx) => {
      const isBlank = row.every((c) => (c ?? '').trim() === '');
      const key = JSON.stringify(row);
      const isDuplicate = !isBlank && seenKeys.has(key);
      if (!isBlank) seenKeys.add(key);

      const cellDiagnoses = inspection.headers.map((header, colIdx) =>
        diagnoseCell(row[colIdx] ?? '', header, inspection.columnProfiles[colIdx]),
      );
      const hasIssue =
        isBlank ||
        isDuplicate ||
        cellDiagnoses.some((d) => d.severity !== 'none');

      return { row, rowIdx, isBlank, isDuplicate, cellDiagnoses, hasIssue };
    });
  }, [inspection]);

  const filteredPreviewRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analyzedRows.filter((item) => {
      if (issueOnlyFilter && !item.hasIssue) return false;
      if (!q) return true;
      return item.row.some((c) => (c ?? '').toLowerCase().includes(q));
    });
  }, [analyzedRows, issueOnlyFilter, searchQuery]);

  const allVisibleSelected =
    filteredPreviewRows.length > 0 &&
    filteredPreviewRows.every((r) => selectedRows.has(r.rowIdx));

  const toggleRowSelection = (rowIdx: number) => {
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowIdx)) next.delete(rowIdx);
      else next.add(rowIdx);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedRows(new Set());
    } else {
      setSelectedRows(new Set(filteredPreviewRows.map((r) => r.rowIdx)));
    }
  };

  const commitCellEdit = () => {
    if (!editingCell || !onEditCell) {
      setEditingCell(null);
      return;
    }
    const { rowIdx, colIdx, draft } = editingCell;
    const current = inspection.rows[rowIdx]?.[colIdx] ?? '';
    if (draft !== current) {
      onEditCell(rowIdx, colIdx, draft);
    }
    setEditingCell(null);
  };

  const handleBulkDelete = () => {
    if (!onDeleteRows || selectedRows.size === 0) return;
    onDeleteRows(Array.from(selectedRows));
    setSelectedRows(new Set());
  };

  const handleBulkTrim = () => {
    if (!onTrimSelectedRows || selectedRows.size === 0) return;
    onTrimSelectedRows(Array.from(selectedRows));
    setSelectedRows(new Set());
  };

  return (
    <section aria-labelledby="inspection-heading" className="space-y-space-200">
      <div className="bg-surface border border-outline rounded-md p-space-200 sm:p-space-300 space-y-space-200">
        {/* Header Bar */}
        <div className="flex flex-col gap-space-100 sm:flex-row sm:items-center sm:justify-between border-b border-outline pb-space-200">
          <div>
            <h2
              id="inspection-heading"
              className="font-title text-title-md text-text-primary"
            >
              Dataset inspection &amp; interactive grid
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-space-100 gap-y-space-25 font-mono text-mono-sm text-text-secondary tabular-nums">
              <span className="font-semibold text-accent-light">{inspection.filename}</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(inspection.byteSize)}</span>
              <span aria-hidden="true">·</span>
              <span>{inspection.encoding}</span>
              <span aria-hidden="true">·</span>
              <span>{inspection.rowCount.toLocaleString()} rows</span>
              <span aria-hidden="true">·</span>
              <span>{inspection.columnCount} columns</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-space-100 shrink-0">
            {(onUndo || onRedo) && (
              <div className="inline-flex items-center gap-1 rounded-md border border-outline bg-background-secondary p-1">
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={onUndo}
                  title="Undo last cell or row edit"
                  aria-label="Undo last cell or row edit"
                  className="inline-flex h-8 w-8 items-center justify-center rounded text-text-secondary hover:bg-surface hover:text-text-primary disabled:opacity-35 cursor-pointer"
                >
                  <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={onRedo}
                  title="Redo cell or row edit"
                  aria-label="Redo cell or row edit"
                  className="inline-flex h-8 w-8 items-center justify-center rounded text-text-secondary hover:bg-surface hover:text-text-primary disabled:opacity-35 cursor-pointer"
                >
                  <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {inspection.inputFormat === 'xlsx' &&
            inspection.sheetNames &&
            inspection.sheetNames.length > 1 &&
            onSheetChange ? (
              <div className="flex items-center gap-space-75 shrink-0">
                <label htmlFor="sheet-select" className="font-label text-label-sm text-text-secondary">
                  Worksheet
                </label>
                <select
                  id="sheet-select"
                  value={inspection.selectedSheet ?? inspection.sheetNames[0]}
                  onChange={(e) => onSheetChange(e.target.value)}
                  className="glass-input min-h-[36px] rounded-md px-space-100 py-1 text-xs font-medium"
                >
                  {inspection.sheetNames.map((sheet) => (
                    <option key={sheet} value={sheet}>
                      {sheet}
                    </option>
                  ))}
                </select>
              </div>
            ) : inspection.inputFormat === 'csv' ? (
              <div className="flex items-center gap-space-75 shrink-0">
                <label htmlFor="delimiter-select" className="font-label text-label-sm text-text-secondary">
                  Delimiter
                </label>
                <select
                  id="delimiter-select"
                  value={inspection.delimiter}
                  onChange={(e) =>
                    onDelimiterOverride(e.target.value as ',' | ';' | '\t' | '|')
                  }
                  className="glass-input min-h-[36px] rounded-md px-space-100 py-1 text-xs font-medium"
                >
                  {([',', ';', '\t', '|'] as const).map((delim) => (
                    <option key={delim} value={delim}>
                      {DELIMITER_LABELS[delim]}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        </div>

        {/* Auto-detected problems strip */}
        <div data-testid="detected-issues">
          {detectedIssues.length > 0 ? (
            <div className="grid grid-cols-2 gap-space-100 sm:grid-cols-3 lg:grid-cols-5">
              {detectedIssues.map((issue) => (
                <div
                  key={issue.label}
                  className="rounded-md border border-warning/35 bg-warning-tint px-space-100 py-space-75"
                >
                  <p className="font-caption text-caption font-medium text-on-warning-tint">{issue.label}</p>
                  <p className="mt-0.5 font-mono text-title-md font-semibold tabular-nums text-text-primary">
                    {issue.count.toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-space-100 rounded-md border border-success/35 bg-success-tint px-space-200 py-space-100 text-xs text-on-success-tint">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>No structural anomalies, blanks, or duplicate rows detected in this file.</span>
            </div>
          )}
        </div>

        {/* Warnings */}
        {inspection.warnings.length > 0 && (
          <ul className="space-y-space-75" aria-label="Inspection warnings">
            {inspection.warnings.map((w, idx) => (
              <li
                key={`${w.code}-${idx}`}
                className={`flex items-start gap-space-100 rounded-md border px-space-100 py-space-75 text-xs ${
                  w.severity === 'warning'
                    ? 'border-warning/35 bg-warning-tint text-on-warning-tint'
                    : 'border-outline bg-surface-elevated text-text-secondary'
                }`}
              >
                {w.severity === 'warning' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                )}
                <span>{w.message}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-space-100 border-b border-outline pb-space-100">
          <div className="glass-segmented inline-flex rounded-lg p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={viewTab === 'preview'}
              onClick={() => setViewTab('preview')}
              className={`rounded-md px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewTab === 'preview'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Spreadsheet Grid ({Math.min(100, inspection.rows.length)} rows)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewTab === 'columns'}
              onClick={() => setViewTab('columns')}
              className={`rounded-md px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewTab === 'columns'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Column Overview ({inspection.columnCount})
            </button>
          </div>

          {viewTab === 'preview' && (
            <div className="flex flex-wrap items-center gap-space-100">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter rows..."
                  aria-label="Filter preview rows"
                  className="glass-input h-9 w-44 sm:w-52 rounded-md pl-8 pr-3 text-xs"
                />
              </div>

              <button
                type="button"
                aria-pressed={issueOnlyFilter}
                onClick={() => setIssueOnlyFilter((prev) => !prev)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-space-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  issueOnlyFilter
                    ? 'border-warning/60 bg-warning-tint text-on-warning-tint'
                    : 'border-outline bg-surface text-text-secondary hover:text-text-primary'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
                <span>Issues only</span>
              </button>
            </div>
          )}
        </div>

        {/* Bulk selection bar */}
        {viewTab === 'preview' && selectedRows.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-space-100 rounded-md border border-primary/35 bg-info-tint px-space-200 py-space-100 text-xs">
            <span className="font-mono font-semibold text-accent-light tabular-nums">
              {selectedRows.size} row{selectedRows.size === 1 ? '' : 's'} selected
            </span>
            <div className="flex flex-wrap items-center gap-space-75">
              {onTrimSelectedRows && (
                <button
                  type="button"
                  onClick={handleBulkTrim}
                  className="glass-btn-secondary inline-flex h-8 items-center gap-1.5 rounded px-space-100 font-medium cursor-pointer"
                >
                  <Eraser className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>Trim spaces</span>
                </button>
              )}
              {onDeleteRows && (
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="inline-flex h-8 items-center gap-1.5 rounded border border-error/40 bg-error-tint px-space-100 font-medium text-on-error-tint hover:opacity-90 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove rows</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedRows(new Set())}
                className="inline-flex h-8 items-center gap-1 rounded px-space-75 text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          </div>
        )}

        {/* Color legend */}
        {viewTab === 'preview' && (
          <div className="flex flex-wrap items-center justify-between gap-space-100 text-[11px] text-text-muted">
            <div className="flex flex-wrap items-center gap-space-200">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-error-tint border border-error/50" />
                <span>Invalid / Risky formula</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-warning-tint border border-warning/50" />
                <span>Needs review / Blank</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-info-tint border border-primary/40" />
                <span>Formatting cleanup suggested</span>
              </span>
            </div>
            {onEditCell && (
              <span className="inline-flex items-center gap-1 text-text-secondary">
                <Edit3 className="h-3 w-3 text-primary" aria-hidden="true" />
                <span>Double-click any cell to edit inline</span>
              </span>
            )}
          </div>
        )}

        {/* Spreadsheet Grid or Column Overview */}
        {viewTab === 'preview' ? (
          <div className="glass-table-wrap overflow-x-auto rounded-lg">
            {analyzedRows.length === 0 ? (
              <div className="p-space-400 text-center text-sm text-text-secondary">
                Headers loaded ({inspection.headers.join(', ')}), with 0 data rows.
              </div>
            ) : filteredPreviewRows.length === 0 ? (
              <div className="p-space-400 text-center text-sm text-text-secondary">
                No rows in the first 100 rows match your current filter.
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-background-secondary text-text-secondary border-b border-outline">
                  <tr>
                    <th scope="col" className="w-9 px-2.5 py-2.5 text-center border-r border-outline">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label="Select all visible rows"
                        className="h-3.5 w-3.5 rounded border-outline cursor-pointer"
                      />
                    </th>
                    <th
                      scope="col"
                      className="sticky left-0 z-10 bg-background-secondary px-3 py-2.5 font-mono font-medium text-text-muted border-r border-outline w-12 text-right"
                    >
                      #
                    </th>
                    {inspection.headers.map((header, i) => (
                      <th
                        key={`${header}-${i}`}
                        scope="col"
                        className="px-3 py-2.5 font-semibold text-text-primary whitespace-nowrap border-r border-outline-variant last:border-r-0"
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{header}</span>
                          <span className="font-mono text-[10px] font-normal text-text-muted">
                            {inspection.columnProfiles[i]?.detectedType}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant font-mono">
                  {filteredPreviewRows.map(({ row, rowIdx, isBlank, isDuplicate, cellDiagnoses }) => {
                    const isSelected = selectedRows.has(rowIdx);
                    return (
                      <tr
                        key={rowIdx}
                        className={
                          isSelected
                            ? 'bg-info-tint'
                            : isBlank
                            ? 'bg-warning-tint/60'
                            : isDuplicate
                            ? 'bg-info-tint/50'
                            : 'hover:bg-surface-elevated'
                        }
                      >
                        <td className="px-2.5 py-2 text-center border-r border-outline">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleRowSelection(rowIdx)}
                            aria-label={`Select row ${rowIdx + 1}`}
                            className="h-3.5 w-3.5 rounded border-outline cursor-pointer"
                          />
                        </td>
                        <td
                          className="sticky left-0 z-10 bg-surface px-3 py-2 text-right text-text-muted border-r border-outline tabular-nums"
                          title={isDuplicate ? 'Exact duplicate of an earlier row' : undefined}
                        >
                          <span>{rowIdx + 1}</span>
                          {isDuplicate && (
                            <span className="ml-1 font-sans text-[10px] font-semibold text-on-info-tint">
                              DUP
                            </span>
                          )}
                        </td>
                        {inspection.headers.map((_, colIdx) => {
                          const cell = row[colIdx] ?? '';
                          const diag = cellDiagnoses[colIdx];
                          const isEditing =
                            editingCell?.rowIdx === rowIdx && editingCell?.colIdx === colIdx;

                          const cellTone =
                            diag.severity === 'error'
                              ? 'bg-error-tint text-on-error-tint shadow-[inset_0_0_0_1px_rgba(244,63,94,0.35)]'
                              : diag.severity === 'warning'
                              ? 'bg-warning-tint text-on-warning-tint shadow-[inset_0_0_0_1px_rgba(245,158,11,0.35)]'
                              : diag.severity === 'info'
                              ? 'bg-info-tint text-accent-light shadow-[inset_0_0_0_1px_rgba(79,70,229,0.28)]'
                              : 'text-text-primary';

                          const tooltipText =
                            diag.severity !== 'none'
                              ? `${diag.label} — ${diag.suggestion}`
                              : cell;

                          return (
                            <td
                              key={colIdx}
                              onDoubleClick={() => {
                                if (onEditCell) {
                                  setEditingCell({ rowIdx, colIdx, draft: cell });
                                }
                              }}
                              title={tooltipText}
                              className={`max-w-[260px] px-3 py-2 border-r border-outline-variant last:border-r-0 ${
                                isEditing
                                  ? 'p-1 bg-surface-elevated'
                                  : `truncate whitespace-pre ${cellTone}`
                              } ${onEditCell ? 'cursor-text' : ''}`}
                            >
                              {isEditing ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingCell.draft}
                                  aria-label={`Edit row ${rowIdx + 1} column ${inspection.headers[colIdx]}`}
                                  onChange={(e) =>
                                    setEditingCell((prev) =>
                                      prev ? { ...prev, draft: e.target.value } : null,
                                    )
                                  }
                                  onBlur={commitCellEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      commitCellEdit();
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      setEditingCell(null);
                                    }
                                  }}
                                  className="w-full min-w-[110px] rounded border border-primary bg-surface px-2 py-1 font-mono text-xs text-text-primary focus:outline-none"
                                />
                              ) : cell === '' ? (
                                <span className="italic text-text-muted">empty</span>
                              ) : (
                                cell
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div className="glass-table-wrap overflow-x-auto rounded-lg">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-background-secondary text-text-secondary border-b border-outline">
                <tr>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Column</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Detected Type</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold text-right">Blank</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold text-right">Invalid</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold text-right">Extra Spaces</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">What Needs Fixing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {inspection.columnProfiles.map((col) => {
                  const notes: string[] = [];
                  if (col.invalidCount > 0) notes.push(`${col.invalidCount} invalid value(s)`);
                  if (col.ambiguousDateCount > 0) notes.push(`${col.ambiguousDateCount} ambiguous date(s)`);
                  if (col.whitespaceIssueCount > 0) notes.push(`${col.whitespaceIssueCount} space issue(s)`);
                  if (col.missingCount > 0) notes.push(`${col.missingCount} blank`);
                  if (col.formulaTriggerCount > 0) notes.push(`${col.formulaTriggerCount} formula risk`);
                  return (
                    <tr key={col.name} className="hover:bg-surface-elevated">
                      <td className="px-3 py-2.5 font-medium text-text-primary whitespace-nowrap">
                        {col.name}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-accent-light whitespace-nowrap">
                        {col.detectedType}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-secondary">
                        {col.missingCount}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                          col.invalidCount > 0 ? 'font-semibold text-on-error-tint' : 'text-text-secondary'
                        }`}
                      >
                        {col.invalidCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-secondary">
                        {col.whitespaceIssueCount}
                      </td>
                      <td className="px-3 py-2.5 text-text-secondary">
                        {notes.length > 0 ? (
                          <span>{notes.join(' · ')}</span>
                        ) : (
                          <span className="text-on-success-tint font-medium">Clean</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};

