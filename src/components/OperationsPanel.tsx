import React from 'react';
import { ArrowDown, ArrowUp, Flag, Play, Shield } from 'lucide-react';
import {
  DEFAULT_PLACEHOLDER_TOKENS,
  SUPPORTED_PHONE_REGIONS,
  type CleaningOperationConfig,
  type ColumnRenameConvention,
  type DatasetInspection,
  type DateOutputFormat,
  type MissingStrategy,
  type OperationId,
  type PhoneOutputFormat,
  type SupportedPhoneRegion,
  type TextCaseMode,
} from '../lib/cleaner';
import { estimateCreditsForRows } from '../config/pricing';

interface OperationsPanelProps {
  inspection: DatasetInspection;
  operations: CleaningOperationConfig[];
  onChangeOperations: (next: CleaningOperationConfig[]) => void;
  formulaProtection: boolean;
  onChangeFormulaProtection: (enabled: boolean) => void;
  includeCleaningFlags?: boolean;
  onChangeIncludeCleaningFlags?: (enabled: boolean) => void;
  onRunCleaning: () => void;
  isBusy?: boolean;
  submitLabel?: string;
}

const OP_METADATA: Record<OperationId, { title: string; description: string }> = {
  remove_empty_rows: {
    title: 'Remove Empty Rows',
    description: 'Removes only fully blank rows; partially populated rows are preserved.',
  },
  remove_duplicates: {
    title: 'Remove & Merge Duplicates',
    description:
      'Removes exact duplicates and optionally merges key-duplicate rows, filling blanks and flagging conflicts.',
  },
  trim_whitespace: {
    title: 'Trim Whitespace',
    description: 'Strips leading/trailing whitespace and optionally collapses internal spaces.',
  },
  placeholder_to_null: {
    title: 'Placeholder-to-Null',
    description:
      'Converts sentinel placeholder strings (N/A, null, unknown, ??, -) into clean empty cells.',
  },
  canonicalize_coupons: {
    title: 'Canonicalize Coupons',
    description:
      'Treats "NONE" and blank coupons identically as empty and uppercases valid promo codes.',
  },
  normalize_text: {
    title: 'Normalize & Merge Text',
    description:
      'Normalizes casing/whitespace and merges frequency-backed case variants while preserving acronyms.',
  },
  standardize_dates: {
    title: 'Standardize Dates',
    description:
      'Parses supported dates to a uniform format and clears or flags out-of-range dates.',
  },
  normalize_emails: {
    title: 'Normalize & Validate Emails',
    description:
      'Trims, lowercases, and syntax-checks emails deterministically.',
  },
  normalize_phone_numbers: {
    title: 'Normalize & Validate Phones',
    description:
      'Formats valid phone numbers using an explicit region and clears or flags invalid numbers.',
  },
  validate_numbers: {
    title: 'Validate Numeric Fields',
    description:
      'Validates quantities and prices against deterministic range/sentinel rules.',
  },
  handle_missing_values: {
    title: 'Handle Missing Values',
    description: 'Per-column strategies: keep, remove row, or fill with constant/mean/median/zero.',
  },
  rename_columns: {
    title: 'Rename Columns',
    description: 'Standardize header naming (snake_case, camelCase, lowercase, or custom map).',
  },
};

export const OperationsPanel: React.FC<OperationsPanelProps> = ({
  inspection,
  operations,
  onChangeOperations,
  formulaProtection,
  onChangeFormulaProtection,
  includeCleaningFlags = false,
  onChangeIncludeCleaningFlags,
  onRunCleaning,
  isBusy = false,
  submitLabel = 'Apply cleaning rules',
}) => {
  const toggleOperation = (index: number) => {
    const next = operations.map((op, i) =>
      i === index ? { ...op, enabled: !op.enabled } : op,
    );
    onChangeOperations(next);
  };

  const moveOperation = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= operations.length) return;
    const next = [...operations];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChangeOperations(next);
  };

  const updateOp = <T extends CleaningOperationConfig>(
    index: number,
    updater: (prev: T) => T,
  ) => {
    const next = operations.map((op, i) => (i === index ? updater(op as T) : op));
    onChangeOperations(next);
  };

  const enabledCount = operations.filter((o) => o.enabled).length;
  const serverCreditEquivalent = estimateCreditsForRows(inspection.rowCount);

  return (
    <section
      id="operations"
      aria-labelledby="operations-heading"
      className="flex flex-col gap-space-200"
    >
      <div className="flex flex-wrap items-center justify-between gap-space-100">
        <div>
          <h2
            id="operations-heading"
            className="font-title text-title-md text-text-primary"
          >
            Cleaning operations
          </h2>
          <p className="font-mono text-caption text-text-muted tabular-nums">
            {enabledCount} active · 0 browser credits ({serverCreditEquivalent} cr server)
          </p>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={onRunCleaning}
          className="glass-btn-primary inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{submitLabel}</span>
        </button>
      </div>

      <div className="space-y-space-100">
        {operations.map((op, index) => {
          const meta = OP_METADATA[op.id];
          return (
            <div
              key={op.id}
              className={`rounded-md border p-space-200 transition-colors duration-200 ${
                op.enabled
                  ? 'border-primary/45 bg-surface'
                  : 'border-outline bg-surface/60 hover:bg-surface'
              }`}
            >
              <div className="flex items-start justify-between gap-space-100">
                <label className="flex items-start gap-space-100 cursor-pointer flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={op.enabled}
                    onChange={() => toggleOperation(index)}
                    className="mt-1 h-4 w-4 rounded border-outline cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="font-label text-label-md text-text-primary block">
                      {index + 1}. {meta.title}
                    </span>
                    <p className="mt-0.5 font-caption text-caption text-text-secondary leading-relaxed">
                      {meta.description}
                    </p>
                  </div>
                </label>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveOperation(index, -1)}
                    aria-label={`Move ${meta.title} up`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded border border-outline bg-surface-elevated text-text-secondary hover:text-text-primary disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === operations.length - 1}
                    onClick={() => moveOperation(index, 1)}
                    aria-label={`Move ${meta.title} down`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded border border-outline bg-surface-elevated text-text-secondary hover:text-text-primary disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {op.enabled && op.id === 'remove_duplicates' && (
                <div className="mt-space-100 pl-6 space-y-space-100 border-t border-outline pt-space-100 text-xs">
                  <div className="flex flex-wrap items-center gap-space-100">
                    <span className="font-medium text-text-secondary">Retention:</span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-text-primary">
                      <input
                        type="radio"
                        name="dup-keep"
                        checked={op.params.keep === 'first'}
                        onChange={() =>
                          updateOp<Extract<CleaningOperationConfig, { id: 'remove_duplicates' }>>(
                            index,
                            (prev) => ({ ...prev, params: { ...prev.params, keep: 'first' } }),
                          )
                        }
                      />
                      <span>Keep first</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-text-primary">
                      <input
                        type="radio"
                        name="dup-keep"
                        checked={op.params.keep === 'last'}
                        onChange={() =>
                          updateOp<Extract<CleaningOperationConfig, { id: 'remove_duplicates' }>>(
                            index,
                            (prev) => ({ ...prev, params: { ...prev.params, keep: 'last' } }),
                          )
                        }
                      />
                      <span>Keep last</span>
                    </label>
                  </div>

                  <label className="inline-flex items-start gap-2 text-text-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(op.params.mergeNearDuplicates)}
                      onChange={(e) =>
                        updateOp<Extract<CleaningOperationConfig, { id: 'remove_duplicates' }>>(
                          index,
                          (prev) => ({
                            ...prev,
                            params: { ...prev.params, mergeNearDuplicates: e.target.checked },
                          }),
                        )
                      }
                      className="mt-0.5"
                    />
                    <span>
                      Merge key-duplicate rows (fills blanks from duplicates &amp; logs conflicts)
                    </span>
                  </label>

                  {op.params.mergeNearDuplicates && (
                    <div className="space-y-1.5">
                      <p className="font-medium text-text-secondary">
                        Near-duplicate merge key columns (unchecked auto-detects{' '}
                        <code className="font-mono text-accent-light">order_id</code> /{' '}
                        <code className="font-mono text-accent-light">customer_id</code>):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {inspection.headers.map((h) => {
                          const selectedMergeKeys = op.params.mergeKeyColumns ?? [];
                          const checked = selectedMergeKeys.includes(h);
                          return (
                            <label
                              key={`merge-${h}`}
                              className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface-elevated px-2 py-1 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const nextMergeKeys = e.target.checked
                                    ? [...selectedMergeKeys, h]
                                    : selectedMergeKeys.filter((k) => k !== h);
                                  updateOp<
                                    Extract<CleaningOperationConfig, { id: 'remove_duplicates' }>
                                  >(index, (prev) => ({
                                    ...prev,
                                    params: { ...prev.params, mergeKeyColumns: nextMergeKeys },
                                  }));
                                }}
                              />
                              <span className="font-mono text-text-primary">{h}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <p className="font-medium text-text-secondary">
                      Exact-duplicate key columns (leave unchecked for full-row):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {inspection.headers.map((h) => {
                        const checked = op.params.keyColumns.includes(h);
                        return (
                          <label
                            key={h}
                            className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface-elevated px-2 py-1 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const nextKeys = e.target.checked
                                  ? [...op.params.keyColumns, h]
                                  : op.params.keyColumns.filter((k) => k !== h);
                                updateOp<
                                  Extract<CleaningOperationConfig, { id: 'remove_duplicates' }>
                                >(index, (prev) => ({
                                  ...prev,
                                  params: { ...prev.params, keyColumns: nextKeys },
                                }));
                              }}
                            />
                            <span className="font-mono text-text-primary">{h}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {op.enabled && op.id === 'trim_whitespace' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 text-xs">
                  <label className="inline-flex items-start gap-2 cursor-pointer text-text-secondary">
                    <input
                      type="checkbox"
                      checked={op.params.collapseInternal}
                      onChange={(e) =>
                        updateOp<Extract<CleaningOperationConfig, { id: 'trim_whitespace' }>>(
                          index,
                          (prev) => ({
                            ...prev,
                            params: { ...prev.params, collapseInternal: e.target.checked },
                          }),
                        )
                      }
                      className="mt-0.5"
                    />
                    <span>Collapse repeated internal spaces (e.g. &ldquo;Alice  Johnson&rdquo; → &ldquo;Alice Johnson&rdquo;)</span>
                  </label>
                </div>
              )}

              {op.enabled && op.id === 'placeholder_to_null' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 text-xs space-y-1.5">
                  <label className="block">
                    <span className="font-medium text-text-secondary">
                      Placeholder tokens (comma-separated):
                    </span>
                    <input
                      type="text"
                      value={op.params.tokens.join(', ')}
                      onChange={(e) => {
                        const parsed = e.target.value
                          .split(',')
                          .map((t) => t.trim())
                          .filter(Boolean);
                        updateOp<
                          Extract<CleaningOperationConfig, { id: 'placeholder_to_null' }>
                        >(index, (prev) => ({
                          ...prev,
                          params: {
                            ...prev.params,
                            tokens: parsed.length > 0 ? parsed : [...DEFAULT_PLACEHOLDER_TOKENS],
                          },
                        }));
                      }}
                      className="glass-input mt-1 w-full rounded px-2.5 py-1.5 font-mono text-xs"
                    />
                  </label>
                </div>
              )}

              {op.enabled && op.id === 'canonicalize_coupons' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 flex flex-wrap items-center gap-space-100 text-xs">
                  <label className="inline-flex items-center gap-2">
                    <span className="font-medium text-text-secondary">Casing:</span>
                    <select
                      value={op.params.caseMode ?? 'upper'}
                      onChange={(e) =>
                        updateOp<
                          Extract<CleaningOperationConfig, { id: 'canonicalize_coupons' }>
                        >(index, (prev) => ({
                          ...prev,
                          params: {
                            ...prev.params,
                            caseMode: e.target.value as 'upper' | 'preserve',
                          },
                        }))
                      }
                      className="glass-input rounded px-2.5 py-1.5 text-xs"
                    >
                      <option value="upper">UPPERCASE (recommended)</option>
                      <option value="preserve">Preserve original case</option>
                    </select>
                  </label>
                </div>
              )}

              {op.enabled && op.id === 'normalize_text' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 flex flex-col gap-space-75 text-xs">
                  <label className="flex items-center gap-2">
                    <span className="font-medium text-text-secondary">Letter case:</span>
                    <select
                      value={op.params.caseMode}
                      onChange={(e) =>
                        updateOp<Extract<CleaningOperationConfig, { id: 'normalize_text' }>>(
                          index,
                          (prev) => ({
                            ...prev,
                            params: {
                              ...prev.params,
                              caseMode: e.target.value as TextCaseMode,
                            },
                          }),
                        )
                      }
                      className="glass-input rounded px-2.5 py-1.5 text-xs"
                    >
                      <option value="none">Keep original case</option>
                      <option value="title">Title Case</option>
                      <option value="lower">lowercase</option>
                      <option value="upper">UPPERCASE</option>
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-text-secondary">
                    <input
                      type="checkbox"
                      checked={op.params.collapseWhitespace}
                      onChange={(e) =>
                        updateOp<Extract<CleaningOperationConfig, { id: 'normalize_text' }>>(
                          index,
                          (prev) => ({
                            ...prev,
                            params: { ...prev.params, collapseWhitespace: e.target.checked },
                          }),
                        )
                      }
                    />
                    <span>Collapse extra whitespace</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-text-secondary">
                    <input
                      type="checkbox"
                      checked={Boolean(op.params.canonicalMerge)}
                      onChange={(e) =>
                        updateOp<Extract<CleaningOperationConfig, { id: 'normalize_text' }>>(
                          index,
                          (prev) => ({
                            ...prev,
                            params: { ...prev.params, canonicalMerge: e.target.checked },
                          }),
                        )
                      }
                    />
                    <span>Canonicalize frequency variants (preserves acronyms ≤3 chars)</span>
                  </label>
                </div>
              )}

              {op.enabled && op.id === 'standardize_dates' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 space-y-space-75 text-xs">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-medium text-text-secondary">Ambiguous date order (e.g. 03/04/2025):</span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-text-primary">
                      <input
                        type="radio"
                        name="date-order"
                        checked={op.params.dayFirst}
                        onChange={() =>
                          updateOp<Extract<CleaningOperationConfig, { id: 'standardize_dates' }>>(
                            index,
                            (prev) => ({
                              ...prev,
                              params: { ...prev.params, dayFirst: true },
                            }),
                          )
                        }
                      />
                      <span>Day-first (DD/MM/YYYY → 2025-04-03)</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-text-primary">
                      <input
                        type="radio"
                        name="date-order"
                        checked={!op.params.dayFirst}
                        onChange={() =>
                          updateOp<Extract<CleaningOperationConfig, { id: 'standardize_dates' }>>(
                            index,
                            (prev) => ({
                              ...prev,
                              params: { ...prev.params, dayFirst: false },
                            }),
                          )
                        }
                      />
                      <span>Month-first (MM/DD/YYYY → 2025-03-04)</span>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-space-100">
                    <label className="inline-flex items-center gap-2">
                      <span className="font-medium text-text-secondary">Format:</span>
                      <select
                        value={op.params.outputFormat}
                        onChange={(e) =>
                          updateOp<Extract<CleaningOperationConfig, { id: 'standardize_dates' }>>(
                            index,
                            (prev) => ({
                              ...prev,
                              params: {
                                ...prev.params,
                                outputFormat: e.target.value as DateOutputFormat,
                              },
                            }),
                          )
                        }
                        className="glass-input rounded px-2.5 py-1.5 font-mono text-xs"
                      >
                        <option value="YYYY-MM-DD">YYYY-MM-DD (ISO)</option>
                        <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                        <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                      </select>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-text-secondary">
                      <input
                        type="checkbox"
                        checked={Boolean(op.params.clearInvalid)}
                        onChange={(e) =>
                          updateOp<Extract<CleaningOperationConfig, { id: 'standardize_dates' }>>(
                            index,
                            (prev) => ({
                              ...prev,
                              params: { ...prev.params, clearInvalid: e.target.checked },
                            }),
                          )
                        }
                      />
                      <span>Clear impossible dates to empty</span>
                    </label>
                  </div>
                </div>
              )}

              {op.enabled && op.id === 'normalize_emails' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 text-xs">
                  <label className="inline-flex items-start gap-2 cursor-pointer text-text-secondary">
                    <input
                      type="checkbox"
                      checked={Boolean(op.params.clearInvalid)}
                      onChange={(e) =>
                        updateOp<Extract<CleaningOperationConfig, { id: 'normalize_emails' }>>(
                          index,
                          (prev) => ({
                            ...prev,
                            params: { ...prev.params, clearInvalid: e.target.checked },
                          }),
                        )
                      }
                      className="mt-0.5"
                    />
                    <span>Clear syntactically invalid emails to empty (logged in audit trail)</span>
                  </label>
                </div>
              )}

              {op.enabled && op.id === 'normalize_phone_numbers' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 flex flex-col gap-space-75 text-xs">
                  <label className="inline-flex items-center justify-between gap-2">
                    <span className="font-medium text-text-secondary">Region:</span>
                    <select
                      value={op.params.defaultRegion}
                      onChange={(e) =>
                        updateOp<
                          Extract<CleaningOperationConfig, { id: 'normalize_phone_numbers' }>
                        >(index, (prev) => ({
                          ...prev,
                          params: {
                            ...prev.params,
                            defaultRegion: e.target.value as SupportedPhoneRegion,
                          },
                        }))
                      }
                      className="glass-input rounded px-2.5 py-1.5 text-xs"
                    >
                      {SUPPORTED_PHONE_REGIONS.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="inline-flex items-center justify-between gap-2">
                    <span className="font-medium text-text-secondary">Format:</span>
                    <select
                      value={op.params.format}
                      onChange={(e) =>
                        updateOp<
                          Extract<CleaningOperationConfig, { id: 'normalize_phone_numbers' }>
                        >(index, (prev) => ({
                          ...prev,
                          params: {
                            ...prev.params,
                            format: e.target.value as PhoneOutputFormat,
                          },
                        }))
                      }
                      className="glass-input rounded px-2.5 py-1.5 font-mono text-xs"
                    >
                      <option value="E.164">E.164 (+919876543210)</option>
                      <option value="INTERNATIONAL">International (+91 98765 43210)</option>
                      <option value="NATIONAL">National (098765 43210)</option>
                    </select>
                  </label>

                  <label className="inline-flex items-start gap-1.5 cursor-pointer text-text-secondary">
                    <input
                      type="checkbox"
                      checked={Boolean(op.params.clearInvalid)}
                      onChange={(e) =>
                        updateOp<
                          Extract<CleaningOperationConfig, { id: 'normalize_phone_numbers' }>
                        >(index, (prev) => ({
                          ...prev,
                          params: { ...prev.params, clearInvalid: e.target.checked },
                        }))
                      }
                      className="mt-0.5"
                    />
                    <span>Clear junk/invalid phones to empty</span>
                  </label>
                </div>
              )}

              {op.enabled && op.id === 'validate_numbers' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 flex flex-col gap-space-75 text-xs">
                  <label className="inline-flex items-center justify-between gap-2">
                    <span className="font-medium text-text-secondary">Max quantity bound:</span>
                    <input
                      type="number"
                      min={1}
                      max={1000000}
                      value={op.params.defaultMaxQuantity ?? 1000}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value) || 1000);
                        updateOp<Extract<CleaningOperationConfig, { id: 'validate_numbers' }>>(
                          index,
                          (prev) => ({
                            ...prev,
                            params: { ...prev.params, defaultMaxQuantity: val },
                          }),
                        );
                      }}
                      className="glass-input w-24 rounded px-2.5 py-1 font-mono text-xs"
                    />
                  </label>
                  <label className="inline-flex items-start gap-1.5 cursor-pointer text-text-secondary">
                    <input
                      type="checkbox"
                      checked={op.params.clearInvalid ?? true}
                      onChange={(e) =>
                        updateOp<Extract<CleaningOperationConfig, { id: 'validate_numbers' }>>(
                          index,
                          (prev) => ({
                            ...prev,
                            params: { ...prev.params, clearInvalid: e.target.checked },
                          }),
                        )
                      }
                      className="mt-0.5"
                    />
                    <span>Clear invalid/sentinel numbers to empty</span>
                  </label>
                </div>
              )}

              {op.enabled && op.id === 'handle_missing_values' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 space-y-1.5 text-xs">
                  {inspection.columnProfiles.map((col) => {
                    const rule = op.params.strategies[col.name] ?? { strategy: 'keep' };
                    const isNumeric =
                      col.detectedType === 'integer' || col.detectedType === 'decimal';
                    return (
                      <div
                        key={col.name}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-outline bg-surface-elevated px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-medium text-text-primary">
                            {col.name}
                          </span>
                          <span className="ml-1.5 text-text-muted">
                            ({col.missingCount})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label={`Missing value strategy for ${col.name}`}
                            value={rule.strategy}
                            onChange={(e) => {
                              const nextStrat = e.target.value as MissingStrategy;
                              updateOp<
                                Extract<CleaningOperationConfig, { id: 'handle_missing_values' }>
                              >(index, (prev) => ({
                                ...prev,
                                params: {
                                  strategies: {
                                    ...prev.params.strategies,
                                    [col.name]: {
                                      strategy: nextStrat,
                                      constantValue: rule.constantValue ?? '',
                                    },
                                  },
                                },
                              }));
                            }}
                            className="glass-input rounded px-2 py-1 text-xs"
                          >
                            <option value="keep">Keep as-is</option>
                            <option value="remove_row">Remove row</option>
                            <option value="fill_constant">Fill constant</option>
                            <option value="fill_zero">Fill 0</option>
                            {isNumeric && <option value="fill_mean">Fill mean</option>}
                            {isNumeric && <option value="fill_median">Fill median</option>}
                          </select>
                          {rule.strategy === 'fill_constant' && (
                            <input
                              type="text"
                              placeholder="Value..."
                              value={rule.constantValue ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateOp<
                                  Extract<
                                    CleaningOperationConfig,
                                    { id: 'handle_missing_values' }
                                  >
                                >(index, (prev) => ({
                                  ...prev,
                                  params: {
                                    strategies: {
                                      ...prev.params.strategies,
                                      [col.name]: {
                                        strategy: 'fill_constant',
                                        constantValue: val,
                                      },
                                    },
                                  },
                                }));
                              }}
                              className="glass-input w-20 rounded px-2 py-1 text-xs"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {op.enabled && op.id === 'rename_columns' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 space-y-space-100 text-xs">
                  <label className="inline-flex items-center gap-2">
                    <span className="font-medium text-text-secondary">Convention:</span>
                    <select
                      value={op.params.convention}
                      onChange={(e) =>
                        updateOp<Extract<CleaningOperationConfig, { id: 'rename_columns' }>>(
                          index,
                          (prev) => ({
                            ...prev,
                            params: {
                              ...prev.params,
                              convention: e.target.value as ColumnRenameConvention,
                            },
                          }),
                        )
                      }
                      className="glass-input rounded px-2.5 py-1.5 text-xs"
                    >
                      <option value="snake_case">snake_case (recommended)</option>
                      <option value="camelCase">camelCase</option>
                      <option value="lowercase">lowercase</option>
                      <option value="custom">Custom mapping</option>
                    </select>
                  </label>
                  {op.params.convention === 'custom' && (
                    <div className="space-y-1.5">
                      {inspection.headers.map((h) => (
                        <div key={h} className="flex items-center gap-2">
                          <span className="w-28 truncate font-mono text-text-secondary">{h}</span>
                          <span aria-hidden="true" className="text-text-muted">→</span>
                          <input
                            type="text"
                            value={op.params.customMap[h] ?? h}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateOp<
                                Extract<CleaningOperationConfig, { id: 'rename_columns' }>
                              >(index, (prev) => ({
                                ...prev,
                                params: {
                                  ...prev.params,
                                  customMap: { ...prev.params.customMap, [h]: val },
                                },
                              }));
                            }}
                            className="glass-input flex-1 rounded px-2 py-1 font-mono text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Formula-injection & audit flags guardrails */}
      <div className="space-y-space-100 pt-space-75 border-t border-outline">
        <div className="rounded-md border border-outline bg-surface p-space-200 flex items-start justify-between gap-space-100">
          <div className="flex items-start gap-space-100">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="text-xs">
              <p className="font-semibold text-text-primary">
                CSV Formula Protection (Default ON)
              </p>
              <p className="mt-0.5 text-text-secondary">
                Escapes unsafe leading <code className="font-mono text-accent-light">= + - @</code> while preserving valid <code className="font-mono text-accent-light">+91...</code> phones.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            aria-label="Protect export against formula injection"
            checked={formulaProtection}
            onChange={(e) => onChangeFormulaProtection(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-outline cursor-pointer shrink-0"
          />
        </div>

        {onChangeIncludeCleaningFlags && (
          <div className="rounded-md border border-outline bg-surface p-space-200 flex items-start justify-between gap-space-100">
            <div className="flex items-start gap-space-100">
              <Flag className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div className="text-xs">
                <p className="font-semibold text-text-primary">
                  Append <code className="font-mono text-accent-light">_cleaning_flags</code> column
                </p>
                <p className="mt-0.5 text-text-secondary">
                  Lists exact rule triggers per row directly in the exported dataset.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="Include _cleaning_flags column in export"
              checked={includeCleaningFlags}
              onChange={(e) => onChangeIncludeCleaningFlags(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-outline cursor-pointer shrink-0"
            />
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={isBusy}
        onClick={onRunCleaning}
        className="glass-btn-primary w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded px-space-200 py-space-100 font-label text-label-lg cursor-pointer disabled:opacity-50"
      >
        <Play className="h-4 w-4" aria-hidden="true" />
        <span>{submitLabel}</span>
      </button>
    </section>
  );
};
