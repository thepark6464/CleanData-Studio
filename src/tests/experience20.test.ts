import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyBuiltInPreset,
  applySavedPresetToInspection,
  buildDefaultOperations,
  BUILT_IN_PRESETS,
  copyTableToClipboard,
  deleteCustomPreset,
  exportRowsToCsv,
  exportRowsToXlsxBlob,
  formatRowsAsTsv,
  isValidOperationConfig,
  isValidSavedPreset,
  listSavedPresets,
  parseCsvBuffer,
  parseXlsxBuffer,
  previewPresetApplication,
  renameCustomPreset,
  runCleaningPipeline,
  saveCustomPreset,
  SAVED_PRESETS_STORAGE_KEY,
} from '../lib/cleaner';

const ROOT_DIR = path.resolve(__dirname, '../..');
const FIXTURES_DIR = path.resolve(ROOT_DIR, 'fixtures');

function readFixtureBuffer(filename: string): ArrayBuffer {
  const buf = fs.readFileSync(path.join(FIXTURES_DIR, filename));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

function stringToArrayBuffer(text: string): ArrayBuffer {
  const bytes = new TextEncoder().encode(text);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('CleanData Studio Product Experience 2.0', () => {
  afterEach(() => {
    // Clean up any navigator stub if set during clipboard test
    if ('clipboard' in globalThis.navigator) {
      try {
        Object.defineProperty(globalThis.navigator, 'clipboard', {
          value: undefined,
          configurable: true,
        });
      } catch {
        // Ignore non-configurable environments
      }
    }
  });

  it('loads fixtures/messy_customers.csv cleanly and produces full CleaningReport receipt metrics', () => {
    const buffer = readFixtureBuffer('messy_customers.csv');
    const inspection = parseCsvBuffer(buffer, 'messy_customers.csv');
    const ops = buildDefaultOperations(inspection);
    const result = runCleaningPipeline(inspection, ops, {
      formulaProtection: true,
      includeCleaningFlags: true,
    });

    expect(result.report.rowsBefore).toBe(inspection.rowCount);
    expect(result.report.rowsAfter).toBeLessThan(result.report.rowsBefore);
    expect(result.report.emptyRowsRemoved).toBeGreaterThanOrEqual(1);
    expect(result.report.duplicatesRemoved).toBeGreaterThanOrEqual(1);
    expect(result.report.formulaCellsEscaped).toBeGreaterThanOrEqual(3);
    expect(result.report.qualityAfter.score).toBeGreaterThan(
      result.report.qualityBefore.score,
    );
    expect(result.headers).toContain('_cleaning_flags');
    expect((result.report.issues ?? []).length).toBeGreaterThan(0);
    expect(result.report.operationsApplied.length).toBeGreaterThan(0);
  });

  it('preserves leading zeros in PIN/ZIP codes, SKUs, and 0-prefixed numbers across XLSX round-trip export', async () => {
    const csv = [
      'id,sku,pin_code,zip_code,batch_code,quantity',
      '0042,00129,011001,02139,007,15',
      '0043,00988,040001,00501,010,200',
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(csv), 'leading_zeros.csv');
    const blob = await exportRowsToXlsxBlob(inspection.headers, inspection.rows, {
      formulaProtection: true,
      columnTypes: Object.fromEntries(
        inspection.columnProfiles.map((p) => [p.name, p.detectedType]),
      ),
    });

    const xlsxBuf = await blob.arrayBuffer();
    const reparsed = await parseXlsxBuffer(xlsxBuf, 'cleaned.xlsx');

    expect(reparsed.headers).toEqual(['id', 'sku', 'pin_code', 'zip_code', 'batch_code', 'quantity']);
    expect(reparsed.rows[0]).toEqual(['0042', '00129', '011001', '02139', '007', '15']);
    expect(reparsed.rows[1]).toEqual(['0043', '00988', '040001', '00501', '010', '200']);
  });

  it('provides 4 distinct built-in presets that protect IDs, SKUs, PIN codes, and apply column-aware rules', () => {
    expect(BUILT_IN_PRESETS.map((p) => p.id)).toEqual([
      'customer_crm',
      'sales_orders',
      'inventory_catalog',
      'quick_tidy',
    ]);

    const mixedCsv = [
      'customer_id,order_id,full_name,email,phone,pin_code,sku,coupon_code,order_date,qty,price',
      'CUST-01,ORD-100,  ananya   rao ,ANANYA@EXAMPLE.COM,9876543210,011001,sku-a001,save20,12/04/2025,2,499.50',
      'CUST-01,ORD-100,,ananya@example.com,+919876543210,011001,sku-a001,SAVE20,2025-04-12,2,499.50',
      'CUST-02,ORD-101,N/A,bad-email,00000,02139,SKU-B009,welcome10,not-a-date,-3,199.00',
    ].join('\n');

    const inspection = parseCsvBuffer(stringToArrayBuffer(mixedCsv), 'mixed.csv');

    // 1. Customer / CRM preset
    const crmPreview = previewPresetApplication('customer_crm', inspection);
    expect(crmPreview.matchedColumns.protectedCodes).toEqual(
      expect.arrayContaining(['customer_id', 'order_id', 'pin_code', 'sku']),
    );
    const crmResult = runCleaningPipeline(inspection, crmPreview.operations, {
      formulaProtection: true,
    });
    expect(crmResult.rows.length).toBe(2);
    expect(crmResult.rows[0][0]).toBe('CUST-01');
    expect(crmResult.rows[0][2]).toBe('Ananya Rao');
    expect(crmResult.rows[0][3]).toBe('ananya@example.com');
    expect(crmResult.rows[0][4]).toBe('+919876543210');
    expect(crmResult.rows[0][5]).toBe('011001'); // PIN code preserved

    // 2. Sales & Orders preset (coupon uppercased, phone E.164 kept without apostrophe)
    const salesOps = applyBuiltInPreset('sales_orders', inspection);
    const salesResult = runCleaningPipeline(inspection, salesOps, {
      formulaProtection: true,
    });
    expect(salesResult.rows[0][7]).toBe('SAVE20');
    expect(salesResult.rows[0][4]).toBe('+919876543210');
    expect(salesResult.csvOutput).not.toContain("'+919876543210");
    expect(salesResult.rows[1][9]).toBe(''); // invalid negative quantity cleared

    // 3. Inventory & Catalog preset (SKU casing & leading zero PIN preserved strictly)
    const invOps = applyBuiltInPreset('inventory_catalog', inspection);
    const invResult = runCleaningPipeline(inspection, invOps, {
      formulaProtection: true,
    });
    expect(invResult.rows.find((r) => r[6] === 'SKU-B009')).toBeDefined();
    expect(invResult.rows[0][6]).toBe('sku-a001'); // SKU casing never altered
    expect(invResult.rows[0][5]).toBe('011001'); // PIN code untouched
    expect(invResult.rows[1][9]).toBe(''); // negative stock cleared

    // 4. Quick Tidy preset (non-destructive: preserves dates, phones, coupon casing)
    const quickOps = applyBuiltInPreset('quick_tidy', inspection);
    const quickResult = runCleaningPipeline(inspection, quickOps, {
      formulaProtection: true,
    });
    expect(quickResult.rows[0][2]).toBe('ananya rao'); // trimmed only, not title-cased
    expect(quickResult.rows[0][7]).toBe('save20'); // coupon untouched
    expect(quickResult.rows[0][8]).toBe('12/04/2025'); // date untouched
    expect(quickResult.rows[1][2]).toBe(''); // N/A placeholder cleared
  });

  it('persists, loads, renames, deletes, and validates Saved Custom Presets cleanly without row data or secrets', () => {
    const storage = createMemoryStorage();
    expect(listSavedPresets(storage)).toEqual([]);

    const sampleCsv = [
      'name,email,phone,order_date',
      'Alice,ALICE@EXAMPLE.COM,9876543210,01/02/2025',
    ].join('\n');
    const inspection1 = parseCsvBuffer(stringToArrayBuffer(sampleCsv), 'crm_a.csv');
    const customOps = applyBuiltInPreset('customer_crm', inspection1);

    const saved = saveCustomPreset(
      {
        name: 'Weekly HubSpot Cleanup',
        operations: customOps,
        formulaProtection: true,
        includeCleaningFlags: false,
      },
      storage,
    );

    expect(isValidSavedPreset(saved)).toBe(true);
    expect(listSavedPresets(storage)).toHaveLength(1);

    // Ensure no spreadsheet cell values or sensitive auth terms leak into storage
    const serialized = storage.getItem(SAVED_PRESETS_STORAGE_KEY) ?? '';
    expect(serialized).not.toContain('ALICE@EXAMPLE.COM');
    expect(serialized).not.toContain('9876543210');
    expect(serialized).not.toContain('Bearer');
    expect(serialized).not.toContain('supabase');

    // Rename & verify
    const renamed = renameCustomPreset(saved.id, 'Monthly HubSpot Cleanup', storage);
    expect(renamed?.name).toBe('Monthly HubSpot Cleanup');
    expect(listSavedPresets(storage)[0].name).toBe('Monthly HubSpot Cleanup');

    // Load saved preset onto a new file whose columns differ partially
    const secondCsv = [
      'email,notes',
      'BOB@EXAMPLE.COM,hello',
    ].join('\n');
    const inspection2 = parseCsvBuffer(stringToArrayBuffer(secondCsv), 'crm_b.csv');
    const adaptedOps = applySavedPresetToInspection(renamed!, inspection2);

    const emailOp = adaptedOps.find((o) => o.id === 'normalize_emails');
    expect(emailOp?.enabled).toBe(true);
    expect(
      emailOp && 'columns' in emailOp.params ? emailOp.params.columns : [],
    ).toEqual(['email']);
    // Removed non-existent column 'name' from normalize_text columns
    const textOp = adaptedOps.find((o) => o.id === 'normalize_text');
    expect(
      textOp && 'columns' in textOp.params ? textOp.params.columns : [],
    ).toEqual([]);

    // Delete & verify
    expect(deleteCustomPreset(saved.id, storage)).toBe(true);
    expect(listSavedPresets(storage)).toEqual([]);

    // Corrupt localStorage JSON & invalid preset structures recover safely
    const corruptStorage = createMemoryStorage({
      [SAVED_PRESETS_STORAGE_KEY]: '{broken-json',
    });
    expect(listSavedPresets(corruptStorage)).toEqual([]);

    const badEnvelopeStorage = createMemoryStorage({
      [SAVED_PRESETS_STORAGE_KEY]: JSON.stringify({
        version: 1,
        presets: [
          { id: '', name: 'Invalid', createdAt: 'x', updatedAt: 'x', formulaProtection: true, includeCleaningFlags: false, operations: [] },
          { id: 'bad-op', name: 'BadOp', createdAt: 'x', updatedAt: 'x', formulaProtection: true, includeCleaningFlags: false, operations: [{ id: 'unknown_op', enabled: true, params: {} }] },
        ],
      }),
    });
    expect(listSavedPresets(badEnvelopeStorage)).toEqual([]);
    expect(isValidOperationConfig({ id: 'unknown_op', enabled: true, params: {} })).toBe(false);
  });

  it('formats TSV safely for clipboard copy and protects formula cells while preserving valid +91 phones', async () => {
    const headers = ['customer', 'phone', 'notes'];
    const rows = [
      ['Ananya', '+919876543210', '=CMD("calc")'],
      ['Rohan', '+919811112222', '+1+1'],
    ];

    const tsv = formatRowsAsTsv(headers, rows, {
      formulaProtection: true,
      columnTypes: { customer: 'text', phone: 'phone', notes: 'text' },
    });

    const lines = tsv.split('\n');
    expect(lines[0]).toBe('customer\tphone\tnotes');
    expect(lines[1]).toBe('Ananya\t+919876543210\t"\'=CMD(""calc"")"');
    expect(lines[2]).toBe("Rohan\t+919811112222\t'+1+1");

    // Verify CSV export formula escaping agrees with TSV export
    const csvRes = exportRowsToCsv(headers, rows, {
      formulaProtection: true,
      columnTypes: { customer: 'text', phone: 'phone', notes: 'text' },
    });
    expect(csvRes.formulaCellsEscaped).toBe(2);

    // Test navigator.clipboard writeText success
    let copiedPayload = '';
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          copiedPayload = text;
        },
      },
      configurable: true,
    });
    const okRes = await copyTableToClipboard(headers, rows, {
      formulaProtection: true,
      columnTypes: { customer: 'text', phone: 'phone', notes: 'text' },
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.rowCount).toBe(2);
    expect(copiedPayload).toBe(tsv);

    // Test clipboard rejection fallback returns clean failure message without crashing
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      value: {
        writeText: async () => {
          throw new Error('Permission denied');
        },
      },
      configurable: true,
    });
    const blockedRes = await copyTableToClipboard(headers, rows, {
      formulaProtection: true,
      columnTypes: { customer: 'text', phone: 'phone', notes: 'text' },
    });
    expect(blockedRes.ok).toBe(false);
    expect(blockedRes.message).toMatch(/Download CSV or XLSX instead/i);
  });

  it('keeps Product Experience 2.0 copy, privacy statements, and honest file support claims across source files', () => {
    const landing = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/LandingPage.tsx'), 'utf8');
    const cleaner = fs.readFileSync(path.join(ROOT_DIR, 'src/pages/CleanerPage.tsx'), 'utf8');
    const dropzone = fs.readFileSync(path.join(ROOT_DIR, 'src/components/DropzonePanel.tsx'), 'utf8');
    const app = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');

    expect(landing).toContain('Clean messy spreadsheets before import.');
    expect(landing).toContain('Start Cleaning Free');
    expect(landing).toContain('Try Sample File');
    expect(app).toContain('messy_customers.csv?raw');
    expect(cleaner).toContain('Your file is processed locally in your browser.');
    expect(dropzone).toContain('Your file is processed locally in your browser.');
    expect(dropzone).toContain("CleanData Studio&apos;s server processing workflow");

    // Honest format boundaries: never claim legacy .xls support in UI dropzone or landing copy
    expect(landing).not.toMatch(/\.xls\b(?!x)/i);
    expect(dropzone).not.toMatch(/\.xls\b(?!x)/i);
  });
});
