import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertCircle, ArrowRight, Gauge, KeyRound, RefreshCw } from 'lucide-react';
import { CleanDataApiClient, CleanDataApiError, getApiBaseUrl } from '../lib/api/client';
import type { ApiUsageResponse } from '../lib/api/types';
import type { AppRoute } from '../lib/router';

interface ApiUsageCardProps {
  accessToken?: string | null;
  planName?: string | null;
  planRateLimitPerMin?: number;
  planApiAccess?: boolean;
  onNavigate: (to: AppRoute) => void;
}

function formatShortTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-IN', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export const ApiUsageCard: React.FC<ApiUsageCardProps> = ({
  accessToken,
  planName,
  planRateLimitPerMin = 0,
  planApiAccess = false,
  onNavigate,
}) => {
  const [usage, setUsage] = useState<ApiUsageResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchUsage = useCallback(async () => {
    if (!accessToken) {
      setUsage(null);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const client = new CleanDataApiClient(getApiBaseUrl(), accessToken);
      const res = await client.getDashboardUsage();
      setUsage(res);
    } catch (err) {
      if (err instanceof CleanDataApiError) {
        setError(`${err.code}: ${err.message}`);
      } else {
        setError('Unable to reach /api/usage to retrieve live rate-limit metrics.');
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void fetchUsage();
  }, [fetchUsage]);

  const effectiveLimit =
    usage?.rate_limit?.limit_per_min ??
    (usage?.rate_limit_per_min && usage.rate_limit_per_min > 0
      ? usage.rate_limit_per_min
      : planRateLimitPerMin || 60);

  const usedInWindow = usage?.rate_limit?.used ?? usage?.requests_used_current_window ?? 0;
  const remaining =
    usage?.rate_limit?.remaining ??
    usage?.remaining_rate_limit ??
    Math.max(0, effectiveLimit - usedInWindow);
  const resetInSeconds =
    usage?.rate_limit?.reset_in_seconds ?? usage?.rate_limit_reset_in_seconds ?? 60;
  const totalLogged = usage?.total_requests_logged ?? 0;
  const totalCreditsUsed =
    usage?.total_credits_used ??
    (usage?.items ?? []).reduce((sum, item) => sum + (item.credits_used || 0), 0);

  const remainingRatio =
    effectiveLimit > 0 ? Math.min(100, Math.max(0, (remaining / effectiveLimit) * 100)) : 0;
  const barFill =
    remainingRatio > 35 ? '#A3A77A' : remainingRatio > 15 ? '#C48A3A' : '#B85450';

  const resolvedPlanName = usage?.plan_name ?? planName ?? 'Free';
  const resolvedApiAccess = usage?.api_access ?? planApiAccess;

  return (
    <section
      aria-labelledby="dashboard-api-usage-heading"
      className="bg-surface border border-outline rounded-md overflow-hidden"
    >
      <div className="flex flex-col gap-space-100 border-b border-outline px-space-300 py-space-200 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-space-25">
          <div className="flex items-center gap-space-75">
            <Gauge className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2
              id="dashboard-api-usage-heading"
              className="font-title text-title-md text-text-primary"
            >
              API usage &amp; rate limit
            </h2>
          </div>
          <p className="font-caption text-caption text-text-secondary">
            Live sliding-window quota and recent request telemetry from{' '}
            <code className="font-mono text-mono-sm text-text-primary">/api/usage</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-space-100">
          <button
            type="button"
            onClick={() => void fetchUsage()}
            disabled={loading || !accessToken}
            className="glass-btn-secondary inline-flex min-h-[34px] items-center gap-space-75 rounded px-space-100 py-space-50 font-label text-label-sm cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/dashboard/api-keys')}
            className="glass-btn-secondary inline-flex min-h-[34px] items-center gap-space-75 rounded px-space-100 py-space-50 font-label text-label-sm cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Manage keys</span>
          </button>
        </div>
      </div>

      <div className="p-space-300 space-y-space-200">
        {loading && !usage ? (
          <div className="grid grid-cols-1 gap-space-200 md:grid-cols-3">
            <div className="h-24 animate-pulse rounded bg-surface-elevated" />
            <div className="h-24 animate-pulse rounded bg-surface-elevated" />
            <div className="h-24 animate-pulse rounded bg-surface-elevated" />
          </div>
        ) : error ? (
          <div className="flex flex-col gap-space-100 rounded border border-warning/40 bg-warning-tint p-space-200 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-space-100 text-xs text-on-warning-tint">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-semibold">Live /api/usage metrics unavailable</p>
                <p>{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void fetchUsage()}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded border border-warning/40 bg-surface px-space-100 py-space-50 text-xs font-medium text-text-primary hover:bg-surface-elevated shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-space-200 md:grid-cols-3">
              {/* Remaining Rate Limit */}
              <div className="rounded border border-outline bg-surface-elevated p-space-200 space-y-space-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-caption text-caption text-text-secondary">
                    Remaining rate limit
                  </span>
                  <span className="font-mono text-mono-sm text-text-muted tabular-nums">
                    Resets in {resetInSeconds}s
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-heading-card text-text-primary tabular-nums">
                    {remaining.toLocaleString()}
                  </span>
                  <span className="font-mono text-mono-sm text-text-muted tabular-nums">
                    / {effectiveLimit.toLocaleString()} req/min
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Remaining rate limit percentage"
                  aria-valuemin={0}
                  aria-valuemax={effectiveLimit}
                  aria-valuenow={remaining}
                >
                  <svg viewBox="0 0 100 6" className="h-1.5 w-full overflow-hidden rounded-full" aria-hidden="true">
                    <rect width="100" height="6" rx="3" fill="#313131" />
                    <rect width={remainingRatio} height="6" rx="3" fill={barFill} />
                  </svg>
                </div>
              </div>

              {/* Current Window & Plan Access */}
              <div className="rounded border border-outline bg-surface-elevated p-space-200 space-y-space-75">
                <span className="font-caption text-caption text-text-secondary">
                  Current 60s window
                </span>
                <p className="font-mono text-heading-card text-text-primary tabular-nums">
                  {usedInWindow.toLocaleString()}{' '}
                  <span className="text-body-sm font-sans font-normal text-text-muted">requests</span>
                </p>
                <p className="font-caption text-caption text-text-secondary">
                  Plan: <strong className="text-text-primary">{resolvedPlanName}</strong> ·{' '}
                  {resolvedApiAccess ? (
                    <span className="text-on-success-tint font-medium">REST API enabled</span>
                  ) : (
                    <span className="text-text-muted">Upgrade for API keys</span>
                  )}
                </p>
              </div>

              {/* Logged Usage & Credits */}
              <div className="rounded border border-outline bg-surface-elevated p-space-200 space-y-space-75">
                <span className="font-caption text-caption text-text-secondary">
                  Logged API activity
                </span>
                <p className="font-mono text-heading-card text-text-primary tabular-nums">
                  {totalLogged.toLocaleString()}
                </p>
                <p className="font-mono text-mono-sm text-text-secondary tabular-nums">
                  {totalCreditsUsed.toLocaleString()} credits consumed via API
                </p>
              </div>
            </div>

            {usage && usage.items.length > 0 ? (
              <div className="overflow-x-auto rounded border border-outline bg-surface">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-outline bg-surface-elevated text-text-secondary">
                    <tr>
                      <th className="px-space-200 py-space-100 font-label text-label-sm">Endpoint</th>
                      <th className="px-space-200 py-space-100 font-label text-label-sm text-right">Credits</th>
                      <th className="px-space-200 py-space-100 font-label text-label-sm text-right">Status</th>
                      <th className="px-space-200 py-space-100 font-label text-label-sm text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline">
                    {usage.items.slice(0, 5).map((item) => (
                      <tr key={item.id} className="hover:bg-surface-elevated/50 transition-colors">
                        <td className="px-space-200 py-space-100 font-mono text-text-primary">
                          {item.endpoint}
                        </td>
                        <td className="px-space-200 py-space-100 text-right font-mono tabular-nums text-text-secondary">
                          {item.credits_used}
                        </td>
                        <td
                          className={`px-space-200 py-space-100 text-right font-mono tabular-nums font-medium ${
                            item.status_code >= 200 && item.status_code < 300
                              ? 'text-on-success-tint'
                              : 'text-on-error-tint'
                          }`}
                        >
                          {item.status_code}
                        </td>
                        <td className="px-space-200 py-space-100 text-right font-mono tabular-nums text-text-muted whitespace-nowrap">
                          {formatShortTime(item.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex flex-col gap-space-100 rounded border border-dashed border-outline bg-background-secondary px-space-200 py-space-200 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-space-100 text-xs text-text-secondary">
                  <Activity className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                  <span>
                    {resolvedApiAccess
                      ? 'No programmatic API requests recorded yet. Issue a cd_live_ key to start.'
                      : 'Upgrade to Pro or Business to mint cd_live_ API keys and call /v1/clean.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(resolvedApiAccess ? '/dashboard/api-keys' : '/dashboard/billing')
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-accent-light shrink-0 cursor-pointer"
                >
                  <span>{resolvedApiAccess ? 'View API Keys' : 'Compare Plans'}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
