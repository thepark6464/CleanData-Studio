import { buildDefaultOperations, type DefaultOperationPreferences } from './engine';
import type {
  CleaningOperationConfig,
  DatasetInspection,
  OperationId,
} from './types';

export const SAVED_PRESETS_STORAGE_KEY = 'cleandata_custom_presets_v1';
export const SAVED_PRESETS_SCHEMA_VERSION = 1;
export const MAX_SAVED_PRESETS = 25;

const ALLOWED_OPERATION_IDS = new Set<OperationId>([
  'remove_empty_rows',
  'remove_duplicates',
  'trim_whitespace',
  'placeholder_to_null',
  'canonicalize_coupons',
  'normalize_text',
  'standardize_dates',
  'normalize_emails',
  'normalize_phone_numbers',
  'validate_numbers',
  'handle_missing_values',
  'rename_columns',
]);

export interface SavedCustomPreset {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  formulaProtection: boolean;
  includeCleaningFlags: boolean;
  operations: CleaningOperationConfig[];
}

interface StoredPresetEnvelope {
  version: number;
  presets: SavedCustomPreset[];
}

function getSafeStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function isValidOperationConfig(candidate: unknown): candidate is CleaningOperationConfig {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !ALLOWED_OPERATION_IDS.has(obj.id as OperationId)) {
    return false;
  }
  if (typeof obj.enabled !== 'boolean') return false;
  if (!obj.params || typeof obj.params !== 'object' || Array.isArray(obj.params)) {
    return false;
  }
  return true;
}

export function isValidSavedPreset(candidate: unknown): candidate is SavedCustomPreset {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.id !== 'string' || obj.id.trim().length === 0) return false;
  if (typeof obj.name !== 'string' || obj.name.trim().length === 0 || obj.name.length > 80) {
    return false;
  }
  if (typeof obj.createdAt !== 'string' || typeof obj.updatedAt !== 'string') return false;
  if (typeof obj.formulaProtection !== 'boolean') return false;
  if (typeof obj.includeCleaningFlags !== 'boolean') return false;
  if (!Array.isArray(obj.operations) || obj.operations.length === 0) return false;
  return obj.operations.every(isValidOperationConfig);
}

function readEnvelope(storage?: Storage | null): SavedCustomPreset[] {
  const store = getSafeStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(SAVED_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;

    // Support versioned envelope cleanly and discard corrupted/invalid entries
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      (parsed as StoredPresetEnvelope).version === SAVED_PRESETS_SCHEMA_VERSION &&
      Array.isArray((parsed as StoredPresetEnvelope).presets)
    ) {
      return (parsed as StoredPresetEnvelope).presets.filter(isValidSavedPreset);
    }

    return [];
  } catch {
    return [];
  }
}

function writeEnvelope(presets: SavedCustomPreset[], storage?: Storage | null): boolean {
  const store = getSafeStorage(storage);
  if (!store) return false;
  try {
    const payload: StoredPresetEnvelope = {
      version: SAVED_PRESETS_SCHEMA_VERSION,
      presets: presets.slice(0, MAX_SAVED_PRESETS),
    };
    store.setItem(SAVED_PRESETS_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

function cloneOperations(operations: CleaningOperationConfig[]): CleaningOperationConfig[] {
  return JSON.parse(JSON.stringify(operations)) as CleaningOperationConfig[];
}

export function listSavedPresets(storage?: Storage | null): SavedCustomPreset[] {
  return readEnvelope(storage);
}

export function saveCustomPreset(
  input: {
    name: string;
    operations: CleaningOperationConfig[];
    formulaProtection: boolean;
    includeCleaningFlags: boolean;
  },
  storage?: Storage | null,
): SavedCustomPreset {
  const cleanName = input.name.trim().slice(0, 80);
  if (!cleanName) {
    throw new Error('Preset name cannot be empty.');
  }

  const validOps = cloneOperations(input.operations).filter(isValidOperationConfig);
  if (validOps.length === 0) {
    throw new Error('Preset must contain at least one valid rule.');
  }

  const existing = readEnvelope(storage);
  const now = new Date().toISOString();
  const created: SavedCustomPreset = {
    id: `preset_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    createdAt: now,
    updatedAt: now,
    formulaProtection: Boolean(input.formulaProtection),
    includeCleaningFlags: Boolean(input.includeCleaningFlags),
    operations: validOps,
  };

  const next = [created, ...existing].slice(0, MAX_SAVED_PRESETS);
  writeEnvelope(next, storage);
  return created;
}

export function renameCustomPreset(
  id: string,
  nextName: string,
  storage?: Storage | null,
): SavedCustomPreset | null {
  const cleanName = nextName.trim().slice(0, 80);
  if (!cleanName) return null;

  const existing = readEnvelope(storage);
  let updatedItem: SavedCustomPreset | null = null;
  const next = existing.map((item) => {
    if (item.id !== id) return item;
    updatedItem = {
      ...item,
      name: cleanName,
      updatedAt: new Date().toISOString(),
    };
    return updatedItem;
  });

  if (updatedItem) {
    writeEnvelope(next, storage);
  }
  return updatedItem;
}

export function deleteCustomPreset(id: string, storage?: Storage | null): boolean {
  const existing = readEnvelope(storage);
  const next = existing.filter((item) => item.id !== id);
  if (next.length === existing.length) return false;
  writeEnvelope(next, storage);
  return true;
}

/**
 * Maps a saved preset cleanly onto the currently loaded spreadsheet inspection,
 * filtering column lists safely to headers that actually exist in the current file
 * while retaining full operation order and parameters.
 */
export function applySavedPresetToInspection(
  preset: SavedCustomPreset,
  inspection: DatasetInspection,
  preferences?: DefaultOperationPreferences,
): CleaningOperationConfig[] {
  const availableHeaders = new Set(inspection.headers);
  const savedById = new Map<OperationId, CleaningOperationConfig>();
  for (const op of preset.operations) {
    if (isValidOperationConfig(op)) {
      savedById.set(op.id, cloneOperations([op])[0]);
    }
  }

  const ordered: CleaningOperationConfig[] = [];
  for (const savedOp of preset.operations) {
    if (!isValidOperationConfig(savedOp)) continue;
    const adapted = cloneOperations([savedOp])[0];

    if (adapted.id === 'remove_duplicates') {
      adapted.params.keyColumns = adapted.params.keyColumns.filter((c) =>
        availableHeaders.has(c),
      );
      if (adapted.params.mergeKeyColumns) {
        adapted.params.mergeKeyColumns = adapted.params.mergeKeyColumns.filter((c) =>
          availableHeaders.has(c),
        );
      }
    } else if (adapted.id === 'handle_missing_values') {
      const nextStrategies: typeof adapted.params.strategies = {};
      for (const [col, strat] of Object.entries(adapted.params.strategies)) {
        if (availableHeaders.has(col)) nextStrategies[col] = strat;
      }
      adapted.params.strategies = nextStrategies;
    } else if (adapted.id === 'rename_columns') {
      const nextCustom: Record<string, string> = {};
      for (const [col, target] of Object.entries(adapted.params.customMap)) {
        if (availableHeaders.has(col)) nextCustom[col] = target;
      }
      adapted.params.customMap = nextCustom;
    } else if ('columns' in adapted.params && Array.isArray(adapted.params.columns)) {
      adapted.params.columns = adapted.params.columns.filter((c) =>
        availableHeaders.has(c),
      );
    }

    ordered.push(adapted);
  }

  // Ensure any newer built-in operations omitted from an older saved preset are appended disabled
  const defaults = buildDefaultOperations(inspection, preferences);
  for (const defOp of defaults) {
    if (!savedById.has(defOp.id)) {
      ordered.push({ ...defOp, enabled: false });
    }
  }

  return ordered;
}
