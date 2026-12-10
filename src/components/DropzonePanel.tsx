import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  FileSpreadsheet,
  Loader2,
  Server,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';

interface DropzonePanelProps {
  onFileSelected: (file: File) => void;
  onLoadSampleFixture: () => void;
  error: { title: string; details?: string } | null;
  isLoading: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  processingMode?: 'browser' | 'server';
  hasExistingDataset?: boolean;
  existingFilename?: string;
  onResumeExisting?: () => void;
}

export const DropzonePanel: React.FC<DropzonePanelProps> = ({
  onFileSelected,
  onLoadSampleFixture,
  error,
  isLoading,
  fileInputRef,
  processingMode = 'browser',
  hasExistingDataset = false,
  existingFilename,
  onResumeExisting,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current -= 1;
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
    e.target.value = '';
  };

  return (
    <section aria-labelledby="upload-heading" className="space-y-space-200">
      {hasExistingDataset && existingFilename && onResumeExisting && (
        <div className="flex flex-wrap items-center justify-between gap-space-100 rounded-lg border border-primary/30 bg-info-tint px-space-200 py-space-100 text-xs">
          <span className="text-text-primary">
            Currently loaded: <strong className="font-mono text-accent-light">{existingFilename}</strong>
          </span>
          <button
            type="button"
            onClick={onResumeExisting}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-primary px-space-100 py-1 font-label text-label-sm text-on-primary cursor-pointer"
          >
            <span>Return to Review &amp; Fix</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={`relative overflow-hidden rounded-xl p-space-400 sm:p-space-600 text-center transition-all duration-200 ${
          isDragging
            ? 'border-2 border-primary bg-info-tint ring-4 ring-primary/15'
            : 'glass-surface hover:border-primary/50'
        }`}
      >
        <div
          className={`pointer-events-none absolute inset-3 rounded-lg border-2 border-dashed transition-colors duration-200 ${
            isDragging ? 'border-primary' : 'border-outline'
          }`}
        />

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.txt,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={handleInputChange}
          aria-label="Choose a CSV, TSV, TXT, or XLSX file to inspect and clean"
          className="sr-only"
        />

        <div className="relative z-10 mx-auto flex max-w-xl flex-col items-center">
          <div
            className={`mb-space-200 flex h-14 w-14 items-center justify-center rounded-xl border border-outline bg-surface-elevated text-primary transition-transform duration-200 ${
              isDragging ? 'scale-110' : ''
            }`}
          >
            {isLoading ? (
              <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="h-6 w-6" aria-hidden="true" />
            )}
          </div>

          <h2
            id="upload-heading"
            className="font-heading text-heading-card text-text-primary"
          >
            {isDragging
              ? 'Release to inspect spreadsheet'
              : 'Drop your CSV or Excel (.xlsx) spreadsheet here'}
          </h2>

          <p className="mt-space-100 font-body text-body-sm text-text-secondary leading-relaxed">
            Automatically detects column types, delimiters, encoding, duplicates, empty cells, and formatting errors in seconds.
          </p>

          <p className="mt-space-75 font-mono text-mono-sm text-text-muted">
            {processingMode === 'browser'
              ? 'CSV · TSV · TXT · XLSX · Browser limit: 5 MB'
              : 'CSV · TSV · TXT · XLSX · Server limit: up to 250 MB'}
          </p>

          <div className="mt-space-300 flex flex-wrap items-center justify-center gap-space-100">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => fileInputRef.current?.click()}
              className="glass-btn-primary inline-flex min-h-[44px] items-center gap-space-75 rounded-lg px-space-300 py-space-100 font-label text-label-lg disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{isLoading ? 'Inspecting file...' : 'Choose CSV or XLSX file'}</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={onLoadSampleFixture}
              className="glass-btn-secondary inline-flex min-h-[44px] items-center gap-space-75 rounded-lg px-space-200 py-space-100 font-label text-label-md disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Try Sample File</span>
            </button>
          </div>

          <div
            className={`mt-space-300 inline-flex items-center justify-center gap-space-75 rounded-md border px-space-200 py-space-75 font-caption text-caption ${
              processingMode === 'browser'
                ? 'border-success/30 bg-success-tint text-on-success-tint'
                : 'border-primary/25 bg-info-tint text-accent-light'
            }`}
          >
            {processingMode === 'browser' ? (
              <>
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Your file is processed locally in your browser.</span>
              </>
            ) : (
              <>
                <Server className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Your file is processed securely through CleanData Studio&apos;s server processing workflow.
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-space-100 rounded-lg border border-error/30 bg-error-tint p-space-200 text-sm text-on-error-tint"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">{error.title}</p>
            {error.details && <p className="text-xs opacity-90">{error.details}</p>}
          </div>
        </div>
      )}
    </section>
  );
};
