import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  Edit2,
  Flag,
  Play,
  Plus,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  applyBuiltInPreset,
  applySavedPresetToInspection,
  BUILT_IN_PRESETS,
  DEFAULT_PLACEHOLDER_TOKENS,
  deleteCustomPreset,
  listSavedPresets,
  previewPresetApplication,
  renameCustomPreset,
  saveCustomPreset,
  SUPPORTED_PHONE_REGIONS,
  type BuiltInPresetId,
  type CleaningOperationConfig,
  type ColumnRenameConvention,
  type DatasetInspection,
  type DateOutputFormat,
  type DefaultOperationPreferences,
  type MissingStrategy,
  type OperationId,
  type PhoneOutputFormat,
  type SavedCustomPreset,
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
  preferences?: DefaultOperationPreferences;
}

interface RuleFriendlyMeta {
  title: string;
  description: string;
  exampleBefore: string;
  exampleAfter: string;
  advancedOnly?: boolean;
}

const OP_METADATA: Record<OperationId, RuleFriendlyMeta> = {
  remove_duplicates: {
    title: 'Remove Duplicate Rows',
    description: 'Removes repeated rows and can merge partial duplicates by email or order ID.',
    exampleBefore: '2× "alice@acme.com"',
    exampleAfter: '1 clean row',
  },
  trim_whitespace: {
    title: 'Fix Extra Spaces',
    description: 'Removes leading, trailing, and repeated double spaces inside cells.',
    exampleBefore: '"  Alice   Sharma "',
    exampleAfter: '"Alice Sharma"',
  },
  normalize_text: {
    title: 'Fix Messy Capitalization',
    description: 'Standardizes casing for names and cities while keeping IDs and short acronyms safe.',
    exampleBefore: '"new delhi"',
    exampleAfter: '"New Delhi"',
  },
  standardize_dates: {
    title: 'Standardize Dates',
    description: 'Formats dates uniformly to YYYY-MM-DD using your explicit Day/Month selection.',
    exampleBefore: '"15/03/2025"',
    exampleAfter: '"2025-03-15"',
  },
  normalize_emails: {
    title: 'Clean Email Addresses',
    description: 'Lowercases valid emails and flags or clears invalid email syntax.',
    exampleBefore: '" ALICE@Firm.COM "',
    exampleAfter: '"alice@firm.com"',
  },
  normalize_phone_numbers: {
    title: 'Clean Phone Numbers',
    description: 'Formats valid numbers (such as +91 E.164) and flags or clears junk digits.',
    exampleBefore: '"098765 43210"',
    exampleAfter: '"+919876543210"',
  },
  remove_empty_rows: {
    title: 'Remove Completely Blank Rows',
    description: 'Drops rows where every single cell is blank while keeping partial rows.',
    exampleBefore: '" , , , "',
    exampleAfter: 'Row removed',
  },
  handle_missing_values: {
    title: 'Handle Blank Cells',
    description: 'Choose per column to keep blanks, remove incomplete rows, or fill a default value.',
    exampleBefore: 'Empty cell',
    exampleAfter: 'Kept / Filled',
  },
  validate_numbers: {
    title: 'Validate Numbers',
    description: 'Checks quantities and prices against range rules and flags sentinel numbers like -99.',
    exampleBefore: '"-99"',
    exampleAfter: 'Cleared & flagged',
  },
  placeholder_to_null: {
    title: 'Clean Placeholder Values',
    description: 'Converts text markers like N/A, null, unknown, ??, or - into real blank cells.',
    exampleBefore: '"N/A"',
    exampleAfter: 'empty cell',
  },
  rename_columns: {
    title: 'Rename Columns',
    description: 'Clean up header names into snake_case, camelCase, or custom column titles.',
    exampleBefore: '"First Name"',
    exampleAfter: '"first_name"',
  },
  canonicalize_coupons: {
    title: 'Standardize Coupon Codes',
    description: 'Treats "NONE" coupons as blank and uppercases active promo codes.',
    exampleBefore: '"save10" / "NONE"',
    exampleAfter: '"SAVE10" / empty',
    advancedOnly: true,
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
  submitLabel = 'Clean spreadsheet',
  preferences,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<BuiltInPresetId | null>(null);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [showSavedPanel, setShowSavedPanel] = useState<boolean>(false);
  const [savedPresets, setSavedPresets] = useState<SavedCustomPreset[]>(() => listSavedPresets());
  const [newPresetName, setNewPresetName] = useState<string>('');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [editingPresetDraft, setEditingPresetDraft] = useState<string>('');
  const [activeSavedPresetName, setActiveSavedPresetName] = useState<string | null>(null);

  const toggleOperation = (index: number) => {
    setSelectedPresetId(null);
    setActiveSavedPresetName(null);
    const next = operations.map((op, i) =>
      i === index ? { ...op, enabled: !op.enabled } : op,
    );
    onChangeOperations(next);
  };

  const moveOperation = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= operations.length) return;
    setSelectedPresetId(null);
    const next = [...operations];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChangeOperations(next);
  };

  const updateOp = <T extends CleaningOperationConfig>(
    index: number,
    updater: (prev: T) => T,
  ) => {
    setSelectedPresetId(null);
    setActiveSavedPresetName(null);
    const next = operations.map((op, i) => (i === index ? updater(op as T) : op));
    onChangeOperations(next);
  };

  const handleSelectBuiltInPreset = (presetId: BuiltInPresetId) => {
    const nextOps = applyBuiltInPreset(presetId, inspection, preferences);
    setSelectedPresetId(presetId);
    setActiveSavedPresetName(null);
    onChangeOperations(nextOps);
  };

  const handleSaveCustomPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed) {
      setSaveFeedback('Enter a name for your preset.');
      return;
    }
    try {
      const created = saveCustomPreset({
        name: trimmed,
        operations,
        formulaProtection,
        includeCleaningFlags,
      });
      setSavedPresets(listSavedPresets());
      setNewPresetName('');
      setActiveSavedPresetName(created.name);
      setSaveFeedback(`Saved "${created.name}".`);
    } catch (err) {
      setSaveFeedback(err instanceof Error ? err.message : 'Unable to save preset.');
    }
  };

  const handleApplySavedPreset = (preset: SavedCustomPreset) => {
    const adapted = applySavedPresetToInspection(preset, inspection, preferences);
    onChangeOperations(adapted);
    onChangeFormulaProtection(preset.formulaProtection);
    onChangeIncludeCleaningFlags?.(preset.includeCleaningFlags);
    setSelectedPresetId(null);
    setActiveSavedPresetName(preset.name);
    setSaveFeedback(`Applied "${preset.name}".`);
  };

  const handleCommitRenamePreset = (id: string) => {
    const updated = renameCustomPreset(id, editingPresetDraft);
    if (updated) {
      setSavedPresets(listSavedPresets());
      if (activeSavedPresetName) setActiveSavedPresetName(updated.name);
    }
    setEditingPresetId(null);
    setEditingPresetDraft('');
  };

  const handleDeleteSavedPreset = (id: string) => {
    deleteCustomPreset(id);
    setSavedPresets(listSavedPresets());
  };

  const presetPreview = useMemo(() => {
    if (!selectedPresetId) return null;
    return previewPresetApplication(selectedPresetId, inspection, preferences);
  }, [selectedPresetId, inspection, preferences]);

  const enabledCount = operations.filter((o) => o.enabled).length;
  const serverCreditEquivalent = estimateCreditsForRows(inspection.rowCount);

  return (
    <section
      id="operations"
      aria-labelledby="operations-heading"
      className="flex flex-col gap-space-200"
    >
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-space-100">
        <div>
          <h2
            id="operations-heading"
            className="font-title text-title-md text-text-primary"
          >
            Cleaning Rules &amp; Presets
          </h2>
          <p className="font-mono text-caption text-text-muted tabular-nums">
            {enabledCount} active rule{enabledCount === 1 ? '' : 's'}
            {activeSavedPresetName ? ` · "${activeSavedPresetName}"` : ''}
            {selectedPresetId ? ` · ${BUILT_IN_PRESETS.find((p) => p.id === selectedPresetId)?.name}` : ''}
            {' · '}0 browser cr ({serverCreditEquivalent} server cr)
          </p>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={onRunCleaning}
          className="glass-btn-primary inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-space-200 py-space-75 font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{submitLabel}</span>
        </button>
      </div>

      {/* 1. Smart Built-In Presets */}
      <div className="rounded-lg border border-outline bg-surface p-space-200 space-y-space-100">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            <span className="font-label text-label-sm text-text-primary">
              Smart Presets
            </span>
          </div>
          <button
            type="button"
            data-testid="preset-save"
            onClick={() => setShowSavedPanel((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md border border-outline bg-surface-elevated px-2.5 py-1 font-label text-xs text-text-primary hover:bg-surface-interactive cursor-pointer"
          >
            <Bookmark className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Saved ({savedPresets.length})</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {BUILT_IN_PRESETS.map((preset) => {
            const isSelected = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectBuiltInPreset(preset.id)}
                className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-primary bg-info-tint text-text-primary shadow-xs'
                    : 'border-outline bg-surface-elevated hover:border-primary/40 hover:bg-surface'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-label text-xs font-semibold text-text-primary">
                    {preset.name}
                  </span>
                  {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />}
                </div>
                <p className="mt-0.5 text-[11px] text-text-secondary line-clamp-2">
                  {preset.tagline}
                </p>
              </button>
            );
          })}
        </div>

        {presetPreview && (
          <div className="rounded-md border border-primary/25 bg-info-tint p-2.5 text-[11px] space-y-1">
            <p className="font-semibold text-accent-light">
              {presetPreview.preset.name}: {presetPreview.preset.description}
            </p>
            <p className="text-text-secondary">
              <strong className="text-text-primary">Active rules:</strong>{' '}
              {presetPreview.enabledRulesSummary.join(', ')}.
            </p>
            <p className="text-on-success-tint font-medium">
              {presetPreview.preset.protectsNote}
              {presetPreview.matchedColumns.protectedCodes.length > 0
                ? ` (${presetPreview.matchedColumns.protectedCodes.join(', ')})`
                : ''}
            </p>
          </div>
        )}

        {/* Saved Custom Presets Drawer */}
        {showSavedPanel && (
          <div className="border-t border-outline pt-space-100 space-y-space-100 text-xs">
            <form onSubmit={handleSaveCustomPreset} className="flex items-center gap-1.5">
              <input
                type="text"
                data-testid="preset-name"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                placeholder="Save current rules as..."
                aria-label="Custom preset name"
                maxLength={80}
                className="glass-input flex-1 rounded-md px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="glass-btn-secondary inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 py-1 font-label text-xs cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Save</span>
              </button>
            </form>

            {saveFeedback && (
              <p className="text-[11px] font-medium text-accent-light">{saveFeedback}</p>
            )}

            {savedPresets.length === 0 ? (
              <p className="rounded-md border border-dashed border-outline bg-surface-elevated p-2.5 text-[11px] text-text-muted">
                No saved presets yet. Toggle the rules you want and click Save to reuse them on future spreadsheets (stored locally in your browser).
              </p>
            ) : (
              <ul className="space-y-1.5">
                {savedPresets.map((preset) => {
                  const isEditing = editingPresetId === preset.id;
                  return (
                    <li
                      key={preset.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-outline bg-surface-elevated px-2.5 py-1.5"
                    >
                      {isEditing ? (
                        <div className="flex flex-1 items-center gap-1">
                          <input
                            type="text"
                            value={editingPresetDraft}
                            onChange={(e) => setEditingPresetDraft(e.target.value)}
                            aria-label={`Rename preset ${preset.name}`}
                            className="glass-input flex-1 rounded px-2 py-1 text-xs"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleCommitRenamePreset(preset.id);
                              } else if (e.key === 'Escape') {
                                setEditingPresetId(null);
                              }
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleCommitRenamePreset(preset.id)}
                            aria-label="Save preset name"
                            className="p-1 text-on-success-tint cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPresetId(null)}
                            aria-label="Cancel rename"
                            className="p-1 text-text-muted cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleApplySavedPreset(preset)}
                            className="flex-1 text-left font-medium text-text-primary hover:text-primary truncate cursor-pointer"
                            title={`Apply saved preset "${preset.name}"`}
                          >
                            {preset.name}{' '}
                            <span className="font-mono text-[10px] text-text-muted">
                              ({preset.operations.filter((o) => o.enabled).length} rules)
                            </span>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPresetId(preset.id);
                                setEditingPresetDraft(preset.name);
                              }}
                              aria-label={`Rename ${preset.name}`}
                              className="p-1 text-text-muted hover:text-text-primary cursor-pointer"
                            >
                              <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedPreset(preset.id)}
                              aria-label={`Delete ${preset.name}`}
                              className="p-1 text-text-muted hover:text-on-error-tint cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* 2. Plain-English Rule Cards */}
      <div className="space-y-space-100">
        {operations.map((op, index) => {
          const meta = OP_METADATA[op.id];
          if (meta.advancedOnly && !showAdvanced && !op.enabled) {
            return null;
          }

          return (
            <div
              key={op.id}
              className={`rounded-lg border p-space-200 transition-colors duration-150 ${
                op.enabled
                  ? 'border-primary/45 bg-surface shadow-xs'
                  : 'border-outline bg-surface/80 hover:bg-surface'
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
                      {meta.title}
                    </span>
                    <p className="mt-0.5 font-caption text-caption text-text-secondary leading-relaxed">
                      {meta.description}
                    </p>
                    <p className="mt-1 inline-flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-text-muted">
                      <span className="rounded bg-error-tint px-1.5 py-0.5 text-on-error-tint">
                        {meta.exampleBefore}
                      </span>
                      <span aria-hidden="true">→</span>
                      <span className="rounded bg-success-tint px-1.5 py-0.5 text-on-success-tint">
                        {meta.exampleAfter}
                      </span>
                    </p>
                  </div>
                </label>

                {showAdvanced && (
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
                )}
              </div>

              {op.enabled && op.id === 'remove_duplicates' && (
                <div className="mt-space-100 pl-6 space-y-space-100 border-t border-outline pt-space-100 text-xs">
                  <div className="flex flex-wrap items-center gap-space-100">
                    <span className="font-medium text-text-secondary">Keep which copy:</span>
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
                      <span>Keep first row</span>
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
                      <span>Keep latest row</span>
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
                      Merge repeat records sharing an ID or email (fills blanks safely)
                    </span>
                  </label>

                  {showAdvanced && op.params.mergeNearDuplicates && (
                    <div className="space-y-1.5">
                      <p className="font-medium text-text-secondary">
                        Merge match columns (blank auto-detects{' '}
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

                  {showAdvanced && (
                    <div className="space-y-1.5">
                      <p className="font-medium text-text-secondary">
                        Exact duplicate key columns (leave unchecked to match whole row):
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
                  )}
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
                    <span>Collapse repeated inner spaces</span>
                  </label>
                </div>
              )}

              {op.enabled && op.id === 'placeholder_to_null' && showAdvanced && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 text-xs space-y-1.5">
                  <label className="block">
                    <span className="font-medium text-text-secondary">
                      Placeholder markers to clear (comma-separated):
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
                    <span className="font-medium text-text-secondary">Letter style:</span>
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
                      <option value="title">Title Case (John Doe)</option>
                      <option value="lower">lowercase (john doe)</option>
                      <option value="upper">UPPERCASE (JOHN DOE)</option>
                      <option value="none">Keep existing case</option>
                    </select>
                  </label>
                  {showAdvanced && (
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
                      <span>Merge capitalization variants (keeps acronyms ≤3 letters intact)</span>
                    </label>
                  )}
                </div>
              )}

              {op.enabled && op.id === 'standardize_dates' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 space-y-space-75 text-xs">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-medium text-text-secondary">
                      How should ambiguous dates like 03/04/2025 be read?
                    </span>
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
                      <span>Day-first (DD/MM/YYYY → Apr 3)</span>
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
                      <span>Month-first (MM/DD/YYYY → Mar 4)</span>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-space-100">
                    <label className="inline-flex items-center gap-2">
                      <span className="font-medium text-text-secondary">Output format:</span>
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
                        <option value="YYYY-MM-DD">YYYY-MM-DD (Recommended)</option>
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
                      <span>Clear impossible dates</span>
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
                    <span>Clear invalid emails to blank (keeps record in audit log)</span>
                  </label>
                </div>
              )}

              {op.enabled && op.id === 'normalize_phone_numbers' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 flex flex-col gap-space-75 text-xs">
                  <label className="inline-flex items-center justify-between gap-2">
                    <span className="font-medium text-text-secondary">Default country:</span>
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
                    <span className="font-medium text-text-secondary">Phone style:</span>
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
                    <span>Clear invalid or fake phone numbers (e.g. 0000000000)</span>
                  </label>
                </div>
              )}

              {op.enabled && op.id === 'validate_numbers' && (
                <div className="mt-space-100 pl-6 border-t border-outline pt-space-100 flex flex-col gap-space-75 text-xs">
                  <label className="inline-flex items-center justify-between gap-2">
                    <span className="font-medium text-text-secondary">Maximum quantity:</span>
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
                    <span>Clear invalid or negative sentinel numbers</span>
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
                            ({col.missingCount} blank)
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
                            <option value="keep">Keep blank</option>
                            <option value="remove_row">Remove row</option>
                            <option value="fill_constant">Fill with text</option>
                            <option value="fill_zero">Fill with 0</option>
                            {isNumeric && <option value="fill_mean">Fill average</option>}
                            {isNumeric && <option value="fill_median">Fill middle value</option>}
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
                    <span className="font-medium text-text-secondary">Header style:</span>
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
                      <option value="custom">Custom names</option>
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

      {/* 3. Collapsible Advanced Safety & Order Controls */}
      <div className="rounded-lg border border-outline bg-surface overflow-hidden">
        <button
          type="button"
          aria-expanded={showAdvanced}
          onClick={() => setShowAdvanced((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 px-space-200 py-space-100 text-left font-label text-label-sm text-text-primary hover:bg-surface-elevated cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Advanced settings (safety, rule order &amp; audit column)</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 text-text-muted transition-transform duration-200 ${
              showAdvanced ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showAdvanced && (
          <div className="border-t border-outline p-space-200 space-y-space-100 bg-surface-elevated">
            <div className="rounded-md border border-outline bg-surface p-space-100 flex items-start justify-between gap-space-100">
              <div className="flex items-start gap-space-100">
                <Shield className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <div className="text-xs">
                  <p className="font-semibold text-text-primary">
                    CSV Formula Protection (Default ON)
                  </p>
                  <p className="mt-0.5 text-text-secondary">
                    Escapes risky leading <code className="font-mono text-accent-light">= + - @</code> while keeping valid <code className="font-mono text-accent-light">+91...</code> phones safe.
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
              <div className="rounded-md border border-outline bg-surface p-space-100 flex items-start justify-between gap-space-100">
                <div className="flex items-start gap-space-100">
                  <Flag className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <div className="text-xs">
                    <p className="font-semibold text-text-primary">
                      Include <code className="font-mono text-accent-light">_cleaning_flags</code> column
                    </p>
                    <p className="mt-0.5 text-text-secondary">
                      Adds a helper column listing every fix triggered on each row.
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
        )}
      </div>

      <button
        type="button"
        disabled={isBusy}
        onClick={onRunCleaning}
        className="glass-btn-primary w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg px-space-200 py-space-100 font-label text-label-lg cursor-pointer disabled:opacity-50"
      >
        <Play className="h-4 w-4" aria-hidden="true" />
        <span>{submitLabel}</span>
      </button>
    </section>
  );
};
