import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ListChecks,
  Loader2,
  Server,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  buildDefaultOperations,
  type CleaningOperationConfig,
  type CleaningResult,
  type ColumnType,
  CsvParseError,
  type DatasetInspection,
  exportIssuesToCsv,
  inspectParsedTable,
  parseCsvBuffer,
  parseXlsxBuffer,
  runCleaningPipeline,
} from '../lib/cleaner';
import {
  CleanDataApiClient,
  CleanDataApiError,
  getApiBaseUrl,
} from '../lib/api/client';
import { estimateCreditsForRows } from '../config/pricing';
import { useAuth } from '../lib/auth/AuthContext';
import type { JobStatusResponse, ServerCleaningReport } from '../lib/api/types';
import { AppLink, type AppRoute } from '../lib/router';
import messyCustomersFixture from '../../fixtures/messy_customers.csv?raw';
import { DashboardShell } from '../components/DashboardShell';
import { DropzonePanel } from '../components/DropzonePanel';
import { InspectionPanel } from '../components/InspectionPanel';
import { OperationsPanel } from '../components/OperationsPanel';
import { QualityScoreCard } from '../components/QualityScoreCard';
import { ReviewExportPanel } from '../components/ReviewExportPanel';
import { Stepper } from '../components/ui/Stepper';
import {
  RevealHeading,
  RevealMedia,
} from '../components/motion/ScrollReveal';

interface CleanerPageProps {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onNavigate?: (to: AppRoute) => void;
  initialFile?: File | null;
  onConsumeInitialFile?: () => void;
}

const CLEANER_STEPS = [
  { id: 1, label: 'Step 1: Upload', subtitle: 'CSV, TSV, TXT, or XLSX' },
  { id: 2, label: 'Step 2: Review & Fix', subtitle: 'Pick preset & check rows' },
  { id: 3, label: 'Step 3: Preview & Download', subtitle: 'Compare & export file' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const CleanerPage: React.FC<CleanerPageProps> = ({
  fileInputRef,
  onNavigate = () => {},
  initialFile,
  onConsumeInitialFile,
}) => {
  const { session, wallet, activePlan, preferences, refreshAccountData } = useAuth();
  const [processingMode, setProcessingMode] = useState<'browser' | 'server'>('browser');
  const [step, setStep] = useState<number>(1);
  const [workspaceTab, setWorkspaceTab] = useState<'inspect' | 'results'>('inspect');
  const [rawFile, setRawFile] = useState<{
    fileObj?: File;
    buffer: ArrayBuffer;
    name: string;
    format: 'csv' | 'xlsx';
  } | null>(null);
  const [inspection, setInspection] = useState<DatasetInspection | null>(null);
  const [originalUploadedRows, setOriginalUploadedRows] = useState<string[][]>([]);
  const [historyPast, setHistoryPast] = useState<
    Array<{ rows: string[][]; originalRows: string[][] }>
  >([]);
  const [historyFuture, setHistoryFuture] = useState<
    Array<{ rows: string[][]; originalRows: string[][] }>
  >([]);
  const [operations, setOperations] = useState<CleaningOperationConfig[]>([]);
  const [formulaProtection, setFormulaProtection] = useState<boolean>(
    preferences.formulaProtection,
  );
  const [includeCleaningFlags, setIncludeCleaningFlags] = useState<boolean>(false);
  const [cleaningResult, setCleaningResult] = useState<CleaningResult | null>(null);
  const [destructiveApproved, setDestructiveApproved] = useState<boolean>(false);
  const [isBrowserCleaning, setIsBrowserCleaning] = useState<boolean>(false);

  // Server processing state
  const [serverOutputFormat, setServerOutputFormat] = useState<'csv' | 'xlsx'>('csv');
  const [serverJob, setServerJob] = useState<JobStatusResponse | null>(null);
  const [serverReport, setServerReport] = useState<ServerCleaningReport | null>(null);
  const [isServerSubmitting, setIsServerSubmitting] = useState<boolean>(false);

  const [error, setError] = useState<{ title: string; details?: string } | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const consumedFileRef = useRef<File | null>(null);

  const apiBaseUrl = getApiBaseUrl();

  useEffect(() => {
    if (!inspection) {
      setFormulaProtection(preferences.formulaProtection);
    }
  }, [preferences.formulaProtection, inspection]);

  const columnTypesMap = useMemo(() => {
    const map: Record<string, ColumnType> = {};
    if (inspection) {
      for (const col of inspection.columnProfiles) {
        map[col.name] = col.detectedType;
      }
    }
    return map;
  }, [inspection]);

  const applyInspection = (
    buffer: ArrayBuffer,
    filename: string,
    format: 'csv' | 'xlsx',
    inspected: DatasetInspection,
    fileObj?: File,
  ) => {
    const defaultOps = buildDefaultOperations(inspected, preferences);
    setRawFile({ fileObj, buffer, name: filename, format });
    setInspection(inspected);
    setOriginalUploadedRows(inspected.rows);
    setHistoryPast([]);
    setHistoryFuture([]);
    setOperations(defaultOps);
    setFormulaProtection(preferences.formulaProtection);
    setCleaningResult(null);
    setDestructiveApproved(false);
    setServerJob(null);
    setServerReport(null);
    setWorkspaceTab('inspect');
    setStep(2);
  };

  const rebuildInspectionWithRows = (nextRows: string[][], nextOriginalRows: string[][]) => {
    if (!inspection) return;
    const rebuilt = inspectParsedTable({
      filename: inspection.filename,
      inputFormat: inspection.inputFormat,
      sheetNames: inspection.sheetNames,
      selectedSheet: inspection.selectedSheet,
      byteSize: inspection.byteSize,
      encoding: inspection.encoding,
      delimiter: inspection.delimiter,
      headers: inspection.headers,
      originalHeaders: inspection.originalHeaders,
      normalizedHeadersCount: inspection.problems.normalizedHeadersCount,
      rows: nextRows,
    });
    setInspection(rebuilt);
    setOriginalUploadedRows(nextOriginalRows);
    setCleaningResult(null);
    setWorkspaceTab('inspect');
    setStep(2);
  };

  const commitRowMutation = (nextRows: string[][], nextOriginalRows = originalUploadedRows) => {
    if (!inspection) return;
    setHistoryPast((prev) => [
      ...prev.slice(-19),
      { rows: inspection.rows, originalRows: originalUploadedRows },
    ]);
    setHistoryFuture([]);
    rebuildInspectionWithRows(nextRows, nextOriginalRows);
  };

  const handleEditCell = (rowIndex: number, colIndex: number, nextValue: string) => {
    if (!inspection) return;
    const nextRows = inspection.rows.map((row, rIdx) =>
      rIdx === rowIndex
        ? row.map((cell, cIdx) => (cIdx === colIndex ? nextValue : cell))
        : row,
    );
    commitRowMutation(nextRows, originalUploadedRows);
  };

  const handleDeleteRows = (rowIndices: number[]) => {
    if (!inspection || rowIndices.length === 0) return;
    const toDelete = new Set(rowIndices);
    const nextRows = inspection.rows.filter((_, idx) => !toDelete.has(idx));
    const nextOriginals = originalUploadedRows.filter((_, idx) => !toDelete.has(idx));
    commitRowMutation(nextRows, nextOriginals);
  };

  const handleTrimSelectedRows = (rowIndices: number[]) => {
    if (!inspection || rowIndices.length === 0) return;
    const toTrim = new Set(rowIndices);
    const nextRows = inspection.rows.map((row, idx) =>
      toTrim.has(idx) ? row.map((cell) => cell.trim()) : row,
    );
    commitRowMutation(nextRows, originalUploadedRows);
  };

  const handleUndo = () => {
    if (!inspection || historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((prev) => prev.slice(0, -1));
    setHistoryFuture((prev) => [
      { rows: inspection.rows, originalRows: originalUploadedRows },
      ...prev,
    ]);
    rebuildInspectionWithRows(previous.rows, previous.originalRows);
  };

  const handleRedo = () => {
    if (!inspection || historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((prev) => prev.slice(1));
    setHistoryPast((prev) => [
      ...prev,
      { rows: inspection.rows, originalRows: originalUploadedRows },
    ]);
    rebuildInspectionWithRows(next.rows, next.originalRows);
  };

  const processBuffer = async (
    buffer: ArrayBuffer,
    filename: string,
    options?: { delimiterOverride?: ',' | ';' | '\t' | '|'; selectedSheet?: string; fileObj?: File },
  ) => {
    setError(null);
    const isXlsx = filename.toLowerCase().endsWith('.xlsx');
    try {
      if (isXlsx) {
        const inspected = await parseXlsxBuffer(buffer, filename, options?.selectedSheet);
        applyInspection(buffer, filename, 'xlsx', inspected, options?.fileObj);
      } else {
        const inspected = parseCsvBuffer(buffer, filename, {
          delimiterOverride: options?.delimiterOverride,
        });
        applyInspection(buffer, filename, 'csv', inspected, options?.fileObj);
      }
    } catch (err) {
      if (err instanceof CsvParseError) {
        setError({ title: err.message, details: err.details });
      } else {
        setError({
          title: 'Unable to parse the selected file.',
          details: 'Verify the file is a valid UTF-8/Latin-1 CSV or .xlsx workbook.',
        });
      }
      setRawFile(null);
      setInspection(null);
      setOriginalUploadedRows([]);
      setOperations([]);
      setCleaningResult(null);
      setStep(1);
    }
  };

  const handleFileSelected = async (file: File) => {
    setIsLoading(true);
    setError(null);
    try {
      if (file.size > 5 * 1024 * 1024) {
        if (processingMode !== 'server') {
          setProcessingMode('server');
        }
        if (!apiBaseUrl) {
          setError({
            title: 'Switched to Server Processing for files over 5 MB.',
            details:
              'Files over 5 MB require the FastAPI backend. Start backend/app/main.py and set VITE_API_BASE_URL.',
          });
          return;
        }
        if (!session?.access_token) {
          setError({
            title: 'Switched to Server Processing for files over 5 MB.',
            details:
              'Sign in to your CleanData Studio account to upload and process files between 5 MB and 250 MB on the server.',
          });
          return;
        }
        const client = new CleanDataApiClient(apiBaseUrl, session.access_token);
        const uploaded = await client.uploadFile(file);
        const placeholderInspection: DatasetInspection = {
          filename: uploaded.filename,
          inputFormat: uploaded.input_format,
          byteSize: uploaded.byte_size,
          encoding: uploaded.encoding,
          delimiter: (uploaded.delimiter as ',' | ';' | '\t' | '|') || ',',
          rowCount: uploaded.row_count,
          columnCount: uploaded.column_count,
          headers: uploaded.headers,
          originalHeaders: uploaded.headers,
          rows: [],
          columnProfiles: uploaded.headers.map((h, idx) => ({
            name: h,
            originalName: h,
            index: idx,
            detectedType: 'text',
            nonEmptyCount: uploaded.row_count,
            missingCount: 0,
            uniqueCount: 0,
            invalidCount: 0,
            whitespaceIssueCount: 0,
            ambiguousDateCount: 0,
            formulaTriggerCount: 0,
            sampleValues: [],
          })),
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
            totalRows: uploaded.row_count,
            formulaDescription:
              'Server-side quality score will be calculated during FastAPI processing.',
          },
          warnings: [
            {
              code: 'LARGE_FILE_SERVER_PATH',
              severity: 'info',
              message: `Large file (${(uploaded.byte_size / (1024 * 1024)).toFixed(2)} MB) uploaded to FastAPI server (${uploaded.file_id}). Configure operations and run on server.`,
            },
          ],
        };
        const defaultOps = buildDefaultOperations(placeholderInspection, preferences);
        setRawFile({
          fileObj: file,
          buffer: new ArrayBuffer(0),
          name: file.name,
          format: uploaded.input_format,
        });
        setInspection(placeholderInspection);
        setOriginalUploadedRows([]);
        setHistoryPast([]);
        setHistoryFuture([]);
        setOperations(defaultOps);
        setCleaningResult(null);
        setDestructiveApproved(false);
        setServerJob(null);
        setServerReport(null);
        setWorkspaceTab('inspect');
        setStep(2);
        return;
      }

      const buffer = await file.arrayBuffer();
      await processBuffer(buffer, file.name, { fileObj: file });
    } catch (err) {
      if (err instanceof CleanDataApiError) {
        setError({ title: `${err.code}: ${err.message}` });
      } else {
        setError({ title: 'Failed to load file.' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialFile && consumedFileRef.current !== initialFile) {
      consumedFileRef.current = initialFile;
      void handleFileSelected(initialFile).finally(() => {
        onConsumeInitialFile?.();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  const handleLoadSampleFixture = async () => {
    setIsLoading(true);
    try {
      const bytes = new TextEncoder().encode(messyCustomersFixture);
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const sampleFile = new File([buffer], 'messy_customers.csv', { type: 'text/csv' });
      await processBuffer(buffer, 'messy_customers.csv', { fileObj: sampleFile });
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelimiterOverride = async (delimiter: ',' | ';' | '\t' | '|') => {
    if (!rawFile || rawFile.format !== 'csv') return;
    await processBuffer(rawFile.buffer, rawFile.name, {
      delimiterOverride: delimiter,
      fileObj: rawFile.fileObj,
    });
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!rawFile || rawFile.format !== 'xlsx') return;
    await processBuffer(rawFile.buffer, rawFile.name, {
      selectedSheet: sheetName,
      fileObj: rawFile.fileObj,
    });
  };

  const handleRunCleaning = async () => {
    if (!inspection) return;
    setError(null);

    if (processingMode === 'server') {
      if (!rawFile?.fileObj) {
        setError({ title: 'No file selected to submit to the FastAPI server.' });
        return;
      }
      setIsServerSubmitting(true);
      try {
        const client = new CleanDataApiClient(apiBaseUrl, session?.access_token);
        const created = await client.createCleanJob({
          file: rawFile.fileObj,
          operations,
          outputFormat: serverOutputFormat,
          formulaProtection,
          includeCleaningFlags,
          delimiterOverride: inspection.inputFormat === 'csv' ? inspection.delimiter : undefined,
          idempotencyKey: `studio_${Date.now().toString(36)}`,
        });
        const [statusRes, reportRes] = await Promise.all([
          client.getJobStatus(created.job_id),
          client.getJobReport(created.job_id),
        ]);
        setServerJob(statusRes);
        setServerReport(reportRes.report);
        setCleaningResult(null);
        setWorkspaceTab('results');
        setStep(3);
        if (session?.access_token) {
          void refreshAccountData();
        }
      } catch (err) {
        if (err instanceof CleanDataApiError) {
          setError({
            title: `Server API Error (${err.code})`,
            details: err.message,
          });
        } else {
          setError({
            title: 'Could not reach FastAPI backend.',
            details: 'Verify the FastAPI service is running and VITE_API_BASE_URL is configured.',
          });
        }
      } finally {
        setIsServerSubmitting(false);
      }
      return;
    }

    setIsBrowserCleaning(true);
    window.requestAnimationFrame(() => {
      const result = runCleaningPipeline(inspection, operations, {
        formulaProtection,
        includeCleaningFlags,
      });
      setServerJob(null);
      setServerReport(null);
      setCleaningResult(result);
      setDestructiveApproved(false);
      setWorkspaceTab('results');
      setIsBrowserCleaning(false);
      setStep(3);
    });
  };

  const handleFormulaProtectionChange = (enabled: boolean) => {
    setFormulaProtection(enabled);
    if (processingMode === 'browser' && inspection && cleaningResult) {
      const result = runCleaningPipeline(inspection, operations, {
        formulaProtection: enabled,
        includeCleaningFlags,
      });
      setCleaningResult(result);
    }
  };

  const handleIncludeCleaningFlagsChange = (enabled: boolean) => {
    setIncludeCleaningFlags(enabled);
    if (processingMode === 'browser' && inspection && cleaningResult) {
      const result = runCleaningPipeline(inspection, operations, {
        formulaProtection,
        includeCleaningFlags: enabled,
      });
      setCleaningResult(result);
    }
  };

  const hasResults = Boolean(cleaningResult || (serverJob && serverReport));
  const maxReachableStep = !inspection ? 1 : hasResults ? 3 : 2;

  const handleSelectStep = (targetStep: number) => {
    if (targetStep === 1) {
      setStep(1);
    } else if (targetStep === 2 && inspection) {
      setWorkspaceTab('inspect');
      setStep(2);
    } else if (targetStep === 3 && hasResults) {
      setWorkspaceTab('results');
      setStep(3);
    }
  };

  const summaryStats = useMemo(() => {
    if (!inspection) return null;
    if (cleaningResult) {
      const modifiedRows = cleaningResult.diffRows.filter((d) => d.status === 'modified').length;
      const issuesCount = cleaningResult.report.issues?.length ?? 0;
      return {
        rowsProcessed: cleaningResult.report.rowsAfter.toLocaleString(),
        rowsSub: `of ${cleaningResult.report.rowsBefore.toLocaleString()}`,
        secondLabel: 'Rows changed',
        secondValue: modifiedRows.toLocaleString(),
        duplicatesValue: cleaningResult.report.duplicatesRemoved.toLocaleString(),
        duplicatesSub: 'removed / merged',
        missingValue: cleaningResult.report.missingValuesHandled.toLocaleString(),
        missingSub: 'cells handled',
        issuesValue: issuesCount.toLocaleString(),
        issuesSub: 'fixes & checks',
        scoreValue: `${cleaningResult.report.qualityAfter.score}/100`,
        scoreSub: `was ${cleaningResult.report.qualityBefore.score}/100`,
      };
    }
    if (serverReport) {
      return {
        rowsProcessed: serverReport.rowsAfter.toLocaleString(),
        rowsSub: `of ${serverReport.rowsBefore.toLocaleString()}`,
        secondLabel: 'Rows removed',
        secondValue: serverReport.recordsRemoved.toLocaleString(),
        duplicatesValue: (serverReport.issues?.length ?? 0).toLocaleString(),
        duplicatesSub: 'audit events',
        missingValue: serverReport.formulaCellsEscaped.toLocaleString(),
        missingSub: 'formula-escaped',
        issuesValue: `${serverJob?.credits_charged ?? 0}`,
        issuesSub: 'credits charged',
        scoreValue: `${serverReport.qualityAfter.score}/100`,
        scoreSub: `was ${serverReport.qualityBefore.score}/100`,
      };
    }
    const invalidTotal =
      inspection.problems.invalidEmails +
      inspection.problems.invalidPhones +
      inspection.problems.unparseableDates +
      inspection.problems.formulaCells;
    return {
      rowsProcessed: inspection.rowCount.toLocaleString(),
      rowsSub: `${inspection.columnCount} columns`,
      secondLabel: 'Columns detected',
      secondValue: inspection.columnCount.toLocaleString(),
      duplicatesValue: inspection.problems.duplicateRows.toLocaleString(),
      duplicatesSub: 'exact duplicates',
      missingValue: inspection.problems.missingCells.toLocaleString(),
      missingSub: 'blank / placeholder',
      issuesValue: invalidTotal.toLocaleString(),
      issuesSub: 'needs attention',
      scoreValue: `${inspection.qualityBefore.score}/100`,
      scoreSub: 'input health',
    };
  }, [inspection, cleaningResult, serverReport, serverJob]);

  const handleQuickExportCsv = () => {
    if (!cleaningResult) return;
    if (cleaningResult.report.recordsRemoved > 0 && !destructiveApproved) {
      setWorkspaceTab('results');
      setStep(3);
      document.getElementById('quality-score')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const baseName = cleaningResult.report.sourceFilename.replace(/\.[^/.]+$/, '') || 'dataset';
    const blob = new Blob([cleaningResult.csvOutput], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cleaned_${baseName}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardShell
      currentRoute="/cleaner"
      onNavigate={onNavigate}
      title="Data cleaner"
      fullBleed
      hideHeader
    >
      {/* Hidden file input for Replace File in workspace top bar */}
      {inspection && (
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.txt,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFileSelected(file);
            e.target.value = '';
          }}
          aria-label="Upload replacement CSV or XLSX file"
          className="sr-only"
        />
      )}

      {/* Workspace Top Bar */}
      <header className="bg-surface border-b border-outline px-space-200 lg:px-space-300 py-space-100 flex flex-wrap items-center justify-between gap-space-100">
        <div className="flex flex-wrap items-center gap-space-200 min-w-0">
          {inspection ? (
            <div className="flex flex-wrap items-center gap-space-100">
              <h1 className="sr-only">Online CSV and Excel Data Cleaner</h1>
              <div className="inline-flex items-center gap-space-75 rounded-md border border-outline bg-surface-elevated px-space-100 py-1 font-mono text-mono-sm text-text-primary">
                <FileSpreadsheet className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                <span className="truncate max-w-[200px]">{inspection.filename}</span>
                <span className="text-text-muted">({formatBytes(inspection.byteSize)})</span>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="glass-btn-secondary inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-space-100 py-1 font-label text-label-sm cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Replace file</span>
              </button>
            </div>
          ) : (
            <div>
              <RevealHeading as="h1" immediate className="font-title text-title-lg text-text-primary">
                Online CSV and Excel Data Cleaner
              </RevealHeading>
            </div>
          )}

          {/* Explicit Processing Privacy Indicator */}
          <p
            data-testid="processing-mode"
            className="flex flex-wrap items-center gap-1.5 font-caption text-caption text-text-secondary"
          >
            {processingMode === 'browser' ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5 text-success shrink-0" aria-hidden="true" />
                <span className="font-semibold text-text-primary">Browser Local:</span>
                <span>Your file is processed locally in your browser.</span>
              </>
            ) : (
              <>
                <Server className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                <span className="font-semibold text-accent-light">Server Processing:</span>
                <span>
                  Your file is processed securely through CleanData Studio&apos;s server processing workflow.
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-space-100 shrink-0">
          <div
            className="glass-segmented inline-flex rounded-lg p-1"
            role="group"
            aria-label="Processing path"
          >
            <button
              type="button"
              onClick={() => setProcessingMode('browser')}
              className={`rounded-md px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                processingMode === 'browser'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Browser Local (≤5 MB)
            </button>
            <button
              type="button"
              onClick={() => setProcessingMode('server')}
              className={`rounded-md px-space-100 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                processingMode === 'server'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Server API (FastAPI)
            </button>
          </div>

          {cleaningResult && (
            <button
              type="button"
              onClick={handleQuickExportCsv}
              className="glass-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-space-200 py-1.5 font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </header>

      {/* Always-Visible 3-Step Workflow Stepper */}
      <div className="bg-background-secondary border-b border-outline px-space-200 lg:px-space-300 py-space-100">
        <div className="mx-auto max-w-[1400px]">
          <Stepper
            steps={CLEANER_STEPS}
            currentStep={step}
            maxReachableStep={maxReachableStep}
            onSelectStep={handleSelectStep}
          />
        </div>
      </div>

      {/* Alerts */}
      {processingMode === 'server' && !apiBaseUrl && (
        <div className="mx-space-200 lg:mx-space-300 mt-space-200 flex items-start gap-space-100 rounded-lg border border-warning/40 bg-warning-tint p-space-200 text-xs text-on-warning-tint">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <strong>Server API endpoint not configured:</strong> Set{' '}
            <code className="font-mono">VITE_API_BASE_URL</code> and start the FastAPI backend to execute server-side Pandas jobs. Switch to <strong>Browser Local</strong> to clean files directly in your browser.
          </div>
        </div>
      )}

      {error && inspection && (
        <div
          role="alert"
          className="mx-space-200 lg:mx-space-300 mt-space-200 flex items-start gap-space-100 rounded-lg border border-error/40 bg-error-tint p-space-200 text-sm text-on-error-tint"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold">{error.title}</p>
            {error.details && <p className="text-xs opacity-90">{error.details}</p>}
          </div>
        </div>
      )}

      {(isBrowserCleaning || isServerSubmitting) && (
        <div className="mx-space-200 lg:mx-space-300 mt-space-200 flex items-center gap-space-100 rounded-lg border border-primary/30 bg-info-tint px-space-200 py-space-100 text-xs font-medium text-accent-light">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          <span>
            {isServerSubmitting
              ? 'Submitting dataset to FastAPI cleaning workflow...'
              : 'Applying cleaning rules and preparing before/after preview...'}
          </span>
        </div>
      )}

      {/* Results Summary Strip */}
      {inspection && summaryStats && step !== 1 && (
        <div className="bg-surface border-b border-outline px-space-200 lg:px-space-300 py-space-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-space-200">
          <div className="flex flex-col">
            <span className="font-caption text-caption text-text-secondary">Rows</span>
            <span className="font-mono text-title-md text-text-primary tabular-nums">
              {summaryStats.rowsProcessed}
              <span className="ml-1.5 font-caption text-caption text-text-muted">
                ({summaryStats.rowsSub})
              </span>
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-caption text-caption text-text-secondary">
              {summaryStats.secondLabel}
            </span>
            <span className="font-mono text-title-md text-text-primary tabular-nums">
              {summaryStats.secondValue}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-caption text-caption text-text-secondary">Duplicates</span>
            <span className="font-mono text-title-md text-text-primary tabular-nums">
              {summaryStats.duplicatesValue}
              <span className="ml-1.5 font-caption text-caption text-text-muted">
                {summaryStats.duplicatesSub}
              </span>
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-caption text-caption text-text-secondary">Missing</span>
            <span className="font-mono text-title-md text-text-primary tabular-nums">
              {summaryStats.missingValue}
              <span className="ml-1.5 font-caption text-caption text-text-muted">
                {summaryStats.missingSub}
              </span>
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-caption text-caption text-text-secondary">Checks</span>
            <span className="font-mono text-title-md text-text-primary tabular-nums">
              {summaryStats.issuesValue}
              <span className="ml-1.5 font-caption text-caption text-text-muted">
                {summaryStats.issuesSub}
              </span>
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-caption text-caption text-text-secondary">Health score</span>
            <span className="font-mono text-title-md text-primary tabular-nums">
              {summaryStats.scoreValue}
              <span className="ml-1.5 font-caption text-caption text-text-muted">
                ({summaryStats.scoreSub})
              </span>
            </span>
          </div>
        </div>
      )}

      {/* Main Content */}
      {!inspection || step === 1 ? (
        <div className="mx-auto w-full max-w-[1160px] space-y-space-300 p-space-200 lg:p-space-400">
          <RevealMedia immediate delay={0.1}>
            <DropzonePanel
              fileInputRef={fileInputRef}
              onFileSelected={handleFileSelected}
              onLoadSampleFixture={handleLoadSampleFixture}
              error={error}
              isLoading={isLoading}
              processingMode={processingMode}
              hasExistingDataset={Boolean(inspection)}
              existingFilename={inspection?.filename}
              onResumeExisting={() => {
                setStep(hasResults && workspaceTab === 'results' ? 3 : 2);
              }}
            />
          </RevealMedia>

          <section
            aria-labelledby="cleaner-guide-heading"
            className="glass-surface rounded-xl p-space-300 space-y-space-200 text-xs text-text-secondary"
          >
            <div className="space-y-1.5">
              <h2 id="cleaner-guide-heading" className="font-title text-title-md text-text-primary">
                Online CSV and Excel data cleaner workflow
              </h2>
              <p className="leading-relaxed">
                CleanData Studio is a deterministic CSV cleaner and Excel data cleaning tool built for CRM, operations, finance, and developer teams. Upload CSV, TSV, TXT, or XLSX files to inspect column profiles, highlight invalid, suspicious, and missing cells (Red, Orange, Yellow), preview every change before export, and download clean CSV or XLSX spreadsheets with formula-injection protection and leading zeros preserved.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-space-200 md:grid-cols-3 pt-space-100 border-t border-outline">
              <div className="space-y-1">
                <h3 className="font-label text-label-sm text-text-primary">Browser Local Mode (Free, ≤5 MB)</h3>
                <p className="leading-relaxed">
                  Clean spreadsheets up to 5 MB directly in your browser with zero server upload and no account required. Includes data profiling, cell-level error highlighting, inline edits with Undo/Redo, smart presets, side-by-side diff preview, and CSV/XLSX/clipboard export.
                </p>
              </div>
              <div className="space-y-1">
                <h3 className="font-label text-label-sm text-text-primary">Server API Mode (FastAPI, up to 250 MB)</h3>
                <p className="leading-relaxed">
                  Process larger CSV and XLSX batches securely via CleanData Studio&apos;s FastAPI backend using identical deterministic rules. Billed at 1 credit per 1,000 rows (rounded up), with automatic credit refunds on failed jobs and 24-hour scheduled input deletion.
                </p>
              </div>
              <div className="space-y-1">
                <h3 className="font-label text-label-sm text-text-primary">Guides &amp; Related Resources</h3>
                <div className="flex flex-col gap-1.5 pt-0.5">
                  <AppLink to="/guides/clean-messy-excel-data" onNavigate={onNavigate} className="text-primary hover:underline">
                    How to clean messy Excel data before import
                  </AppLink>
                  <AppLink to="/compare/browser-csv-cleaning-tools" onNavigate={onNavigate} className="text-primary hover:underline">
                    Compare browser-based CSV cleaning tools
                  </AppLink>
                  <AppLink to="/pricing" onNavigate={onNavigate} className="text-primary hover:underline">
                    View free limits and INR server pricing
                  </AppLink>
                  <AppLink to="/developers" onNavigate={onNavigate} className="text-primary hover:underline">
                    Automate cleaning via REST API v1 docs
                  </AppLink>
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 min-h-0">
          {/* Left 8 columns: Interactive Grid (Step 2) or Comparison & Receipt (Step 3) */}
          <div className="xl:col-span-8 flex flex-col min-w-0 bg-background border-b xl:border-b-0 xl:border-r border-outline p-space-200 lg:p-space-300 gap-space-200">
            {(cleaningResult || (serverJob && serverReport)) && (
              <div className="flex flex-wrap items-center justify-between gap-space-100">
                <div className="glass-segmented inline-flex rounded-lg p-1" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={workspaceTab === 'results'}
                    onClick={() => {
                      setWorkspaceTab('results');
                      setStep(3);
                    }}
                    className={`rounded-md px-space-200 py-1 font-label text-label-sm transition-colors cursor-pointer ${
                      workspaceTab === 'results'
                        ? 'bg-primary text-on-primary shadow-xs'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    Step 3: Preview &amp; Download
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={workspaceTab === 'inspect'}
                    onClick={() => {
                      setWorkspaceTab('inspect');
                      setStep(2);
                    }}
                    className={`rounded-md px-space-200 py-1 font-label text-label-sm transition-colors cursor-pointer ${
                      workspaceTab === 'inspect'
                        ? 'bg-primary text-on-primary shadow-xs'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    Step 2: Profile, Grid &amp; Edit
                  </button>
                </div>
                <span className="font-caption text-caption text-text-muted">
                  Tweak presets or rules on the right anytime to re-preview
                </span>
              </div>
            )}

            {workspaceTab === 'results' && cleaningResult && (
              <ReviewExportPanel
                result={cleaningResult}
                columnTypes={columnTypesMap}
                destructiveApproved={destructiveApproved}
                onChangeDestructiveApproved={setDestructiveApproved}
              />
            )}

            {workspaceTab === 'results' && serverJob && serverReport && (
              <div className="glass-surface rounded-lg p-space-300 space-y-space-200">
                <div className="flex flex-col gap-space-100 border-b border-outline pb-space-200 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-title text-title-md text-text-primary">
                      Your spreadsheet is ready ({serverJob.job_id})
                    </h2>
                    <p className="mt-0.5 font-mono text-mono-sm text-text-secondary tabular-nums">
                      Rows: {serverReport.rowsBefore} → {serverReport.rowsAfter} · Removed:{' '}
                      {serverReport.recordsRemoved} · Formula-escaped:{' '}
                      {serverReport.formulaCellsEscaped} · Credits charged:{' '}
                      {serverJob.credits_charged ?? 0}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-space-75 shrink-0">
                    {serverReport.issues && (
                      <button
                        type="button"
                        onClick={() => {
                          const csv = exportIssuesToCsv(serverReport.issues ?? []);
                          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const link = document.createElement('a');
                          link.href = url;
                          link.download = `issues_${
                            serverJob.input_name.replace(/\.[^/.]+$/, '') || 'dataset'
                          }.csv`;
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                          URL.revokeObjectURL(url);
                        }}
                        className="glass-btn-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-space-100 py-1.5 font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ListChecks className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        <span>Issues CSV ({serverReport.issues.length})</span>
                      </button>
                    )}
                    {serverJob.download_url && (
                      <a
                        href={serverJob.download_url}
                        download
                        className="glass-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-space-200 py-1.5 font-label text-label-md whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Download Cleaned {serverJob.output_format.toUpperCase()}
                        </span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-space-200 lg:grid-cols-2">
                  <QualityScoreCard
                    title="Before Cleaning (Server)"
                    breakdown={serverReport.qualityBefore}
                  />
                  <QualityScoreCard
                    title="After Cleaning (Server)"
                    breakdown={serverReport.qualityAfter}
                    comparisonScore={serverReport.qualityBefore.score}
                  />
                </div>

                {serverReport.warnings.length > 0 && (
                  <ul className="space-y-space-75 text-xs">
                    {serverReport.warnings.map((w, i) => (
                      <li
                        key={`${w.code}-${i}`}
                        className="flex items-start gap-2 rounded border border-outline bg-surface-elevated px-3 py-2 text-text-secondary"
                      >
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>{w.message}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {(workspaceTab === 'inspect' || (!cleaningResult && !serverJob)) && (
              <InspectionPanel
                inspection={inspection}
                onDelimiterOverride={handleDelimiterOverride}
                onSheetChange={handleSheetChange}
                onEditCell={handleEditCell}
                onDeleteRows={handleDeleteRows}
                onTrimSelectedRows={handleTrimSelectedRows}
                canUndo={historyPast.length > 0}
                canRedo={historyFuture.length > 0}
                onUndo={handleUndo}
                onRedo={handleRedo}
                dayFirst={
                  operations.find((op) => op.id === 'standardize_dates')?.id === 'standardize_dates'
                    ? (
                        operations.find((op) => op.id === 'standardize_dates') as Extract<
                          CleaningOperationConfig,
                          { id: 'standardize_dates' }
                        >
                      ).params.dayFirst
                    : preferences.dayFirst
                }
                phoneRegion={
                  operations.find((op) => op.id === 'normalize_phone_numbers')?.id ===
                  'normalize_phone_numbers'
                    ? (
                        operations.find((op) => op.id === 'normalize_phone_numbers') as Extract<
                          CleaningOperationConfig,
                          { id: 'normalize_phone_numbers' }
                        >
                      ).params.defaultRegion
                    : preferences.phoneRegion
                }
                originalRows={originalUploadedRows}
                isLoading={isLoading}
                onRequestNewUpload={() => fileInputRef.current?.click()}
              />
            )}
          </div>

          {/* Right 4 columns: Smart Presets, Saved Presets & Beginner Rules */}
          <aside
            aria-label="Cleaning rules and presets"
            className="xl:col-span-4 bg-background-secondary p-space-200 lg:p-space-300 flex flex-col gap-space-200"
          >
            {processingMode === 'server' && (
              <div className="glass-surface rounded-lg p-space-200 space-y-space-100 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-text-primary">Server Export &amp; Credits</p>
                  <span className="font-mono font-semibold text-accent-light tabular-nums">
                    {estimateCreditsForRows(inspection.rowCount)} cr
                  </span>
                </div>
                <p className="font-mono text-caption text-text-secondary tabular-nums">
                  {inspection.rowCount.toLocaleString()} rows
                  {wallet
                    ? ` · Wallet: ${(
                        wallet.subscription_balance + wallet.purchased_balance
                      ).toLocaleString()} cr (${activePlan?.name ?? 'Free'})`
                    : ''}
                </p>
                <div className="flex items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-text-primary">
                    <input
                      type="radio"
                      name="server-fmt"
                      checked={serverOutputFormat === 'csv'}
                      onChange={() => setServerOutputFormat('csv')}
                    />
                    <span className="font-mono">CSV</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-text-primary">
                    <input
                      type="radio"
                      name="server-fmt"
                      checked={serverOutputFormat === 'xlsx'}
                      onChange={() => setServerOutputFormat('xlsx')}
                    />
                    <span className="font-mono">XLSX</span>
                  </label>
                </div>
              </div>
            )}

            <OperationsPanel
              inspection={inspection}
              operations={operations}
              onChangeOperations={setOperations}
              formulaProtection={formulaProtection}
              onChangeFormulaProtection={handleFormulaProtectionChange}
              includeCleaningFlags={includeCleaningFlags}
              onChangeIncludeCleaningFlags={handleIncludeCleaningFlagsChange}
              onRunCleaning={() => void handleRunCleaning()}
              isBusy={isBrowserCleaning || isServerSubmitting}
              preferences={preferences}
              submitLabel={
                processingMode === 'server'
                  ? 'Run server cleaning job'
                  : 'Clean spreadsheet'
              }
            />
          </aside>
        </div>
      )}
    </DashboardShell>
  );
};
