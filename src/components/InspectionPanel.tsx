import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
  collectDatasetCellIssues,
  filterCellIssues,
  stepFlaggedIssueIndex,
  type CellHighlightCategory,
  type CellIssue,
  type DatasetInspection,
  type SupportedPhoneRegion,
} from '../lib/cleaner';
import { CellInspectorPanel } from './CellInspectorPanel';
import { DataProfilingDashboard, type GridDrilldownOptions } from './DataProfilingDashboard';

export interface InspectionPanelProps {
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
  dayFirst?: boolean;
  phoneRegion?: SupportedPhoneRegion;
  originalRows?: ReadonlyArray<ReadonlyArray<string>>;
  initialViewTab?: 'profile' | 'preview' | 'columns';
  isLoading?: boolean;
  onRequestNewUpload?: () => void;
}

const ROWS_PER_PAGE = 100;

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

function getCellHighlightClasses(
  issue: CellIssue | null,
  isActive: boolean,
): string {
  if (!issue) {
    return isActive
      ? 'bg-info-tint/45 text-text-primary ring-2 ring-inset ring-primary'
      : 'text-text-primary';
  }
  switch (issue.category) {
    case 'invalid':
      return isActive
        ? 'bg-rose-100 text-rose-950 ring-2 ring-inset ring-rose-600 font-medium'
        : 'bg-rose-50 text-rose-900 shadow-[inset_0_0_0_1px_rgba(225,29,72,0.38)]';
    case 'suspicious':
      return isActive
        ? 'bg-orange-100 text-orange-950 ring-2 ring-inset ring-orange-600 font-medium'
        : 'bg-orange-50 text-orange-950 shadow-[inset_0_0_0_1px_rgba(234,88,12,0.38)]';
    case 'missing':
      return isActive
        ? 'bg-yellow-100 text-yellow-950 ring-2 ring-inset ring-yellow-600 font-medium'
        : 'bg-yellow-50 text-yellow-950 shadow-[inset_0_0_0_1px_rgba(202,138,4,0.45)]';
  }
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
  dayFirst = true,
  phoneRegion = 'IN',
  originalRows,
  initialViewTab = 'profile',
  isLoading = false,
  onRequestNewUpload,
}) => {
  const [viewTab, setViewTab] = useState<'profile' | 'preview' | 'columns'>(initialViewTab);
  const [issueOnlyFilter, setIssueOnlyFilter] = useState<boolean>(false);
  const [issueCategoryFilter, setIssueCategoryFilter] = useState<CellHighlightCategory | 'all'>('all');
  const [columnFilter, setColumnFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [gridPage, setGridPage] = useState<number>(0);
  const [jumpRowDraft, setJumpRowDraft] = useState<string>('');
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [activeCell, setActiveCell] = useState<{
    rowIndex: number;
    colIndex: number;
  } | null>(null);
  const [editingCell, setEditingCell] = useState<{
    rowIdx: number;
    colIdx: number;
    draft: string;
  } | null>(null);

  const { problems } = inspection;
  const isPartialMetadata = inspection.rows.length === 0 && inspection.rowCount > 0;

  // Reset active selection cleanly when loading a distinct file
  useEffect(() => {
    setActiveCell(null);
    setEditingCell(null);
    setSelectedRows(new Set());
    setColumnFilter(null);
    setIssueCategoryFilter('all');
    setIssueOnlyFilter(false);
    setGridPage(0);
    setJumpRowDraft('');
  }, [inspection.filename, inspection.byteSize, inspection.selectedSheet, inspection.delimiter]);

  const diagnostics = useMemo(
    () =>
      collectDatasetCellIssues(inspection, {
        dayFirst,
        phoneRegion,
      }),
    [inspection, dayFirst, phoneRegion],
  );

  const filteredIssues = useMemo(
    () =>
      filterCellIssues(diagnostics.issues, {
        category: issueCategoryFilter,
        columnName: columnFilter,
      }),
    [diagnostics.issues, issueCategoryFilter, columnFilter],
  );

  // Precompute structural row flags (blank / exact duplicate) in one linear pass
  const rowMeta = useMemo(() => {
    const seenKeys = new Set<string>();
    return inspection.rows.map((row) => {
      const isBlank = row.every((c) => (c ?? '').trim() === '');
      const key = isBlank ? '' : row.join('\u0001');
      const isDuplicate = !isBlank && seenKeys.has(key);
      if (!isBlank) seenKeys.add(key);
      return { isBlank, isDuplicate };
    });
  }, [inspection.rows]);

  // Index flagged rows by (categoryFilter, columnFilter) so pagination + filtering stay fast across large datasets
  const columnFilterIndex = useMemo(() => {
    if (!columnFilter) return -1;
    return inspection.columnProfiles.findIndex((c) => c.name === columnFilter);
  }, [inspection.columnProfiles, columnFilter]);

  const matchingRowIndices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filterByCategory = issueCategoryFilter !== 'all';
    const filterByIssues = issueOnlyFilter || filterByCategory;

    // Fast path: full grid with no search/issue filter
    if (!q && !filterByIssues && !columnFilter) {
      return inspection.rows.map((_, idx) => idx);
    }

    const colStart = columnFilterIndex >= 0 ? columnFilterIndex : 0;
    const colEnd =
      columnFilterIndex >= 0 ? columnFilterIndex + 1 : inspection.columnProfiles.length;

    const indices: number[] = [];
    for (let rowIdx = 0; rowIdx < inspection.rows.length; rowIdx++) {
      const row = inspection.rows[rowIdx] ?? [];

      if (q) {
        const matchesSearch = row.some((c) => (c ?? '').toLowerCase().includes(q));
        if (!matchesSearch) continue;
      }

      if (filterByIssues) {
        let matchedIssue = false;
        if (!filterByCategory && !columnFilter) {
          const meta = rowMeta[rowIdx];
          if (meta?.isBlank || meta?.isDuplicate) {
            matchedIssue = true;
          }
        }
        if (!matchedIssue) {
          for (let colIdx = colStart; colIdx < colEnd; colIdx++) {
            const issue = diagnostics.inspectCell(rowIdx, colIdx);
            if (issue && (!filterByCategory || issue.category === issueCategoryFilter)) {
              matchedIssue = true;
              break;
            }
          }
        }
        if (!matchedIssue) continue;
      }

      indices.push(rowIdx);
    }
    return indices;
  }, [
    inspection.rows,
    inspection.columnProfiles.length,
    searchQuery,
    issueOnlyFilter,
    issueCategoryFilter,
    columnFilter,
    columnFilterIndex,
    rowMeta,
    diagnostics,
  ]);

  const totalPages = Math.max(1, Math.ceil(matchingRowIndices.length / ROWS_PER_PAGE));
  const safeGridPage = Math.min(gridPage, totalPages - 1);

  useEffect(() => {
    if (gridPage !== safeGridPage) {
      setGridPage(safeGridPage);
    }
  }, [gridPage, safeGridPage]);

  const visibleRowData = useMemo(() => {
    const start = safeGridPage * ROWS_PER_PAGE;
    const pageSlice = matchingRowIndices.slice(start, start + ROWS_PER_PAGE);
    return pageSlice.map((rowIdx) => {
      const row = inspection.rows[rowIdx] ?? [];
      const meta = rowMeta[rowIdx] ?? { isBlank: false, isDuplicate: false };
      const cellIssues = inspection.headers.map((_, colIdx) =>
        diagnostics.inspectCell(rowIdx, colIdx),
      );
      return {
        row,
        rowIdx,
        isBlank: meta.isBlank,
        isDuplicate: meta.isDuplicate,
        cellIssues,
      };
    });
  }, [matchingRowIndices, safeGridPage, inspection.rows, inspection.headers, rowMeta, diagnostics]);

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

  const navigateToCell = (
    rowIndex: number,
    colIndex: number,
    clearFiltersIfHidden = true,
  ) => {
    setActiveCell({ rowIndex, colIndex });
    const posInFiltered = matchingRowIndices.indexOf(rowIndex);
    if (posInFiltered !== -1) {
      setGridPage(Math.floor(posInFiltered / ROWS_PER_PAGE));
    } else if (clearFiltersIfHidden) {
      setIssueOnlyFilter(false);
      setIssueCategoryFilter('all');
      setColumnFilter(null);
      setSearchQuery('');
      setGridPage(Math.floor(rowIndex / ROWS_PER_PAGE));
    }
  };

  const handleStepIssue = (direction: 'next' | 'prev') => {
    const { nextIssue } = stepFlaggedIssueIndex(
      filteredIssues,
      activeCell ? { rowIndex: activeCell.rowIndex, columnIndex: activeCell.colIndex } : null,
      direction,
    );
    if (!nextIssue) return;
    navigateToCell(nextIssue.rowIndex, nextIssue.columnIndex, false);
  };

  const handleJumpToRowSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpRowDraft.trim(), 10);
    if (!Number.isFinite(parsed) || inspection.rows.length === 0) return;
    const clampedRowIdx = Math.max(0, Math.min(inspection.rows.length - 1, parsed - 1));

    // Focus the first flagged cell on the target row (within active column filter if set), else col 0
    let targetCol = columnFilterIndex >= 0 ? columnFilterIndex : 0;
    const colStart = columnFilterIndex >= 0 ? columnFilterIndex : 0;
    const colEnd =
      columnFilterIndex >= 0 ? columnFilterIndex + 1 : inspection.columnProfiles.length;
    for (let c = colStart; c < colEnd; c++) {
      if (diagnostics.inspectCell(clampedRowIdx, c)) {
        targetCol = c;
        break;
      }
    }
    navigateToCell(clampedRowIdx, targetCol, true);
  };

  const handleCategoryFilterClick = (nextCat: CellHighlightCategory | 'all') => {
    setIssueCategoryFilter(nextCat);
    if (nextCat !== 'all') {
      setIssueOnlyFilter(true);
    }
    setGridPage(0);
  };

  const handleOpenGridFromProfile = (opts?: GridDrilldownOptions) => {
    const nextCategory = opts?.category ?? 'all';
    const nextCol = opts?.columnName !== undefined ? opts.columnName : null;
    const nextIssuesOnly =
      opts?.issuesOnly !== undefined ? opts.issuesOnly : nextCategory !== 'all';

    setIssueCategoryFilter(nextCategory);
    setColumnFilter(nextCol);
    setIssueOnlyFilter(nextIssuesOnly);
    setSearchQuery('');
    setViewTab('preview');

    if (opts?.targetCell) {
      const { rowIndex, colIndex } = opts.targetCell;
      setActiveCell({ rowIndex, colIndex });
      // Locate page cleanly using direct row math when not filtered, or reset if target might be excluded
      if (!nextIssuesOnly && nextCategory === 'all') {
        setGridPage(Math.floor(rowIndex / ROWS_PER_PAGE));
      } else {
        setGridPage(0);
      }
    } else if (nextCategory !== 'all' || nextCol) {
      // Automatically focus first matching issue when drilling down into a column or severity bucket
      const scoped = filterCellIssues(diagnostics.issues, {
        category: nextCategory,
        columnName: nextCol,
      });
      if (scoped.length > 0) {
        setActiveCell({
          rowIndex: scoped[0].rowIndex,
          colIndex: scoped[0].columnIndex,
        });
      }
      setGridPage(0);
    } else {
      setGridPage(0);
    }
  };

  const currentIssuePosition = useMemo(() => {
    if (!activeCell) return 0;
    const idx = filteredIssues.findIndex(
      (i) => i.rowIndex === activeCell.rowIndex && i.columnIndex === activeCell.colIndex,
    );
    return idx >= 0 ? idx + 1 : 0;
  }, [filteredIssues, activeCell]);

  const activeCellDetails = useMemo(() => {
    if (!activeCell || isPartialMetadata) return null;
    const { rowIndex, colIndex } = activeCell;
    const colProfile = inspection.columnProfiles[colIndex];
    if (!colProfile || rowIndex < 0 || rowIndex >= inspection.rows.length) return null;

    const currentValue = inspection.rows[rowIndex]?.[colIndex] ?? '';
    const originalUploadedValue =
      originalRows && rowIndex < originalRows.length
        ? originalRows[rowIndex]?.[colIndex]
        : undefined;
    const issue = diagnostics.inspectCell(rowIndex, colIndex, currentValue);

    return {
      columnName: colProfile.name,
      detectedType: colProfile.detectedType,
      currentValue,
      originalUploadedValue,
      issue,
    };
  }, [activeCell, isPartialMetadata, inspection, originalRows, diagnostics]);

  const allVisibleSelected =
    visibleRowData.length > 0 &&
    visibleRowData.every((r) => selectedRows.has(r.rowIdx));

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
      setSelectedRows(new Set(visibleRowData.map((r) => r.rowIdx)));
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
    setActiveCell(null);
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
          <div className="glass-segmented inline-flex rounded-lg p-1 overflow-x-auto max-w-full" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={viewTab === 'profile'}
              onClick={() => setViewTab('profile')}
              className={`rounded-md px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewTab === 'profile'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Data Profile ({inspection.columnCount})
            </button>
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
              Spreadsheet Grid ({inspection.rowCount.toLocaleString()} rows)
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

          {viewTab === 'preview' && !isPartialMetadata && (
            <div className="flex flex-wrap items-center gap-space-100">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setGridPage(0);
                  }}
                  placeholder="Filter rows..."
                  aria-label="Filter preview rows"
                  className="glass-input h-9 w-40 sm:w-48 rounded-md pl-8 pr-3 text-xs"
                />
              </div>

              <button
                type="button"
                aria-pressed={issueOnlyFilter}
                onClick={() => {
                  const next = !issueOnlyFilter;
                  setIssueOnlyFilter(next);
                  if (!next) {
                    setIssueCategoryFilter('all');
                  }
                  setGridPage(0);
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-space-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  issueOnlyFilter
                    ? 'border-orange-400 bg-orange-50 text-orange-950'
                    : 'border-outline bg-surface text-text-secondary hover:text-text-primary'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-orange-700" aria-hidden="true" />
                <span>Issues only</span>
              </button>
            </div>
          )}
        </div>

        {/* Flagged Cell Navigator, Category Filter & Jump-to-Row Bar */}
        {viewTab === 'preview' && !isPartialMetadata && (
          <div className="space-y-space-100">
            <div
              data-testid="cell-issue-navigator"
              className="flex flex-col gap-space-100 rounded-md border border-outline bg-surface-elevated p-space-100 xl:flex-row xl:items-center xl:justify-between"
            >
              {/* Category Filter Pills (Distinct Red / Orange / Yellow + Label) */}
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filter flagged cells by severity"
              >
                <button
                  type="button"
                  aria-pressed={issueCategoryFilter === 'all'}
                  onClick={() => handleCategoryFilterClick('all')}
                  className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 text-[11px] font-medium tabular-nums cursor-pointer ${
                    issueCategoryFilter === 'all'
                      ? 'border-primary bg-info-tint text-on-info-tint'
                      : 'border-outline bg-surface text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <span>All ({diagnostics.totalIssues.toLocaleString()})</span>
                </button>
                <button
                  type="button"
                  aria-pressed={issueCategoryFilter === 'invalid'}
                  onClick={() => handleCategoryFilterClick('invalid')}
                  className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 text-[11px] font-medium tabular-nums cursor-pointer ${
                    issueCategoryFilter === 'invalid'
                      ? 'border-rose-500 bg-rose-100 text-rose-950'
                      : 'border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100'
                  }`}
                >
                  <span className="h-2 w-2 rounded-xs bg-rose-600" aria-hidden="true" />
                  <span>Invalid · Red ({diagnostics.countsByCategory.invalid.toLocaleString()})</span>
                </button>
                <button
                  type="button"
                  aria-pressed={issueCategoryFilter === 'suspicious'}
                  onClick={() => handleCategoryFilterClick('suspicious')}
                  className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 text-[11px] font-medium tabular-nums cursor-pointer ${
                    issueCategoryFilter === 'suspicious'
                      ? 'border-orange-500 bg-orange-100 text-orange-950'
                      : 'border-orange-200 bg-orange-50 text-orange-950 hover:bg-orange-100'
                  }`}
                >
                  <span className="h-2 w-2 rounded-xs bg-orange-500" aria-hidden="true" />
                  <span>
                    Suspicious · Orange ({diagnostics.countsByCategory.suspicious.toLocaleString()})
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={issueCategoryFilter === 'missing'}
                  onClick={() => handleCategoryFilterClick('missing')}
                  className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 text-[11px] font-medium tabular-nums cursor-pointer ${
                    issueCategoryFilter === 'missing'
                      ? 'border-yellow-600 bg-yellow-100 text-yellow-950'
                      : 'border-yellow-300 bg-yellow-50 text-yellow-950 hover:bg-yellow-100'
                  }`}
                >
                  <span className="h-2 w-2 rounded-xs bg-yellow-500" aria-hidden="true" />
                  <span>Missing · Yellow ({diagnostics.countsByCategory.missing.toLocaleString()})</span>
                </button>

                {columnFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setColumnFilter(null);
                      setGridPage(0);
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded border border-primary/40 bg-info-tint px-2 text-[11px] font-medium text-on-info-tint hover:opacity-90 cursor-pointer"
                  >
                    <span>Column: {columnFilter}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Prev / Next Flagged Cell + Jump to Row */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="prev-issue-btn"
                    disabled={filteredIssues.length === 0}
                    onClick={() => handleStepIssue('prev')}
                    className="glass-btn-secondary inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Previous issue</span>
                  </button>
                  <span className="font-mono text-[11px] tabular-nums text-text-secondary px-1">
                    {filteredIssues.length === 0
                      ? '0 issues'
                      : currentIssuePosition > 0
                      ? `${currentIssuePosition.toLocaleString()} / ${filteredIssues.length.toLocaleString()}`
                      : `${filteredIssues.length.toLocaleString()} flagged`}
                  </span>
                  <button
                    type="button"
                    data-testid="next-issue-btn"
                    disabled={filteredIssues.length === 0}
                    onClick={() => handleStepIssue('next')}
                    className="glass-btn-secondary inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                  >
                    <span>Next issue</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <form onSubmit={handleJumpToRowSubmit} className="inline-flex items-center gap-1">
                  <label htmlFor="jump-to-row-input" className="sr-only">
                    Jump to row number
                  </label>
                  <input
                    id="jump-to-row-input"
                    data-testid="jump-to-row-input"
                    type="number"
                    min={1}
                    max={Math.max(1, inspection.rows.length)}
                    value={jumpRowDraft}
                    onChange={(e) => setJumpRowDraft(e.target.value)}
                    placeholder="Row #"
                    className="glass-input h-7 w-20 rounded px-2 font-mono text-[11px] tabular-nums"
                  />
                  <button
                    type="submit"
                    disabled={inspection.rows.length === 0}
                    className="glass-btn-secondary inline-flex h-7 items-center rounded px-2 text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                  >
                    Jump
                  </button>
                </form>
              </div>
            </div>

            {diagnostics.isIndexedListTruncated && (
              <p className="font-mono text-[11px] text-text-muted">
                Showing exact counts across all {inspection.rowCount.toLocaleString()} rows; Prev/Next stepper indexes the first {diagnostics.maxIndexedIssues.toLocaleString()} flagged cells to keep navigation responsive.
              </p>
            )}

            {/* Selected Cell Inspection & Optional Safe Correction Panel */}
            <CellInspectorPanel
              activeCell={activeCell}
              columnName={activeCellDetails?.columnName ?? ''}
              detectedType={activeCellDetails?.detectedType ?? 'text'}
              currentValue={activeCellDetails?.currentValue ?? ''}
              originalUploadedValue={activeCellDetails?.originalUploadedValue}
              issue={activeCellDetails?.issue ?? null}
              totalIssues={diagnostics.totalIssues}
              countsByCategory={diagnostics.countsByCategory}
              filteredIssueCount={filteredIssues.length}
              currentIssuePosition={currentIssuePosition}
              canUndo={canUndo}
              onApplyValue={onEditCell}
              onStartInlineEdit={(rowIndex, colIndex) => {
                const draft = inspection.rows[rowIndex]?.[colIndex] ?? '';
                setEditingCell({ rowIdx: rowIndex, colIdx: colIndex, draft });
              }}
              onUndo={onUndo}
              onJumpToFirstIssue={() => {
                if (filteredIssues.length > 0) {
                  navigateToCell(filteredIssues[0].rowIndex, filteredIssues[0].columnIndex, false);
                } else if (diagnostics.issues.length > 0) {
                  navigateToCell(
                    diagnostics.issues[0].rowIndex,
                    diagnostics.issues[0].columnIndex,
                    true,
                  );
                }
              }}
              onPrevIssue={() => handleStepIssue('prev')}
              onNextIssue={() => handleStepIssue('next')}
            />
          </div>
        )}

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

        {/* Explicit Color Legend + Edit Hint */}
        {viewTab === 'preview' && !isPartialMetadata && (
          <div className="flex flex-wrap items-center justify-between gap-space-100 text-[11px] text-text-muted">
            <div className="flex flex-wrap items-center gap-space-200">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs border border-rose-400 bg-rose-100" aria-hidden="true" />
                <span className="text-rose-900 font-medium">Red: Invalid value</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs border border-orange-400 bg-orange-100" aria-hidden="true" />
                <span className="text-orange-950 font-medium">Orange: Suspicious / inconsistent</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs border border-yellow-500 bg-yellow-100" aria-hidden="true" />
                <span className="text-yellow-950 font-medium">Yellow: Missing value</span>
              </span>
            </div>
            {onEditCell && (
              <span className="inline-flex items-center gap-1 text-text-secondary">
                <Edit3 className="h-3 w-3 text-primary" aria-hidden="true" />
                <span>Click any cell to inspect · Double-click or Enter to edit</span>
              </span>
            )}
          </div>
        )}

        {/* Data Profile Dashboard, Spreadsheet Grid, or Column Overview */}
        {viewTab === 'profile' ? (
          <DataProfilingDashboard
            inspection={inspection}
            dayFirst={dayFirst}
            phoneRegion={phoneRegion}
            isLoading={isLoading}
            onUploadAnother={onRequestNewUpload}
            onOpenGrid={handleOpenGridFromProfile}
          />
        ) : viewTab === 'preview' ? (
          <div className="space-y-space-100">
            <div className="glass-table-wrap overflow-x-auto rounded-lg">
              {isPartialMetadata ? (
                <div className="p-space-400 text-center text-xs text-text-secondary space-y-1">
                  <p className="font-semibold text-text-primary">
                    Server API large-file mode ({inspection.rowCount.toLocaleString()} rows)
                  </p>
                  <p>
                    Row-level grid highlighting is skipped in the browser for files larger than 5 MB so memory stays bounded. Configure rules on the right and run the FastAPI cleaning job to export cleaned rows and the audit Issues CSV.
                  </p>
                </div>
              ) : inspection.rows.length === 0 ? (
                <div className="p-space-400 text-center text-sm text-text-secondary">
                  Headers loaded ({inspection.headers.join(', ')}), with 0 data rows.
                </div>
              ) : visibleRowData.length === 0 ? (
                <div className="p-space-400 text-center text-xs text-text-secondary space-y-2">
                  <p>No rows match your current filter criteria.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setIssueOnlyFilter(false);
                      setIssueCategoryFilter('all');
                      setColumnFilter(null);
                      setSearchQuery('');
                      setGridPage(0);
                    }}
                    className="text-primary font-medium hover:underline cursor-pointer"
                  >
                    Reset grid filters
                  </button>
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
                      {inspection.headers.map((header, i) => {
                        const isColFocused = columnFilter === header;
                        return (
                          <th
                            key={`${header}-${i}`}
                            scope="col"
                            className={`px-3 py-2.5 font-semibold whitespace-nowrap border-r border-outline-variant last:border-r-0 ${
                              isColFocused
                                ? 'bg-info-tint text-on-info-tint'
                                : 'text-text-primary'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span>{header}</span>
                              <span className="font-mono text-[10px] font-normal text-text-muted">
                                {inspection.columnProfiles[i]?.detectedType}
                              </span>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant font-mono">
                    {visibleRowData.map(({ row, rowIdx, isBlank, isDuplicate, cellIssues }) => {
                      const isSelected = selectedRows.has(rowIdx);
                      const isActiveRow = activeCell?.rowIndex === rowIdx;
                      return (
                        <tr
                          key={rowIdx}
                          className={
                            isSelected
                              ? 'bg-info-tint'
                              : isBlank
                              ? 'bg-yellow-50/70'
                              : isDuplicate
                              ? 'bg-info-tint/40'
                              : isActiveRow
                              ? 'bg-surface-elevated'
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
                          {inspection.headers.map((header, colIdx) => {
                            const cell = row[colIdx] ?? '';
                            const issue = cellIssues[colIdx] ?? null;
                            const isEditing =
                              editingCell?.rowIdx === rowIdx && editingCell?.colIdx === colIdx;
                            const isActiveCell =
                              activeCell?.rowIndex === rowIdx && activeCell?.colIndex === colIdx;

                            const cellTone = getCellHighlightClasses(issue, isActiveCell);

                            const tooltipText = issue
                              ? `${issue.categoryLabel} · ${issue.title}: ${issue.reason}`
                              : cell;

                            const cellAriaLabel = issue
                              ? `Row ${rowIdx + 1}, ${header}, ${issue.categoryLabel}: ${issue.title}`
                              : `Row ${rowIdx + 1}, ${header}: ${cell === '' ? 'empty' : cell}`;

                            return (
                              <td
                                key={colIdx}
                                data-cell-category={issue?.category ?? 'clean'}
                                data-row-index={rowIdx}
                                data-col-index={colIdx}
                                tabIndex={isEditing ? -1 : 0}
                                aria-label={cellAriaLabel}
                                onClick={() => {
                                  if (!isEditing) {
                                    setActiveCell({ rowIndex: rowIdx, colIndex: colIdx });
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (isEditing) return;
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setActiveCell({ rowIndex: rowIdx, colIndex: colIdx });
                                  } else if (e.key === 'F2' && onEditCell) {
                                    e.preventDefault();
                                    setActiveCell({ rowIndex: rowIdx, colIndex: colIdx });
                                    setEditingCell({ rowIdx, colIdx, draft: cell });
                                  }
                                }}
                                onDoubleClick={() => {
                                  setActiveCell({ rowIndex: rowIdx, colIndex: colIdx });
                                  if (onEditCell) {
                                    setEditingCell({ rowIdx, colIdx, draft: cell });
                                  }
                                }}
                                title={tooltipText}
                                className={`max-w-[260px] px-3 py-2 border-r border-outline-variant last:border-r-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset ${
                                  isEditing
                                    ? 'p-1 bg-surface-elevated'
                                    : `truncate whitespace-pre cursor-pointer ${cellTone}`
                                }`}
                              >
                                {isEditing ? (
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingCell.draft}
                                    aria-label={`Edit row ${rowIdx + 1} column ${header}`}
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

            {/* Windowed Pagination Bar (keeps <= 100 rows rendered in DOM) */}
            {matchingRowIndices.length > ROWS_PER_PAGE && (
              <div
                data-testid="grid-pagination-bar"
                className="flex flex-wrap items-center justify-between gap-space-100 rounded-md border border-outline bg-surface-elevated px-space-200 py-space-100 text-xs"
              >
                <span className="font-mono text-[11px] tabular-nums text-text-secondary">
                  Showing rows {(safeGridPage * ROWS_PER_PAGE + 1).toLocaleString()}–
                  {Math.min(
                    matchingRowIndices.length,
                    (safeGridPage + 1) * ROWS_PER_PAGE,
                  ).toLocaleString()}{' '}
                  of {matchingRowIndices.length.toLocaleString()}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeGridPage === 0}
                    onClick={() => setGridPage((p) => Math.max(0, p - 1))}
                    className="glass-btn-secondary inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Prev 100</span>
                  </button>
                  <span className="font-mono text-[11px] tabular-nums text-text-muted px-1">
                    Page {safeGridPage + 1} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeGridPage >= totalPages - 1}
                    onClick={() => setGridPage((p) => Math.min(totalPages - 1, p + 1))}
                    className="glass-btn-secondary inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                  >
                    <span>Next 100</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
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
                  const counts = diagnostics.countsByColumn[col.name];
                  const notes: string[] = [];
                  if (col.invalidCount > 0) notes.push(`${col.invalidCount} invalid value(s)`);
                  if (col.ambiguousDateCount > 0) notes.push(`${col.ambiguousDateCount} ambiguous date(s)`);
                  if (col.whitespaceIssueCount > 0) notes.push(`${col.whitespaceIssueCount} space issue(s)`);
                  if (col.missingCount > 0) notes.push(`${col.missingCount} blank`);
                  if (col.formulaTriggerCount > 0) notes.push(`${col.formulaTriggerCount} formula risk`);
                  return (
                    <tr key={col.name} className="hover:bg-surface-elevated">
                      <td className="px-3 py-2.5 font-medium text-text-primary whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenGridFromProfile({
                              columnName: col.name,
                              issuesOnly: (counts?.total ?? 0) > 0,
                              category: 'all',
                            })
                          }
                          className="hover:text-primary hover:underline text-left cursor-pointer"
                        >
                          {col.name}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-accent-light whitespace-nowrap">
                        {col.detectedType}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-secondary">
                        {col.missingCount}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                          col.invalidCount > 0 ? 'font-semibold text-rose-900' : 'text-text-secondary'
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
