import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Columns2,
  Download,
  FileJson,
  FileSpreadsheet,
  ListChecks,
} from 'lucide-react';
import {
  copyTableToClipboard,
  exportIssuesToCsv,
  exportReportToJson,
  exportRowsToXlsxBlob,
  type CleaningResult,
  type ColumnType,
} from '../lib/cleaner';
import { QualityScoreCard } from './QualityScoreCard';

interface ReviewExportPanelProps {
  result: CleaningResult;
  columnTypes?: Record<string, ColumnType>;
  destructiveApproved?: boolean;
  onChangeDestructiveApproved?: (approved: boolean) => void;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  triggerBlobDownload(new Blob([content], { type: mimeType }), filename);
}

export const ReviewExportPanel: React.FC<ReviewExportPanelProps> = ({
  result,
  columnTypes,
  destructiveApproved: controlledApproved,
  onChangeDestructiveApproved,
}) => {
  const [activeTab, setActiveTab] = useState<
    'compare' | 'cleaned' | 'changed' | 'removed' | 'issues' | 'report'
  >('compare');
  const [issueRuleFilter, setIssueRuleFilter] = useState<string>('all');
  const [internalApproved, setInternalApproved] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const destructiveApproved = controlledApproved ?? internalApproved;
  const setDestructiveApproved = onChangeDestructiveApproved ?? setInternalApproved;

  const { report, diffRows } = result;
  const requiresApproval = report.recordsRemoved > 0;
  const canDownloadCsv = !requiresApproval || destructiveApproved;

  const baseName = report.sourceFilename.replace(/\.[^/.]+$/, '') || 'dataset';
  const issues = useMemo(() => report.issues ?? [], [report.issues]);
  const issueCounts = report.issueCountsByRule ?? {};
  const merges = report.merges ?? [];
  const nearDupMerged = report.nearDuplicatesMerged ?? 0;
  const exactDupsRemoved = Math.max(0, report.duplicatesRemoved - nearDupMerged);
  const missingRuleRemoved = Math.max(
    0,
    report.recordsRemoved - report.emptyRowsRemoved - report.duplicatesRemoved,
  );

  const totalCellsCorrected = useMemo(
    () => diffRows.reduce((sum, d) => sum + d.cellChanges.length, 0),
    [diffRows],
  );

  const datesStandardizedCount = issueCounts.date_normalized ?? 0;
  const flaggedInvalidCount =
    (issueCounts.email_invalid_cleared ?? 0) +
    (issueCounts.email_invalid_flagged ?? 0) +
    (issueCounts.phone_invalid_cleared ?? 0) +
    (issueCounts.phone_invalid_flagged ?? 0) +
    (issueCounts.date_invalid_cleared ?? 0) +
    (issueCounts.date_invalid_flagged ?? 0) +
    (issueCounts.numeric_invalid_cleared ?? 0) +
    (issueCounts.numeric_invalid_flagged ?? 0) +
    report.formulaCellsEscaped;

  const remainingIssuesCount =
    report.qualityAfter.invalidCount + report.qualityAfter.duplicateRowCount;

  const changedRows = useMemo(
    () => diffRows.filter((row) => row.status === 'modified'),
    [diffRows],
  );
  const removedRows = useMemo(
    () => diffRows.filter((row) => row.status === 'removed'),
    [diffRows],
  );

  const filteredIssues =
    issueRuleFilter === 'all'
      ? issues
      : issues.filter((item) => item.rule_id === issueRuleFilter);

  const previewCleanedRows = result.rows.slice(0, 100);
  const previewOriginalRows = result.originalRows.slice(0, 100);

  // Map fixed cell lookup for green highlights inside Cleaned Output view
  const modifiedCellKeys = useMemo(() => {
    const map = new Map<number, Map<number, string>>();
    let cleanedIdx = 0;
    for (const diff of diffRows) {
      if (diff.status === 'removed') continue;
      if (diff.status === 'modified') {
        const colMap = new Map<number, string>();
        for (const ch of diff.cellChanges) {
          colMap.set(ch.columnIndex, ch.before);
        }
        map.set(cleanedIdx, colMap);
      }
      cleanedIdx += 1;
    }
    return map;
  }, [diffRows]);

  // Column-level summary for Issues tab
  const columnIssueBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const issue of issues) {
      if (issue.column === '*') continue;
      counts.set(issue.column, (counts.get(issue.column) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [issues]);

  const handleCopyTable = async () => {
    const res = await copyTableToClipboard(result.headers, result.rows, {
      formulaProtection: report.formulaInjectionProtected,
      columnTypes,
    });
    setCopyFeedback({ ok: res.ok, message: res.message });
  };

  return (
    <section id="quality-score" aria-labelledby="review-heading" className="space-y-space-200">
      {/* 1. Completion Receipt Banner & Primary Export Controls */}
      <div
        data-testid="completion-receipt"
        className="bg-surface border border-outline rounded-xl p-space-200 sm:p-space-300 space-y-space-200 shadow-xs"
      >
        <div className="flex flex-col gap-space-200 border-b border-outline pb-space-200 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-space-75">
            <div className="inline-flex items-center gap-2 text-on-success-tint font-label text-label-sm">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Cleaning Complete</span>
            </div>
            <h2
              id="review-heading"
              className="font-heading text-heading-card text-text-primary"
            >
              Your spreadsheet is ready.
            </h2>
            <p className="font-body text-body-sm text-text-secondary">
              Review what changed below, verify any removed rows, and download or copy your cleaned spreadsheet.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-space-75 shrink-0">
            <button
              type="button"
              disabled={!canDownloadCsv}
              onClick={() =>
                triggerDownload(
                  result.csvOutput,
                  `cleaned_${baseName}.csv`,
                  'text/csv;charset=utf-8',
                )
              }
              className="glass-btn-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-space-200 py-2 font-label text-label-md disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download CSV</span>
            </button>

            <button
              type="button"
              data-testid="download-xlsx"
              disabled={!canDownloadCsv}
              onClick={async () => {
                const blob = await exportRowsToXlsxBlob(result.headers, result.rows, {
                  formulaProtection: report.formulaInjectionProtected,
                  columnTypes,
                });
                triggerBlobDownload(blob, `cleaned_${baseName}.xlsx`);
              }}
              className="glass-btn-secondary inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-space-200 py-2 font-label text-label-sm disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-on-success-tint" aria-hidden="true" />
              <span>Download XLSX</span>
            </button>

            <button
              type="button"
              data-testid="copy-cleaned-table"
              disabled={!canDownloadCsv}
              onClick={() => void handleCopyTable()}
              className="glass-btn-secondary inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-space-200 py-2 font-label text-label-sm disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copyFeedback?.ok ? (
                <Check className="h-4 w-4 text-on-success-tint" aria-hidden="true" />
              ) : (
                <ClipboardCopy className="h-4 w-4 text-primary" aria-hidden="true" />
              )}
              <span>Copy Cleaned Table</span>
            </button>
          </div>
        </div>

        {/* Receipt Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-space-100">
          <div className="rounded-lg border border-outline bg-surface-elevated px-space-100 py-space-75">
            <p className="font-caption text-[11px] text-text-muted">Original rows</p>
            <p className="font-mono text-title-md font-semibold text-text-primary tabular-nums">
              {report.rowsBefore.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border border-outline bg-surface-elevated px-space-100 py-space-75">
            <p className="font-caption text-[11px] text-text-muted">Final rows</p>
            <p className="font-mono text-title-md font-semibold text-text-primary tabular-nums">
              {report.rowsAfter.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border border-outline bg-surface-elevated px-space-100 py-space-75">
            <p className="font-caption text-[11px] text-text-muted">Duplicates removed</p>
            <p className="font-mono text-title-md font-semibold text-text-primary tabular-nums">
              {report.duplicatesRemoved.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border border-outline bg-surface-elevated px-space-100 py-space-75">
            <p className="font-caption text-[11px] text-text-muted">Empty rows removed</p>
            <p className="font-mono text-title-md font-semibold text-text-primary tabular-nums">
              {report.emptyRowsRemoved.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border border-success/30 bg-success-tint px-space-100 py-space-75">
            <p className="font-caption text-[11px] text-on-success-tint">Cells corrected</p>
            <p className="font-mono text-title-md font-semibold text-on-success-tint tabular-nums">
              {totalCellsCorrected.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border border-outline bg-surface-elevated px-space-100 py-space-75">
            <p className="font-caption text-[11px] text-text-muted">Dates standardized</p>
            <p className="font-mono text-title-md font-semibold text-text-primary tabular-nums">
              {datesStandardizedCount.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border border-outline bg-surface-elevated px-space-100 py-space-75">
            <p className="font-caption text-[11px] text-text-muted">Invalid values flagged</p>
            <p className="font-mono text-title-md font-semibold text-text-primary tabular-nums">
              {flaggedInvalidCount.toLocaleString()}
            </p>
          </div>
          <div
            className={`rounded-lg border px-space-100 py-space-75 ${
              remainingIssuesCount > 0
                ? 'border-warning/35 bg-warning-tint'
                : 'border-success/30 bg-success-tint'
            }`}
          >
            <p
              className={`font-caption text-[11px] ${
                remainingIssuesCount > 0 ? 'text-on-warning-tint' : 'text-on-success-tint'
              }`}
            >
              Issues remaining
            </p>
            <p
              className={`font-mono text-title-md font-semibold tabular-nums ${
                remainingIssuesCount > 0 ? 'text-on-warning-tint' : 'text-on-success-tint'
              }`}
            >
              {remainingIssuesCount.toLocaleString()}
            </p>
          </div>
        </div>

        {/* Clipboard Feedback + Secondary Audit Downloads */}
        <div className="flex flex-wrap items-center justify-between gap-space-100 text-xs">
          <div className="min-h-[20px]">
            {copyFeedback && (
              <span
                role="status"
                className={`inline-flex items-center gap-1.5 font-medium ${
                  copyFeedback.ok ? 'text-on-success-tint' : 'text-on-error-tint'
                }`}
              >
                {copyFeedback.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{copyFeedback.message}</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-space-75">
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  result.issuesCsvOutput ?? exportIssuesToCsv(issues),
                  `issues_${baseName}.csv`,
                  'text/csv;charset=utf-8',
                )
              }
              className="glass-btn-secondary inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 py-1 font-label text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ListChecks className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Issues CSV ({issues.length})</span>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  exportReportToJson(report),
                  `report_${baseName}.json`,
                  'application/json;charset=utf-8',
                )
              }
              className="glass-btn-secondary inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 py-1 font-label text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileJson className="h-3.5 w-3.5 text-accent-light" aria-hidden="true" />
              <span>Report JSON</span>
            </button>
          </div>
        </div>

        {/* Destructive-change approval gate */}
        {requiresApproval && (
          <div className="rounded-lg border border-warning/40 bg-warning-tint p-space-200">
            <div className="flex items-start gap-space-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-on-warning-tint" aria-hidden="true" />
              <div className="space-y-space-75 text-xs text-on-warning-tint">
                <p className="font-semibold">
                  Confirm row removals before downloading or copying ({report.recordsRemoved} row(s) removed: {report.emptyRowsRemoved} blank, {exactDupsRemoved} exact duplicate, {nearDupMerged} merged, {missingRuleRemoved} missing-rule)
                </p>
                <label className="inline-flex items-center gap-2 font-medium cursor-pointer text-text-primary">
                  <input
                    type="checkbox"
                    checked={destructiveApproved}
                    onChange={(e) => setDestructiveApproved(e.target.checked)}
                    className="h-4 w-4 rounded cursor-pointer"
                  />
                  <span>
                    I reviewed the Before vs. After preview and approve exporting without those removed rows.
                  </span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Quality Score Before vs After */}
        <div className="grid grid-cols-1 gap-space-200 lg:grid-cols-2">
          <QualityScoreCard
            title="Before Cleaning"
            breakdown={report.qualityBefore}
          />
          <QualityScoreCard
            title="After Cleaning"
            breakdown={report.qualityAfter}
            comparisonScore={report.qualityBefore.score}
          />
        </div>

        {/* Color Status Key + Navigation Sub-tabs */}
        <div className="space-y-space-100 border-b border-outline pb-space-100">
          <div className="flex flex-wrap items-center gap-space-200 text-[11px] text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-success-tint border border-success/50" />
              <span>Green: Fixed cell</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-warning-tint border border-warning/50" />
              <span>Amber: Needs attention / Changed original</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-error-tint border border-error/50" />
              <span>Rose: Invalid / Removed row</span>
            </span>
          </div>

          <div className="glass-segmented inline-flex flex-wrap rounded-lg p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'compare'}
              onClick={() => setActiveTab('compare')}
              className={`inline-flex items-center gap-1.5 rounded-md px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'compare'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Side-by-Side Compare</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cleaned'}
              onClick={() => setActiveTab('cleaned')}
              className={`rounded-md px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'cleaned'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Cleaned Table ({previewCleanedRows.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'changed'}
              onClick={() => setActiveTab('changed')}
              className={`rounded-md px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'changed'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Changed Rows ({changedRows.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'removed'}
              onClick={() => setActiveTab('removed')}
              className={`rounded-md px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'removed'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Removed Rows ({removedRows.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'issues'}
              onClick={() => setActiveTab('issues')}
              className={`rounded-md px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'issues'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Audit Trail ({issues.length.toLocaleString()})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'report'}
              onClick={() => setActiveTab('report')}
              className={`rounded-md px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'report'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Rules Applied
            </button>
          </div>
        </div>

        {/* Side-by-Side Comparison */}
        {activeTab === 'compare' && (
          <div className="grid grid-cols-1 gap-space-200 xl:grid-cols-2">
            <div className="glass-table-wrap overflow-x-auto rounded-lg">
              <div className="border-b border-outline bg-background-secondary px-space-200 py-space-100 flex items-center justify-between">
                <span className="font-label text-label-sm text-text-primary">
                  Original Input ({previewOriginalRows.length} rows)
                </span>
                <span className="font-mono text-caption text-text-muted">
                  Score {report.qualityBefore.score}/100
                </span>
              </div>
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-surface-elevated text-text-secondary border-b border-outline">
                  <tr>
                    <th className="px-2.5 py-2 font-mono text-right border-r border-outline w-10">
                      #
                    </th>
                    {result.originalHeaders.map((h, i) => (
                      <th key={`${h}-${i}`} className="px-2.5 py-2 font-semibold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant font-mono">
                  {previewOriginalRows.map((row, rowIdx) => {
                    const diff = diffRows[rowIdx];
                    const isRemoved = diff?.status === 'removed';
                    return (
                      <tr
                        key={rowIdx}
                        className={
                          isRemoved
                            ? 'bg-error-tint/70 text-on-error-tint'
                            : 'hover:bg-surface-elevated'
                        }
                      >
                        <td className="px-2.5 py-1.5 text-right text-text-muted border-r border-outline tabular-nums">
                          {rowIdx + 1}
                        </td>
                        {result.originalHeaders.map((_, cIdx) => {
                          const val = row[cIdx] ?? '';
                          const wasChanged = diff?.cellChanges.some(
                            (ch) => ch.columnIndex === cIdx,
                          );
                          return (
                            <td
                              key={cIdx}
                              title={val}
                              className={`max-w-[180px] truncate px-2.5 py-1.5 whitespace-pre ${
                                isRemoved
                                  ? 'line-through text-on-error-tint'
                                  : wasChanged
                                  ? 'bg-warning-tint text-on-warning-tint'
                                  : 'text-text-secondary'
                              }`}
                            >
                              {val === '' ? <span className="italic text-text-muted">empty</span> : val}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="glass-table-wrap overflow-x-auto rounded-lg border-success/40">
              <div className="border-b border-success/25 bg-success-tint px-space-200 py-space-100 flex items-center justify-between">
                <span className="font-label text-label-sm text-on-success-tint">
                  Cleaned Output ({previewCleanedRows.length} rows)
                </span>
                <span className="font-mono text-caption font-semibold text-on-success-tint">
                  Score {report.qualityAfter.score}/100
                </span>
              </div>
              {previewCleanedRows.length === 0 ? (
                <div className="p-space-400 text-center text-sm text-text-secondary">
                  0 data rows in cleaned output.
                </div>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-surface-elevated text-text-secondary border-b border-outline">
                    <tr>
                      <th className="px-2.5 py-2 font-mono text-right border-r border-outline w-10">
                        #
                      </th>
                      {result.headers.map((h, i) => (
                        <th key={`${h}-${i}`} className="px-2.5 py-2 font-semibold whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant font-mono">
                    {previewCleanedRows.map((row, rowIdx) => {
                      const changedCols = modifiedCellKeys.get(rowIdx);
                      return (
                        <tr key={rowIdx} className="hover:bg-surface-elevated">
                          <td className="px-2.5 py-1.5 text-right text-text-muted border-r border-outline tabular-nums">
                            {rowIdx + 1}
                          </td>
                          {result.headers.map((_, cIdx) => {
                            const val = row[cIdx] ?? '';
                            const wasFixed = changedCols?.has(cIdx) ?? false;
                            return (
                              <td
                                key={cIdx}
                                title={
                                  wasFixed
                                    ? `Fixed from "${changedCols?.get(cIdx) || '(empty)'}" to "${val || '(empty)'}"`
                                    : val
                                }
                                className={`max-w-[180px] truncate px-2.5 py-1.5 whitespace-pre ${
                                  wasFixed
                                    ? 'bg-success-tint text-on-success-tint font-medium'
                                    : 'text-text-primary'
                                }`}
                              >
                                {val === '' ? <span className="italic text-text-muted">empty</span> : val}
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
          </div>
        )}

        {/* Cleaned Output Tab */}
        {activeTab === 'cleaned' && (
          <div className="glass-table-wrap overflow-x-auto rounded-lg">
            {previewCleanedRows.length === 0 ? (
              <div className="p-space-400 text-center text-sm text-text-secondary">
                0 data rows in cleaned output. Headers: {result.headers.join(', ')}
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-background-secondary text-text-secondary border-b border-outline">
                  <tr>
                    <th
                      scope="col"
                      className="sticky left-0 z-10 bg-background-secondary px-3 py-2.5 font-mono font-medium text-text-muted border-r border-outline w-12 text-right"
                    >
                      #
                    </th>
                    {result.headers.map((header, i) => (
                      <th
                        key={`${header}-${i}`}
                        scope="col"
                        className="px-3 py-2.5 font-semibold text-text-primary whitespace-nowrap"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant font-mono">
                  {previewCleanedRows.map((row, rowIdx) => {
                    const changedCols = modifiedCellKeys.get(rowIdx);
                    return (
                      <tr key={rowIdx} className="hover:bg-surface-elevated">
                        <td className="sticky left-0 z-10 bg-surface px-3 py-2 text-right text-text-muted border-r border-outline tabular-nums">
                          {rowIdx + 1}
                        </td>
                        {result.headers.map((_, colIdx) => {
                          const val = row[colIdx] ?? '';
                          const wasFixed = changedCols?.has(colIdx) ?? false;
                          return (
                            <td
                              key={colIdx}
                              className={`max-w-[260px] truncate px-3 py-2 whitespace-pre ${
                                wasFixed
                                  ? 'bg-success-tint text-on-success-tint font-medium'
                                  : 'text-text-primary'
                              }`}
                              title={val}
                            >
                              {val === '' ? (
                                <span className="italic text-text-muted">empty</span>
                              ) : (
                                val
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
        )}

        {/* Changed Rows Only Tab */}
        {activeTab === 'changed' && (
          <div className="space-y-space-100">
            {changedRows.length === 0 ? (
              <div className="glass-table-wrap rounded-lg p-space-400 text-center text-sm text-text-secondary">
                No existing cell values were modified across kept rows.
              </div>
            ) : (
              <div className="glass-table-wrap divide-y divide-outline rounded-lg">
                {changedRows.slice(0, 100).map((diff) => (
                  <div key={diff.originalRowNumber} className="p-space-200 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-text-primary tabular-nums">
                        Source Row #{diff.originalRowNumber}
                      </span>
                      <span className="font-medium text-on-success-tint">
                        {diff.cellChanges.length} cell{diff.cellChanges.length === 1 ? '' : 's'} fixed
                      </span>
                    </div>
                    <ul className="mt-1.5 space-y-1 font-mono">
                      {diff.cellChanges.map((change) => (
                        <li
                          key={change.columnIndex}
                          className="flex flex-wrap items-baseline gap-2"
                        >
                          <span className="font-semibold text-text-secondary">
                            {change.columnName}:
                          </span>
                          <span className="rounded bg-error-tint px-1.5 py-0.5 text-on-error-tint line-through">
                            {change.before || '(empty)'}
                          </span>
                          <span aria-hidden="true" className="text-text-muted">
                            →
                          </span>
                          <span className="rounded bg-success-tint px-1.5 py-0.5 text-on-success-tint font-medium">
                            {change.after || '(empty)'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Removed Rows Tab */}
        {activeTab === 'removed' && (
          <div className="space-y-space-100">
            {removedRows.length === 0 ? (
              <div className="glass-table-wrap rounded-lg p-space-400 text-center text-sm text-text-secondary">
                No rows were removed during cleaning.
              </div>
            ) : (
              <div className="glass-table-wrap divide-y divide-outline rounded-lg">
                {removedRows.slice(0, 100).map((diff) => (
                  <div key={diff.originalRowNumber} className="p-space-200 text-xs bg-error-tint/30">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-text-primary tabular-nums">
                        Original Row #{diff.originalRowNumber}
                      </span>
                      <span className="rounded bg-error-tint px-2 py-0.5 font-medium text-on-error-tint">
                        Removed · {diff.reason}
                      </span>
                    </div>
                    <p className="mt-1.5 font-mono text-text-secondary break-all">
                      {diff.beforeRow.map((c) => (c === '' ? '(blank)' : c)).join(' | ')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Issues & Merges Tab */}
        {activeTab === 'issues' && (
          <div className="space-y-space-200">
            {columnIssueBreakdown.length > 0 && (
              <div className="rounded-lg border border-outline bg-surface-elevated p-space-200 space-y-1.5">
                <h3 className="font-label text-label-sm text-text-primary">
                  Fixes &amp; Flags by Column
                </h3>
                <div className="flex flex-wrap gap-2 text-xs">
                  {columnIssueBreakdown.map(([col, cnt]) => (
                    <span
                      key={col}
                      className="rounded-md border border-outline bg-surface px-2.5 py-1 font-mono text-text-secondary"
                    >
                      <strong className="text-text-primary">{col}</strong>: {cnt}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {Object.keys(issueCounts).length > 0 && (
              <div>
                <h3 className="font-label text-label-sm text-text-primary mb-space-75">
                  Filter by Rule
                </h3>
                <div className="flex flex-wrap gap-space-75">
                  <button
                    type="button"
                    onClick={() => setIssueRuleFilter('all')}
                    className={`rounded-md border px-2.5 py-1 font-mono text-xs cursor-pointer ${
                      issueRuleFilter === 'all'
                        ? 'border-primary bg-info-tint text-accent-light font-semibold'
                        : 'border-outline bg-surface-elevated text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    all ({issues.length})
                  </button>
                  {Object.entries(issueCounts)
                    .sort((a, b) => b[1] - a[1])
                    .map(([ruleId, count]) => (
                      <button
                        key={ruleId}
                        type="button"
                        onClick={() => setIssueRuleFilter(ruleId)}
                        className={`rounded-md border px-2.5 py-1 font-mono text-xs cursor-pointer ${
                          issueRuleFilter === ruleId
                            ? 'border-primary bg-info-tint text-accent-light font-semibold'
                            : 'border-outline bg-surface-elevated text-text-secondary hover:text-text-primary'
                        }`}
                      >
                        {ruleId} ({count})
                      </button>
                    ))}
                </div>
              </div>
            )}

            {merges.length > 0 && (
              <div className="space-y-space-75">
                <h3 className="font-label text-label-sm text-text-primary">
                  Merged Duplicate Records ({merges.length})
                </h3>
                <div className="glass-table-wrap overflow-x-auto rounded-lg">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-background-secondary text-text-secondary border-b border-outline">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-semibold">Key</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Kept Row</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Merged Rows</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Blanks Filled</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Conflicts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant font-mono">
                      {merges.slice(0, 50).map((m, idx) => (
                        <tr key={`${m.keyValue}-${idx}`}>
                          <td className="px-3 py-2 text-text-primary">
                            {m.keyColumns.join(',')}: {m.keyValue}
                          </td>
                          <td className="px-3 py-2 text-text-secondary">#{m.keptRowNumber}</td>
                          <td className="px-3 py-2 text-text-muted">
                            {m.mergedRowNumbers.map((n) => `#${n}`).join(', ')}
                          </td>
                          <td className="px-3 py-2 text-on-success-tint">
                            {m.filledColumns.length > 0 ? m.filledColumns.join(', ') : '—'}
                          </td>
                          <td className="px-3 py-2 text-on-warning-tint">
                            {m.conflicts.length > 0
                              ? m.conflicts
                                  .map(
                                    (c) =>
                                      `${c.column} (kept "${c.keptValue}" vs "${c.conflictingValues.join('", "')}")`,
                                  )
                                  .join('; ')
                              : 'None'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="glass-table-wrap overflow-x-auto rounded-lg">
              {filteredIssues.length === 0 ? (
                <div className="p-space-400 text-center text-sm text-text-secondary">
                  No cleaning issues or rule triggers recorded.
                </div>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-background-secondary text-text-secondary border-b border-outline">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-semibold">Row</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Column</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Rule</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Before</th>
                      <th scope="col" className="px-3 py-2 font-semibold">After</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Level</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant font-mono">
                    {filteredIssues.slice(0, 150).map((item, idx) => (
                      <tr key={`${item.row}-${item.column}-${item.rule_id}-${idx}`}>
                        <td className="px-3 py-2 tabular-nums text-text-muted">#{item.row}</td>
                        <td className="px-3 py-2 text-text-primary">{item.column}</td>
                        <td className="px-3 py-2 text-text-secondary">{item.rule_id}</td>
                        <td className="max-w-[180px] truncate px-3 py-2 text-on-error-tint">
                          {item.original || '(empty)'}
                        </td>
                        <td className="max-w-[180px] truncate px-3 py-2 text-on-success-tint">
                          {item.new || '(empty)'}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={
                              item.severity === 'warning'
                                ? 'text-on-warning-tint font-semibold'
                                : item.severity === 'error'
                                ? 'text-on-error-tint font-semibold'
                                : 'text-text-secondary'
                            }
                          >
                            {item.severity}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            {filteredIssues.length > 150 && (
              <p className="text-xs text-text-muted">
                Showing first 150 of {filteredIssues.length.toLocaleString()} audit events. Use &ldquo;Issues CSV&rdquo; for the complete log.
              </p>
            )}
          </div>
        )}

        {/* Operations & Report Tab */}
        {activeTab === 'report' && (
          <div className="space-y-space-200">
            <div className="glass-table-wrap overflow-x-auto rounded-lg">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-background-secondary text-text-secondary border-b border-outline">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Order</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Rule</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold text-right">Cells / Rows Updated</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {report.operationsApplied.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-text-muted">
                        No cleaning rules were enabled.
                      </td>
                    </tr>
                  ) : (
                    report.operationsApplied.map((op, i) => (
                      <tr key={op.id}>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-text-muted">
                          {i + 1}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-text-primary whitespace-nowrap">
                          {op.label}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-accent-light">
                          {op.recordsAffected}
                        </td>
                        <td className="px-3 py-2.5 text-text-secondary">{op.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {report.warnings.length > 0 && (
              <div className="space-y-space-75">
                <h3 className="font-label text-label-sm text-text-primary">
                  Notes &amp; Important Reminders
                </h3>
                <ul className="space-y-space-75 text-xs">
                  {report.warnings.map((w, idx) => (
                    <li
                      key={`${w.code}-${idx}`}
                      className="flex items-start gap-2 rounded-md border border-outline bg-surface-elevated px-3 py-2 text-text-secondary"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      <span>{w.message}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
