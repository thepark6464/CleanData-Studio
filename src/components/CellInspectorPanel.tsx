import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  RotateCcw,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import type {
  CellCategoryCounts,
  CellHighlightCategory,
  CellIssue,
  ColumnType,
} from '../lib/cleaner';

export interface CellInspectorPanelProps {
  activeCell: { rowIndex: number; colIndex: number } | null;
  columnName: string;
  detectedType: ColumnType;
  currentValue: string;
  originalUploadedValue?: string;
  issue: CellIssue | null;
  totalIssues: number;
  countsByCategory: CellCategoryCounts;
  filteredIssueCount?: number;
  currentIssuePosition?: number;
  canUndo?: boolean;
  onApplyValue?: (rowIndex: number, colIndex: number, nextValue: string) => void;
  onStartInlineEdit?: (rowIndex: number, colIndex: number) => void;
  onUndo?: () => void;
  onJumpToFirstIssue?: () => void;
  onPrevIssue?: () => void;
  onNextIssue?: () => void;
}

const CATEGORY_STYLES: Record<
  CellHighlightCategory,
  {
    bannerClass: string;
    label: string;
    colorTag: string;
  }
> = {
  invalid: {
    bannerClass: 'border-rose-300 bg-rose-50 text-rose-900',
    label: 'Invalid value',
    colorTag: 'Red',
  },
  suspicious: {
    bannerClass: 'border-orange-300 bg-orange-50 text-orange-950',
    label: 'Suspicious / inconsistent',
    colorTag: 'Orange',
  },
  missing: {
    bannerClass: 'border-yellow-400 bg-yellow-50 text-yellow-950',
    label: 'Missing value',
    colorTag: 'Yellow',
  },
};

function renderValuePreview(value: string): React.ReactNode {
  if (value === '') {
    return <span className="italic text-text-muted">(empty)</span>;
  }
  const hasEdgeSpaces = value !== value.trim() || / {2,}|\t/.test(value);
  return (
    <span className="break-all">
      {hasEdgeSpaces ? `"${value}"` : value}
    </span>
  );
}

export const CellInspectorPanel: React.FC<CellInspectorPanelProps> = ({
  activeCell,
  columnName,
  detectedType,
  currentValue,
  originalUploadedValue,
  issue,
  totalIssues,
  countsByCategory,
  filteredIssueCount = 0,
  currentIssuePosition = 0,
  canUndo = false,
  onApplyValue,
  onStartInlineEdit,
  onUndo,
  onJumpToFirstIssue,
  onPrevIssue,
  onNextIssue,
}) => {
  const [isCustomEditing, setIsCustomEditing] = useState(false);
  const [customDraft, setCustomDraft] = useState('');

  useEffect(() => {
    setIsCustomEditing(false);
    setCustomDraft(currentValue);
  }, [activeCell?.rowIndex, activeCell?.colIndex, currentValue]);

  if (!activeCell) {
    return (
      <aside
        data-testid="cell-inspector-panel"
        aria-label="Cell inspection panel"
        className="rounded-lg border border-outline bg-surface p-space-200 space-y-space-100"
      >
        <div className="flex flex-col gap-space-100 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <h3 className="font-label text-label-md text-text-primary">
              Cell Inspection Panel
            </h3>
            <p className="text-xs text-text-secondary">
              {totalIssues > 0
                ? 'Select any highlighted cell below or step through flagged cells to inspect the rule, reason, and safe fix.'
                : 'No cell-level validation issues detected. Click any cell to inspect its value and column rule.'}
            </p>
          </div>
          {totalIssues > 0 && onJumpToFirstIssue && (
            <button
              type="button"
              onClick={onJumpToFirstIssue}
              className="glass-btn-secondary inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium shrink-0 cursor-pointer"
            >
              <span>Inspect first issue</span>
              <ChevronRight className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-space-200 gap-y-1 border-t border-outline pt-space-100 font-mono text-[11px] tabular-nums text-text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-rose-400 bg-rose-100" aria-hidden="true" />
            <span className="font-semibold text-rose-800">Invalid (Red):</span>
            <span>{countsByCategory.invalid.toLocaleString()}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-orange-400 bg-orange-100" aria-hidden="true" />
            <span className="font-semibold text-orange-900">Suspicious (Orange):</span>
            <span>{countsByCategory.suspicious.toLocaleString()}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-yellow-500 bg-yellow-100" aria-hidden="true" />
            <span className="font-semibold text-yellow-900">Missing (Yellow):</span>
            <span>{countsByCategory.missing.toLocaleString()}</span>
          </span>
        </div>
      </aside>
    );
  }

  const categoryStyle = issue ? CATEGORY_STYLES[issue.category] : null;
  const baselineOriginal = originalUploadedValue ?? issue?.originalValue ?? currentValue;
  const wasModified = originalUploadedValue !== undefined && originalUploadedValue !== currentValue;

  const commitCustomEdit = () => {
    if (!onApplyValue) {
      setIsCustomEditing(false);
      return;
    }
    if (customDraft !== currentValue) {
      onApplyValue(activeCell.rowIndex, activeCell.colIndex, customDraft);
    }
    setIsCustomEditing(false);
  };

  return (
    <aside
      data-testid="cell-inspector-panel"
      aria-label={`Cell inspection for row ${activeCell.rowIndex + 1} column ${columnName}`}
      className="rounded-lg border border-outline bg-surface p-space-200 space-y-space-200"
    >
      {/* Top Location + Quick Stepper Header */}
      <div className="flex flex-wrap items-center justify-between gap-space-100 border-b border-outline pb-space-100">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h3 className="font-title text-title-md text-text-primary truncate">
              Row <span className="font-mono tabular-nums">#{activeCell.rowIndex + 1}</span>
              <span aria-hidden="true"> · </span>
              <span>{columnName}</span>
            </h3>
            <span className="font-mono text-[11px] text-text-muted">
              type: {detectedType}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {filteredIssueCount > 0 && (
            <span className="font-mono text-[11px] tabular-nums text-text-muted mr-1">
              {currentIssuePosition > 0
                ? `Issue ${currentIssuePosition.toLocaleString()} of ${filteredIssueCount.toLocaleString()}`
                : `${filteredIssueCount.toLocaleString()} flagged`}
            </span>
          )}
          {onPrevIssue && filteredIssueCount > 0 && (
            <button
              type="button"
              onClick={onPrevIssue}
              aria-label="Previous flagged cell"
              className="glass-btn-secondary inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Prev</span>
            </button>
          )}
          {onNextIssue && filteredIssueCount > 0 && (
            <button
              type="button"
              onClick={onNextIssue}
              aria-label="Next flagged cell"
              className="glass-btn-secondary inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {canUndo && onUndo && (
            <button
              type="button"
              onClick={onUndo}
              aria-label="Undo last cell correction"
              className="glass-btn-secondary inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium cursor-pointer"
            >
              <Undo2 className="h-3 w-3 text-primary" aria-hidden="true" />
              <span>Undo</span>
            </button>
          )}
        </div>
      </div>

      {/* Issue Classification & Value Grid */}
      <div className="grid grid-cols-1 gap-space-200 lg:grid-cols-12">
        {/* Left: Status, Reason, Validation Rule */}
        <div className="lg:col-span-7 space-y-space-100">
          {issue && categoryStyle ? (
            <div className={`rounded-md border px-3 py-2 text-xs ${categoryStyle.bannerClass}`}>
              <div className="flex items-start gap-2">
                {issue.category === 'invalid' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
                ) : (
                  <AlertTriangle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      issue.category === 'suspicious' ? 'text-orange-700' : 'text-yellow-700'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold">
                    {categoryStyle.label} ({categoryStyle.colorTag}) · {issue.title}
                  </p>
                  <p className="leading-relaxed">{issue.reason}</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <div>
                <p className="font-semibold">Valid cell</p>
                <p className="text-emerald-800">
                  Passes all deterministic checks for column &ldquo;{columnName}&rdquo;.
                </p>
              </div>
            </div>
          )}

          <dl className="grid grid-cols-1 gap-2 rounded-md border border-outline bg-surface-elevated p-space-100 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-text-muted">Original uploaded value</dt>
              <dd className="mt-0.5 font-mono text-text-primary">
                {renderValuePreview(baselineOriginal)}
              </dd>
            </div>
            <div>
              <dt className="text-text-muted">
                {wasModified ? 'Current value (modified)' : 'Current cell value'}
              </dt>
              <dd className="mt-0.5 font-mono text-text-primary">
                {renderValuePreview(currentValue)}
              </dd>
            </div>
            {issue && (
              <div className="sm:col-span-2 border-t border-outline-variant pt-1.5">
                <dt className="text-text-muted">Validation rule</dt>
                <dd className="mt-0.5 text-text-secondary leading-relaxed">
                  {issue.rule}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Right: Suggested Safe Fix & User-Approved Editing */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-space-100 rounded-md border border-outline bg-surface-elevated p-space-100 text-xs">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 font-label text-label-sm text-text-primary">
              <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Suggested Correction</span>
            </div>

            {issue?.suggestedCorrection ? (
              <div className="space-y-1.5">
                <p className="text-text-secondary leading-relaxed">
                  {issue.suggestedCorrection.description}
                </p>
                <div className="rounded border border-outline bg-surface px-2.5 py-1.5 font-mono text-text-primary">
                  {issue.suggestedCorrection.value === ''
                    ? '(empty string)'
                    : issue.suggestedCorrection.value}
                </div>
              </div>
            ) : (
              <p className="text-text-secondary leading-relaxed">
                {issue
                  ? 'No safe automatic guess is available for this value. Review and edit manually to preserve data accuracy.'
                  : 'No fix needed. You can still edit this cell manually or restore its original uploaded value if changed.'}
              </p>
            )}
          </div>

          {isCustomEditing && onApplyValue ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitCustomEdit();
              }}
              className="space-y-1.5 border-t border-outline pt-2"
            >
              <label htmlFor="inspector-cell-edit" className="sr-only">
                Edit cell value for row {activeCell.rowIndex + 1} column {columnName}
              </label>
              <input
                id="inspector-cell-edit"
                type="text"
                autoFocus
                value={customDraft}
                onChange={(e) => setCustomDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setIsCustomEditing(false);
                  }
                }}
                className="glass-input h-8 w-full rounded px-2 font-mono text-xs"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="submit"
                  className="glass-btn-primary inline-flex h-7 items-center gap-1 rounded px-2.5 text-xs font-medium cursor-pointer"
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  <span>Save edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomEditing(false);
                    setCustomDraft(currentValue);
                  }}
                  className="glass-btn-secondary inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-outline pt-2">
              {issue?.suggestedCorrection && onApplyValue && (
                <button
                  type="button"
                  data-testid="apply-cell-fix"
                  onClick={() =>
                    onApplyValue(
                      activeCell.rowIndex,
                      activeCell.colIndex,
                      issue.suggestedCorrection!.value,
                    )
                  }
                  className="glass-btn-primary inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Apply Suggested Fix</span>
                </button>
              )}

              {onApplyValue && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomDraft(currentValue);
                    setIsCustomEditing(true);
                  }}
                  className="glass-btn-secondary inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>Edit Value</span>
                </button>
              )}

              {!onApplyValue && onStartInlineEdit && (
                <button
                  type="button"
                  onClick={() => onStartInlineEdit(activeCell.rowIndex, activeCell.colIndex)}
                  className="glass-btn-secondary inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>Edit in Grid</span>
                </button>
              )}

              {wasModified && onApplyValue && (
                <button
                  type="button"
                  onClick={() =>
                    onApplyValue(activeCell.rowIndex, activeCell.colIndex, baselineOriginal)
                  }
                  className="glass-btn-secondary inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-text-secondary" aria-hidden="true" />
                  <span>Restore Original</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
