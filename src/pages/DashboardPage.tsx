import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  LogOut,
  RefreshCw,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import { formatInrFromPaise } from '../config/pricing';
import { ApiUsageCard } from '../components/ApiUsageCard';
import { DashboardShell } from '../components/DashboardShell';
import { CleanDataApiClient, CleanDataApiError, getApiBaseUrl } from '../lib/api/client';
import { useAuth, type CleaningJobRecord } from '../lib/auth/AuthContext';
import { resolveBillingDisplayState } from '../lib/billing/displayState';
import type { AppRoute } from '../lib/router';
import { setIntendedRoute } from '../lib/router';

interface DashboardPageProps {
  onNavigate: (to: AppRoute) => void;
  onQuickUploadFile?: (file: File) => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function StatusCell({ status }: { status: CleaningJobRecord['status'] }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-sm bg-success-tint px-space-75 py-space-25 font-label text-label-sm text-on-success-tint">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Completed</span>
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-sm bg-error-tint px-space-75 py-space-25 font-label text-label-sm text-on-error-tint">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Failed</span>
      </span>
    );
  }
  if (status === 'expired') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-sm bg-surface-elevated px-space-75 py-space-25 font-label text-label-sm text-text-muted">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Expired</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-sm bg-warning-tint px-space-75 py-space-25 font-label text-label-sm text-on-warning-tint">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="capitalize">{status}</span>
    </span>
  );
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigate,
  onQuickUploadFile,
}) => {
  const {
    isConfigured,
    isLoading,
    session,
    user,
    profile,
    wallet,
    activePlan,
    transactions,
    payments,
    billingError,
    billingErrorDetail,
    billingStatus,
    jobs,
    isDataLoading,
    signOut,
    refreshAccountData,
  } = useAuth();

  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadingJobId, setDownloadingJobId] = useState<string | null>(null);
  const [backendAuthStatus, setBackendAuthStatus] = useState<'idle' | 'verified' | 'error'>('idle');
  const [backendAuthMethod, setBackendAuthMethod] = useState<string | null>(null);
  const [jobSearch, setJobSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'failed' | 'expired'>('all');
  const [isDraggingQuick, setIsDraggingQuick] = useState(false);
  const quickUploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isConfigured && !isLoading && !user) {
      setIntendedRoute('/dashboard');
      onNavigate('/auth');
    }
  }, [isConfigured, isLoading, user, onNavigate]);

  const apiBase = getApiBaseUrl();

  useEffect(() => {
    let active = true;
    if (!apiBase || !session?.access_token) {
      setBackendAuthStatus('idle');
      setBackendAuthMethod(null);
      return;
    }
    const client = new CleanDataApiClient(apiBase, session.access_token);
    client
      .getAccountMe()
      .then((res) => {
        if (!active) return;
        setBackendAuthStatus('verified');
        setBackendAuthMethod(res.user.auth_method ?? 'jwt');
      })
      .catch(() => {
        if (!active) return;
        setBackendAuthStatus('error');
        setBackendAuthMethod(null);
      });
    return () => {
      active = false;
    };
  }, [apiBase, session?.access_token]);

  const handleFetchSignedDownload = async (jobId: string) => {
    if (!apiBase || !session?.access_token) return;
    setDownloadError(null);
    setDownloadingJobId(jobId);
    try {
      const client = new CleanDataApiClient(apiBase, session.access_token);
      const res = await client.getSignedDownload(jobId);
      const link = document.createElement('a');
      link.href = res.download_url;
      link.download = '';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      if (err instanceof CleanDataApiError) {
        setDownloadError(err.message);
      } else {
        setDownloadError('Unable to fetch signed download URL from the FastAPI backend.');
      }
    } finally {
      setDownloadingJobId(null);
    }
  };

  const handleQuickFile = (file: File | undefined) => {
    if (!file) return;
    if (onQuickUploadFile) {
      onQuickUploadFile(file);
    } else {
      onNavigate('/cleaner');
    }
  };

  // Real computed statistics derived strictly from actual server jobs
  const jobStats = useMemo(() => {
    const scoredJobs = jobs.filter((j) => typeof j.quality_score === 'number');
    const avgScore =
      scoredJobs.length > 0
        ? Math.round(
            scoredJobs.reduce((acc, j) => acc + (j.quality_score ?? 0), 0) / scoredJobs.length,
          )
        : null;
    const totalRows = jobs.reduce((acc, j) => acc + (j.rows_processed || 0), 0);
    const completedCount = jobs.filter((j) => j.status === 'completed').length;
    const recentScored = [...scoredJobs].slice(0, 6).reverse();
    return { avgScore, totalRows, completedCount, recentScored };
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const query = jobSearch.trim().toLowerCase();
    return jobs.filter((j) => {
      if (statusFilter !== 'all' && j.status !== statusFilter) return false;
      if (!query) return true;
      return (
        (j.input_name || '').toLowerCase().includes(query) ||
        j.output_format.toLowerCase().includes(query)
      );
    });
  }, [jobs, jobSearch, statusFilter]);

  if (!isConfigured) {
    return (
      <DashboardShell currentRoute="/dashboard" onNavigate={onNavigate} title="Overview">
        <div className="max-w-2xl bg-surface border border-outline rounded-md p-space-400 space-y-space-200">
          <h2 className="font-title text-title-lg text-text-primary">
            Dashboard unavailable without Supabase Auth
          </h2>
          <p className="font-body text-body-sm text-text-secondary">
            Set <code className="font-mono text-mono-sm text-accent-light">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono text-mono-sm text-accent-light">VITE_SUPABASE_ANON_KEY</code> to enable account
            sign-in and job history. Local browser cleaning remains available without an account.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/cleaner')}
            className="glass-btn-primary inline-flex min-h-[40px] items-center gap-space-75 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer"
          >
            <span>Open Data Cleaner</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </DashboardShell>
    );
  }

  if (isLoading || !user) {
    return (
      <DashboardShell currentRoute="/dashboard" onNavigate={onNavigate} title="Overview">
        <div className="grid grid-cols-1 gap-space-200 md:grid-cols-3">
          <div className="h-32 animate-pulse rounded-md bg-surface" />
          <div className="h-32 animate-pulse rounded-md bg-surface" />
          <div className="h-32 animate-pulse rounded-md bg-surface" />
        </div>
      </DashboardShell>
    );
  }

  const subBalance = wallet?.subscription_balance ?? 0;
  const purBalance = wallet?.purchased_balance ?? 0;

  const billingDisplay = resolveBillingDisplayState({
    billingStatus,
    isDataLoading,
    billingError,
    billingErrorDetail,
    activePlan,
    wallet,
    transactions,
    payments,
  });

  return (
    <DashboardShell
      currentRoute="/dashboard"
      onNavigate={onNavigate}
      title="Overview"
      subtitle={`Welcome back${profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''} · ${
        user.email ?? 'Authenticated account'
      }${
        backendAuthStatus === 'verified'
          ? ` · FastAPI verified (${backendAuthMethod ?? 'jwt'})`
          : ''
      }`}
      actions={
        <>
          <button
            type="button"
            onClick={() => void refreshAccountData()}
            disabled={isDataLoading}
            className="glass-btn-secondary inline-flex min-h-[38px] items-center gap-space-75 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isDataLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/cleaner')}
            className="glass-btn-primary inline-flex min-h-[38px] items-center gap-space-75 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload dataset</span>
          </button>
          <button
            type="button"
            onClick={() => void signOut().then(() => onNavigate('/'))}
            className="glass-btn-secondary inline-flex min-h-[38px] items-center gap-space-75 rounded px-space-100 py-space-75 font-label text-label-md cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </>
      }
    >
      {profile?.deletion_requested_at && (
        <div
          role="status"
          className="flex items-start gap-space-100 rounded-md border border-warning/40 bg-warning-tint p-space-200 text-xs text-on-warning-tint"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Account deletion request recorded on{' '}
            <strong className="font-mono">{formatDateTime(profile.deletion_requested_at)}</strong>.
          </span>
        </div>
      )}

      {billingDisplay.isSyncUnavailable && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-space-200 rounded-md border border-warning/40 bg-warning-tint p-space-200 text-xs text-on-warning-tint"
        >
          <div className="flex items-start gap-space-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-semibold">{billingDisplay.errorTitle}</p>
              <p>{billingDisplay.errorMessage}</p>
            </div>
          </div>
          <div className="flex items-center gap-space-100">
            <button
              type="button"
              onClick={() => void refreshAccountData()}
              disabled={isDataLoading}
              className="rounded border border-warning/40 bg-surface px-space-100 py-space-50 text-xs font-medium text-text-primary hover:bg-surface-elevated cursor-pointer disabled:opacity-50"
            >
              {isDataLoading ? 'Retrying...' : 'Retry'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/dashboard/billing')}
              className="rounded border border-warning/40 bg-surface px-space-100 py-space-50 text-xs font-medium text-text-primary hover:bg-surface-elevated cursor-pointer"
            >
              Open billing
            </button>
          </div>
        </div>
      )}

      {/* 3 Primary KPI Metric Cards */}
      <section aria-label="Account summary" className="grid grid-cols-1 md:grid-cols-3 gap-space-200">
        <article className="bg-surface border border-outline rounded-md p-space-300 flex flex-col gap-space-75">
          <div className="flex items-center justify-between gap-space-100">
            <span className="font-caption text-caption text-text-secondary">Available credits</span>
            <span className="font-label text-label-sm text-primary">
              {billingDisplay.planDisplayName} plan
            </span>
          </div>
          <p className="font-mono text-heading-card text-text-primary tabular-nums">
            {billingDisplay.totalCreditsText}
          </p>
          <p className="font-caption text-caption text-text-muted tabular-nums">
            {billingDisplay.phase === 'loaded'
              ? `Sub: ${subBalance.toLocaleString()} · Pack: ${purBalance.toLocaleString()} (${formatInrFromPaise(
                  activePlan?.monthly_price ?? 0,
                )}/mo)`
              : billingDisplay.phase === 'loading'
              ? 'Loading credit wallet...'
              : 'Live credit sync unavailable'}
          </p>
        </article>

        <article className="bg-surface border border-outline rounded-md p-space-300 flex flex-col gap-space-75">
          <div className="flex items-center justify-between gap-space-100">
            <span className="font-caption text-caption text-text-secondary">Processed files</span>
            <span className="font-label text-label-sm text-text-muted">Server history</span>
          </div>
          <p className="font-mono text-heading-card text-text-primary tabular-nums">
            {jobs.length.toLocaleString()}
          </p>
          <p className="font-caption text-caption text-on-success-tint tabular-nums">
            {jobStats.completedCount} completed · {activePlan?.max_file_size_mb ?? 5} MB max
          </p>
        </article>

        <article className="bg-surface border border-outline rounded-md p-space-300 flex flex-col gap-space-75">
          <div className="flex items-center justify-between gap-space-100">
            <span className="font-caption text-caption text-text-secondary">Rows cleaned</span>
            <span className="font-label text-label-sm text-text-muted">All datasets</span>
          </div>
          <p className="font-mono text-heading-card text-text-primary tabular-nums">
            {jobStats.totalRows.toLocaleString()}
          </p>
          <p className="font-caption text-caption text-accent-light tabular-nums">
            {jobStats.avgScore !== null
              ? `Average ${jobStats.avgScore}/100 quality score`
              : 'Inputs purge 24h · outputs 7 days'}
          </p>
        </article>
      </section>

      {/* Bento Row: Data Quality Overview + Quick Upload */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-space-200">
        {/* Quality Chart Card (8 cols) */}
        <article className="lg:col-span-8 bg-surface border border-outline rounded-md p-space-300 flex flex-col gap-space-300">
          <div className="flex items-center justify-between gap-space-200">
            <div>
              <h2 className="font-title text-title-md text-text-primary">Data quality overview</h2>
              <p className="font-caption text-caption text-text-secondary">
                {jobStats.recentScored.length > 0
                  ? `Measured quality scores across your last ${jobStats.recentScored.length} server runs`
                  : 'Quality bar chart populates automatically as you run server cleaning jobs'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-accent-light tabular-nums">
              <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                {jobStats.avgScore !== null ? `Avg ${jobStats.avgScore}%` : '1 cr = 1,000 rows'}
              </span>
            </span>
          </div>

          {jobStats.recentScored.length > 0 ? (
            <div className="grid grid-cols-6 gap-space-200 items-end h-[180px] pt-space-200">
              {jobStats.recentScored.map((j, idx) => {
                const score = Math.max(0, Math.min(100, Math.round(j.quality_score ?? 0)));
                const isLatest = idx === jobStats.recentScored.length - 1;
                return (
                  <div
                    key={j.id}
                    title={`${j.input_name || 'dataset'}: ${score}/100`}
                    className="flex flex-col items-center gap-space-75 h-full justify-end"
                  >
                    <div className="w-full h-full flex items-end">
                      <div
                        className={`w-full rounded-t-sm transition-colors ${
                          isLatest ? 'bg-primary' : 'bg-accent-dark/60 hover:bg-accent-dark'
                        }`}
                        style={{ height: `${Math.max(12, score)}%` }}
                      />
                    </div>
                    <span className="font-mono text-caption text-text-muted truncate max-w-full">
                      {score}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 min-h-[160px] rounded border border-dashed border-outline bg-background-secondary flex flex-col items-center justify-center gap-space-100 p-space-300 text-center">
              <BarChart3 className="h-6 w-6 text-primary" aria-hidden="true" />
              <p className="font-body text-body-sm text-text-secondary max-w-sm">
                No server job quality metrics recorded yet. Run a dataset through the Server API mode to track quality lift over time.
              </p>
            </div>
          )}
        </article>

        {/* Quick Upload Card (4 cols) */}
        <article className="lg:col-span-4 bg-surface border border-outline rounded-md p-space-300 flex flex-col justify-between gap-space-200">
          <div>
            <h2 className="font-title text-title-md text-text-primary">Quick upload</h2>
            <p className="font-caption text-caption text-text-secondary mt-space-25">
              Drop a CSV or Excel file to open it directly in the cleaner workspace.
            </p>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingQuick(true);
            }}
            onDragLeave={() => setIsDraggingQuick(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingQuick(false);
              handleQuickFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => quickUploadInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                quickUploadInputRef.current?.click();
              }
            }}
            className={`border-2 border-dashed rounded-md p-space-300 flex flex-col items-center justify-center text-center gap-space-100 transition-colors cursor-pointer ${
              isDraggingQuick
                ? 'border-primary bg-accent-dark/20'
                : 'border-outline bg-surface-elevated hover:border-primary'
            }`}
          >
            <input
              ref={quickUploadInputRef}
              type="file"
              accept=".csv,.tsv,.txt,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                handleQuickFile(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="sr-only"
              aria-label="Choose a CSV or XLSX file to open in the cleaner"
            />
            <Upload className="h-7 w-7 text-primary" aria-hidden="true" />
            <span className="font-label text-label-md text-text-primary">
              Drop CSV or XLSX here
            </span>
            <span className="font-caption text-caption text-text-muted">
              Up to 5 MB browser-local · larger via API
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/cleaner')}
            className="glass-btn-secondary w-full min-h-[38px] rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer"
          >
            Open interactive cleaner
          </button>
        </article>
      </section>

      {/* API Usage & Remaining Rate Limit (/api/usage) */}
      <ApiUsageCard
        accessToken={session?.access_token}
        planName={activePlan?.name}
        planRateLimitPerMin={activePlan?.api_rate_limit_per_min ?? 0}
        planApiAccess={Boolean(activePlan?.api_access)}
        onNavigate={onNavigate}
      />

      {downloadError && (
        <div
          role="alert"
          className="flex items-start gap-space-100 rounded-md border border-error/40 bg-error-tint p-space-200 text-xs text-on-error-tint"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{downloadError}</span>
        </div>
      )}

      {/* Recent Cleaning Jobs Table */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="px-space-300 py-space-200 border-b border-outline flex flex-col gap-space-100 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-title text-title-md text-text-primary">Recent cleaning jobs</h2>
            <p className="font-caption text-caption text-text-secondary">
              Server-side cleaning jobs tied to your account ({jobStats.totalRows.toLocaleString()} total rows processed).
            </p>
          </div>

          {jobs.length > 0 && (
            <div className="flex flex-wrap items-center gap-space-100">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={jobSearch}
                  onChange={(e) => setJobSearch(e.target.value)}
                  placeholder="Filter filename..."
                  aria-label="Filter jobs by filename"
                  className="glass-input rounded py-1.5 pl-8 pr-3 text-xs w-44"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'completed' | 'failed' | 'expired')
                }
                aria-label="Filter jobs by status"
                className="glass-input rounded px-2.5 py-1.5 text-xs"
              >
                <option value="all">All statuses</option>
                <option value="completed">Completed</option>
                <option value="failed">Failed</option>
                <option value="expired">Expired</option>
              </select>
            </div>
          )}
        </div>

        {isDataLoading ? (
          <div className="space-y-space-100 p-space-300">
            <div className="h-10 animate-pulse rounded bg-surface-elevated" />
            <div className="h-10 animate-pulse rounded bg-surface-elevated" />
            <div className="h-10 animate-pulse rounded bg-surface-elevated" />
          </div>
        ) : jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-space-100 px-space-300 py-space-600 text-center">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-md bg-surface-elevated border border-outline text-primary">
              <FileSpreadsheet className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-space-50">
              <p className="font-title text-title-md text-text-primary">No server cleaning jobs yet</p>
              <p className="max-w-md font-body text-body-sm text-text-secondary">
                Switch to Server API mode in the Data Cleaner to run server-side FastAPI jobs with 7-day download retention, or clean locally in your browser.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/cleaner')}
              className="glass-btn-primary mt-space-100 inline-flex min-h-[38px] items-center gap-space-75 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer"
            >
              <span>Open Data Cleaner</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-elevated border-b border-outline">
                <tr>
                  <th className="px-space-300 py-space-100 font-label text-label-sm text-text-secondary">
                    File
                  </th>
                  <th className="px-space-200 py-space-100 font-label text-label-sm text-text-secondary">
                    Formats
                  </th>
                  <th className="px-space-200 py-space-100 font-label text-label-sm text-text-secondary text-right">
                    Rows
                  </th>
                  <th className="px-space-200 py-space-100 font-label text-label-sm text-text-secondary text-right">
                    Score
                  </th>
                  <th className="px-space-200 py-space-100 font-label text-label-sm text-text-secondary">
                    Status
                  </th>
                  <th className="px-space-200 py-space-100 font-label text-label-sm text-text-secondary">
                    Created
                  </th>
                  <th className="px-space-300 py-space-100 font-label text-label-sm text-text-secondary text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {filteredJobs.map((job) => {
                  const outputExpired =
                    job.status === 'expired' ||
                    (job.output_expires_at ? new Date(job.output_expires_at) <= new Date() : false);

                  return (
                    <tr key={job.id} className="hover:bg-surface-elevated/40 transition-colors">
                      <td className="px-space-300 py-space-200 font-mono text-mono-sm text-text-primary">
                        {job.input_name || 'dataset'}
                      </td>
                      <td className="px-space-200 py-space-200 font-mono text-mono-sm uppercase text-text-secondary">
                        {(job.input_format || 'csv').toUpperCase()} →{' '}
                        {job.output_format.toUpperCase()}
                      </td>
                      <td className="px-space-200 py-space-200 text-right font-mono text-mono-sm text-text-secondary tabular-nums">
                        {job.rows_processed.toLocaleString()}
                      </td>
                      <td className="px-space-200 py-space-200 text-right font-mono text-mono-sm text-accent-light tabular-nums">
                        {job.quality_score !== null ? `${Math.round(job.quality_score)}/100` : '—'}
                      </td>
                      <td className="px-space-200 py-space-200">
                        <StatusCell status={job.status} />
                      </td>
                      <td className="px-space-200 py-space-200 font-mono text-mono-sm text-text-muted tabular-nums whitespace-nowrap">
                        {formatDateTime(job.created_at)}
                      </td>
                      <td className="px-space-300 py-space-200 text-right whitespace-nowrap">
                        {job.status === 'completed' && !outputExpired && apiBase ? (
                          <button
                            type="button"
                            disabled={downloadingJobId === job.id}
                            onClick={() => void handleFetchSignedDownload(job.id)}
                            className="inline-flex items-center gap-1 rounded px-space-100 py-space-50 font-label text-label-sm text-primary hover:text-accent-light hover:bg-surface-elevated cursor-pointer disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {downloadingJobId === job.id ? 'Fetching...' : 'Download'}
                            </span>
                          </button>
                        ) : outputExpired ? (
                          <span className="font-caption text-caption text-text-muted">Expired</span>
                        ) : (
                          <span className="font-caption text-caption text-text-muted">
                            API offline
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredJobs.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-space-300 py-space-400 text-center font-body text-body-sm text-text-muted"
                    >
                      No jobs match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </DashboardShell>
  );
};
