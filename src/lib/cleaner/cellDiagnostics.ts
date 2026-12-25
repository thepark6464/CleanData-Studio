import type {
  ColumnProfile,
  ColumnType,
  DatasetInspection,
  NumericColumnRule,
  SupportedPhoneRegion,
} from './types';
import {
  COUPON_EMPTY_TOKENS,
  classifyCellType,
  defaultNumericRuleForHeader,
  getMaxAllowedDateYear,
  isCouponHeader,
  isFormulaTrigger,
  isMissingValue,
  isValidEmailSyntax,
  parseDateValue,
  validateAndFormatPhone,
  validateNumericValue,
} from './validators';

export type CellHighlightCategory = 'invalid' | 'suspicious' | 'missing';

export type CellIssueCode =
  | 'missing_value'
  | 'invalid_email'
  | 'invalid_phone'
  | 'invalid_date'
  | 'invalid_number'
  | 'formula_trigger'
  | 'mixed_type'
  | 'ambiguous_date'
  | 'whitespace'
  | 'email_case'
  | 'coupon_sentinel'
  | 'case_variant';

export interface SuggestedCorrection {
  value: string;
  description: string;
}

export interface CellIssue {
  id: string;
  rowIndex: number; // 0-indexed
  rowNumber: number; // 1-indexed
  columnIndex: number;
  columnName: string;
  detectedType: ColumnType;
  originalValue: string;
  category: CellHighlightCategory;
  categoryLabel: string;
  code: CellIssueCode;
  title: string;
  reason: string;
  rule: string;
  suggestedCorrection: SuggestedCorrection | null;
}

export interface CellCategoryCounts {
  total: number;
  invalid: number;
  suspicious: number;
  missing: number;
}

export interface ColumnDiagnosticsContext {
  columnIndex: number;
  columnName: string;
  detectedType: ColumnType;
  isCouponCol: boolean;
  isNumericCol: boolean;
  numericRule: NumericColumnRule | null;
  dominantMixedType: Exclude<ColumnType, 'mixed' | 'empty'> | null;
  /** Canonical preferred casing per lowercased space-collapsed key when multiple surface forms exist */
  canonicalVariantByNormKey: Map<string, string>;
}

export interface EvaluateCellOptions {
  dayFirst?: boolean;
  phoneRegion?: SupportedPhoneRegion;
}

export interface DatasetCellDiagnostics {
  totalIssues: number;
  countsByCategory: CellCategoryCounts;
  countsByColumn: Record<string, CellCategoryCounts>;
  columnContexts: ColumnDiagnosticsContext[];
  issues: CellIssue[];
  isIndexedListTruncated: boolean;
  maxIndexedIssues: number;
  inspectCell: (rowIndex: number, colIndex: number, rawValue?: string) => CellIssue | null;
}

export const MAX_INDEXED_CELL_ISSUES = 5000;
const MAX_VARIANT_KEYS = 4000;

const CATEGORY_LABELS: Record<CellHighlightCategory, string> = {
  invalid: 'Invalid value',
  suspicious: 'Suspicious / inconsistent',
  missing: 'Missing value',
};

function isCompatibleWithExpectedType(
  cellType: Exclude<ColumnType, 'mixed' | 'empty'>,
  expectedType: ColumnType,
): boolean {
  if (expectedType === 'text' || expectedType === 'mixed' || expectedType === 'empty') {
    return true;
  }
  if (expectedType === 'decimal' && (cellType === 'integer' || cellType === 'decimal')) {
    return true;
  }
  return cellType === expectedType;
}

/**
 * Computes read-only per-column context (dominant type in mixed columns, casing variant map)
 * without mutating the source rows.
 */
export function buildColumnDiagnosticsContext(
  colProfile: ColumnProfile,
  rows: ReadonlyArray<ReadonlyArray<string>>,
): ColumnDiagnosticsContext {
  const colIdx = colProfile.index;
  const header = colProfile.name;
  const detectedType = colProfile.detectedType;
  const isCouponCol = isCouponHeader(header);
  const isNumericCol = detectedType === 'integer' || detectedType === 'decimal';
  const numericRule = defaultNumericRuleForHeader(header);

  const trackVariants = (detectedType === 'text' || detectedType === 'mixed') && !isCouponCol;
  const trackDominant = detectedType === 'mixed';

  const typeCounts: Record<Exclude<ColumnType, 'mixed' | 'empty'>, number> = {
    text: 0,
    integer: 0,
    decimal: 0,
    date: 0,
    email: 0,
    phone: 0,
    boolean: 0,
  };

  // Track exact trimmed string frequency per lowercased key so we know the dominant casing variant
  const variantFreqByNorm = new Map<string, Map<string, number>>();

  if (trackVariants || trackDominant) {
    for (let r = 0; r < rows.length; r++) {
      const raw = rows[r]?.[colIdx] ?? '';
      const trimmed = raw.trim();
      if (isMissingValue(raw)) continue;
      if (isCouponCol && (trimmed === '' || COUPON_EMPTY_TOKENS.has(trimmed.toLowerCase()))) {
        continue;
      }

      if (trackDominant) {
        const ct = classifyCellType(raw, header);
        typeCounts[ct]++;
      }

      if (trackVariants) {
        const normKey = trimmed.toLowerCase().replace(/\s+/g, ' ');
        let countsForKey = variantFreqByNorm.get(normKey);
        if (!countsForKey && variantFreqByNorm.size < MAX_VARIANT_KEYS) {
          countsForKey = new Map<string, number>();
          variantFreqByNorm.set(normKey, countsForKey);
        }
        if (countsForKey && (countsForKey.has(trimmed) || countsForKey.size < 6)) {
          countsForKey.set(trimmed, (countsForKey.get(trimmed) ?? 0) + 1);
        }
      }
    }
  }

  let dominantMixedType: Exclude<ColumnType, 'mixed' | 'empty'> | null = null;
  if (trackDominant) {
    let bestType: Exclude<ColumnType, 'mixed' | 'empty'> = 'text';
    let bestCount = -1;
    (Object.entries(typeCounts) as Array<[Exclude<ColumnType, 'mixed' | 'empty'>, number]>).forEach(
      ([t, count]) => {
        if (count > bestCount) {
          bestCount = count;
          bestType = t;
        }
      },
    );
    dominantMixedType = bestType;
  }

  const canonicalVariantByNormKey = new Map<string, string>();
  if (trackVariants) {
    for (const [normKey, freqMap] of variantFreqByNorm.entries()) {
      if (freqMap.size <= 1) continue;
      // Pick the most frequent variant (tie-break: prefer Title/Mixed over all-lowercase, then lexical)
      let canonical = '';
      let maxCount = -1;
      for (const [variant, count] of freqMap.entries()) {
        if (
          count > maxCount ||
          (count === maxCount && variant !== variant.toLowerCase() && canonical === canonical.toLowerCase())
        ) {
          maxCount = count;
          canonical = variant;
        }
      }
      if (canonical) {
        canonicalVariantByNormKey.set(normKey, canonical);
      }
    }
  }

  return {
    columnIndex: colIdx,
    columnName: header,
    detectedType,
    isCouponCol,
    isNumericCol,
    numericRule,
    dominantMixedType,
    canonicalVariantByNormKey,
  };
}

function makeIssue(
  ctx: ColumnDiagnosticsContext,
  rowIndex: number,
  originalValue: string,
  params: {
    category: CellHighlightCategory;
    code: CellIssueCode;
    title: string;
    reason: string;
    rule: string;
    suggestedCorrection: SuggestedCorrection | null;
  },
): CellIssue {
  return {
    id: `r${rowIndex}:c${ctx.columnIndex}`,
    rowIndex,
    rowNumber: rowIndex + 1,
    columnIndex: ctx.columnIndex,
    columnName: ctx.columnName,
    detectedType: ctx.detectedType,
    originalValue,
    category: params.category,
    categoryLabel: CATEGORY_LABELS[params.category],
    code: params.code,
    title: params.title,
    reason: params.reason,
    rule: params.rule,
    suggestedCorrection: params.suggestedCorrection,
  };
}

/**
 * Deterministically evaluates a single spreadsheet cell against column rules and dataset context.
 * Returns null if the cell passes all checks without issues.
 */
export function evaluateCellIssue(
  rawValue: string,
  rowIndex: number,
  ctx: ColumnDiagnosticsContext,
  options: EvaluateCellOptions = {},
): CellIssue | null {
  const val = rawValue ?? '';
  const trimmed = val.trim();
  const collapsed = trimmed.replace(/ {2,}|\t+/g, ' ');
  const dayFirst = options.dayFirst ?? true;
  const phoneRegion = options.phoneRegion ?? 'IN';

  // 1. Coupon columns treat blank ("") as valid "no coupon" state
  if (ctx.isCouponCol && trimmed === '') {
    if (val !== '') {
      return makeIssue(ctx, rowIndex, val, {
        category: 'suspicious',
        code: 'whitespace',
        title: 'Whitespace-only coupon cell',
        reason: 'Contains spaces inside an otherwise blank coupon cell.',
        rule: 'Trim whitespace on coupon/promo code columns',
        suggestedCorrection: {
          value: '',
          description: 'Clear stray spaces to canonical empty coupon cell',
        },
      });
    }
    return null;
  }

  if (ctx.isCouponCol && COUPON_EMPTY_TOKENS.has(trimmed.toLowerCase())) {
    return makeIssue(ctx, rowIndex, val, {
      category: 'suspicious',
      code: 'coupon_sentinel',
      title: `Sentinel coupon token "${trimmed}"`,
      reason: `Literal "${trimmed}" represents "no coupon" and can skew promo analytics.`,
      rule: 'Canonicalize coupon sentinels (NONE, N/A, nil) to empty string',
      suggestedCorrection: {
        value: '',
        description: `Clear sentinel token "${trimmed}" to empty cell`,
      },
    });
  }

  // 2. Missing values & placeholder tokens (Yellow / Missing)
  // Checked before formula triggers so literal "-" placeholder is categorized as Missing, not Formula
  if (isMissingValue(val)) {
    const isPlaceholder = trimmed !== '';
    return makeIssue(ctx, rowIndex, val, {
      category: 'missing',
      code: 'missing_value',
      title: isPlaceholder ? `Missing placeholder "${trimmed}"` : 'Missing / empty cell',
      reason: isPlaceholder
        ? `"${trimmed}" is a text placeholder representing a missing value.`
        : `Cell in column "${ctx.columnName}" is empty.`,
      rule: 'Completeness & missing placeholder detection (empty, N/A, null, unknown, ??, -)',
      suggestedCorrection: isPlaceholder
        ? {
            value: '',
            description: `Convert placeholder "${trimmed}" into a clean empty cell`,
          }
        : null,
    });
  }

  // 3. Formula-injection risk (Red / Invalid)
  if (isFormulaTrigger(val, ctx.isNumericCol)) {
    return makeIssue(ctx, rowIndex, val, {
      category: 'invalid',
      code: 'formula_trigger',
      title: 'Formula-injection risk',
      reason: `Cell starts with "${val.charAt(0)}", which spreadsheet apps can evaluate as an active formula.`,
      rule: 'CSV/XLSX Formula Guard (=, +, -, @, tab, CR prefix check)',
      suggestedCorrection: {
        value: `'${val}`,
        description: "Prefix with single quote (') so spreadsheets treat it as plain text",
      },
    });
  }

  // 4. Column-type invalid checks (Red / Invalid)
  if (ctx.detectedType === 'email') {
    if (!isValidEmailSyntax(val)) {
      const canTrimFix = trimmed !== val && isValidEmailSyntax(trimmed);
      return makeIssue(ctx, rowIndex, val, {
        category: 'invalid',
        code: 'invalid_email',
        title: 'Invalid email syntax',
        reason: `"${trimmed}" does not match a valid local@domain.tld email address.`,
        rule: 'Email syntax validation (local@domain.tld, <= 254 chars, no "..")',
        suggestedCorrection: canTrimFix
          ? {
              value: trimmed.toLowerCase(),
              description: 'Trim surrounding spaces and lowercase valid email',
            }
          : null,
      });
    }
  } else if (ctx.detectedType === 'date') {
    const parsed = parseDateValue(val, dayFirst, 'YYYY-MM-DD');
    if (!parsed.valid) {
      const maxYear = getMaxAllowedDateYear();
      return makeIssue(ctx, rowIndex, val, {
        category: 'invalid',
        code: 'invalid_date',
        title: 'Invalid or out-of-range date',
        reason: `"${trimmed}" is not a valid calendar date between 1990 and ${maxYear}.`,
        rule: `Calendar date validation (1990–${maxYear}, valid month/day & leap-year check)`,
        suggestedCorrection: null,
      });
    }
    if (parsed.ambiguous) {
      const dmy = parseDateValue(val, true, 'YYYY-MM-DD').formatted;
      const mdy = parseDateValue(val, false, 'YYYY-MM-DD').formatted;
      return makeIssue(ctx, rowIndex, val, {
        category: 'suspicious',
        code: 'ambiguous_date',
        title: 'Ambiguous date (DD/MM vs MM/DD)',
        reason: `Both day and month in "${trimmed}" are <= 12 (${dmy ?? trimmed} if DD/MM, ${mdy ?? trimmed} if MM/DD).`,
        rule: `Date order ambiguity check (currently configured: ${dayFirst ? 'Day-first DD/MM' : 'Month-first MM/DD'})`,
        suggestedCorrection: null,
      });
    }
  } else if (ctx.detectedType === 'phone') {
    const phoneCheck = validateAndFormatPhone(val, phoneRegion, 'E.164');
    if (!phoneCheck.valid) {
      return makeIssue(ctx, rowIndex, val, {
        category: 'invalid',
        code: 'invalid_phone',
        title: 'Invalid or junk phone number',
        reason: `"${trimmed}" failed ${phoneRegion} phone validation (invalid length, repeated digits, or sequential junk).`,
        rule: `libphonenumber-js validation (${phoneRegion} default region + junk-digit check)`,
        suggestedCorrection: null,
      });
    }
  } else if (ctx.numericRule) {
    const numRes = validateNumericValue(val, ctx.numericRule);
    if (!numRes.valid) {
      const rangeParts: string[] = [];
      if (ctx.numericRule.min !== undefined) rangeParts.push(`min ${ctx.numericRule.min}`);
      if (ctx.numericRule.max !== undefined) rangeParts.push(`max ${ctx.numericRule.max}`);
      const rangeText = rangeParts.length > 0 ? ` (${rangeParts.join(', ')})` : '';
      return makeIssue(ctx, rowIndex, val, {
        category: 'invalid',
        code: 'invalid_number',
        title: 'Invalid or out-of-range number',
        reason: `"${trimmed}" violates ${ctx.numericRule.mode.replace(/_/g, ' ')} constraints${rangeText}.`,
        rule: `Numeric validation rule: ${ctx.numericRule.mode}${rangeText}, sentinels excluded`,
        suggestedCorrection: null,
      });
    }
  } else if (ctx.isNumericCol) {
    if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(trimmed) || !Number.isFinite(Number(trimmed))) {
      return makeIssue(ctx, rowIndex, val, {
        category: 'invalid',
        code: 'invalid_number',
        title: 'Non-numeric value in numeric column',
        reason: `"${trimmed}" is not a valid finite ${ctx.detectedType}.`,
        rule: `Strict ${ctx.detectedType} column type check`,
        suggestedCorrection: null,
      });
    }
  }

  // 5. Mixed-type minority values (Orange / Suspicious)
  const cellType = classifyCellType(val, ctx.columnName);
  if (ctx.detectedType === 'mixed' && ctx.dominantMixedType) {
    if (!isCompatibleWithExpectedType(cellType, ctx.dominantMixedType)) {
      return makeIssue(ctx, rowIndex, val, {
        category: 'suspicious',
        code: 'mixed_type',
        title: `Mixed data type (${cellType} in ${ctx.dominantMixedType} column)`,
        reason: `Most non-empty cells in "${ctx.columnName}" are ${ctx.dominantMixedType}, but "${trimmed}" parses as ${cellType}.`,
        rule: 'Column type consistency check (minority type inside mixed column)',
        suggestedCorrection: null,
      });
    }
  } else if (
    ctx.detectedType !== 'mixed' &&
    ctx.detectedType !== 'text' &&
    ctx.detectedType !== 'empty' &&
    !isCompatibleWithExpectedType(cellType, ctx.detectedType)
  ) {
    return makeIssue(ctx, rowIndex, val, {
      category: 'suspicious',
      code: 'mixed_type',
      title: `Unexpected ${cellType} value`,
      reason: `Expected ${ctx.detectedType} in column "${ctx.columnName}", but "${trimmed}" looks like ${cellType}.`,
      rule: `Column type consistency check (expected ${ctx.detectedType})`,
      suggestedCorrection: null,
    });
  }

  // 6. Extra leading/trailing/repeated whitespace (Orange / Suspicious)
  if (val !== trimmed || / {2,}|\t/.test(val)) {
    const cleanVal =
      ctx.detectedType === 'email' ? collapsed.toLowerCase() : collapsed;
    return makeIssue(ctx, rowIndex, val, {
      category: 'suspicious',
      code: 'whitespace',
      title: 'Extra whitespace',
      reason: 'Value contains leading, trailing, tab, or repeated internal spaces.',
      rule: 'Whitespace hygiene check (trim outer spaces and collapse repeated inner spaces)',
      suggestedCorrection: {
        value: cleanVal,
        description: `Trim whitespace to "${cleanVal}"`,
      },
    });
  }

  // 7. Email uppercase casing (Orange / Suspicious)
  if (ctx.detectedType === 'email' && trimmed !== trimmed.toLowerCase()) {
    const lowerEmail = trimmed.toLowerCase();
    return makeIssue(ctx, rowIndex, val, {
      category: 'suspicious',
      code: 'email_case',
      title: 'Uppercase characters in email',
      reason: `"${trimmed}" contains uppercase letters that can cause duplicate-key mismatches.`,
      rule: 'Canonical email normalization (lowercase trimmed valid emails)',
      suggestedCorrection: {
        value: lowerEmail,
        description: `Lowercase email to "${lowerEmail}"`,
      },
    });
  }

  // 8. Text/Mixed casing variants (Orange / Suspicious)
  if (ctx.canonicalVariantByNormKey.size > 0) {
    const normKey = trimmed.toLowerCase().replace(/\s+/g, ' ');
    const preferred = ctx.canonicalVariantByNormKey.get(normKey);
    if (preferred && preferred !== trimmed) {
      return makeIssue(ctx, rowIndex, val, {
        category: 'suspicious',
        code: 'case_variant',
        title: 'Inconsistent capitalization',
        reason: `"${trimmed}" differs in casing from dominant variant "${preferred}" in column "${ctx.columnName}".`,
        rule: 'Canonical text casing consistency check',
        suggestedCorrection: {
          value: preferred,
          description: `Standardize casing to "${preferred}"`,
        },
      });
    }
  }

  return null;
}

/**
 * Evaluates the entire DatasetInspection deterministically without mutating rows or headers.
 * Computes exact dataset-wide & per-column issue counts and an indexed navigable issue list.
 */
export function collectDatasetCellIssues(
  inspection: DatasetInspection,
  options: EvaluateCellOptions = {},
): DatasetCellDiagnostics {
  const columnContexts = inspection.columnProfiles.map((colProfile) =>
    buildColumnDiagnosticsContext(colProfile, inspection.rows),
  );

  const countsByCategory: CellCategoryCounts = {
    total: 0,
    invalid: 0,
    suspicious: 0,
    missing: 0,
  };

  const countsByColumn: Record<string, CellCategoryCounts> = {};
  for (const col of inspection.columnProfiles) {
    countsByColumn[col.name] = {
      total: 0,
      invalid: 0,
      suspicious: 0,
      missing: 0,
    };
  }

  const issues: CellIssue[] = [];
  let isIndexedListTruncated = false;

  const rowCount = inspection.rows.length;
  const colCount = columnContexts.length;

  for (let rowIdx = 0; rowIdx < rowCount; rowIdx++) {
    const row = inspection.rows[rowIdx] ?? [];
    for (let colIdx = 0; colIdx < colCount; colIdx++) {
      const ctx = columnContexts[colIdx];
      const raw = row[colIdx] ?? '';
      const issue = evaluateCellIssue(raw, rowIdx, ctx, options);
      if (!issue) continue;

      countsByCategory.total++;
      countsByCategory[issue.category]++;

      const colCounts = countsByColumn[ctx.columnName];
      if (colCounts) {
        colCounts.total++;
        colCounts[issue.category]++;
      }

      if (issues.length < MAX_INDEXED_CELL_ISSUES) {
        issues.push(issue);
      } else {
        isIndexedListTruncated = true;
      }
    }
  }

  return {
    totalIssues: countsByCategory.total,
    countsByCategory,
    countsByColumn,
    columnContexts,
    issues,
    isIndexedListTruncated,
    maxIndexedIssues: MAX_INDEXED_CELL_ISSUES,
    inspectCell: (rowIndex: number, colIndex: number, rawValue?: string) => {
      const ctx = columnContexts[colIndex];
      if (!ctx) return null;
      const val = rawValue ?? inspection.rows[rowIndex]?.[colIndex] ?? '';
      return evaluateCellIssue(val, rowIndex, ctx, options);
    },
  };
}

export interface FilterCellIssuesOptions {
  category?: CellHighlightCategory | 'all';
  columnName?: string | null;
  query?: string;
}

/**
 * Deterministically filters collected cell issues by severity category, column name, or substring query.
 */
export function filterCellIssues(
  issues: ReadonlyArray<CellIssue>,
  options: FilterCellIssuesOptions = {},
): CellIssue[] {
  const category = options.category ?? 'all';
  const columnName = options.columnName ?? null;
  const q = (options.query ?? '').trim().toLowerCase();

  return issues.filter((issue) => {
    if (category !== 'all' && issue.category !== category) return false;
    if (columnName && issue.columnName !== columnName) return false;
    if (q) {
      const haystack = `${issue.columnName} ${issue.originalValue} ${issue.title} ${issue.reason}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Steps cleanly to the next or previous issue in a filtered list with wrap-around,
 * respecting row/column order even when starting from a non-flagged or unselected cell.
 */
export function stepFlaggedIssueIndex(
  filteredIssues: ReadonlyArray<CellIssue>,
  currentCell: { rowIndex: number; columnIndex: number } | null,
  direction: 'next' | 'prev',
): { nextIssue: CellIssue | null; positionIndex: number } {
  const len = filteredIssues.length;
  if (len === 0) {
    return { nextIssue: null, positionIndex: -1 };
  }

  if (!currentCell) {
    const idx = direction === 'next' ? 0 : len - 1;
    return { nextIssue: filteredIssues[idx], positionIndex: idx };
  }

  const exactIdx = filteredIssues.findIndex(
    (issue) =>
      issue.rowIndex === currentCell.rowIndex &&
      issue.columnIndex === currentCell.columnIndex,
  );

  if (exactIdx !== -1) {
    const nextIdx =
      direction === 'next' ? (exactIdx + 1) % len : (exactIdx - 1 + len) % len;
    return { nextIssue: filteredIssues[nextIdx], positionIndex: nextIdx };
  }

  const currentPos = currentCell.rowIndex * 10000 + currentCell.columnIndex;
  if (direction === 'next') {
    const afterIdx = filteredIssues.findIndex(
      (issue) => issue.rowIndex * 10000 + issue.columnIndex > currentPos,
    );
    const targetIdx = afterIdx !== -1 ? afterIdx : 0;
    return { nextIssue: filteredIssues[targetIdx], positionIndex: targetIdx };
  } else {
    let beforeIdx = -1;
    for (let i = len - 1; i >= 0; i--) {
      const pos = filteredIssues[i].rowIndex * 10000 + filteredIssues[i].columnIndex;
      if (pos < currentPos) {
        beforeIdx = i;
        break;
      }
    }
    const targetIdx = beforeIdx !== -1 ? beforeIdx : len - 1;
    return { nextIssue: filteredIssues[targetIdx], positionIndex: targetIdx };
  }
}

