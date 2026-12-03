import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Columns2,
  Download,
  FileJson,
  FileSpreadsheet,
  ListChecks,
} from 'lucide-react';
import {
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
    'cleaned' | 'compare' | 'diff' | 'issues' | 'report'
  >('compare');
  const [diffFilter, setDiffFilter] = useState<'all' | 'modified' | 'removed'>('all');
  const [issueRuleFilter, setIssueRuleFilter] = useState<string>('all');
  const [internalApproved, setInternalApproved] = useState(false);

  const destructiveApproved = controlledApproved ?? internalApproved;
  const setDestructiveApproved = onChangeDestructiveApproved ?? setInternalApproved;

  const { report, diffRows } = result;
  const requiresApproval = report.recordsRemoved > 0;
  const canDownloadCsv = !requiresApproval || destructiveApproved;

  const baseName = report.sourceFilename.replace(/\.[^/.]+$/, '') || 'dataset';
  const issues = report.issues ?? [];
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

  const filteredDiffRows = diffRows.filter((row) => {
    if (diffFilter === 'all') return row.status !== 'unchanged';
    return row.status === diffFilter;
  });

  const filteredIssues =
    issueRuleFilter === 'all'
      ? issues
      : issues.filter((item) => item.rule_id === issueRuleFilter);

  const previewCleanedRows = result.rows.slice(0, 100);
  const previewOriginalRows = result.originalRows.slice(0, 100);

  return (
    <section id="quality-score" aria-labelledby="review-heading" className="space-y-space-200">
      <div className="bg-surface border border-outline rounded-md p-space-200 sm:p-space-300 space-y-space-200">
        {/* Header + Export buttons */}
        <div className="flex flex-col gap-space-100 border-b border-outline pb-space-200 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2
              id="review-heading"
              className="font-title text-title-md text-text-primary"
            >
              Cleaned results, diff &amp; export
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-space-100 gap-y-space-25 font-mono text-mono-sm text-text-secondary tabular-nums">
              <span>Rows: {report.rowsBefore} → {report.rowsAfter}</span>
              <span aria-hidden="true">·</span>
              <span>Cells corrected: {totalCellsCorrected.toLocaleString()}</span>
              <span aria-hidden="true">·</span>
              <span>Rows removed: {report.recordsRemoved.toLocaleString()}</span>
              <span aria-hidden="true">·</span>
              <span>Audit events: {issues.length.toLocaleString()}</span>
              <span aria-hidden="true">·</span>
              <span>Formula-escaped: {report.formulaCellsEscaped}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-space-75 shrink-0">
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  exportReportToJson(report),
                  `report_${baseName}.json`,
                  'application/json;charset=utf-8',
                )
              }
              className="glass-btn-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded px-space-100 py-1.5 font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileJson className="h-3.5 w-3.5 text-accent-light" aria-hidden="true" />
              <span>Report JSON</span>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  result.issuesCsvOutput ?? exportIssuesToCsv(issues),
                  `issues_${baseName}.csv`,
                  'text/csv;charset=utf-8',
                )
              }
              className="glass-btn-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded px-space-100 py-1.5 font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ListChecks className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Issues CSV</span>
            </button>

            <button
              type="button"
              disabled={!canDownloadCsv}
              onClick={async () => {
                const blob = await exportRowsToXlsxBlob(result.headers, result.rows, {
                  formulaProtection: report.formulaInjectionProtected,
                  columnTypes,
                });
                triggerBlobDownload(blob, `cleaned_${baseName}.xlsx`);
              }}
              className="glass-btn-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded px-space-100 py-1.5 font-label text-label-sm disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-on-success-tint" aria-hidden="true" />
              <span>Cleaned XLSX</span>
            </button>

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
              className="glass-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded px-space-200 py-1.5 font-label text-label-md disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download Cleaned CSV</span>
            </button>
          </div>
        </div>

        {/* Destructive-change approval gate */}
        {requiresApproval && (
          <div className="rounded-md border border-warning/40 bg-warning-tint p-space-200">
            <div className="flex items-start gap-space-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-on-warning-tint" aria-hidden="true" />
              <div className="space-y-space-75 text-xs text-on-warning-tint">
                <p className="font-semibold">
                  Destructive change confirmation required ({report.recordsRemoved} row(s) removed: {report.emptyRowsRemoved} blank, {exactDupsRemoved} exact duplicate, {nearDupMerged} key-merged, {missingRuleRemoved} missing-rule)
                </p>
                <label className="inline-flex items-center gap-2 font-medium cursor-pointer text-text-primary">
                  <input
                    type="checkbox"
                    checked={destructiveApproved}
                    onChange={(e) => setDestructiveApproved(e.target.checked)}
                    className="h-4 w-4 rounded cursor-pointer"
                  />
                  <span>
                    I have reviewed the Before vs. After diff and approve exporting the cleaned file without the removed rows.
                  </span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Quality Score Before vs After */}
        <div className="grid grid-cols-1 gap-space-200 lg:grid-cols-2">
          <QualityScoreCard
            title="Input Quality Score (Before)"
            breakdown={report.qualityBefore}
          />
          <QualityScoreCard
            title="Cleaned Quality Score (After)"
            breakdown={report.qualityAfter}
            comparisonScore={report.qualityBefore.score}
          />
        </div>
        <p className="font-mono text-[11px] text-text-muted">
          Formula: {report.qualityAfter.formulaDescription}
        </p>

        {/* Sub-tabs */}
        <div className="flex flex-wrap items-center justify-between gap-space-100 border-b border-outline pb-space-100">
          <div className="glass-segmented inline-flex flex-wrap rounded p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'compare'}
              onClick={() => setActiveTab('compare')}
              className={`inline-flex items-center gap-1.5 rounded px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'compare'
                  ? 'bg-primary text-on-primary'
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
              className={`rounded px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'cleaned'
                  ? 'bg-primary text-on-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Cleaned Output ({previewCleanedRows.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'diff'}
              onClick={() => setActiveTab('diff')}
              className={`rounded px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'diff'
                  ? 'bg-primary text-on-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Row Diff ({diffRows.filter((d) => d.status !== 'unchanged').length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'issues'}
              onClick={() => setActiveTab('issues')}
              className={`rounded px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'issues'
                  ? 'bg-primary text-on-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Audit Trail &amp; Merges ({issues.length.toLocaleString()})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'report'}
              onClick={() => setActiveTab('report')}
              className={`rounded px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'report'
                  ? 'bg-primary text-on-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Operations &amp; Report
            </button>
          </div>
        </div>

        {/* Side-by-Side Comparison */}
        {activeTab === 'compare' && (
          <div className="grid grid-cols-1 gap-space-200 xl:grid-cols-2">
            <div className="glass-table-wrap overflow-x-auto rounded">
              <div className="border-b border-outline bg-surface-elevated px-space-200 py-space-100 flex items-center justify-between">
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
                            ? 'bg-error-tint/50 text-on-error-tint'
                            : 'hover:bg-surface-elevated/40'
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

            <div className="glass-table-wrap overflow-x-auto rounded border-primary/40">
              <div className="border-b border-outline bg-accent-dark/25 px-space-200 py-space-100 flex items-center justify-between">
                <span className="font-label text-label-sm text-accent-light">
                  Cleaned Output ({previewCleanedRows.length} rows)
                </span>
                <span className="font-mono text-caption font-semibold text-accent-light">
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
                    {previewCleanedRows.map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-surface-elevated/40">
                        <td className="px-2.5 py-1.5 text-right text-text-muted border-r border-outline tabular-nums">
                          {rowIdx + 1}
                        </td>
                        {result.headers.map((_, cIdx) => {
                          const val = row[cIdx] ?? '';
                          return (
                            <td
                              key={cIdx}
                              title={val}
                              className="max-w-[180px] truncate px-2.5 py-1.5 text-text-primary whitespace-pre"
                            >
                              {val === '' ? <span className="italic text-text-muted">empty</span> : val}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Cleaned Output Tab */}
        {activeTab === 'cleaned' && (
          <div className="glass-table-wrap overflow-x-auto rounded">
            {previewCleanedRows.length === 0 ? (
              <div className="p-space-400 text-center text-sm text-text-secondary">
                0 data rows in cleaned output. Headers: {result.headers.join(', ')}
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-surface-elevated text-text-secondary border-b border-outline">
                  <tr>
                    <th
                      scope="col"
                      className="sticky left-0 z-10 bg-surface-elevated px-3 py-2.5 font-mono font-medium text-text-muted border-r border-outline w-12 text-right"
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
                  {previewCleanedRows.map((row, rowIdx) => (
                    <tr key={rowIdx} className="hover:bg-surface-elevated/40">
                      <td className="sticky left-0 z-10 bg-surface px-3 py-2 text-right text-text-muted border-r border-outline tabular-nums">
                        {rowIdx + 1}
                      </td>
                      {result.headers.map((_, colIdx) => {
                        const val = row[colIdx] ?? '';
                        return (
                          <td
                            key={colIdx}
                            className="max-w-[260px] truncate px-3 py-2 text-text-primary whitespace-pre"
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
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Row Diff Tab */}
        {activeTab === 'diff' && (
          <div className="space-y-space-100">
            <div className="flex flex-wrap items-center gap-space-75">
              {(['all', 'modified', 'removed'] as const).map((filterVal) => (
                <button
                  key={filterVal}
                  type="button"
                  onClick={() => setDiffFilter(filterVal)}
                  className={`rounded border px-space-100 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                    diffFilter === filterVal
                      ? 'border-primary/60 bg-accent-dark/25 text-accent-light'
                      : 'border-outline bg-surface-elevated text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {filterVal === 'all' ? 'All changes' : filterVal}
                </button>
              ))}
            </div>

            {filteredDiffRows.length === 0 ? (
              <div className="glass-table-wrap rounded p-space-400 text-center text-sm text-text-secondary">
                No rows match this diff filter.
              </div>
            ) : (
              <div className="glass-table-wrap divide-y divide-outline rounded">
                {filteredDiffRows.slice(0, 100).map((diff) => (
                  <div key={diff.originalRowNumber} className="p-space-200 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-text-primary tabular-nums">
                        Source Row #{diff.originalRowNumber}
                      </span>
                      <span
                        className={`font-medium ${
                          diff.status === 'removed' ? 'text-on-error-tint' : 'text-accent-light'
                        }`}
                      >
                        {diff.status === 'removed'
                          ? `Removed · ${diff.reason}`
                          : `${diff.cellChanges.length} cell(s) modified`}
                      </span>
                    </div>

                    {diff.status === 'removed' ? (
                      <p className="mt-1.5 font-mono text-text-secondary break-all">
                        {diff.beforeRow.map((c) => (c === '' ? '(blank)' : c)).join(' | ')}
                      </p>
                    ) : (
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
                            <span className="rounded bg-accent-dark/30 px-1.5 py-0.5 text-accent-light">
                              {change.after || '(empty)'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Issues & Merges Tab */}
        {activeTab === 'issues' && (
          <div className="space-y-space-200">
            {Object.keys(issueCounts).length > 0 && (
              <div>
                <h3 className="font-label text-label-sm text-text-primary mb-space-75">
                  Counts by Rule
                </h3>
                <div className="flex flex-wrap gap-space-75">
                  <button
                    type="button"
                    onClick={() => setIssueRuleFilter('all')}
                    className={`rounded border px-2.5 py-1 font-mono text-xs cursor-pointer ${
                      issueRuleFilter === 'all'
                        ? 'border-primary/60 bg-accent-dark/25 text-accent-light'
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
                        className={`rounded border px-2.5 py-1 font-mono text-xs cursor-pointer ${
                          issueRuleFilter === ruleId
                            ? 'border-primary/60 bg-accent-dark/25 text-accent-light'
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
                  Key-Duplicate Merges &amp; Conflicts ({merges.length})
                </h3>
                <div className="glass-table-wrap overflow-x-auto rounded">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-surface-elevated text-text-secondary border-b border-outline">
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
                          <td className="px-3 py-2 text-accent-light">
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

            <div className="glass-table-wrap overflow-x-auto rounded">
              {filteredIssues.length === 0 ? (
                <div className="p-space-400 text-center text-sm text-text-secondary">
                  No cleaning issues or rule triggers recorded.
                </div>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-surface-elevated text-text-secondary border-b border-outline">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-semibold">Row</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Column</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Rule</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Original</th>
                      <th scope="col" className="px-3 py-2 font-semibold">New</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Severity</th>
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
                        <td className="max-w-[180px] truncate px-3 py-2 text-accent-light">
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
                Showing first 150 of {filteredIssues.length.toLocaleString()} audit events. Use &ldquo;Issues CSV&rdquo; for the full reversible log.
              </p>
            )}
          </div>
        )}

        {/* Operations & Report Tab */}
        {activeTab === 'report' && (
          <div className="space-y-space-200">
            <div className="glass-table-wrap overflow-x-auto rounded">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-surface-elevated text-text-secondary border-b border-outline">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Order</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Operation</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold text-right">Affected</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {report.operationsApplied.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-text-muted">
                        No cleaning operations were enabled.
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
                  Report Warnings &amp; Disclosures
                </h3>
                <ul className="space-y-space-75 text-xs">
                  {report.warnings.map((w, idx) => (
                    <li
                      key={`${w.code}-${idx}`}
                      className="flex items-start gap-2 rounded border border-outline bg-surface-elevated px-3 py-2 text-text-secondary"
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
