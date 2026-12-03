import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { CleanDataApiClient, CleanDataApiError, getApiBaseUrl } from '../lib/api/client';
import type { ApiKeyMetadata, ApiUsageItem } from '../lib/api/types';
import { useAuth } from '../lib/auth/AuthContext';
import type { AppRoute } from '../lib/router';
import { setIntendedRoute } from '../lib/router';
import { getSupabaseClient } from '../lib/supabase/client';

interface ApiKeysPageProps {
  onNavigate: (to: AppRoute) => void;
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export const ApiKeysPage: React.FC<ApiKeysPageProps> = ({ onNavigate }) => {
  const { isConfigured, isLoading, session, user, activePlan } = useAuth();

  const [keys, setKeys] = useState<ApiKeyMetadata[]>([]);
  const [usage, setUsage] = useState<ApiUsageItem[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revealedPlaintext, setRevealedPlaintext] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apiBase = getApiBaseUrl();

  useEffect(() => {
    if (isConfigured && !isLoading && !user) {
      setIntendedRoute('/dashboard/api-keys');
      onNavigate('/auth');
    }
  }, [isConfigured, isLoading, user, onNavigate]);

  const loadKeysAndUsage = useCallback(async () => {
    if (!user) return;
    setLoadingKeys(true);
    setError(null);
    try {
      if (apiBase && session?.access_token) {
        const client = new CleanDataApiClient(apiBase, session.access_token);
        const [keysRes, usageRes] = await Promise.all([
          client.listApiKeys(),
          client.getUsage(),
        ]);
        setKeys(keysRes.items);
        setUsage(usageRes.items);
        return;
      }

      const supabase = getSupabaseClient();
      if (supabase) {
        const [keysRes, usageRes] = await Promise.all([
          supabase
            .from('api_keys')
            .select('id, user_id, name, prefix, last_used_at, revoked_at, created_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false }),
          supabase
            .from('api_usage')
            .select('id, api_key_id, endpoint, credits_used, status_code, created_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(30),
        ]);
        if (keysRes.data) setKeys(keysRes.data as ApiKeyMetadata[]);
        if (usageRes.data) setUsage(usageRes.data as ApiUsageItem[]);
      }
    } catch (err) {
      if (err instanceof CleanDataApiError) {
        setError(`${err.code}: ${err.message}`);
      } else {
        setError('Unable to load API keys.');
      }
    } finally {
      setLoadingKeys(false);
    }
  }, [user, apiBase, session?.access_token]);

  useEffect(() => {
    void loadKeysAndUsage();
  }, [loadKeysAndUsage]);

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRevealedPlaintext(null);

    if (!apiBase || !session?.access_token) {
      setError(
        'FastAPI backend URL (VITE_API_BASE_URL) is required to mint and hash new cd_live_ API keys server-side.',
      );
      return;
    }

    setCreating(true);
    try {
      const client = new CleanDataApiClient(apiBase, session.access_token);
      const res = await client.createApiKey(keyName.trim() || 'Production Pipeline');
      setRevealedPlaintext(res.plaintext_key);
      setKeyName('');
      await loadKeysAndUsage();
    } catch (err) {
      if (err instanceof CleanDataApiError) {
        setError(`${err.code}: ${err.message}`);
      } else {
        setError('Failed to create API key.');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    if (!apiBase || !session?.access_token) {
      setError('Configure VITE_API_BASE_URL to revoke keys via FastAPI.');
      return;
    }
    setError(null);
    setRevokingId(keyId);
    try {
      const client = new CleanDataApiClient(apiBase, session.access_token);
      await client.revokeApiKey(keyId);
      await loadKeysAndUsage();
    } catch (err) {
      if (err instanceof CleanDataApiError) {
        setError(`${err.code}: ${err.message}`);
      } else {
        setError('Failed to revoke API key.');
      }
    } finally {
      setRevokingId(null);
    }
  };

  const handleCopyPlaintext = async () => {
    if (!revealedPlaintext) return;
    await navigator.clipboard.writeText(revealedPlaintext);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (!isConfigured) {
    return (
      <DashboardShell currentRoute="/dashboard/api-keys" onNavigate={onNavigate} title="API Keys & Usage">
        <div className="bg-surface border border-outline rounded-md p-space-400 space-y-space-200 max-w-2xl">
          <h2 className="font-title text-title-lg text-text-primary">
            API Keys unavailable without Supabase Auth
          </h2>
          <p className="font-body text-body-sm text-text-secondary">
            Configure <code className="font-mono text-accent-light">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono text-accent-light">VITE_SUPABASE_ANON_KEY</code> to manage API keys
            and view request usage.
          </p>
        </div>
      </DashboardShell>
    );
  }

  if (isLoading || !user) {
    return (
      <DashboardShell currentRoute="/dashboard/api-keys" onNavigate={onNavigate} title="API Keys & Usage">
        <div className="h-44 animate-pulse rounded-md bg-surface" />
      </DashboardShell>
    );
  }

  const hasApiPlan = Boolean(activePlan?.api_access);

  return (
    <DashboardShell
      currentRoute="/dashboard/api-keys"
      onNavigate={onNavigate}
      title="API Keys & Usage"
      subtitle="Keys use the cd_live_ prefix, are shown once at creation, and are stored exclusively as peppered SHA-256 hashes."
      actions={
        <button
          type="button"
          onClick={() => void loadKeysAndUsage()}
          disabled={loadingKeys}
          className="glass-btn-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingKeys ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      }
    >
      {!hasApiPlan && (
        <div className="flex flex-col gap-space-200 rounded-md border border-warning/40 bg-warning-tint p-space-300 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-space-100 text-xs text-on-warning-tint">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                REST API Access Requires Pro (60 req/min) or Business (240 req/min)
              </p>
              <p className="mt-0.5">
                Your current plan is <strong>{activePlan?.name ?? 'Free'}</strong>. Upgrade in
                Billing to mint live <code className="font-mono">cd_live_</code> API keys.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/dashboard/billing')}
            className="glass-btn-primary inline-flex min-h-[38px] items-center justify-center rounded px-space-200 py-space-75 font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            Upgrade Plan
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-space-100 rounded-md border border-error/40 bg-error-tint p-space-200 text-xs text-on-error-tint"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {revealedPlaintext && (
        <div className="rounded-md border border-success/40 bg-success-tint p-space-300 space-y-space-200">
          <div className="flex items-center gap-2 text-xs font-semibold text-on-success-tint">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Copy Your New API Key Now — It Will Never Be Shown Again</span>
          </div>
          <div className="flex flex-col gap-space-100 sm:flex-row sm:items-center">
            <code className="flex-1 overflow-x-auto rounded border border-outline bg-surface px-space-200 py-space-100 font-mono text-xs text-text-primary select-all">
              {revealedPlaintext}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyPlaintext()}
              className="glass-btn-primary inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded px-space-200 py-1.5 font-label text-label-md cursor-pointer shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{copied ? 'Copied' : 'Copy Key'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Create Key Form */}
      <form
        onSubmit={(e) => void handleCreateKey(e)}
        className="bg-surface border border-outline rounded-md p-space-300 space-y-space-200"
      >
        <h2 className="font-title text-title-md text-text-primary">Create New API Key</h2>
        <div className="flex flex-col gap-space-100 sm:flex-row">
          <input
            type="text"
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            placeholder="Key label (e.g. Nightly ETL Sync)"
            maxLength={80}
            className="glass-input flex-1 rounded px-space-200 py-space-100 text-sm"
          />
          <button
            type="submit"
            disabled={creating || !hasApiPlan}
            className="glass-btn-primary inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{creating ? 'Generating...' : 'Generate API Key'}</span>
          </button>
        </div>
      </form>

      {/* API Keys Table */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline px-space-300 py-space-200">
          <h2 className="font-title text-title-md text-text-primary">Issued API Keys</h2>
          <span className="font-mono text-xs text-accent-light tabular-nums">
            Rate Limit: {activePlan?.api_rate_limit_per_min ?? 0} req/min
          </span>
        </div>

        {keys.length === 0 ? (
          <p className="px-space-300 py-space-400 text-center text-xs text-text-muted">
            No API keys issued yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-outline bg-surface-elevated text-text-secondary">
                <tr>
                  <th className="px-4 py-3 font-medium">Label</th>
                  <th className="px-4 py-3 font-medium">Prefix</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 font-medium">Last Used</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {keys.map((k) => {
                  const revoked = Boolean(k.revoked_at);
                  return (
                    <tr key={k.id} className="hover:bg-surface-elevated/40 transition-colors">
                      <td className="px-4 py-3 font-medium text-text-primary">
                        {k.name || 'API Key'}
                      </td>
                      <td className="px-4 py-3 font-mono text-accent-light">{k.prefix}...</td>
                      <td className="px-4 py-3 font-mono text-text-secondary tabular-nums whitespace-nowrap">
                        {formatDate(k.created_at)}
                      </td>
                      <td className="px-4 py-3 font-mono text-text-secondary tabular-nums whitespace-nowrap">
                        {formatDate(k.last_used_at)}
                      </td>
                      <td
                        className={`px-4 py-3 font-medium ${
                          revoked ? 'text-text-muted' : 'text-on-success-tint'
                        }`}
                      >
                        {revoked ? 'Revoked' : 'Active'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!revoked && (
                          <button
                            type="button"
                            disabled={revokingId === k.id}
                            onClick={() => void handleRevokeKey(k.id)}
                            className="inline-flex items-center gap-1 rounded border border-error/40 bg-error-tint px-2.5 py-1 text-xs font-medium text-on-error-tint hover:opacity-90 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>{revokingId === k.id ? 'Revoking...' : 'Revoke'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* API Usage Log */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="border-b border-outline px-space-300 py-space-200">
          <h2 className="font-title text-title-md text-text-primary">Recent API Usage</h2>
        </div>

        {usage.length === 0 ? (
          <p className="px-space-300 py-space-400 text-center text-xs text-text-muted">
            No API requests recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-outline bg-surface-elevated text-text-secondary">
                <tr>
                  <th className="px-4 py-3 font-medium">Endpoint</th>
                  <th className="px-4 py-3 font-medium text-right">Credits Used</th>
                  <th className="px-4 py-3 font-medium text-right">HTTP Status</th>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {usage.map((u) => (
                  <tr key={u.id} className="hover:bg-surface-elevated/40 transition-colors">
                    <td className="px-4 py-3 font-mono text-text-primary">{u.endpoint}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-accent-light">
                      {u.credits_used}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-text-secondary">
                      {u.status_code}
                    </td>
                    <td className="px-4 py-3 font-mono text-text-muted tabular-nums whitespace-nowrap">
                      {formatDate(u.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </DashboardShell>
  );
};
