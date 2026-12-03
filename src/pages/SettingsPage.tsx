import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { CleanDataApiClient, CleanDataApiError, getApiBaseUrl } from '../lib/api/client';
import { useAuth, type UserPreferences } from '../lib/auth/AuthContext';
import type { SupportedPhoneRegion } from '../lib/cleaner/types';
import type { AppRoute } from '../lib/router';
import { setIntendedRoute } from '../lib/router';

interface SettingsPageProps {
  onNavigate: (to: AppRoute) => void;
}

const PHONE_REGIONS: Array<{ value: SupportedPhoneRegion; label: string }> = [
  { value: 'IN', label: 'India (+91 / IN)' },
  { value: 'US', label: 'United States (+1 / US)' },
  { value: 'GB', label: 'United Kingdom (+44 / GB)' },
  { value: 'AU', label: 'Australia (+61 / AU)' },
  { value: 'SG', label: 'Singapore (+65 / SG)' },
  { value: 'AE', label: 'UAE (+971 / AE)' },
  { value: 'CA', label: 'Canada (+1 / CA)' },
  { value: 'DE', label: 'Germany (+49 / DE)' },
];

export const SettingsPage: React.FC<SettingsPageProps> = ({ onNavigate }) => {
  const {
    isConfigured,
    isLoading,
    session,
    user,
    profile,
    preferences,
    updateProfile,
    updatePreferences,
    updatePassword,
    signOut,
    requestAccountDeletion,
  } = useAuth();

  const [fullName, setFullName] = useState('');
  const [prefs, setPrefs] = useState<UserPreferences>(preferences);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [prefsNotice, setPrefsNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);

  const [verifyingBackend, setVerifyingBackend] = useState(false);
  const [backendStatusMessage, setBackendStatusMessage] = useState<string | null>(null);
  const [backendStatusOk, setBackendStatusOk] = useState<boolean | null>(null);

  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteNotice, setDeleteNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isConfigured && !isLoading && !user) {
      setIntendedRoute('/dashboard/settings');
      onNavigate('/auth');
    }
  }, [isConfigured, isLoading, user, onNavigate]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? '');
    }
  }, [profile]);

  useEffect(() => {
    setPrefs(preferences);
  }, [preferences]);

  if (!isConfigured) {
    return (
      <DashboardShell currentRoute="/dashboard/settings" onNavigate={onNavigate} title="Settings">
        <div className="bg-surface border border-outline rounded-md p-space-400 space-y-space-200 max-w-2xl">
          <h2 className="font-title text-title-lg text-text-primary">
            Account Settings unavailable without Supabase Auth
          </h2>
          <p className="font-body text-body-sm text-text-secondary">
            Configure <code className="font-mono text-accent-light">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono text-accent-light">VITE_SUPABASE_ANON_KEY</code> to enable user
            accounts, saved cleaning defaults, and FastAPI authentication.
          </p>
        </div>
      </DashboardShell>
    );
  }

  if (isLoading || !user) {
    return (
      <DashboardShell currentRoute="/dashboard/settings" onNavigate={onNavigate} title="Settings">
        <div className="h-40 animate-pulse rounded-md bg-surface" />
      </DashboardShell>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setProfileNotice(null);
    setSavingProfile(true);
    try {
      const res = await updateProfile(fullName);
      if (res.error) setError(res.error);
      else setProfileNotice('Profile saved.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPrefsNotice(null);
    setSavingPrefs(true);
    try {
      const res = await updatePreferences(prefs);
      if (res.error) setError(res.error);
      else setPrefsNotice('Default cleaning preferences saved.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPasswordNotice(null);
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await updatePassword(newPassword);
      if (res.error) {
        setError(res.error);
      } else {
        setNewPassword('');
        setConfirmNewPassword('');
        setPasswordNotice('Password updated successfully.');
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleVerifyBackendSession = async () => {
    const apiBase = getApiBaseUrl();
    setBackendStatusMessage(null);
    setBackendStatusOk(null);
    if (!apiBase) {
      setBackendStatusOk(false);
      setBackendStatusMessage('Backend API URL is not configured in this environment.');
      return;
    }
    if (!session?.access_token) {
      setBackendStatusOk(false);
      setBackendStatusMessage('No active Supabase access token in session.');
      return;
    }
    setVerifyingBackend(true);
    try {
      const client = new CleanDataApiClient(apiBase, session.access_token);
      const res = await client.getAccountMe();
      setBackendStatusOk(true);
      setBackendStatusMessage(
        `Verified user ${res.user.email || res.user.id} (${res.user.auth_method ?? 'jwt'}) via ${apiBase}/v1/account/me.`,
      );
    } catch (err) {
      setBackendStatusOk(false);
      if (err instanceof CleanDataApiError) {
        setBackendStatusMessage(`${err.code}: ${err.message}`);
      } else {
        setBackendStatusMessage('Failed to reach FastAPI authentication endpoint.');
      }
    } finally {
      setVerifyingBackend(false);
    }
  };

  const handleRequestDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDeleteNotice(null);
    if (deleteConfirmText.trim() !== 'DELETE') {
      setError('Type DELETE exactly to confirm account and data deletion request.');
      return;
    }
    setDeleting(true);
    try {
      const res = await requestAccountDeletion(
        deleteReason.trim() || 'User requested account deletion from Settings.',
      );
      if (res.error) setError(res.error);
      else {
        setDeleteConfirmText('');
        setDeleteNotice(
          'Your account and personal data deletion request has been recorded.',
        );
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardShell
      currentRoute="/dashboard/settings"
      onNavigate={onNavigate}
      title="Account & Cleaning Preferences"
      subtitle="Manage profile details, default regional rules, password security, and data retention controls."
    >
      {error && (
        <div
          role="alert"
          className="flex items-start gap-space-100 rounded-md border border-error/40 bg-error-tint p-space-200 text-xs text-on-error-tint"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Authentication & Session Status */}
      <section className="bg-surface border border-outline rounded-md p-space-300 space-y-space-200">
        <div className="flex flex-col gap-space-200 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
              <h2 className="font-title text-title-md text-text-primary">
                Authentication Status
              </h2>
            </div>
            <p className="font-body text-body-sm text-text-secondary">
              Signed in as <span className="font-mono font-medium text-accent-light">{user.email}</span>
              {user.email_confirmed_at ? ' · Email verified' : ' · Pending email verification'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-space-100">
            <button
              type="button"
              onClick={() => void handleVerifyBackendSession()}
              disabled={verifyingBackend}
              className="glass-btn-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{verifyingBackend ? 'Verifying...' : 'Verify FastAPI Session'}</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut().then(() => onNavigate('/auth'))}
              className="glass-btn-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {backendStatusMessage && (
          <div
            role="status"
            className={`rounded border px-space-200 py-space-100 text-xs ${
              backendStatusOk
                ? 'border-success/40 bg-success-tint text-on-success-tint'
                : 'border-error/40 bg-error-tint text-on-error-tint'
            }`}
          >
            {backendStatusMessage}
          </div>
        )}
      </section>

      {/* Profile Section */}
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="bg-surface border border-outline rounded-md p-space-300 space-y-space-200"
      >
        <h2 className="font-title text-title-md text-text-primary">Profile</h2>

        <div className="grid grid-cols-1 gap-space-200 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="settings-name" className="block font-label text-label-sm text-text-secondary">
              Full name
            </label>
            <input
              id="settings-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="glass-input w-full rounded px-space-200 py-space-100 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="settings-email" className="block font-label text-label-sm text-text-secondary">
              Account email
            </label>
            <input
              id="settings-email"
              type="text"
              readOnly
              value={user.email ?? ''}
              className="w-full rounded border border-outline bg-surface-elevated px-space-200 py-space-100 font-mono text-xs text-text-muted"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-space-200 pt-1">
          {profileNotice ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-on-success-tint">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{profileNotice}</span>
            </span>
          ) : (
            <span className="font-mono text-[11px] text-text-muted">ID: {user.id}</span>
          )}
          <button
            type="submit"
            disabled={savingProfile}
            className="glass-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>

      {/* Change Password */}
      <form
        onSubmit={(e) => void handleUpdatePassword(e)}
        className="bg-surface border border-outline rounded-md p-space-300 space-y-space-200"
      >
        <div>
          <h2 className="font-title text-title-md text-text-primary">Change Password</h2>
          <p className="mt-0.5 font-caption text-caption text-text-secondary">
            Update the password for your Supabase Auth account.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-space-200 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="settings-new-password" className="block font-label text-label-sm text-text-secondary">
              New password
            </label>
            <div className="relative">
              <input
                id="settings-new-password"
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                className="glass-input w-full rounded py-space-100 pl-space-200 pr-9 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
              >
                {showNewPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-confirm-password"
              className="block font-label text-label-sm text-text-secondary"
            >
              Confirm new password
            </label>
            <div className="relative">
              <input
                id="settings-confirm-password"
                type={showConfirmNewPassword ? 'text' : 'password'}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                minLength={8}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                className="glass-input w-full rounded py-space-100 pl-space-200 pr-9 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowConfirmNewPassword((prev) => !prev)}
                aria-label={
                  showConfirmNewPassword ? 'Hide confirm password' : 'Show confirm password'
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
              >
                {showConfirmNewPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-space-200 pt-1">
          {passwordNotice ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-on-success-tint">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{passwordNotice}</span>
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={savingPassword}
            className="glass-btn-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer disabled:opacity-50"
          >
            <KeyRound className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>{savingPassword ? 'Updating...' : 'Update Password'}</span>
          </button>
        </div>
      </form>

      {/* Default Cleaning Preferences */}
      <form
        onSubmit={(e) => void handleSavePreferences(e)}
        className="bg-surface border border-outline rounded-md p-space-300 space-y-space-200"
      >
        <div>
          <h2 className="font-title text-title-md text-text-primary">
            Default Cleaning Preferences
          </h2>
          <p className="mt-0.5 font-caption text-caption text-text-secondary">
            Automatically pre-filled whenever you open the CleanData Studio Workbench while signed in.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-space-200 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="pref-dayfirst" className="block font-label text-label-sm text-text-secondary">
              Ambiguous Date Order
            </label>
            <select
              id="pref-dayfirst"
              value={prefs.dayFirst ? 'dayFirst' : 'monthFirst'}
              onChange={(e) =>
                setPrefs((prev) => ({ ...prev, dayFirst: e.target.value === 'dayFirst' }))
              }
              className="glass-input w-full rounded px-space-100 py-space-75 text-xs"
            >
              <option value="dayFirst">DD/MM (Day-first — India/EU)</option>
              <option value="monthFirst">MM/DD (Month-first — US)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pref-dateformat" className="block font-label text-label-sm text-text-secondary">
              Target Date Format
            </label>
            <select
              id="pref-dateformat"
              value={prefs.dateFormat}
              onChange={(e) =>
                setPrefs((prev) => ({
                  ...prev,
                  dateFormat: e.target.value as UserPreferences['dateFormat'],
                }))
              }
              className="glass-input w-full rounded px-space-100 py-space-75 font-mono text-xs"
            >
              <option value="YYYY-MM-DD">YYYY-MM-DD (ISO-8601)</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pref-phoneregion" className="block font-label text-label-sm text-text-secondary">
              Default Phone Region
            </label>
            <select
              id="pref-phoneregion"
              value={prefs.phoneRegion}
              onChange={(e) =>
                setPrefs((prev) => ({ ...prev, phoneRegion: e.target.value as SupportedPhoneRegion }))
              }
              className="glass-input w-full rounded px-space-100 py-space-75 text-xs"
            >
              {PHONE_REGIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-text-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={prefs.formulaProtection}
            onChange={(e) =>
              setPrefs((prev) => ({ ...prev, formulaProtection: e.target.checked }))
            }
            className="mt-0.5 rounded border-outline"
          />
          <span>
            Enable CSV formula-injection protection by default (prefix leading{' '}
            <code className="font-mono text-accent-light">=</code>,{' '}
            <code className="font-mono text-accent-light">+</code>,{' '}
            <code className="font-mono text-accent-light">-</code>,{' '}
            <code className="font-mono text-accent-light">@</code> with an apostrophe).
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-space-200 pt-1">
          {prefsNotice ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-on-success-tint">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{prefsNotice}</span>
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={savingPrefs}
            className="glass-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{savingPrefs ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </form>

      {/* Account & Data Deletion Request */}
      <form
        onSubmit={(e) => void handleRequestDeletion(e)}
        className="rounded-md border border-error/40 bg-surface p-space-300 space-y-space-200"
      >
        <div className="space-y-1">
          <h2 className="font-title text-title-md text-on-error-tint">
            Request Account &amp; Data Deletion
          </h2>
          <p className="font-body text-body-sm text-text-secondary leading-relaxed">
            Uploaded inputs expire after 24 hours and cleaned outputs expire after 7 days.
            Submitting this request schedules full deletion of your profile, preferences, and job
            metadata.
          </p>
        </div>

        {profile?.deletion_requested_at && (
          <div className="rounded border border-warning/40 bg-warning-tint p-space-100 text-xs text-on-warning-tint">
            Deletion already requested on{' '}
            <span className="font-mono">
              {new Date(profile.deletion_requested_at).toLocaleString()}
            </span>
            .
          </div>
        )}

        {deleteNotice && (
          <div className="rounded border border-success/40 bg-success-tint p-space-100 text-xs text-on-success-tint">
            {deleteNotice}
          </div>
        )}

        <div className="grid grid-cols-1 gap-space-200 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="delete-reason" className="block font-label text-label-sm text-text-secondary">
              Reason (optional)
            </label>
            <input
              id="delete-reason"
              type="text"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Completed project"
              className="glass-input w-full rounded px-space-200 py-space-75 text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="delete-confirm" className="block font-label text-label-sm text-text-secondary">
              Type <span className="font-mono font-bold text-text-primary">DELETE</span> to confirm
            </label>
            <input
              id="delete-confirm"
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="glass-input w-full rounded px-space-200 py-space-75 font-mono text-xs"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={deleting}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded border border-error/50 bg-error-tint px-space-200 py-space-75 font-label text-label-md text-on-error-tint hover:opacity-90 cursor-pointer disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{deleting ? 'Submitting...' : 'Request Account Deletion'}</span>
        </button>
      </form>
    </DashboardShell>
  );
};
