import Papa from 'papaparse';
import writeXlsxFile, { type Row as XlsxRow } from 'write-excel-file/universal';
import type { CleaningIssue, CleaningReport, ColumnType } from './types';
import { isFormulaTrigger, isValidPhoneLiteralForExport } from './validators';

export interface ExportCsvOptions {
  delimiter?: ',' | ';' | '\t' | '|';
  formulaProtection: boolean;
  columnTypes?: Record<string, ColumnType>;
}

export function escapeFormulaCell(
  value: string,
  isNumericColumn: boolean,
  isPhoneColumn = false,
): {
  value: string;
  escaped: boolean;
} {
  if (!value) return { value, escaped: false };
  const first = value.charAt(0);

  if (first === '=' || first === '@' || first === '\t' || first === '\r') {
    return { value: `'${value}`, escaped: true };
  }

  if (first === '+') {
    if (isValidPhoneLiteralForExport(value)) {
      return { value, escaped: false };
    }
    if (isPhoneColumn && /^\+[1-9][\d\s().-]{6,19}$/.test(value.trim()) && !value.slice(1).includes('+')) {
      return { value, escaped: false };
    }
    if (isNumericColumn && /^\+\d+(?:\.\d+)?$/.test(value.trim())) {
      return { value, escaped: false };
    }
    return { value: `'${value}`, escaped: true };
  }

  if (first === '-') {
    if (/^-\d+(?:\.\d+)?$/.test(value.trim())) {
      return { value, escaped: false };
    }
    return { value: `'${value}`, escaped: true };
  }

  return { value, escaped: false };
}

export function exportRowsToCsv(
  headers: string[],
  rows: string[][],
  options: ExportCsvOptions,
): { csvOutput: string; formulaCellsEscaped: number } {
  let formulaCellsEscaped = 0;

  const safeHeaders = headers.map((h) => {
    if (!options.formulaProtection) return h;
    if (isFormulaTrigger(h)) {
      formulaCellsEscaped++;
      return `'${h}`;
    }
    return h;
  });

  const safeRows = rows.map((row) =>
    row.map((cell, idx) => {
      if (!options.formulaProtection) return cell;
      const colName = headers[idx] ?? '';
      const colType = options.columnTypes?.[colName];
      const isNumeric = colType === 'integer' || colType === 'decimal';
      const isPhone = colType === 'phone';
      const result = escapeFormulaCell(cell, isNumeric, isPhone);
      if (result.escaped) formulaCellsEscaped++;
      return result.value;
    }),
  );

  const csvOutput = Papa.unparse(
    {
      fields: safeHeaders,
      data: safeRows,
    },
    {
      delimiter: options.delimiter ?? ',',
      quotes: false,
      quoteChar: '"',
      escapeChar: '"',
      newline: '\n',
    },
  );

  return { csvOutput, formulaCellsEscaped };
}

export function exportIssuesToCsv(
  issues: CleaningIssue[],
  delimiter: ',' | ';' | '\t' | '|' = ',',
): string {
  const fields = ['row', 'column', 'original', 'new', 'rule_id', 'severity'];
  const data = issues.map((issue) => [
    String(issue.row),
    issue.column,
    issue.original,
    issue.new,
    issue.rule_id,
    issue.severity,
  ]);
  return Papa.unparse(
    { fields, data },
    {
      delimiter,
      quotes: false,
      quoteChar: '"',
      escapeChar: '"',
      newline: '\n',
    },
  );
}

const CODE_OR_IDENTIFIER_HEADER_RE =
  /(pin|pincode|pin_code|zip|zipcode|zip_code|postal|sku|barcode|upc|ean|hsn|gst|code|^id$|_id$)/i;

export async function exportRowsToXlsxBlob(
  headers: string[],
  rows: string[][],
  options: { formulaProtection: boolean; columnTypes?: Record<string, ColumnType> },
): Promise<Blob> {
  const safeHeaderRow: XlsxRow = headers.map((h) => {
    const val = options.formulaProtection && isFormulaTrigger(h) ? `'${h}` : h;
    return { value: val, fontWeight: 'bold', type: String };
  });

  const safeDataRows: XlsxRow[] = rows.map((row) =>
    row.map((cell, idx) => {
      const colName = headers[idx] ?? '';
      const colType = options.columnTypes?.[colName];
      const isNumeric = colType === 'integer' || colType === 'decimal';
      const isPhone = colType === 'phone';
      const trimmed = cell.trim();
      const hasLeadingZeroDigits = /^-?0\d+$/.test(trimmed);
      const isIdentifierOrCodeColumn = CODE_OR_IDENTIFIER_HEADER_RE.test(colName);

      if (
        isNumeric &&
        !hasLeadingZeroDigits &&
        !isIdentifierOrCodeColumn &&
        /^-?\d+(?:\.\d+)?$/.test(trimmed)
      ) {
        const num = Number(trimmed);
        if (Number.isFinite(num)) {
          return { value: num, type: Number };
        }
      }

      const safeText = options.formulaProtection
        ? escapeFormulaCell(cell, isNumeric, isPhone).value
        : cell;
      return { value: safeText, type: String };
    }),
  );

  const sheetData = [safeHeaderRow, ...safeDataRows];
  const result = writeXlsxFile(sheetData, { sheet: 'Cleaned Data' });
  return result.toBlob();
}

export function exportReportToJson(report: CleaningReport): string {
  return JSON.stringify(report, null, 2);
}

export function formatRowsAsTsv(
  headers: string[],
  rows: string[][],
  options: Pick<ExportCsvOptions, 'formulaProtection' | 'columnTypes'> = {
    formulaProtection: true,
  },
): string {
  return exportRowsToCsv(headers, rows, {
    delimiter: '\t',
    formulaProtection: options.formulaProtection,
    columnTypes: options.columnTypes,
  }).csvOutput;
}

export async function copyTableToClipboard(
  headers: string[],
  rows: string[][],
  options: Pick<ExportCsvOptions, 'formulaProtection' | 'columnTypes'> = {
    formulaProtection: true,
  },
): Promise<{ ok: boolean; rowCount: number; message: string }> {
  const tsv = formatRowsAsTsv(headers, rows, options);

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(tsv);
      return {
        ok: true,
        rowCount: rows.length,
        message: `Copied ${rows.length.toLocaleString()} cleaned row${rows.length === 1 ? '' : 's'} to clipboard.`,
      };
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document !== 'undefined' && typeof document.execCommand === 'function') {
    const textarea = document.createElement('textarea');
    textarea.value = tsv;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (copied) {
        return {
          ok: true,
          rowCount: rows.length,
          message: `Copied ${rows.length.toLocaleString()} cleaned row${rows.length === 1 ? '' : 's'} to clipboard.`,
        };
      }
    } catch {
      document.body.removeChild(textarea);
    }
  }

  return {
    ok: false,
    rowCount: 0,
    message: 'Clipboard access was blocked by your browser. Use Download CSV or XLSX instead.',
  };
}

