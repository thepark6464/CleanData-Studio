import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildDatasetProfile,
  collectDatasetCellIssues,
  filterCellIssues,
  inspectParsedTable,
  MAX_INDEXED_CELL_ISSUES,
  parseCsvBuffer,
  stepFlaggedIssueIndex,
  type DatasetInspection,
} from '../lib/cleaner';
import { CellInspectorPanel } from '../components/CellInspectorPanel';
import { DataProfilingDashboard } from '../components/DataProfilingDashboard';
import { InspectionPanel } from '../components/InspectionPanel';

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

describe('Cell-Level Error Highlighting & Diagnostics (Upgrade 2)', () => {
  it('flags missing values and placeholder tokens cleanly as Yellow without touching coupon blanks', () => {
    const csv = [
      'city,coupon_code',
      'Kochi,SAVE10',
      ',',
      'N/A,NONE',
      'null,  ',
      '??,WELCOME20',
      '-,null',
    ].join('\n');

    const inspection = deepFreeze(parseCsvBuffer(stringToArrayBuffer(csv), 'missing_cells.csv'));
    const diag = collectDatasetCellIssues(inspection);

    // city has 5 missing cells ("", N/A, null, ??, -)
    expect(diag.countsByColumn.city).toEqual({
      total: 5,
      invalid: 0,
      suspicious: 0,
      missing: 5,
    });

    // coupon_code blank row is valid; NONE and null sentinels + "  " whitespace are suspicious (Orange)
    expect(diag.countsByColumn.coupon_code).toEqual({
      total: 3,
      invalid: 0,
      suspicious: 3,
      missing: 0,
    });

    const blankCity = diag.inspectCell(1, 0)!;
    expect(blankCity.category).toBe('missing');
    expect(blankCity.suggestedCorrection).toBeNull();

    const naCity = diag.inspectCell(2, 0)!;
    expect(naCity.category).toBe('missing');
    expect(naCity.suggestedCorrection?.value).toBe('');

    const couponSentinel = diag.inspectCell(2, 1)!;
    expect(couponSentinel.category).toBe('suspicious');
    expect(couponSentinel.code).toBe('coupon_sentinel');
    expect(couponSentinel.suggestedCorrection?.value).toBe('');
  });

  it('flags invalid and ambiguous dates accurately with dayFirst awareness', () => {
    const csv = [
      'id,signup_date',
      '1,2025-02-30', // impossible calendar date -> invalid (Red)
      '2,03/04/2025', // ambiguous -> suspicious (Orange)
      '3,1980-01-01', // out of allowed 1990..maxYear -> invalid (Red)
      '4,2025-01-15', // clean
      '5,25/04/2025', // unambiguous in dayFirst=true, invalid in dayFirst=false
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'dates_diag.csv');

    const dayFirstDiag = collectDatasetCellIssues(inspection, { dayFirst: true });
    expect(dayFirstDiag.inspectCell(0, 1)?.category).toBe('invalid');
    expect(dayFirstDiag.inspectCell(0, 1)?.code).toBe('invalid_date');
    expect(dayFirstDiag.inspectCell(0, 1)?.suggestedCorrection).toBeNull();

    const ambig = dayFirstDiag.inspectCell(1, 1)!;
    expect(ambig.category).toBe('suspicious');
    expect(ambig.code).toBe('ambiguous_date');
    expect(ambig.reason).toContain('2025-04-03');
    expect(ambig.reason).toContain('2025-03-04');
    expect(ambig.suggestedCorrection).toBeNull();

    expect(dayFirstDiag.inspectCell(2, 1)?.category).toBe('invalid');
    expect(dayFirstDiag.inspectCell(3, 1)).toBeNull();
    expect(dayFirstDiag.inspectCell(4, 1)).toBeNull();

    const monthFirstDiag = collectDatasetCellIssues(inspection, { dayFirst: false });
    expect(monthFirstDiag.inspectCell(1, 1)?.rule).toContain('Month-first MM/DD');
  });

  it('flags invalid emails, uppercase emails, invalid phones by region, and numeric/mixed anomalies', () => {
    const csv = [
      'email,phone,qty,mixed_col',
      'alice@example.com,+91 9876543210,12,100',
      'not-an-email,123,-50,200',
      'CAROL@ACME.COM,0000000000,9999999,300',
      '  dave@acme.com ,9876543210,50,promo_text',
      'erin@acme.com,9876543211,75,400',
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'contacts_amounts.csv');
    const diag = collectDatasetCellIssues(inspection, { phoneRegion: 'IN' });

    // Row 1: alice clean
    expect(diag.inspectCell(0, 0)).toBeNull();
    expect(diag.inspectCell(0, 1)).toBeNull();
    expect(diag.inspectCell(0, 2)).toBeNull();

    // Row 2: invalid email (Red), invalid phone "123" (Red), negative qty (Red)
    expect(diag.inspectCell(1, 0)?.category).toBe('invalid');
    expect(diag.inspectCell(1, 0)?.code).toBe('invalid_email');
    expect(diag.inspectCell(1, 1)?.category).toBe('invalid');
    expect(diag.inspectCell(1, 1)?.code).toBe('invalid_phone');
    expect(diag.inspectCell(1, 2)?.category).toBe('invalid');
    expect(diag.inspectCell(1, 2)?.code).toBe('invalid_number');

    // Row 3: uppercase email (Orange w/ safe lowercase fix), junk phone 0000000000 (Red), out-of-range qty 9999999 (Red)
    const upperEmail = diag.inspectCell(2, 0)!;
    expect(upperEmail.category).toBe('suspicious');
    expect(upperEmail.code).toBe('email_case');
    expect(upperEmail.suggestedCorrection?.value).toBe('carol@acme.com');

    expect(diag.inspectCell(2, 1)?.category).toBe('invalid');
    expect(diag.inspectCell(2, 2)?.category).toBe('invalid');

    // Row 4: strict integer column with 1 stray text ("promo_text" in 4/5 integer col) -> invalid_number (Red)
    const strInIntCol = diag.inspectCell(3, 3)!;
    expect(strInIntCol.category).toBe('invalid');
    expect(strInIntCol.code).toBe('invalid_number');
    expect(strInIntCol.suggestedCorrection).toBeNull();

    // Genuine mixed column (3/5 numeric, 2/5 text -> detectedType 'mixed') flags minority text as suspicious (Orange)
    const mixedCsv = [
      'mixed_metric',
      '100',
      '200',
      '300',
      'promo_text',
      'other_text',
    ].join('\n');
    const mixedInspection = parseCsvBuffer(stringToArrayBuffer(mixedCsv), 'mixed.csv');
    const mixedDiag = collectDatasetCellIssues(mixedInspection);
    const mixedCell = mixedDiag.inspectCell(3, 0)!;
    expect(mixedCell.category).toBe('suspicious');
    expect(mixedCell.code).toBe('mixed_type');
    expect(mixedCell.suggestedCorrection).toBeNull();

    // US phone number validation respects phoneRegion option
    const usCsv = ['phone', '(415) 555-2671', '9876543210'].join('\n');
    const usInspection = parseCsvBuffer(stringToArrayBuffer(usCsv), 'us_phones.csv');
    const usDiag = collectDatasetCellIssues(usInspection, { phoneRegion: 'US' });
    expect(usDiag.inspectCell(0, 0)).toBeNull();
    expect(usDiag.inspectCell(1, 0)?.category).toBe('invalid');
  });

  it('detects formula-injection triggers and whitespace/casing issues with safe non-destructive suggestions', () => {
    const csv = [
      'city,notes,price',
      'Kochi,Normal note,100',
      '  kochi ,=CMD(),-25',
      'INDORE,+SUM(A1:A2),200',
      'indore,@IMPORT,300',
      'Kochi,clean,400',
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'formulas.csv');
    const diag = collectDatasetCellIssues(inspection);

    const eqFormula = diag.inspectCell(1, 1)!;
    expect(eqFormula.category).toBe('invalid');
    expect(eqFormula.code).toBe('formula_trigger');
    expect(eqFormula.suggestedCorrection?.value).toBe("'=CMD()");
    expect(eqFormula.rule).toContain('Formula Guard');

    const plusFormula = diag.inspectCell(2, 1)!;
    expect(plusFormula.category).toBe('invalid');
    expect(plusFormula.suggestedCorrection?.value).toBe("'+SUM(A1:A2)");

    // Numeric negative "-25" in price is flagged as invalid_number, not false formula_trigger
    const negPrice = diag.inspectCell(1, 2)!;
    expect(negPrice.code).toBe('invalid_number');

    // Whitespace on "  kochi " suggests trimmed "kochi"
    const wsCity = diag.inspectCell(1, 0)!;
    expect(wsCity.category).toBe('suspicious');
    expect(wsCity.code).toBe('whitespace');
    expect(wsCity.suggestedCorrection?.value).toBe('kochi');

    // Original frozen inspection rows remain untouched
    expect(inspection.rows[1][1]).toBe('=CMD()');
  });

  it('maintains 100% identical issue counts between DataProfilingDashboard profiler and grid diagnostics', () => {
    const csv = [
      'email,signup_date,amount,city',
      'alice@example.com,2025-01-10,100,Kochi',
      'bad-email,03/04/2025,9999999,  kochi ',
      'BOB@ACME.COM,2025-02-30,N/A,=1+1',
      'carol@acme.com,,50,Kochi',
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'consistency.csv');
    const profile = buildDatasetProfile(inspection, { dayFirst: true, phoneRegion: 'IN' });
    const diag = collectDatasetCellIssues(inspection, { dayFirst: true, phoneRegion: 'IN' });

    expect(profile.cellIssueSummary).toEqual(diag.countsByCategory);

    for (const colProfile of profile.columnProfiles) {
      const diagCounts = diag.countsByColumn[colProfile.name];
      expect(colProfile.cellIssues.total).toBe(diagCounts.total);
      expect(colProfile.cellIssues.invalid).toBe(diagCounts.invalid);
      expect(colProfile.cellIssues.suspicious).toBe(diagCounts.suspicious);
      expect(colProfile.cellIssues.missing).toBe(diagCounts.missing);
    }
  });

  it('supports deterministic filtering and Prev/Next issue stepping with wrap-around', () => {
    const csv = [
      'email,date,notes',
      'bad-1,2025-01-01,ok', // r0,c0 invalid
      'a@b.com,03/04/2025,N/A', // r1,c1 suspicious; r1,c2 missing
      'B@B.COM,2025-02-30,=EVIL', // r2,c0 suspicious; r2,c1 invalid; r2,c2 invalid
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'nav.csv');
    const diag = collectDatasetCellIssues(inspection);

    expect(diag.totalIssues).toBe(6);

    const onlyInvalid = filterCellIssues(diag.issues, { category: 'invalid' });
    expect(onlyInvalid.map((i) => i.id)).toEqual(['r0:c0', 'r2:c1', 'r2:c2']);

    const onlyNotes = filterCellIssues(diag.issues, { columnName: 'notes' });
    expect(onlyNotes.map((i) => i.id)).toEqual(['r1:c2', 'r2:c2']);

    // Stepping from null picks first on 'next' and last on 'prev'
    expect(stepFlaggedIssueIndex(onlyInvalid, null, 'next').nextIssue?.id).toBe('r0:c0');
    expect(stepFlaggedIssueIndex(onlyInvalid, null, 'prev').nextIssue?.id).toBe('r2:c2');

    // Wrap-around forward & backward
    expect(
      stepFlaggedIssueIndex(onlyInvalid, { rowIndex: 2, columnIndex: 2 }, 'next').nextIssue?.id,
    ).toBe('r0:c0');
    expect(
      stepFlaggedIssueIndex(onlyInvalid, { rowIndex: 0, columnIndex: 0 }, 'prev').nextIssue?.id,
    ).toBe('r2:c2');

    // Stepping from clean cell (r0,c1) lands cleanly on next invalid (r2,c1)
    expect(
      stepFlaggedIssueIndex(onlyInvalid, { rowIndex: 0, columnIndex: 1 }, 'next').nextIssue?.id,
    ).toBe('r2:c1');
  });

  it('bounds indexed issues and DOM rows to 100 per page for 10,000+ row datasets and handles Server API metadata mode', () => {
    const lines = ['email,price'];
    for (let i = 0; i < 6500; i++) {
      // Every price is negative (-10 -> 6,500 invalid numeric issues), plus ~2,167 invalid emails
      const email = i % 3 === 0 ? `bad_email_${i}` : `user${i}@example.com`;
      lines.push(`${email},-10`);
    }

    const inspection = parseCsvBuffer(stringToArrayBuffer(lines.join('\n')), 'large_13k_issues.csv');
    const started = performance.now();
    const diag = collectDatasetCellIssues(inspection);
    const elapsedMs = performance.now() - started;

    const expectedInvalidEmails = Math.ceil(6500 / 3); // 2167
    const expectedTotal = 6500 + expectedInvalidEmails;

    expect(elapsedMs).toBeLessThan(1500);
    expect(diag.countsByCategory.total).toBe(expectedTotal);
    expect(diag.countsByCategory.invalid).toBe(expectedTotal);
    expect(diag.isIndexedListTruncated).toBe(true);
    expect(diag.issues.length).toBe(MAX_INDEXED_CELL_ISSUES);

    // Even rows beyond MAX_INDEXED_CELL_ISSUES are inspectable on demand (row 6399: 6399 % 3 === 0 -> bad_email_6399)
    expect(diag.inspectCell(6399, 0)?.code).toBe('invalid_email');
    expect(diag.inspectCell(6400, 1)?.code).toBe('invalid_number');

    // Grid preview renders strictly 100 <tbody> rows per page with pagination bar
    const gridHtml = renderToStaticMarkup(
      React.createElement(InspectionPanel, {
        inspection,
        onDelimiterOverride: () => {},
        initialViewTab: 'preview',
        onEditCell: () => {},
      }),
    );

    const tbodyMatch = gridHtml.match(/<tbody[\s\S]*?<\/tbody>/)?.[0] ?? '';
    const renderedRows = tbodyMatch.match(/<tr/g)?.length ?? 0;
    expect(renderedRows).toBe(100);
    expect(gridHtml).toContain('data-testid="grid-pagination-bar"');
    expect(gridHtml).toContain('Showing rows 1–100 of 6,500');
    expect(gridHtml).toContain('data-testid="cell-issue-navigator"');
    expect(gridHtml).toContain('data-testid="cell-inspector-panel"');
    expect(gridHtml).toContain('data-cell-category="invalid"');

    // Server API large-file partial-metadata mode (>5 MB) renders gracefully with no bogus cell issues
    const partialInspection: DatasetInspection = {
      filename: 'huge_150mb.csv',
      inputFormat: 'csv',
      byteSize: 150 * 1024 * 1024,
      encoding: 'UTF-8',
      delimiter: ',',
      rowCount: 250000,
      columnCount: 2,
      headers: ['email', 'amount'],
      originalHeaders: ['email', 'amount'],
      rows: [],
      columnProfiles: [
        {
          name: 'email',
          originalName: 'email',
          index: 0,
          detectedType: 'email',
          nonEmptyCount: 250000,
          missingCount: 0,
          uniqueCount: 0,
          invalidCount: 0,
          whitespaceIssueCount: 0,
          ambiguousDateCount: 0,
          formulaTriggerCount: 0,
          sampleValues: [],
        },
        {
          name: 'amount',
          originalName: 'amount',
          index: 1,
          detectedType: 'decimal',
          nonEmptyCount: 250000,
          missingCount: 0,
          uniqueCount: 0,
          invalidCount: 0,
          whitespaceIssueCount: 0,
          ambiguousDateCount: 0,
          formulaTriggerCount: 0,
          sampleValues: [],
        },
      ],
      problems: {
        emptyRows: 0,
        duplicateRows: 0,
        whitespaceCells: 0,
        missingCells: 0,
        invalidEmails: 0,
        invalidPhones: 0,
        ambiguousDates: 0,
        unparseableDates: 0,
        formulaCells: 0,
        normalizedHeadersCount: 0,
        mixedTypeColumns: [],
      },
      qualityBefore: {
        score: 100,
        missingRate: 0,
        invalidRate: 0,
        duplicateRate: 0,
        typeInconsistencyRate: 0,
        missingCount: 0,
        invalidCount: 0,
        duplicateRowCount: 0,
        typeInconsistentCount: 0,
        totalCells: 0,
        totalRows: 250000,
        formulaDescription: 'Server-side',
      },
      warnings: [],
    };

    const partialGridHtml = renderToStaticMarkup(
      React.createElement(InspectionPanel, {
        inspection: partialInspection,
        onDelimiterOverride: () => {},
        initialViewTab: 'preview',
      }),
    );
    expect(partialGridHtml).toContain('Server API large-file mode');
    expect(partialGridHtml).not.toContain('data-testid="cell-issue-navigator"');
  });

  it('renders CellInspectorPanel with preserved original value, reason, rule, and user-approved Apply button', () => {
    const base = inspectParsedTable({
      filename: 'fix_test.csv',
      inputFormat: 'csv',
      byteSize: 120,
      encoding: 'UTF-8',
      delimiter: ',',
      headers: ['email', 'notes'],
      originalHeaders: ['email', 'notes'],
      normalizedHeadersCount: 0,
      rows: [['ALICE@ACME.COM', '=CMD()']],
    });
    const diag = collectDatasetCellIssues(base);
    const emailIssue = diag.inspectCell(0, 0)!;

    let appliedEdit: { r: number; c: number; val: string } | null = null;
    const html = renderToStaticMarkup(
      React.createElement(CellInspectorPanel, {
        activeCell: { rowIndex: 0, colIndex: 0 },
        columnName: 'email',
        detectedType: 'email',
        currentValue: 'ALICE@ACME.COM',
        originalUploadedValue: 'ALICE@ACME.COM',
        issue: emailIssue,
        totalIssues: diag.totalIssues,
        countsByCategory: diag.countsByCategory,
        filteredIssueCount: diag.totalIssues,
        currentIssuePosition: 1,
        canUndo: false,
        onApplyValue: (r, c, val) => {
          appliedEdit = { r, c, val };
        },
      }),
    );

    expect(html).toContain('Row');
    expect(html).toContain('#1');
    expect(html).toContain('email');
    expect(html).toContain('Suspicious / inconsistent (Orange)');
    expect(html).toContain('Original uploaded value');
    expect(html).toContain('ALICE@ACME.COM');
    expect(html).toContain('Validation rule');
    expect(html).toContain('alice@acme.com');
    expect(html).toContain('data-testid="apply-cell-fix"');
    // Correction was NOT auto-applied during render/inspection
    expect(appliedEdit).toBeNull();
    expect(base.rows[0][0]).toBe('ALICE@ACME.COM');

    // DataProfilingDashboard displays matching counts & drilldown actions
    const dashHtml = renderToStaticMarkup(
      React.createElement(DataProfilingDashboard, {
        inspection: base,
        onOpenGrid: () => {},
      }),
    );
    expect(dashHtml).toContain('data-testid="profile-cell-issue-summary"');
    expect(dashHtml).toContain('Invalid (Red): 1');
    expect(dashHtml).toContain('Suspicious (Orange): 1');
    expect(dashHtml).toContain('Open in Grid');
  });
});
