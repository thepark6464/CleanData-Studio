import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  FileSpreadsheet,
  Loader2,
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
}

export const DropzonePanel: React.FC<DropzonePanelProps> = ({
  onFileSelected,
  onLoadSampleFixture,
  error,
  isLoading,
  fileInputRef,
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
      <div
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={`relative overflow-hidden rounded-md border bg-surface p-space-400 sm:p-space-700 text-center transition-all duration-300 ${
          isDragging
            ? 'border-primary bg-accent-dark/15 ring-2 ring-primary/40'
            : 'border-outline hover:border-primary/60'
        }`}
      >
        {/* Subtle inner dashed frame */}
        <div
          className={`pointer-events-none absolute inset-3 rounded border-2 border-dashed transition-colors duration-300 ${
            isDragging ? 'border-primary' : 'border-outline'
          }`}
        />

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.txt,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={handleInputChange}
          aria-label="Choose a CSV or XLSX file to inspect and clean"
          className="sr-only"
        />

        <div className="relative z-10 mx-auto flex max-w-xl flex-col items-center">
          <div
            className={`mb-space-300 flex h-14 w-14 items-center justify-center rounded-md border border-outline bg-surface-elevated text-primary transition-transform duration-300 ${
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
              : 'Drop a CSV or XLSX file to inspect and clean'}
          </h2>

          <p className="mt-space-100 font-body text-body-sm text-text-secondary leading-relaxed">
            Auto-detects UTF-8, UTF-8 BOM, or Windows-1252 encoding, CSV delimiters, and static XLSX worksheets (zero formula evaluation). Browser limit: 5 MB.
          </p>

          <p className="mt-space-75 font-mono text-mono-sm text-text-muted">
            CSV · TSV · TXT · XLSX · Up to 5 MB browser-local
          </p>

          <div className="mt-space-300 flex flex-wrap items-center justify-center gap-space-100">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => fileInputRef.current?.click()}
              className="glass-btn-primary inline-flex min-h-[44px] items-center gap-space-75 rounded px-space-300 py-space-100 font-label text-label-lg disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{isLoading ? 'Inspecting file...' : 'Browse CSV or XLSX'}</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={onLoadSampleFixture}
              className="glass-btn-secondary inline-flex min-h-[44px] items-center gap-space-75 rounded px-space-200 py-space-100 font-label text-label-md disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Load Messy Sample Fixture</span>
            </button>
          </div>

          <div className="mt-space-300 flex items-center justify-center gap-space-75 font-caption text-caption text-text-secondary">
            <ShieldCheck className="h-4 w-4 text-success shrink-0" aria-hidden="true" />
            <span>
              Browser-only processing · File contents never leave your device or hit a server
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-space-100 rounded-md border border-error/40 bg-error-tint p-space-200 text-sm text-on-error-tint"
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
