import { inspectParsedTable } from './parser';
import type {
  ColumnProfile,
  ColumnType,
  DatasetInspection,
  QualityScoreBreakdown,
  SupportedPhoneRegion,
} from './types';
import {
  buildColumnDiagnosticsContext,
  evaluateCellIssue,
  type CellCategoryCounts,
  type CellIssue,
} from './cellDiagnostics';
import {
  COUPON_EMPTY_TOKENS,
  classifyCellType,
  defaultNumericRuleForHeader,
  isCouponHeader,
  isFormulaTrigger,
  isMissingValue,
  isValidEmailSyntax,
  parseDateValue,
  validateAndFormatPhone,
  validateNumericValue,
} from './validators';

export interface NumericColumnStats {
  count: number;
  nonNumericCount: number;
  min: number;
  max: number;
  mean: number;
  median: number;
  sum: number;
  isSubsetOfMixed: boolean;
}

export interface DateColumnStats {
  validCount: number;
  invalidCount: number;
  ambiguousCount: number;
  minDate: string;
  maxDate: string;
  spanDays: number;
  isSubsetOfMixed: boolean;
}

export interface TypeCountBreakdown {
  type: ColumnType;
  count: number;
  percentage: number;
}

export interface ColumnFrequencyEntry {
  value: string;
  count: number;
  percentage: number;
}

export interface InconsistencyBreakdown {
  totalFlagged: number;
  invalidFormatCount: number;
  mixedTypeCount: number;
  whitespaceCount: number;
  ambiguousDateCount: number;
  formulaTriggerCount: number;
  casingVariantGroupCount: number;
  reasons: string[];
  examples: string[];
}

export interface ColumnCellIssueSummary extends CellCategoryCounts {
  sampleIssues: CellIssue[];
}

export interface ColumnDetailedProfile extends ColumnProfile {
  totalRows: number;
  missingPercentage: number;
  completenessPercentage: number;
  uniquenessPercentage: number;
  isEmptyColumn: boolean;
  numericStats: NumericColumnStats | null;
  dateStats: DateColumnStats | null;
  inconsistency: InconsistencyBreakdown;
  cellIssues: ColumnCellIssueSummary;
  cellTypeDistribution: TypeCountBreakdown[];
  topValues: ColumnFrequencyEntry[];
}

export type DatasetQualityStatus = 'ready' | 'review' | 'cleanup';

export interface DatasetQualitySummary {
  score: number;
  status: DatasetQualityStatus;
  statusLabel: string;
  headline: string;
  breakdown: QualityScoreBreakdown;
}

export interface DatasetProfile {
  filename: string;
  inputFormat: 'csv' | 'xlsx';
  totalRows: number;
  totalColumns: number;
  totalCells: number;
  isPartialMetadata: boolean;
  missingCells: number;
  missingPercentage: number;
  duplicateRowCount: number;
  duplicateRowPercentage: number;
  emptyRowCount: number;
  emptyColumns: string[];
  emptyColumnCount: number;
  inconsistentValueCount: number;
  columnsWithInconsistencies: number;
  mixedTypeColumns: string[];
  typeBreakdown: TypeCountBreakdown[];
  columnProfiles: ColumnDetailedProfile[];
  cellIssueSummary: CellCategoryCounts;
  qualitySummary: DatasetQualitySummary;
}

export interface BuildDatasetProfileOptions {
  dayFirst?: boolean;
  phoneRegion?: SupportedPhoneRegion;
}

const STRICT_NUMBER_REGEX = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
const MAX_TRACKED_VARIANT_KEYS = 4000;
const MAX_TRACKED_FREQ_KEYS = 6000;

function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function roundStat(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(6));
}

function parseStrictFiniteNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || !STRICT_NUMBER_REGEX.test(trimmed)) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function computeMedianFromSorted(sorted: Float64Array): number {
  const len = sorted.length;
  if (len === 0) return 0;
  const mid = Math.floor(len / 2);
  if (len % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function isoDateDiffDays(minIso: string, maxIso: string): number {
  const [y1, m1, d1] = minIso.split('-').map(Number);
  const [y2, m2, d2] = maxIso.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(0, Math.round((t2 - t1) / 86_400_000));
}

function isCompatibleCellType(
  cellType: Exclude<ColumnType, 'mixed' | 'empty'>,
  dominantType: ColumnType,
): boolean {
  if (dominantType === 'text' || dominantType === 'mixed' || dominantType === 'empty') {
    return true;
  }
  if (dominantType === 'decimal' && (cellType === 'integer' || cellType === 'decimal')) {
    return true;
  }
  return cellType === dominantType;
}

function buildQualitySummary(
  breakdown: QualityScoreBreakdown,
  totalRows: number,
  totalColumns: number,
  emptyColumnCount: number,
  inconsistentValueCount: number,
  isPartialMetadata: boolean,
): DatasetQualitySummary {
  if (isPartialMetadata) {
    return {
      score: breakdown.score,
      status: 'review',
      statusLabel: 'Metadata preview only',
      headline:
        'Detailed cell-level profiling requires browser-loaded rows; server processing evaluates all rows securely on run.',
      breakdown,
    };
  }

  if (totalColumns === 0 || totalRows === 0) {
    return {
      score: breakdown.score,
      status: 'review',
      statusLabel: 'No data rows yet',
      headline:
        totalColumns === 0
          ? 'No columns found in the current table.'
          : `${totalColumns} column header${totalColumns === 1 ? '' : 's'} detected with 0 data rows.`,
      breakdown,
    };
  }

  const status: DatasetQualityStatus =
    breakdown.score >= 90 ? 'ready' : breakdown.score >= 70 ? 'review' : 'cleanup';

  const statusLabel =
    status === 'ready'
      ? 'Ready for import'
      : status === 'review'
      ? 'Needs review'
      : 'Needs cleanup';

  const highlights: string[] = [];
  if (breakdown.missingCount > 0) {
    highlights.push(`${breakdown.missingCount.toLocaleString()} missing cell(s)`);
  }
  if (breakdown.duplicateRowCount > 0) {
    highlights.push(`${breakdown.duplicateRowCount.toLocaleString()} duplicate row(s)`);
  }
  if (emptyColumnCount > 0) {
    highlights.push(`${emptyColumnCount} empty column(s)`);
  }
  if (inconsistentValueCount > 0) {
    highlights.push(`${inconsistentValueCount.toLocaleString()} inconsistent value(s)`);
  }

  const headline =
    highlights.length === 0
      ? 'All columns pass format, completeness, and uniqueness checks.'
      : `Detected ${highlights.join(', ')} before cleaning.`;

  return {
    score: breakdown.score,
    status,
    statusLabel,
    headline,
    breakdown,
  };
}

function profileSingleColumn(
  colProfile: ColumnProfile,
  rows: ReadonlyArray<ReadonlyArray<string>>,
  dayFirst: boolean,
  phoneRegion: SupportedPhoneRegion,
): ColumnDetailedProfile {
  const colIdx = colProfile.index;
  const header = colProfile.name;
  const detectedType = colProfile.detectedType;
  const totalRows = rows.length;
  const isCouponCol = isCouponHeader(header);
  const numericRule = defaultNumericRuleForHeader(header);
  const isNumericColumn = detectedType === 'integer' || detectedType === 'decimal';
  const diagContext = buildColumnDiagnosticsContext(colProfile, rows);
  const cellIssueCounts: CellCategoryCounts = {
    total: 0,
    invalid: 0,
    suspicious: 0,
    missing: 0,
  };
  const sampleCellIssues: CellIssue[] = [];

  const typeCounts: Record<Exclude<ColumnType, 'mixed' | 'empty'>, number> = {
    text: 0,
    integer: 0,
    decimal: 0,
    date: 0,
    email: 0,
    phone: 0,
    boolean: 0,
  };

  const numericValues: number[] = [];
  let numericSum = 0;
  let numericMin = Infinity;
  let numericMax = -Infinity;
  let nonNumericInNumericCount = 0;

  let validDateCount = 0;
  let invalidDateCount = 0;
  let ambiguousDateCount = 0;
  let minDate = '';
  let maxDate = '';

  let invalidFormatCount = 0;
  let mixedTypeCount = 0;
  let whitespaceCount = 0;
  let formulaTriggerCount = 0;
  let totalFlagged = 0;
  const examples: string[] = [];
  const exampleSet = new Set<string>();

  const freqMap = new Map<string, number>();
  const variantMap = new Map<string, Set<string>>();

  const addExample = (val: string) => {
    const label = val.length > 48 ? `${val.slice(0, 45)}...` : val;
    if (examples.length < 4 && !exampleSet.has(label)) {
      exampleSet.add(label);
      examples.push(label);
    }
  };

  let dominantCellType: Exclude<ColumnType, 'mixed' | 'empty'> | null = null;
  if (detectedType === 'mixed') {
    // First pass for mixed column dominant non-empty type is lightweight; collect alongside main pass via typeCounts
  }

  const flaggedIndices: number[] = [];
  const cellKeysForMixed: Array<{ rowIdx: number; cellType: Exclude<ColumnType, 'mixed' | 'empty'> }> = [];
  const trackVariants = detectedType === 'text' || detectedType === 'mixed';

  for (let rowIdx = 0; rowIdx < totalRows; rowIdx++) {
    const raw = rows[rowIdx]?.[colIdx] ?? '';
    const trimmed = raw.trim();

    const cellIssue = evaluateCellIssue(raw, rowIdx, diagContext, {
      dayFirst,
      phoneRegion,
    });
    if (cellIssue) {
      cellIssueCounts.total++;
      cellIssueCounts[cellIssue.category]++;
      if (sampleCellIssues.length < 5) {
        sampleCellIssues.push(cellIssue);
      }
    }

    if (isCouponCol && trimmed === '') {
      if (raw !== '') {
        whitespaceCount++;
        totalFlagged++;
        addExample(raw);
      }
      continue;
    }

    if (isCouponCol && COUPON_EMPTY_TOKENS.has(trimmed.toLowerCase())) {
      invalidFormatCount++;
      totalFlagged++;
      addExample(raw);
      typeCounts.text++;
      continue;
    }

    if (isMissingValue(raw)) {
      continue;
    }

    const cellType = classifyCellType(raw, header);
    typeCounts[cellType]++;

    if (detectedType === 'mixed') {
      cellKeysForMixed.push({ rowIdx, cellType });
    }

    // Track frequency (bounded memory)
    if (freqMap.has(trimmed) || freqMap.size < MAX_TRACKED_FREQ_KEYS) {
      freqMap.set(trimmed, (freqMap.get(trimmed) ?? 0) + 1);
    }

    // Track casing/whitespace variant groups
    if (trackVariants) {
      const normKey = trimmed.toLowerCase().replace(/\s+/g, ' ');
      let variants = variantMap.get(normKey);
      if (!variants && variantMap.size < MAX_TRACKED_VARIANT_KEYS) {
        variants = new Set<string>();
        variantMap.set(normKey, variants);
      }
      if (variants && variants.size < 4) {
        variants.add(trimmed);
      }
    }

    // Numeric statistics extraction
    const parsedNum = parseStrictFiniteNumber(raw);
    if (parsedNum !== null) {
      numericValues.push(parsedNum);
      numericSum += parsedNum;
      if (parsedNum < numericMin) numericMin = parsedNum;
      if (parsedNum > numericMax) numericMax = parsedNum;
    } else if (isNumericColumn) {
      nonNumericInNumericCount++;
    }

    // Date statistics extraction
    if (detectedType === 'date' || cellType === 'date') {
      const parsedDate = parseDateValue(raw, dayFirst, 'YYYY-MM-DD');
      if (parsedDate.valid && parsedDate.formatted) {
        validDateCount++;
        if (parsedDate.ambiguous) {
          ambiguousDateCount++;
        }
        if (!minDate || parsedDate.formatted < minDate) {
          minDate = parsedDate.formatted;
        }
        if (!maxDate || parsedDate.formatted > maxDate) {
          maxDate = parsedDate.formatted;
        }
      } else if (detectedType === 'date') {
        invalidDateCount++;
      }
    }

    // Cell-level anomaly / inconsistency flags
    let flaggedThisCell = false;

    const hasWhitespace = raw !== trimmed || / {2,}|\t/.test(raw);
    if (hasWhitespace) {
      whitespaceCount++;
      flaggedThisCell = true;
    }

    if (isFormulaTrigger(raw, isNumericColumn)) {
      formulaTriggerCount++;
      flaggedThisCell = true;
    }

    let formatInvalid = false;
    if (detectedType === 'email') {
      formatInvalid = !isValidEmailSyntax(raw);
    } else if (detectedType === 'date') {
      const dateCheck = parseDateValue(raw, dayFirst, 'YYYY-MM-DD');
      formatInvalid = !dateCheck.valid;
      if (dateCheck.valid && dateCheck.ambiguous) {
        flaggedThisCell = true;
      }
    } else if (detectedType === 'phone') {
      formatInvalid = !validateAndFormatPhone(raw, 'IN', 'E.164').valid;
    } else if (numericRule) {
      formatInvalid = !validateNumericValue(raw, numericRule).valid;
    } else if (isNumericColumn) {
      formatInvalid = parsedNum === null;
    }

    if (formatInvalid) {
      invalidFormatCount++;
      flaggedThisCell = true;
    } else if (
      detectedType !== 'mixed' &&
      !isCompatibleCellType(cellType, detectedType)
    ) {
      mixedTypeCount++;
      flaggedThisCell = true;
    }

    if (flaggedThisCell) {
      totalFlagged++;
      flaggedIndices.push(rowIdx);
      addExample(raw);
    }
  }

  // Determine dominant type & minority inconsistencies if column is 'mixed'
  if (detectedType === 'mixed' && cellKeysForMixed.length > 0) {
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
    dominantCellType = bestType;

    const alreadyFlagged = new Set(flaggedIndices);
    for (const item of cellKeysForMixed) {
      if (!isCompatibleCellType(item.cellType, dominantCellType)) {
        mixedTypeCount++;
        if (!alreadyFlagged.has(item.rowIdx)) {
          totalFlagged++;
          addExample(rows[item.rowIdx]?.[colIdx] ?? '');
        }
      }
    }
  }

  // Identify casing/spacing variant clusters (e.g., "kochi" vs "Kochi")
  let casingVariantGroupCount = 0;
  let variantSamplePair: string | null = null;
  if (trackVariants) {
    for (const variants of variantMap.values()) {
      if (variants.size > 1) {
        casingVariantGroupCount++;
        if (!variantSamplePair) {
          const list = Array.from(variants);
          variantSamplePair = `"${list[0]}" / "${list[1]}"`;
          addExample(list[0]);
        }
      }
    }
  }

  // Compute numericStats cleanly if column is numeric or has >= 2 numeric values in a mixed column
  let numericStats: NumericColumnStats | null = null;
  const shouldExposeNumericStats =
    (isNumericColumn && numericValues.length > 0) ||
    (detectedType === 'mixed' && numericValues.length >= 2);

  if (shouldExposeNumericStats) {
    const floatBuffer = Float64Array.from(numericValues);
    floatBuffer.sort();
    const median = computeMedianFromSorted(floatBuffer);
    numericStats = {
      count: numericValues.length,
      nonNumericCount: isNumericColumn
        ? nonNumericInNumericCount
        : Math.max(0, colProfile.nonEmptyCount - numericValues.length),
      min: roundStat(numericMin),
      max: roundStat(numericMax),
      mean: roundStat(numericSum / numericValues.length),
      median: roundStat(median),
      sum: roundStat(numericSum),
      isSubsetOfMixed: detectedType === 'mixed',
    };
  }

  // Compute dateStats cleanly for date columns or mixed columns with >= 2 valid dates
  let dateStats: DateColumnStats | null = null;
  const shouldExposeDateStats =
    (detectedType === 'date' && (validDateCount > 0 || invalidDateCount > 0)) ||
    (detectedType === 'mixed' && validDateCount >= 2);

  if (shouldExposeDateStats) {
    dateStats = {
      validCount: validDateCount,
      invalidCount: invalidDateCount,
      ambiguousCount: ambiguousDateCount,
      minDate,
      maxDate,
      spanDays: minDate && maxDate ? isoDateDiffDays(minDate, maxDate) : 0,
      isSubsetOfMixed: detectedType === 'mixed',
    };
  }

  // Build sorted cell type distribution
  const nonEmptyDenominator = Math.max(1, colProfile.nonEmptyCount);
  const cellTypeDistribution: TypeCountBreakdown[] = (
    Object.entries(typeCounts) as Array<[Exclude<ColumnType, 'mixed' | 'empty'>, number]>
  )
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([type, count]) => ({
      type,
      count,
      percentage: roundTo((count / nonEmptyDenominator) * 100, 1),
    }));

  // Top frequent values (sorted deterministically: count desc, value asc)
  const topValues: ColumnFrequencyEntry[] = Array.from(freqMap.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([value, count]) => ({
      value,
      count,
      percentage: roundTo((count / nonEmptyDenominator) * 100, 1),
    }));

  // Build concise, transparent inconsistency reasons
  const reasons: string[] = [];
  if (mixedTypeCount > 0) {
    reasons.push(
      detectedType === 'mixed' && dominantCellType
        ? `${mixedTypeCount.toLocaleString()} value(s) differ from dominant ${dominantCellType} pattern`
        : `${mixedTypeCount.toLocaleString()} value(s) have a conflicting cell type`,
    );
  }
  if (invalidFormatCount > 0) {
    reasons.push(`${invalidFormatCount.toLocaleString()} invalid format or sentinel value(s)`);
  }
  if (ambiguousDateCount > 0) {
    reasons.push(`${ambiguousDateCount.toLocaleString()} ambiguous DD/MM vs MM/DD date(s)`);
  }
  if (whitespaceCount > 0) {
    reasons.push(`${whitespaceCount.toLocaleString()} cell(s) have extra whitespace`);
  }
  if (formulaTriggerCount > 0) {
    reasons.push(`${formulaTriggerCount.toLocaleString()} potential formula-injection trigger(s)`);
  }
  if (casingVariantGroupCount > 0) {
    reasons.push(
      `${casingVariantGroupCount} casing/spacing variant group(s)${
        variantSamplePair ? ` (e.g. ${variantSamplePair})` : ''
      }`,
    );
  }

  const missingPercentage =
    totalRows > 0 ? roundTo((colProfile.missingCount / totalRows) * 100, 1) : 0;
  const completenessPercentage =
    totalRows > 0 ? roundTo(Math.max(0, 100 - missingPercentage), 1) : 0;
  const uniquenessPercentage =
    colProfile.nonEmptyCount > 0
      ? roundTo((colProfile.uniqueCount / colProfile.nonEmptyCount) * 100, 1)
      : 0;
  const isEmptyColumn = totalRows > 0 && colProfile.nonEmptyCount === 0;

  // Include casing variance in columns with no other flagged cells so users see inconsistent case groups
  const effectiveFlagged =
    totalFlagged > 0 ? totalFlagged : casingVariantGroupCount;

  return {
    ...colProfile,
    totalRows,
    missingPercentage,
    completenessPercentage,
    uniquenessPercentage,
    isEmptyColumn,
    numericStats,
    dateStats,
    inconsistency: {
      totalFlagged: effectiveFlagged,
      invalidFormatCount,
      mixedTypeCount,
      whitespaceCount,
      ambiguousDateCount,
      formulaTriggerCount,
      casingVariantGroupCount,
      reasons,
      examples,
    },
    cellIssues: {
      ...cellIssueCounts,
      sampleIssues: sampleCellIssues,
    },
    cellTypeDistribution,
    topValues,
  };
}

function finalizeDatasetProfile(
  inspection: DatasetInspection,
  detailedColumns: ColumnDetailedProfile[],
): DatasetProfile {
  const totalRows = inspection.rowCount;
  const totalColumns = inspection.columnCount;
  const isPartialMetadata = totalRows > 0 && inspection.rows.length === 0;
  const totalCells = totalRows * totalColumns;

  const missingCells = inspection.problems.missingCells;
  const missingPercentage =
    totalCells > 0 ? roundTo((missingCells / totalCells) * 100, 1) : 0;

  const duplicateRowCount = inspection.problems.duplicateRows;
  const duplicateRowPercentage =
    totalRows > 0 ? roundTo((duplicateRowCount / totalRows) * 100, 1) : 0;

  const emptyColumns = detailedColumns
    .filter((col) => col.isEmptyColumn)
    .map((col) => col.name);

  const inconsistentValueCount = detailedColumns.reduce(
    (sum, col) => sum + col.inconsistency.totalFlagged,
    0,
  );
  const columnsWithInconsistencies = detailedColumns.filter(
    (col) => col.inconsistency.totalFlagged > 0,
  ).length;

  const typeCountsMap = new Map<ColumnType, number>();
  for (const col of detailedColumns) {
    typeCountsMap.set(col.detectedType, (typeCountsMap.get(col.detectedType) ?? 0) + 1);
  }
  const colDenom = Math.max(1, totalColumns);
  const typeBreakdown: TypeCountBreakdown[] = Array.from(typeCountsMap.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([type, count]) => ({
      type,
      count,
      percentage: roundTo((count / colDenom) * 100, 1),
    }));

  const cellIssueSummary: CellCategoryCounts = {
    total: 0,
    invalid: 0,
    suspicious: 0,
    missing: 0,
  };
  for (const col of detailedColumns) {
    cellIssueSummary.total += col.cellIssues.total;
    cellIssueSummary.invalid += col.cellIssues.invalid;
    cellIssueSummary.suspicious += col.cellIssues.suspicious;
    cellIssueSummary.missing += col.cellIssues.missing;
  }

  const qualitySummary = buildQualitySummary(
    inspection.qualityBefore,
    totalRows,
    totalColumns,
    emptyColumns.length,
    inconsistentValueCount,
    isPartialMetadata,
  );

  return {
    filename: inspection.filename,
    inputFormat: inspection.inputFormat,
    totalRows,
    totalColumns,
    totalCells,
    isPartialMetadata,
    missingCells,
    missingPercentage,
    duplicateRowCount,
    duplicateRowPercentage,
    emptyRowCount: inspection.problems.emptyRows,
    emptyColumns,
    emptyColumnCount: emptyColumns.length,
    inconsistentValueCount,
    columnsWithInconsistencies,
    mixedTypeColumns: [...inspection.problems.mixedTypeColumns],
    typeBreakdown,
    columnProfiles: detailedColumns,
    cellIssueSummary,
    qualitySummary,
  };
}

/**
 * Deterministically builds a full dataset & per-column profile from a DatasetInspection
 * without mutating the uploaded rows, headers, or original inspection object.
 */
export function buildDatasetProfile(
  inspection: DatasetInspection,
  options: BuildDatasetProfileOptions = {},
): DatasetProfile {
  const dayFirst = options.dayFirst ?? true;
  const phoneRegion = options.phoneRegion ?? 'IN';
  const detailedColumns = inspection.columnProfiles.map((colProfile) =>
    profileSingleColumn(colProfile, inspection.rows, dayFirst, phoneRegion),
  );
  return finalizeDatasetProfile(inspection, detailedColumns);
}

/**
 * Convenience helper to profile raw headers + rows directly without mutating inputs.
 */
export function profileRawTable(params: {
  filename?: string;
  headers: string[];
  rows: ReadonlyArray<ReadonlyArray<string>>;
  dayFirst?: boolean;
  phoneRegion?: SupportedPhoneRegion;
}): DatasetProfile {
  const clonedRows = params.rows.map((r) => [...r]);
  const inspection = inspectParsedTable({
    filename: params.filename ?? 'dataset.csv',
    byteSize: 0,
    encoding: 'UTF-8',
    delimiter: ',',
    headers: [...params.headers],
    originalHeaders: [...params.headers],
    normalizedHeadersCount: 0,
    rows: clonedRows,
  });
  return buildDatasetProfile(inspection, {
    dayFirst: params.dayFirst,
    phoneRegion: params.phoneRegion,
  });
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Asynchronous chunked profiling variant that yields between columns on large datasets
 * so the browser main thread stays responsive during profiling renders.
 */
export async function buildDatasetProfileAsync(
  inspection: DatasetInspection,
  options: BuildDatasetProfileOptions & { signal?: AbortSignal } = {},
): Promise<DatasetProfile> {
  const dayFirst = options.dayFirst ?? true;
  const phoneRegion = options.phoneRegion ?? 'IN';
  const detailedColumns: ColumnDetailedProfile[] = [];
  const yieldInterval = inspection.rows.length > 4000 ? 1 : 4;

  for (let i = 0; i < inspection.columnProfiles.length; i++) {
    if (options.signal?.aborted) {
      throw new DOMException('Profiling cancelled', 'AbortError');
    }
    detailedColumns.push(
      profileSingleColumn(
        inspection.columnProfiles[i],
        inspection.rows,
        dayFirst,
        phoneRegion,
      ),
    );
    if ((i + 1) % yieldInterval === 0 && i + 1 < inspection.columnProfiles.length) {
      await yieldToEventLoop();
    }
  }

  return finalizeDatasetProfile(inspection, detailedColumns);
}
