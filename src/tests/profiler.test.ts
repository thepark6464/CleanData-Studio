import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildDatasetProfile,
  buildDatasetProfileAsync,
  parseCsvBuffer,
  profileRawTable,
  type DatasetInspection,
} from '../lib/cleaner';
import { DataProfilingDashboard } from '../components/DataProfilingDashboard';

function stringToArrayBuffer(text: string): ArrayBuffer {
  const bytes = new TextEncoder().encode(text);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(value);
    }
  }
  return obj;
}

describe('Data Profiling Engine & Dashboard (Upgrade 1)', () => {
  it('handles empty and header-only datasets cleanly without dividing by zero or false empty-column flags', () => {
    const headerOnly = parseCsvBuffer(
      stringToArrayBuffer('id,name,amount,signup_date\n'),
      'header_only.csv',
    );
    const profile = buildDatasetProfile(headerOnly);

    expect(profile.totalRows).toBe(0);
    expect(profile.totalColumns).toBe(4);
    expect(profile.totalCells).toBe(0);
    expect(profile.missingCells).toBe(0);
    expect(profile.missingPercentage).toBe(0);
    expect(profile.duplicateRowCount).toBe(0);
    expect(profile.emptyColumns).toEqual([]);
    expect(profile.emptyColumnCount).toBe(0);
    expect(profile.inconsistentValueCount).toBe(0);
    expect(profile.qualitySummary.score).toBe(100);
    expect(profile.qualitySummary.statusLabel).toBe('No data rows yet');

    for (const col of profile.columnProfiles) {
      expect(col.missingPercentage).toBe(0);
      expect(col.completenessPercentage).toBe(0);
      expect(col.isEmptyColumn).toBe(false);
      expect(col.numericStats).toBeNull();
      expect(col.dateStats).toBeNull();
    }

    // Completely zero-column synthetic empty dataset
    const zeroColProfile = profileRawTable({
      filename: 'empty_schema.csv',
      headers: [],
      rows: [],
    });
    expect(zeroColProfile.totalRows).toBe(0);
    expect(zeroColProfile.totalColumns).toBe(0);
    expect(zeroColProfile.missingPercentage).toBe(0);
  });

  it('detects missing values, exact missing percentages, and empty columns accurately', () => {
    const csv = [
      'id,city,all_blank,only_placeholders',
      '1,Kochi,,N/A',
      '2,, ,null',
      '3,??,,-',
      '4,Indore,,',
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'missing.csv');
    const profile = buildDatasetProfile(inspection);

    expect(profile.totalRows).toBe(4);
    expect(profile.totalColumns).toBe(4);
    expect(profile.totalCells).toBe(16);

    // Blank/missing cells: city (2: "", "??") + all_blank (4) + only_placeholders (4) = 10
    expect(profile.missingCells).toBe(10);
    expect(profile.missingPercentage).toBe(62.5);
    expect(profile.emptyColumns).toEqual(['all_blank', 'only_placeholders']);
    expect(profile.emptyColumnCount).toBe(2);

    const cityCol = profile.columnProfiles.find((c) => c.name === 'city')!;
    expect(cityCol.nonEmptyCount).toBe(2);
    expect(cityCol.missingCount).toBe(2);
    expect(cityCol.missingPercentage).toBe(50);
    expect(cityCol.completenessPercentage).toBe(50);
    expect(cityCol.uniqueCount).toBe(2);
    expect(cityCol.isEmptyColumn).toBe(false);

    const blankCol = profile.columnProfiles.find((c) => c.name === 'all_blank')!;
    expect(blankCol.isEmptyColumn).toBe(true);
    expect(blankCol.detectedType).toBe('empty');
  });

  it('counts duplicate rows accurately while distinguishing blank rows', () => {
    const csv = [
      'id,email',
      '1,alice@example.com',
      '1,alice@example.com',
      '2,bob@example.com',
      ',',
      ',',
      '1,alice@example.com',
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'dups.csv');
    const profile = buildDatasetProfile(inspection);

    expect(profile.totalRows).toBe(6);
    expect(profile.emptyRowCount).toBe(2);
    expect(profile.duplicateRowCount).toBe(2);
    expect(profile.duplicateRowPercentage).toBe(33.3);
  });

  it('computes accurate min, max, mean, and median for even, odd, negative, and decimal numeric columns', () => {
    const csv = [
      'odd_ints,even_decimals,neg_balance',
      '10,1.5,-100',
      '50,2.5,0',
      '20,3.5,50',
      'N/A,4.5,-50',
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'numeric.csv');
    const profile = buildDatasetProfile(inspection);

    const oddCol = profile.columnProfiles.find((c) => c.name === 'odd_ints')!;
    expect(oddCol.detectedType).toBe('integer');
    expect(oddCol.numericStats).toEqual({
      count: 3,
      nonNumericCount: 0,
      min: 10,
      max: 50,
      mean: 26.666667,
      median: 20,
      sum: 80,
      isSubsetOfMixed: false,
    });

    const evenCol = profile.columnProfiles.find((c) => c.name === 'even_decimals')!;
    expect(evenCol.detectedType).toBe('decimal');
    expect(evenCol.numericStats).toEqual({
      count: 4,
      nonNumericCount: 0,
      min: 1.5,
      max: 4.5,
      mean: 3,
      median: 3, // (2.5 + 3.5) / 2
      sum: 12,
      isSubsetOfMixed: false,
    });

    const negCol = profile.columnProfiles.find((c) => c.name === 'neg_balance')!;
    expect(negCol.numericStats).toEqual({
      count: 4,
      nonNumericCount: 0,
      min: -100,
      max: 50,
      mean: -25,
      median: -25, // (-50 + 0) / 2
      sum: -100,
      isSubsetOfMixed: false,
    });
  });

  it('computes chronological min, max, spanDays, and ambiguous/invalid counts for date columns', () => {
    const csv = [
      'id,signup_date',
      '1,15 Mar 2025',
      '2,2024-12-01',
      '3,03/04/2025',
      '4,not-valid-calendar-99',
      '5,2025-05-10',
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'dates.csv');

    // dayFirst: true => 03/04/2025 is 2025-04-03
    const dayFirstProfile = buildDatasetProfile(inspection, { dayFirst: true });
    const dateColDayFirst = dayFirstProfile.columnProfiles.find(
      (c) => c.name === 'signup_date',
    )!;

    expect(dateColDayFirst.detectedType).toBe('date');
    expect(dateColDayFirst.dateStats).toEqual({
      validCount: 4,
      invalidCount: 1,
      ambiguousCount: 1,
      minDate: '2024-12-01',
      maxDate: '2025-05-10',
      spanDays: 160,
      isSubsetOfMixed: false,
    });

    // Respects explicit month-first hint for range if applicable
    const csvRangeMonthFirst = [
      'event_date',
      '01/05/2025', // Jan 5 in month-first vs May 1 in day-first
      '15/02/2025', // Feb 15
    ].join('\n');
    const mfInspection = parseCsvBuffer(
      stringToArrayBuffer(csvRangeMonthFirst),
      'mf_dates.csv',
    );
    const mfProfile = buildDatasetProfile(mfInspection, { dayFirst: false });
    const mfDateCol = mfProfile.columnProfiles[0];
    expect(mfDateCol.dateStats?.minDate).toBe('2025-01-05');
    expect(mfDateCol.dateStats?.maxDate).toBe('2025-02-15');
  });

  it('identifies mixed-type columns, casing variants, whitespace issues, formula cells, and invalid formats', () => {
    const csv = [
      'mixed_metric,city,email,notes',
      '10,Kochi,alice@example.com,Normal note',
      '20,  kochi ,bad-email,=CMD()',
      '30,INDORE,bob@example.com,Second note',
      'free,indore,carol@example.com,Third note',
      'unknown_word,Mumbai,dave@example.com,Fourth note',
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'inconsistent.csv');
    const profile = buildDatasetProfile(inspection);

    expect(profile.mixedTypeColumns).toContain('mixed_metric');
    expect(profile.inconsistentValueCount).toBeGreaterThan(0);

    const mixedCol = profile.columnProfiles.find((c) => c.name === 'mixed_metric')!;
    expect(mixedCol.detectedType).toBe('mixed');
    expect(mixedCol.inconsistency.mixedTypeCount).toBe(2); // "free" & "unknown_word"
    expect(mixedCol.numericStats).toEqual({
      count: 3,
      nonNumericCount: 2,
      min: 10,
      max: 30,
      mean: 20,
      median: 20,
      sum: 60,
      isSubsetOfMixed: true,
    });

    const cityCol = profile.columnProfiles.find((c) => c.name === 'city')!;
    expect(cityCol.inconsistency.whitespaceCount).toBe(1);
    expect(cityCol.inconsistency.casingVariantGroupCount).toBe(2); // kochi/Kochi and INDORE/indore

    const emailCol = profile.columnProfiles.find((c) => c.name === 'email')!;
    expect(emailCol.inconsistency.invalidFormatCount).toBe(1);

    const notesCol = profile.columnProfiles.find((c) => c.name === 'notes')!;
    expect(notesCol.inconsistency.formulaTriggerCount).toBe(1);
  });

  it('matches underlying quality statistics breakdown and status grades cleanly', () => {
    const csv = [
      'id,email,amount,joined_at',
      '1,alice@example.com,100.50,2025-01-10',
      '2,bob@example.com,200.50,2025-01-12',
      '3,carol@example.com,300.00,2025-01-15',
    ].join('\n');

    const cleanInspection = parseCsvBuffer(stringToArrayBuffer(csv), 'clean.csv');
    const cleanProfile = buildDatasetProfile(cleanInspection);

    expect(cleanProfile.qualitySummary.score).toBe(cleanInspection.qualityBefore.score);
    expect(cleanProfile.qualitySummary.score).toBe(100);
    expect(cleanProfile.qualitySummary.status).toBe('ready');
    expect(cleanProfile.inconsistentValueCount).toBe(0);
    expect(cleanProfile.missingCells).toBe(0);
    expect(cleanProfile.duplicateRowCount).toBe(0);
  });

  it('never mutates original DatasetInspection, headers, or row arrays', () => {
    const csv = [
      'id,score,created_at,city',
      '1,50,2025-03-01,Kochi',
      '2,10,2025-01-01,kochi',
      '3,30,2025-02-01,Indore',
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'freeze.csv');
    const beforeSnapshot = JSON.stringify(inspection);

    // Recursively freeze so any attempted mutation throws immediately in strict mode
    deepFreeze(inspection);

    const profile = buildDatasetProfile(inspection);
    expect(profile.totalRows).toBe(3);
    expect(profile.columnProfiles[1].numericStats?.median).toBe(30);
    expect(JSON.stringify(inspection)).toBe(beforeSnapshot);
  });

  it('profiles large 10,000-row datasets accurately and supports non-blocking async profiling', async () => {
    const lines = ['id,amount,created_at,category'];
    for (let i = 1; i <= 10000; i++) {
      const cat = i % 3 === 0 ? 'Hardware' : i % 3 === 1 ? 'Software' : 'Services';
      const amt = i === 10000 ? '' : String(i * 1.5);
      const day = String(((i - 1) % 28) + 1).padStart(2, '0');
      lines.push(`${i},${amt},2025-02-${day},${cat}`);
    }

    const inspection = parseCsvBuffer(
      stringToArrayBuffer(lines.join('\n')),
      'large_10k.csv',
    );

    const startSync = performance.now();
    const syncProfile = buildDatasetProfile(inspection);
    const elapsedMs = performance.now() - startSync;

    expect(syncProfile.totalRows).toBe(10000);
    expect(syncProfile.missingCells).toBe(1);
    const amountCol = syncProfile.columnProfiles.find((c) => c.name === 'amount')!;
    expect(amountCol.numericStats?.count).toBe(9999);
    expect(amountCol.numericStats?.min).toBe(1.5);
    expect(amountCol.numericStats?.max).toBe(9999 * 1.5);
    expect(amountCol.numericStats?.median).toBe(5000 * 1.5);
    expect(elapsedMs).toBeLessThan(1500);

    const asyncProfile = await buildDatasetProfileAsync(inspection);
    expect(asyncProfile).toEqual(syncProfile);

    // AbortSignal cancels cleanly
    const controller = new AbortController();
    controller.abort();
    await expect(
      buildDatasetProfileAsync(inspection, { signal: controller.signal }),
    ).rejects.toThrow();
  });

  it('renders DataProfilingDashboard cleanly for populated, empty, server-partial, loading, and error states', () => {
    const csv = [
      'id,email,amount,order_date,empty_col',
      '1,alice@example.com,120.50,2025-01-10,',
      '2,bad-email,80.50,2025-02-20,',
    ].join('\n');
    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'ui_test.csv');

    const populatedHtml = renderToStaticMarkup(
      React.createElement(DataProfilingDashboard, { inspection }),
    );
    expect(populatedHtml).toContain('data-testid="data-profiling-dashboard"');
    expect(populatedHtml).toContain('Minimum');
    expect(populatedHtml).toContain('Maximum');
    expect(populatedHtml).toContain('Mean');
    expect(populatedHtml).toContain('Median');
    expect(populatedHtml).toContain('2025-01-10');
    expect(populatedHtml).toContain('2025-02-20');
    expect(populatedHtml).toContain('empty_col');

    const headerOnly = parseCsvBuffer(
      stringToArrayBuffer('col_a,col_b\n'),
      'empty_rows.csv',
    );
    const emptyHtml = renderToStaticMarkup(
      React.createElement(DataProfilingDashboard, { inspection: headerOnly }),
    );
    expect(emptyHtml).toContain('data-testid="data-profiling-empty"');
    expect(emptyHtml).toContain('0 data rows to profile');

    const serverPlaceholder: DatasetInspection = {
      ...inspection,
      rowCount: 150000,
      rows: [],
      columnProfiles: inspection.columnProfiles.map((c) => ({
        ...c,
        nonEmptyCount: 0,
        missingCount: 0,
        uniqueCount: 0,
        sampleValues: [],
      })),
    };
    const partialHtml = renderToStaticMarkup(
      React.createElement(DataProfilingDashboard, { inspection: serverPlaceholder }),
    );
    expect(partialHtml).toContain('data-testid="data-profiling-partial"');
    expect(partialHtml).toContain('Server API large-file mode');

    const loadingHtml = renderToStaticMarkup(
      React.createElement(DataProfilingDashboard, { inspection, isLoading: true }),
    );
    expect(loadingHtml).toContain('role="status"');
    expect(loadingHtml).toContain('aria-busy="true"');

    const errorHtml = renderToStaticMarkup(
      React.createElement(DataProfilingDashboard, {
        inspection,
        error: 'Simulated parse failure',
      }),
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Simulated parse failure');
  });
});
