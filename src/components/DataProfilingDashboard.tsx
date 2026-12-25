import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  BarChart3,
  Calendar,
  CheckCircle2,
  Columns3,
  CopyCheck,
  Database,
  FileWarning,
  Grid3X3,
  Hash,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  buildDatasetProfile,
  buildDatasetProfileAsync,
  type CellHighlightCategory,
  type ColumnDetailedProfile,
  type ColumnType,
  type DatasetInspection,
  type DatasetProfile,
  type SupportedPhoneRegion,
} from '../lib/cleaner';
import { QualityScoreCard } from './QualityScoreCard';

export interface GridDrilldownOptions {
  issuesOnly?: boolean;
  category?: CellHighlightCategory | 'all';
  columnName?: string | null;
  targetCell?: { rowIndex: number; colIndex: number };
}

export interface DataProfilingDashboardProps {
  inspection: DatasetInspection;
  /** Optional precomputed profile (bypasses internal calculation when provided). */
  profile?: DatasetProfile;
  /** Date interpretation hint synced with the active Standardize Dates setting. */
  dayFirst?: boolean;
  /** Default phone region synced with Normalize Phone Numbers setting. */
  phoneRegion?: SupportedPhoneRegion;
  /** Explicit loading state (e.g., while parsing a new file). */
  isLoading?: boolean;
  /** Recoverable error message if profiling or parsing failed. */
  error?: string | null;
  /** Optional navigation callbacks to connect profiling insights to grid & cleaning workflow. */
  onOpenGrid?: (options?: GridDrilldownOptions) => void;
  onUploadAnother?: () => void;
}

type ColumnFilterMode = 'all' | 'issues' | 'missing' | 'empty';
type ColumnSortKey = 'index' | 'missing' | 'unique' | 'inconsistent' | 'name';

const ASYNC_ROW_THRESHOLD = 3000;

const TYPE_META: Record<
  ColumnType,
  { label: string; color: string; tintBg: string; textTone: string }
> = {
  text: {
    label: 'Text',
    color: '#64748B',
    tintBg: 'bg-background-secondary',
    textTone: 'text-text-secondary',
  },
  integer: {
    label: 'Integer',
    color: '#4F46E5',
    tintBg: 'bg-info-tint',
    textTone: 'text-on-info-tint',
  },
  decimal: {
    label: 'Decimal',
    color: '#6366F1',
    tintBg: 'bg-info-tint',
    textTone: 'text-on-info-tint',
  },
  date: {
    label: 'Date',
    color: '#0D9488',
    tintBg: 'bg-success-tint',
    textTone: 'text-on-success-tint',
  },
  email: {
    label: 'Email',
    color: '#0284C7',
    tintBg: 'bg-info-tint',
    textTone: 'text-on-info-tint',
  },
  phone: {
    label: 'Phone',
    color: '#7C3AED',
    tintBg: 'bg-info-tint',
    textTone: 'text-accent-violet',
  },
  boolean: {
    label: 'Boolean',
    color: '#10B981',
    tintBg: 'bg-success-tint',
    textTone: 'text-on-success-tint',
  },
  mixed: {
    label: 'Mixed',
    color: '#D97706',
    tintBg: 'bg-warning-tint',
    textTone: 'text-on-warning-tint',
  },
  empty: {
    label: 'Empty',
    color: '#DC2626',
    tintBg: 'bg-error-tint',
    textTone: 'text-on-error-tint',
  },
};

function formatNumberCompact(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Number.isInteger(value)) return value.toLocaleString();
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function getColumnKeyStatPreview(col: ColumnDetailedProfile): string {
  if (col.isEmptyColumn) return 'All values blank/missing';
  if (col.numericStats) {
    return `${formatNumberCompact(col.numericStats.min)} .. ${formatNumberCompact(col.numericStats.max)} (avg ${formatNumberCompact(col.numericStats.mean)})`;
  }
  if (col.dateStats && col.dateStats.minDate) {
    return col.dateStats.minDate === col.dateStats.maxDate
      ? col.dateStats.minDate
      : `${col.dateStats.minDate} to ${col.dateStats.maxDate}`;
  }
  if (col.sampleValues.length > 0) {
    return `e.g. "${col.sampleValues[0]}"`;
  }
  return '—';
}

export const DataProfilingDashboard: React.FC<DataProfilingDashboardProps> = ({
  inspection,
  profile: externalProfile,
  dayFirst = true,
  phoneRegion = 'IN',
  isLoading = false,
  error = null,
  onOpenGrid,
  onUploadAnother,
}) => {
  const shouldComputeAsync =
    !externalProfile && inspection.rows.length > ASYNC_ROW_THRESHOLD;

  const syncProfile = useMemo(() => {
    if (externalProfile) return externalProfile;
    if (shouldComputeAsync) return null;
    return buildDatasetProfile(inspection, { dayFirst, phoneRegion });
  }, [externalProfile, shouldComputeAsync, inspection, dayFirst, phoneRegion]);

  const [asyncProfile, setAsyncProfile] = useState<DatasetProfile | null>(null);
  const [asyncError, setAsyncError] = useState<string | null>(null);
  const [isAsyncProfiling, setIsAsyncProfiling] = useState<boolean>(false);

  useEffect(() => {
    if (!shouldComputeAsync) {
      setAsyncProfile(null);
      setAsyncError(null);
      setIsAsyncProfiling(false);
      return;
    }

    const controller = new AbortController();
    setIsAsyncProfiling(true);
    setAsyncError(null);

    buildDatasetProfileAsync(inspection, {
      dayFirst,
      phoneRegion,
      signal: controller.signal,
    })
      .then((computed) => {
        if (!controller.signal.aborted) {
          setAsyncProfile(computed);
          setIsAsyncProfiling(false);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setAsyncError(
          err instanceof Error
            ? err.message
            : 'Unable to profile dataset.',
        );
        setIsAsyncProfiling(false);
      });

    return () => {
      controller.abort();
    };
  }, [shouldComputeAsync, inspection, dayFirst, phoneRegion]);

  const profile = externalProfile ?? (shouldComputeAsync ? asyncProfile : syncProfile);
  const effectiveError = error ?? asyncError;
  const effectiveLoading = isLoading || (shouldComputeAsync && isAsyncProfiling && !profile);

  const [filterMode, setFilterMode] = useState<ColumnFilterMode>('all');
  const [columnSearch, setColumnSearch] = useState<string>('');
  const [sortBy, setSortBy] = useState<ColumnSortKey>('index');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [selectedColumnName, setSelectedColumnName] = useState<string | null>(null);

  const filteredColumns = useMemo(() => {
    if (!profile) return [];
    const q = columnSearch.trim().toLowerCase();

    const matches = profile.columnProfiles.filter((col) => {
      if (filterMode === 'issues') {
        if (col.inconsistency.totalFlagged === 0 && col.detectedType !== 'mixed') {
          return false;
        }
      } else if (filterMode === 'missing') {
        if (col.missingCount === 0) return false;
      } else if (filterMode === 'empty') {
        if (!col.isEmptyColumn) return false;
      }

      if (!q) return true;
      return (
        col.name.toLowerCase().includes(q) ||
        col.detectedType.toLowerCase().includes(q)
      );
    });

    const sorted = [...matches].sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'missing':
          cmp = a.missingPercentage - b.missingPercentage || a.missingCount - b.missingCount;
          break;
        case 'unique':
          cmp = a.uniqueCount - b.uniqueCount;
          break;
        case 'inconsistent':
          cmp = a.inconsistency.totalFlagged - b.inconsistency.totalFlagged;
          break;
        case 'name':
          cmp = a.name.localeCompare(b.name);
          break;
        case 'index':
        default:
          cmp = a.index - b.index;
          break;
      }
      return sortAsc ? cmp : -cmp;
    });

    return sorted;
  }, [profile, filterMode, columnSearch, sortBy, sortAsc]);

  const selectedColumn = useMemo(() => {
    if (!profile || profile.columnProfiles.length === 0) return null;
    if (selectedColumnName) {
      const exact = profile.columnProfiles.find((c) => c.name === selectedColumnName);
      if (exact) return exact;
    }
    return filteredColumns[0] ?? profile.columnProfiles[0];
  }, [profile, selectedColumnName, filteredColumns]);

  const handleSortClick = (nextKey: ColumnSortKey) => {
    if (sortBy === nextKey) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(nextKey);
      setSortAsc(nextKey === 'index' || nextKey === 'name');
    }
  };

  if (effectiveError) {
    return (
      <section
        aria-label="Dataset profiling error"
        role="alert"
        className="rounded-lg border border-error/40 bg-error-tint p-space-300 text-on-error-tint space-y-space-100"
      >
        <div className="flex items-start gap-2.5">
          <FileWarning className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <h3 className="font-title text-title-md">Unable to build data profile</h3>
            <p className="text-xs leading-relaxed">{effectiveError}</p>
          </div>
        </div>
        {onOpenGrid && (
          <button
            type="button"
            onClick={() => onOpenGrid()}
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            <Grid3X3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View Spreadsheet Grid</span>
          </button>
        )}
      </section>
    );
  }

  if (effectiveLoading || !profile) {
    return (
      <section
        aria-label="Computing dataset profile"
        role="status"
        aria-busy="true"
        className="space-y-space-200"
      >
        <span className="sr-only">Analyzing columns, distributions, and anomalies...</span>
        <div className="grid grid-cols-2 gap-space-100 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[84px] rounded-md border border-outline bg-surface-elevated p-space-100"
            >
              <div className="h-3 w-20 rounded bg-surface-deep" />
              <div className="mt-3 h-5 w-16 rounded bg-surface-deep" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-space-200 lg:grid-cols-12">
          <div className="lg:col-span-7 h-56 rounded-md border border-outline bg-surface-elevated" />
          <div className="lg:col-span-5 h-56 rounded-md border border-outline bg-surface-elevated" />
        </div>
        <div className="h-64 rounded-md border border-outline bg-surface-elevated" />
      </section>
    );
  }

  // Empty or header-only state
  if (profile.totalColumns === 0 || profile.totalRows === 0) {
    return (
      <section
        data-testid="data-profiling-empty"
        aria-labelledby="profile-empty-heading"
        className="rounded-lg border border-outline bg-surface-elevated p-space-400 text-center space-y-space-200"
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-outline bg-surface text-primary">
          <Database className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="mx-auto max-w-lg space-y-1">
          <h3 id="profile-empty-heading" className="font-title text-title-md text-text-primary">
            {profile.totalColumns === 0
              ? 'No columns detected in this dataset'
              : 'Header row loaded — 0 data rows to profile'}
          </h3>
          <p className="text-xs text-text-secondary leading-relaxed">
            {profile.totalColumns === 0
              ? 'Upload a valid CSV or XLSX file with at least one header column and data row to view distributions, quality checks, and column statistics.'
              : `Found ${profile.totalColumns} column header${profile.totalColumns === 1 ? '' : 's'} (${profile.columnProfiles.map((c) => c.name).join(', ')}). Once rows are present, column types, missing-value percentages, duplicates, and numeric/date statistics will appear here.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {onOpenGrid && (
            <button
              type="button"
              onClick={() => onOpenGrid()}
              className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <Grid3X3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Open Spreadsheet Grid</span>
            </button>
          )}
          {onUploadAnother && (
            <button
              type="button"
              onClick={onUploadAnother}
              className="glass-btn-primary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <span>Upload CSV / XLSX</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  // Server API partial-metadata mode (>5 MB files processed server-side)
  if (profile.isPartialMetadata) {
    return (
      <section
        data-testid="data-profiling-partial"
        aria-labelledby="profile-partial-heading"
        className="space-y-space-200"
      >
        <div className="rounded-lg border border-primary/30 bg-info-tint p-space-200 text-xs text-on-info-tint space-y-1">
          <h3 id="profile-partial-heading" className="font-title text-sm font-semibold">
            Server API large-file mode ({profile.totalRows.toLocaleString()} estimated rows ·{' '}
            {profile.totalColumns} columns)
          </h3>
          <p className="leading-relaxed text-text-secondary">
            Files larger than 5 MB are streamed directly to CleanData Studio&apos;s server engine so your browser stays responsive. Header structure and inferred column types are shown below; full row-level statistics and quality before/after metrics are computed on the server when you run cleaning.
          </p>
        </div>

        <div className="glass-table-wrap overflow-x-auto rounded-lg">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-background-secondary text-text-secondary border-b border-outline">
              <tr>
                <th scope="col" className="px-3 py-2.5 font-semibold">#</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Column Header</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Detected Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {profile.columnProfiles.map((col) => (
                <tr key={col.name} className="hover:bg-surface-elevated">
                  <td className="px-3 py-2 font-mono tabular-nums text-text-muted">
                    {col.index + 1}
                  </td>
                  <td className="px-3 py-2 font-medium text-text-primary">{col.name}</td>
                  <td className="px-3 py-2 font-mono text-accent-light">
                    {TYPE_META[col.detectedType].label}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  const columnsWithMissingCount = profile.columnProfiles.filter(
    (c) => c.missingCount > 0,
  ).length;
  const issueColumnCount = profile.columnProfiles.filter(
    (c) => c.inconsistency.totalFlagged > 0 || c.detectedType === 'mixed',
  ).length;

  return (
    <section
      data-testid="data-profiling-dashboard"
      aria-labelledby="data-profile-heading"
      className="space-y-space-300"
    >
      {/* Top Context & Quick Jump Actions */}
      <div className="flex flex-col gap-space-100 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 id="data-profile-heading" className="font-title text-title-md text-text-primary">
            Dataset Profile &amp; Health Summary
          </h3>
          <p className="mt-0.5 text-xs text-text-secondary">
            {profile.qualitySummary.headline}
          </p>
        </div>

        {onOpenGrid && (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenGrid({ issuesOnly: false, category: 'all', columnName: null })}
              className="glass-btn-secondary inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <Grid3X3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Edit in Grid</span>
            </button>
            {profile.cellIssueSummary.total > 0 && (
              <button
                type="button"
                onClick={() => onOpenGrid({ issuesOnly: true, category: 'all', columnName: null })}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-orange-300 bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-950 hover:bg-orange-100 cursor-pointer whitespace-nowrap"
              >
                <AlertTriangle className="h-3.5 w-3.5 text-orange-700" aria-hidden="true" />
                <span>Review {profile.cellIssueSummary.total.toLocaleString()} Flagged Cells</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Consistent Cell-Level Diagnostic Breakdown Bar */}
      {profile.cellIssueSummary.total > 0 && (
        <div
          data-testid="profile-cell-issue-summary"
          className="flex flex-wrap items-center justify-between gap-space-100 rounded-md border border-outline bg-surface px-space-200 py-space-100 text-xs"
        >
          <span className="font-medium text-text-secondary">
            Cell-level highlights ({profile.cellIssueSummary.total.toLocaleString()} flagged cells):
          </span>
          <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
            {onOpenGrid ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onOpenGrid({ category: 'invalid', issuesOnly: true, columnName: null })
                  }
                  className="inline-flex items-center gap-1.5 rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-900 hover:bg-rose-100 cursor-pointer"
                >
                  <span className="h-2 w-2 rounded-xs bg-rose-600" aria-hidden="true" />
                  <span>Invalid (Red): {profile.cellIssueSummary.invalid.toLocaleString()}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenGrid({ category: 'suspicious', issuesOnly: true, columnName: null })
                  }
                  className="inline-flex items-center gap-1.5 rounded border border-orange-300 bg-orange-50 px-2 py-1 text-[11px] font-medium text-orange-950 hover:bg-orange-100 cursor-pointer"
                >
                  <span className="h-2 w-2 rounded-xs bg-orange-500" aria-hidden="true" />
                  <span>Suspicious (Orange): {profile.cellIssueSummary.suspicious.toLocaleString()}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenGrid({ category: 'missing', issuesOnly: true, columnName: null })
                  }
                  className="inline-flex items-center gap-1.5 rounded border border-yellow-400 bg-yellow-50 px-2 py-1 text-[11px] font-medium text-yellow-950 hover:bg-yellow-100 cursor-pointer"
                >
                  <span className="h-2 w-2 rounded-xs bg-yellow-500" aria-hidden="true" />
                  <span>Missing (Yellow): {profile.cellIssueSummary.missing.toLocaleString()}</span>
                </button>
              </>
            ) : (
              <>
                <span className="text-rose-900">
                  Invalid: {profile.cellIssueSummary.invalid.toLocaleString()}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-orange-950">
                  Suspicious: {profile.cellIssueSummary.suspicious.toLocaleString()}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-yellow-950">
                  Missing: {profile.cellIssueSummary.missing.toLocaleString()}
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {/* 1. Executive KPI Strip (Tabular Numerals, Single Elevation) */}
      <div
        data-testid="profile-kpi-grid"
        className="grid grid-cols-2 gap-space-100 sm:grid-cols-3 lg:grid-cols-6"
      >
        <div className="rounded-md border border-outline bg-surface p-space-100">
          <div className="flex items-center justify-between gap-1 text-text-secondary">
            <span className="font-caption text-caption">Total Rows</span>
            <Database className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-title-md font-semibold tabular-nums text-text-primary">
            {profile.totalRows.toLocaleString()}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-text-muted">
            {profile.totalCells.toLocaleString()} total cells
          </p>
        </div>

        <div className="rounded-md border border-outline bg-surface p-space-100">
          <div className="flex items-center justify-between gap-1 text-text-secondary">
            <span className="font-caption text-caption">Columns</span>
            <Columns3 className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-title-md font-semibold tabular-nums text-text-primary">
            {profile.totalColumns.toLocaleString()}
          </p>
          <p
            className={`mt-0.5 font-mono text-[11px] tabular-nums ${
              profile.emptyColumnCount > 0
                ? 'font-medium text-on-error-tint'
                : 'text-text-muted'
            }`}
          >
            {profile.emptyColumnCount > 0
              ? `${profile.emptyColumnCount} completely empty`
              : '0 empty columns'}
          </p>
        </div>

        <div className="rounded-md border border-outline bg-surface p-space-100">
          <div className="flex items-center justify-between gap-1 text-text-secondary">
            <span className="font-caption text-caption">Missing Values</span>
            <FileWarning className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          </div>
          <p
            className={`mt-1 font-mono text-title-md font-semibold tabular-nums ${
              profile.missingCells > 0 ? 'text-on-warning-tint' : 'text-text-primary'
            }`}
          >
            {profile.missingCells.toLocaleString()}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-text-muted">
            {profile.missingPercentage}% of all cells
          </p>
        </div>

        <div className="rounded-md border border-outline bg-surface p-space-100">
          <div className="flex items-center justify-between gap-1 text-text-secondary">
            <span className="font-caption text-caption">Duplicate Rows</span>
            <CopyCheck className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          </div>
          <p
            className={`mt-1 font-mono text-title-md font-semibold tabular-nums ${
              profile.duplicateRowCount > 0 ? 'text-on-warning-tint' : 'text-text-primary'
            }`}
          >
            {profile.duplicateRowCount.toLocaleString()}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-text-muted">
            {profile.duplicateRowPercentage}% · {profile.emptyRowCount} blank row(s)
          </p>
        </div>

        <div className="rounded-md border border-outline bg-surface p-space-100">
          <div className="flex items-center justify-between gap-1 text-text-secondary">
            <span className="font-caption text-caption">Inconsistent</span>
            <AlertTriangle className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          </div>
          <p
            className={`mt-1 font-mono text-title-md font-semibold tabular-nums ${
              profile.inconsistentValueCount > 0
                ? 'text-on-error-tint'
                : 'text-text-primary'
            }`}
          >
            {profile.inconsistentValueCount.toLocaleString()}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-text-muted">
            {profile.columnsWithInconsistencies} column(s) affected
          </p>
        </div>

        <div className="rounded-md border border-outline bg-surface p-space-100">
          <div className="flex items-center justify-between gap-1 text-text-secondary">
            <span className="font-caption text-caption">Quality Score</span>
            <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          </div>
          <p
            className={`mt-1 font-mono text-title-md font-semibold tabular-nums ${
              profile.qualitySummary.status === 'ready'
                ? 'text-on-success-tint'
                : profile.qualitySummary.status === 'review'
                ? 'text-on-warning-tint'
                : 'text-on-error-tint'
            }`}
          >
            {profile.qualitySummary.score} / 100
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-text-secondary">
            {profile.qualitySummary.statusLabel}
          </p>
        </div>
      </div>

      {/* Empty Columns & Mixed-Type Callout Banner (only when detected) */}
      {(profile.emptyColumnCount > 0 || profile.mixedTypeColumns.length > 0) && (
        <div className="rounded-md border border-warning/35 bg-warning-tint px-space-200 py-space-100 text-xs text-on-warning-tint space-y-1">
          {profile.emptyColumnCount > 0 && (
            <p>
              <strong className="font-semibold">
                {profile.emptyColumnCount} empty column{profile.emptyColumnCount === 1 ? '' : 's'} detected:
              </strong>{' '}
              <span className="font-mono">{profile.emptyColumns.join(', ')}</span> — contains only blanks or missing placeholders.
            </p>
          )}
          {profile.mixedTypeColumns.length > 0 && (
            <p>
              <strong className="font-semibold">
                {profile.mixedTypeColumns.length} mixed-type column
                {profile.mixedTypeColumns.length === 1 ? '' : 's'} detected:
              </strong>{' '}
              <span className="font-mono">{profile.mixedTypeColumns.join(', ')}</span> — click any column below to inspect dominant vs minority types.
            </p>
          )}
        </div>
      )}

      {/* 2. Visualizations Row: Column Type Mix + Completeness Bars + Overall Quality Score Card */}
      <div className="grid grid-cols-1 gap-space-200 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 rounded-lg border border-outline bg-surface p-space-200 space-y-space-200">
          {/* Detected Data Types Horizontal Stacked Chart */}
          <div className="space-y-space-100">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
                <h4 className="font-label text-label-sm text-text-primary">
                  Detected Column Data Types
                </h4>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-text-muted">
                {profile.totalColumns} columns total
              </span>
            </div>

            <div
              role="img"
              aria-label={`Column type distribution: ${profile.typeBreakdown
                .map((t) => `${t.count} ${TYPE_META[t.type].label}`)
                .join(', ')}`}
              className="flex h-3 w-full overflow-hidden rounded-sm bg-background-secondary"
            >
              {profile.typeBreakdown.map((item) => (
                <div
                  key={item.type}
                  style={{
                    width: `${Math.max(item.percentage, 3)}%`,
                    backgroundColor: TYPE_META[item.type].color,
                  }}
                  title={`${TYPE_META[item.type].label}: ${item.count} (${item.percentage}%)`}
                />
              ))}
            </div>

            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
              {profile.typeBreakdown.map((item) => (
                <li key={item.type} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: TYPE_META[item.type].color }}
                    aria-hidden="true"
                  />
                  <span className="font-medium text-text-primary">
                    {TYPE_META[item.type].label}
                  </span>
                  <span className="font-mono tabular-nums text-text-muted">
                    {item.count} ({item.percentage}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Column Completeness & Anomaly Bars */}
          <div className="border-t border-outline pt-space-200 space-y-space-100">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-label text-label-sm text-text-primary">
                Column Completeness &amp; Validity Overview
              </h4>
              <span className="font-caption text-[11px] text-text-muted">
                Click a column bar to inspect details
              </span>
            </div>

            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {profile.columnProfiles.map((col) => {
                const isSelected = selectedColumn?.name === col.name;
                const nonMissingPct = col.completenessPercentage;
                const cleanValidPct =
                  col.totalRows > 0
                    ? Math.max(
                        0,
                        Math.round(
                          ((col.totalRows - col.missingCount - col.invalidCount) /
                            col.totalRows) *
                            1000,
                        ) / 10,
                      )
                    : 0;
                const invalidPct = Math.max(0, nonMissingPct - cleanValidPct);

                return (
                  <button
                    key={col.name}
                    type="button"
                    onClick={() => setSelectedColumnName(col.name)}
                    aria-pressed={isSelected}
                    className={`w-full rounded-md border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-info-tint/50'
                        : 'border-transparent hover:border-outline hover:bg-surface-elevated'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-text-primary truncate">
                          {col.name}
                        </span>
                        <span className={`font-mono text-[11px] ${TYPE_META[col.detectedType].textTone}`}>
                          {TYPE_META[col.detectedType].label}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-text-secondary shrink-0">
                        {col.completenessPercentage}% present
                        {col.inconsistency.totalFlagged > 0
                          ? ` · ${col.inconsistency.totalFlagged} flagged`
                          : ''}
                      </span>
                    </div>

                    <div
                      className="mt-1 flex h-2 w-full overflow-hidden rounded-xs bg-surface-deep"
                      aria-hidden="true"
                    >
                      {cleanValidPct > 0 && (
                        <div
                          className="bg-success"
                          style={{ width: `${Math.min(100, cleanValidPct)}%` }}
                        />
                      )}
                      {invalidPct > 0 && (
                        <div
                          className="bg-warning"
                          style={{ width: `${Math.min(100 - cleanValidPct, invalidPct)}%` }}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quality Summary Card (Reused Existing Component) */}
        <div className="lg:col-span-5">
          <QualityScoreCard
            title="Overall Quality Summary"
            breakdown={profile.qualitySummary.breakdown}
          />
        </div>
      </div>

      {/* 3. Per-Column Profiling Explorer (Sortable Table + Deep Column Inspector) */}
      <div className="space-y-space-200">
        <div className="flex flex-col gap-space-100 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter profiled columns">
            {(
              [
                { id: 'all', label: `All (${profile.totalColumns})` },
                { id: 'issues', label: `Inconsistent / Mixed (${issueColumnCount})` },
                { id: 'missing', label: `Has Missing (${columnsWithMissingCount})` },
                { id: 'empty', label: `Empty (${profile.emptyColumnCount})` },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                aria-pressed={filterMode === btn.id}
                onClick={() => setFilterMode(btn.id)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  filterMode === btn.id
                    ? 'border-primary bg-info-tint text-on-info-tint'
                    : 'border-outline bg-surface text-text-secondary hover:text-text-primary'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={columnSearch}
              onChange={(e) => setColumnSearch(e.target.value)}
              placeholder="Search column or type..."
              aria-label="Filter profiled columns"
              className="glass-input h-9 w-full sm:w-56 rounded-md pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-space-200 lg:grid-cols-12 items-start">
          {/* Left 7 Cols: Sortable Per-Column Profiling Table */}
          <div className="lg:col-span-7 glass-table-wrap overflow-x-auto rounded-lg">
            {filteredColumns.length === 0 ? (
              <div className="p-space-300 text-center text-xs text-text-secondary space-y-2">
                <p>No columns match the current filter criteria.</p>
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('all');
                    setColumnSearch('');
                  }}
                  className="text-primary hover:underline font-medium cursor-pointer"
                >
                  Reset column filters
                </button>
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-background-secondary text-text-secondary border-b border-outline">
                  <tr>
                    <th
                      scope="col"
                      aria-sort={
                        sortBy === 'name'
                          ? sortAsc
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="px-3 py-2.5 font-semibold"
                    >
                      <button
                        type="button"
                        onClick={() => handleSortClick('name')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer"
                      >
                        <span>Column</span>
                        <ArrowDownUp className="h-3 w-3 text-text-muted" aria-hidden="true" />
                      </button>
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      Type
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold text-right">
                      Non-Empty
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortBy === 'missing'
                          ? sortAsc
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="px-3 py-2.5 font-semibold text-right"
                    >
                      <button
                        type="button"
                        onClick={() => handleSortClick('missing')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer"
                      >
                        <span>Missing</span>
                        <ArrowDownUp className="h-3 w-3 text-text-muted" aria-hidden="true" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortBy === 'unique'
                          ? sortAsc
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="px-3 py-2.5 font-semibold text-right"
                    >
                      <button
                        type="button"
                        onClick={() => handleSortClick('unique')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer"
                      >
                        <span>Unique</span>
                        <ArrowDownUp className="h-3 w-3 text-text-muted" aria-hidden="true" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortBy === 'inconsistent'
                          ? sortAsc
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="px-3 py-2.5 font-semibold text-right"
                    >
                      <button
                        type="button"
                        onClick={() => handleSortClick('inconsistent')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer"
                      >
                        <span>Flagged</span>
                        <ArrowDownUp className="h-3 w-3 text-text-muted" aria-hidden="true" />
                      </button>
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      Range / Sample
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {filteredColumns.map((col) => {
                    const isSelected = selectedColumn?.name === col.name;
                    const typeInfo = TYPE_META[col.detectedType];

                    return (
                      <tr
                        key={col.name}
                        className={
                          isSelected
                            ? 'bg-info-tint/60'
                            : 'hover:bg-surface-elevated'
                        }
                      >
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedColumnName(col.name)}
                            aria-current={isSelected ? 'true' : undefined}
                            className="font-semibold text-text-primary hover:text-primary text-left cursor-pointer"
                          >
                            {col.name}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap font-mono">
                          <span className={typeInfo.textTone}>{typeInfo.label}</span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-primary">
                          {col.nonEmptyCount.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-secondary">
                          {col.missingCount.toLocaleString()}{' '}
                          <span className="text-text-muted">({col.missingPercentage}%)</span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-secondary">
                          {col.uniqueCount.toLocaleString()}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                            col.cellIssues.total > 0
                              ? 'font-semibold text-rose-900'
                              : 'text-text-muted'
                          }`}
                        >
                          {onOpenGrid && col.cellIssues.total > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenGrid({
                                  columnName: col.name,
                                  issuesOnly: true,
                                  category: 'all',
                                })
                              }
                              title={`Inspect ${col.cellIssues.total} flagged cell(s) in ${col.name}`}
                              className="inline-flex items-center gap-1 text-rose-800 hover:underline cursor-pointer"
                            >
                              <span>{col.cellIssues.total.toLocaleString()}</span>
                            </button>
                          ) : (
                            col.cellIssues.total.toLocaleString()
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-text-secondary max-w-[200px] truncate">
                          {getColumnKeyStatPreview(col)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Right 5 Cols: Deep Single-Column Inspector */}
          {selectedColumn && (
            <aside
              data-testid="column-detail-inspector"
              aria-label={`Detailed profile for column ${selectedColumn.name}`}
              className="lg:col-span-5 rounded-lg border border-outline bg-surface p-space-200 space-y-space-200"
            >
              <div className="border-b border-outline pb-space-100">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="font-title text-title-md text-text-primary truncate">
                      {selectedColumn.name}
                    </h4>
                    <p className="mt-0.5 font-mono text-xs text-text-secondary">
                      <span className={`font-semibold ${TYPE_META[selectedColumn.detectedType].textTone}`}>
                        {TYPE_META[selectedColumn.detectedType].label}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">Column #{selectedColumn.index + 1}</span>
                      {selectedColumn.isEmptyColumn && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-semibold text-on-error-tint">Empty column</span>
                        </>
                      )}
                    </p>
                  </div>
                  {onOpenGrid && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenGrid({
                          columnName: selectedColumn.name,
                          issuesOnly: selectedColumn.cellIssues.total > 0,
                          category: 'all',
                        })
                      }
                      className="glass-btn-secondary inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium shrink-0 cursor-pointer"
                    >
                      <Grid3X3 className="h-3 w-3 text-primary" aria-hidden="true" />
                      <span>Open in Grid</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Completeness & Cardinality Counts */}
              <dl className="grid grid-cols-3 gap-space-100 border-b border-outline pb-space-200 text-xs">
                <div>
                  <dt className="text-text-muted">Non-empty</dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-text-primary">
                    {selectedColumn.nonEmptyCount.toLocaleString()}
                  </dd>
                  <dd className="font-mono text-[11px] tabular-nums text-text-muted">
                    {selectedColumn.completenessPercentage}%
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">Missing</dt>
                  <dd
                    className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                      selectedColumn.missingCount > 0
                        ? 'text-on-warning-tint'
                        : 'text-text-primary'
                    }`}
                  >
                    {selectedColumn.missingCount.toLocaleString()}
                  </dd>
                  <dd className="font-mono text-[11px] tabular-nums text-text-muted">
                    {selectedColumn.missingPercentage}%
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">Unique values</dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-text-primary">
                    {selectedColumn.uniqueCount.toLocaleString()}
                  </dd>
                  <dd className="font-mono text-[11px] tabular-nums text-text-muted">
                    {selectedColumn.uniquenessPercentage}% distinct
                  </dd>
                </div>
              </dl>

              {/* Numeric Statistics Block */}
              {selectedColumn.numericStats && (
                <div className="border-b border-outline pb-space-200 space-y-space-100">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Hash className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      <h5 className="font-label text-label-sm text-text-primary">
                        Numeric Statistics
                        {selectedColumn.numericStats.isSubsetOfMixed
                          ? ' (Numeric Subset)'
                          : ''}
                      </h5>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-text-muted">
                      n = {selectedColumn.numericStats.count.toLocaleString()}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 rounded-md bg-surface-elevated p-space-100 text-xs">
                    <div>
                      <dt className="text-text-muted">Minimum</dt>
                      <dd className="font-mono font-semibold tabular-nums text-text-primary">
                        {formatNumberCompact(selectedColumn.numericStats.min)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-muted">Maximum</dt>
                      <dd className="font-mono font-semibold tabular-nums text-text-primary">
                        {formatNumberCompact(selectedColumn.numericStats.max)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-muted">Mean</dt>
                      <dd className="font-mono font-semibold tabular-nums text-text-primary">
                        {formatNumberCompact(selectedColumn.numericStats.mean)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-muted">Median</dt>
                      <dd className="font-mono font-semibold tabular-nums text-text-primary">
                        {formatNumberCompact(selectedColumn.numericStats.median)}
                      </dd>
                    </div>
                  </dl>
                  {selectedColumn.numericStats.nonNumericCount > 0 && (
                    <p className="font-mono text-[11px] text-on-warning-tint">
                      {selectedColumn.numericStats.nonNumericCount.toLocaleString()} non-numeric value(s) excluded from numeric calculations.
                    </p>
                  )}
                </div>
              )}

              {/* Date Range Statistics Block */}
              {selectedColumn.dateStats && (
                <div className="border-b border-outline pb-space-200 space-y-space-100">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      <h5 className="font-label text-label-sm text-text-primary">
                        Date Range Statistics
                        {selectedColumn.dateStats.isSubsetOfMixed ? ' (Date Subset)' : ''}
                      </h5>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-text-muted">
                      {selectedColumn.dateStats.validCount.toLocaleString()} valid
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 rounded-md bg-surface-elevated p-space-100 text-xs">
                    <div>
                      <dt className="text-text-muted">Earliest Date</dt>
                      <dd className="font-mono font-semibold tabular-nums text-text-primary">
                        {selectedColumn.dateStats.minDate || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-muted">Latest Date</dt>
                      <dd className="font-mono font-semibold tabular-nums text-text-primary">
                        {selectedColumn.dateStats.maxDate || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-muted">Calendar Span</dt>
                      <dd className="font-mono font-semibold tabular-nums text-text-primary">
                        {selectedColumn.dateStats.spanDays.toLocaleString()} days
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-muted">Ambiguous / Invalid</dt>
                      <dd className="font-mono font-semibold tabular-nums text-text-primary">
                        {selectedColumn.dateStats.ambiguousCount} /{' '}
                        {selectedColumn.dateStats.invalidCount}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {/* Cell Type Composition (Helpful for Mixed or Multi-format Columns) */}
              {selectedColumn.cellTypeDistribution.length > 1 && (
                <div className="border-b border-outline pb-space-200 space-y-1.5">
                  <h5 className="font-label text-label-sm text-text-primary">
                    Observed Cell Types
                  </h5>
                  <ul className="space-y-1 text-xs">
                    {selectedColumn.cellTypeDistribution.map((entry) => (
                      <li
                        key={entry.type}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="text-text-secondary">
                          {TYPE_META[entry.type].label}
                        </span>
                        <span className="font-mono tabular-nums text-text-primary">
                          {entry.count.toLocaleString()}{' '}
                          <span className="text-text-muted">({entry.percentage}%)</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Potentially Inconsistent Values & Flagged Cell Drilldown */}
              <div className="border-b border-outline pb-space-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h5 className="font-label text-label-sm text-text-primary">
                    Flagged Cells &amp; Anomalies
                  </h5>
                  <span className="font-mono text-[11px] tabular-nums text-text-muted">
                    {selectedColumn.cellIssues.total.toLocaleString()} total
                  </span>
                </div>

                {selectedColumn.cellIssues.total > 0 && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
                    <span className="text-rose-800">
                      Red: {selectedColumn.cellIssues.invalid.toLocaleString()}
                    </span>
                    <span className="text-orange-900">
                      Orange: {selectedColumn.cellIssues.suspicious.toLocaleString()}
                    </span>
                    <span className="text-yellow-900">
                      Yellow: {selectedColumn.cellIssues.missing.toLocaleString()}
                    </span>
                  </div>
                )}

                {selectedColumn.inconsistency.reasons.length === 0 &&
                selectedColumn.cellIssues.total === 0 ? (
                  <p className="flex items-center gap-1.5 text-xs text-on-success-tint">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>No cell-level anomalies or missing values detected.</span>
                  </p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {selectedColumn.inconsistency.reasons.length > 0 && (
                      <ul className="space-y-1 text-text-secondary list-disc pl-4">
                        {selectedColumn.inconsistency.reasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    )}

                    {selectedColumn.cellIssues.sampleIssues.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-medium text-text-muted">
                          Click an issue to jump directly to its cell:
                        </p>
                        <ul className="space-y-1">
                          {selectedColumn.cellIssues.sampleIssues.map((issue) => {
                            const toneClass =
                              issue.category === 'invalid'
                                ? 'border-rose-200 bg-rose-50/80 text-rose-900 hover:bg-rose-100'
                                : issue.category === 'suspicious'
                                ? 'border-orange-200 bg-orange-50/80 text-orange-950 hover:bg-orange-100'
                                : 'border-yellow-300 bg-yellow-50/80 text-yellow-950 hover:bg-yellow-100';

                            return (
                              <li key={issue.id}>
                                {onOpenGrid ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenGrid({
                                        columnName: selectedColumn.name,
                                        category: 'all',
                                        issuesOnly: false,
                                        targetCell: {
                                          rowIndex: issue.rowIndex,
                                          colIndex: issue.columnIndex,
                                        },
                                      })
                                    }
                                    className={`w-full rounded border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${toneClass}`}
                                  >
                                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                                      <span className="font-semibold">
                                        Row #{issue.rowNumber} · {issue.categoryLabel}
                                      </span>
                                      <span className="truncate max-w-[140px] opacity-85">
                                        {issue.originalValue === '' ? '(empty)' : issue.originalValue}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 text-[11px] truncate opacity-90">
                                      {issue.title}
                                    </p>
                                  </button>
                                ) : (
                                  <div className={`rounded border px-2.5 py-1.5 ${toneClass}`}>
                                    <span className="font-mono text-[11px] font-semibold">
                                      Row #{issue.rowNumber} · {issue.title}
                                    </span>
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Most Frequent / Sample Values */}
              <div className="space-y-1.5">
                <h5 className="font-label text-label-sm text-text-primary">
                  Top Values &amp; Samples
                </h5>
                {selectedColumn.topValues.length === 0 ? (
                  <p className="text-xs text-text-muted">
                    No non-missing values recorded in this column.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {selectedColumn.topValues.map((item) => (
                      <li key={item.value} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-text-primary truncate">
                            {item.value}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-text-muted shrink-0">
                            {item.count.toLocaleString()} ({item.percentage}%)
                          </span>
                        </div>
                        <div
                          className="h-1.5 w-full overflow-hidden rounded-xs bg-surface-deep"
                          aria-hidden="true"
                        >
                          <div
                            className="h-full bg-primary/70"
                            style={{ width: `${Math.min(100, Math.max(4, item.percentage))}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>
          )}
        </div>
      </div>
    </section>
  );
};
