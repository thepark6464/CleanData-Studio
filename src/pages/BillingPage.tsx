import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  RefreshCw,
  SearchCheck,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  CREDIT_PACKS,
  formatInrFromPaise,
  PURCHASED_CREDIT_EXPIRY_MONTHS,
  ROWS_PER_CREDIT,
  SUBSCRIPTION_PLANS,
} from '../config/pricing';
import { DashboardShell } from '../components/DashboardShell';
import { CleanDataApiClient, CleanDataApiError, getApiBaseUrl } from '../lib/api/client';
import type { CheckoutVerifyRequest, CheckoutVerifyResponse } from '../lib/api/types';
import { useAuth } from '../lib/auth/AuthContext';
import { resolveBillingDisplayState } from '../lib/billing/displayState';
import { MERCHANT_INFO } from '../config/merchant';
import { AppLink, setIntendedRoute, type AppRoute } from '../lib/router';

interface BillingPageProps {
  onNavigate: (to: AppRoute) => void;
}

interface PendingDodoCheckout {
  kind: 'credit_pack' | 'subscription';
  order_id?: string | null;
  subscription_id?: string | null;
  session_id?: string | null;
  payment_id?: string | null;
  item_name: string;
  created_at: number;
}

const PENDING_CHECKOUT_STORAGE_KEY = 'cleandata_pending_dodo_checkout';
const PENDING_CHECKOUT_TTL_MS = 2 * 60 * 60 * 1000;

function readPendingCheckout(): PendingDodoCheckout | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_CHECKOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingDodoCheckout>;
    if (
      !parsed ||
      (parsed.kind !== 'credit_pack' && parsed.kind !== 'subscription') ||
      typeof parsed.created_at !== 'number' ||
      Date.now() - parsed.created_at > PENDING_CHECKOUT_TTL_MS
    ) {
      window.sessionStorage.removeItem(PENDING_CHECKOUT_STORAGE_KEY);
      return null;
    }
    return parsed as PendingDodoCheckout;
  } catch {
    return null;
  }
}

function savePendingCheckout(pending: PendingDodoCheckout): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PENDING_CHECKOUT_STORAGE_KEY, JSON.stringify(pending));
  } catch {
    // Ignore storage errors in restricted browser contexts
  }
}

function clearPendingCheckout(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_CHECKOUT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function maskRefId(ref: string | null | undefined): string {
  if (!ref) return '—';
  if (ref.length <= 18) return ref;
  return `${ref.slice(0, 10)}…${ref.slice(-6)}`;
}

function parseReturnTargetFromSearch(search: string): {
  target: CheckoutVerifyRequest | null;
  hasReturnParams: boolean;
} {
  const params = new URLSearchParams(search);
  const cleanUrlParam = (value: string | null): string | undefined => {
    const trimmed = value?.trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) return undefined;
    return trimmed;
  };

  const checkoutRef = cleanUrlParam(
    params.get('checkout_ref') || params.get('order_id') || params.get('orderId'),
  );
  const sessionId = cleanUrlParam(params.get('session_id'));
  const paymentId = cleanUrlParam(params.get('payment_id'));
  const subscriptionId = cleanUrlParam(params.get('subscription_id'));
  const kindParam = cleanUrlParam(params.get('kind'));
  const hasReturnParams =
    params.has('checkout_ref') ||
    params.has('order_id') ||
    params.has('orderId') ||
    params.has('session_id') ||
    params.has('payment_id') ||
    params.has('subscription_id') ||
    params.has('status') ||
    params.has('kind');

  if (!checkoutRef && !sessionId && !paymentId && !subscriptionId) {
    return { target: null, hasReturnParams };
  }

  const kind: 'credit_pack' | 'subscription' =
    kindParam === 'subscription' ||
    Boolean(subscriptionId) ||
    Boolean(checkoutRef?.startsWith('cd_sub_'))
      ? 'subscription'
      : 'credit_pack';

  return {
    target: {
      kind,
      order_id: checkoutRef,
      subscription_id: subscriptionId,
      session_id: sessionId,
      payment_id: paymentId,
    },
    hasReturnParams,
  };
}

export const BillingPage: React.FC<BillingPageProps> = ({ onNavigate }) => {
  const {
    isConfigured,
    isLoading,
    session,
    user,
    wallet,
    activePlan,
    transactions,
    payments,
    billingError,
    billingErrorDetail,
    billingStatus,
    isDataLoading,
    refreshAccountData,
  } = useAuth();

  const [checkoutBusyItem, setCheckoutBusyItem] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [verifyingCheckout, setVerifyingCheckout] = useState<boolean>(false);
  const [verificationResult, setVerificationResult] = useState<CheckoutVerifyResponse | null>(null);
  const [lastVerifiedTarget, setLastVerifiedTarget] = useState<CheckoutVerifyRequest | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState<boolean>(false);
  const [cancelingSub, setCancelingSub] = useState<boolean>(false);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);
  const [showManualVerify, setShowManualVerify] = useState<boolean>(false);
  const [manualKind, setManualKind] = useState<'credit_pack' | 'subscription'>('subscription');
  const [manualRefId, setManualRefId] = useState<string>('');

  const verifiedKeysRef = useRef<Set<string>>(new Set());
  const pendingRetryCountRef = useRef<number>(0);

  useEffect(() => {
    if (isConfigured && !isLoading && !user) {
      if (typeof window !== 'undefined') {
        const { target } = parseReturnTargetFromSearch(window.location.search);
        if (target) {
          savePendingCheckout({
            kind: target.kind,
            order_id: target.order_id ?? null,
            subscription_id: target.subscription_id ?? null,
            session_id: target.session_id ?? null,
            payment_id: target.payment_id ?? null,
            item_name: target.kind === 'subscription' ? 'Monthly Plan' : 'Credit Pack',
            created_at: Date.now(),
          });
        }
      }
      setIntendedRoute('/dashboard/billing');
      onNavigate('/auth');
    }
  }, [isConfigured, isLoading, user, onNavigate]);

  const apiBase = getApiBaseUrl();

  const runServerVerification = useCallback(
    async (target: CheckoutVerifyRequest, isAutoRetry = false) => {
      if (!session?.access_token) return;
      if (!isAutoRetry) {
        pendingRetryCountRef.current = 0;
      }
      setVerifyingCheckout(true);
      setCheckoutError(null);
      if (!isAutoRetry) {
        setVerificationResult(null);
      }
      setLastVerifiedTarget(target);

      const client = new CleanDataApiClient(apiBase, session.access_token);
      try {
        const res = await client.verifyCheckout(target);
        setVerificationResult(res);
        if (res.status !== 'pending') {
          clearPendingCheckout();
        }
        await refreshAccountData();
      } catch (err) {
        if (err instanceof CleanDataApiError) {
          if (err.status >= 400 && err.status < 500 && err.status !== 401 && err.status !== 429) {
            clearPendingCheckout();
          }
          setCheckoutError(`${err.code}: ${err.message}`);
        } else {
          setCheckoutError('Unable to verify Dodo Payments status with server.');
        }
      } finally {
        setVerifyingCheckout(false);
      }
    },
    [apiBase, session?.access_token, refreshAccountData],
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !session?.access_token || !user) return;
    const { target: urlTarget, hasReturnParams } = parseReturnTargetFromSearch(
      window.location.search,
    );

    const pending = readPendingCheckout();
    let target: CheckoutVerifyRequest | null = null;

    if (urlTarget) {
      const merged: CheckoutVerifyRequest = {
        kind: urlTarget.kind,
        order_id: urlTarget.order_id || pending?.order_id || undefined,
        subscription_id: urlTarget.subscription_id || pending?.subscription_id || undefined,
        session_id: urlTarget.session_id || pending?.session_id || undefined,
        payment_id: urlTarget.payment_id || pending?.payment_id || undefined,
      };
      target = merged;
      savePendingCheckout({
        kind: merged.kind,
        order_id: merged.order_id ?? null,
        subscription_id: merged.subscription_id ?? null,
        session_id: merged.session_id ?? null,
        payment_id: merged.payment_id ?? null,
        item_name: merged.kind === 'subscription' ? 'Monthly Plan' : 'Credit Pack',
        created_at: Date.now(),
      });
    } else if (
      pending &&
      (pending.order_id || pending.subscription_id || pending.session_id || pending.payment_id)
    ) {
      target = {
        kind: pending.kind,
        order_id: pending.order_id || undefined,
        subscription_id: pending.subscription_id || undefined,
        session_id: pending.session_id || undefined,
        payment_id: pending.payment_id || undefined,
      };
    }

    if (hasReturnParams) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    if (!target) return;
    const key = `${target.kind}:${target.subscription_id || target.session_id || target.payment_id || target.order_id || ''}`;
    if (verifiedKeysRef.current.has(key)) return;
    verifiedKeysRef.current.add(key);

    void runServerVerification(target);
  }, [session?.access_token, user, runServerVerification]);

  useEffect(() => {
    if (
      verificationResult?.status !== 'pending' ||
      !lastVerifiedTarget ||
      verifyingCheckout ||
      !session?.access_token ||
      pendingRetryCountRef.current >= 2
    ) {
      return;
    }
    const delayMs = pendingRetryCountRef.current === 0 ? 3500 : 7000;
    const timer = window.setTimeout(() => {
      pendingRetryCountRef.current += 1;
      void runServerVerification(lastVerifiedTarget, true);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    verificationResult?.status,
    lastVerifiedTarget,
    verifyingCheckout,
    session?.access_token,
    runServerVerification,
  ]);

  const handleCheckout = async (kind: 'subscription' | 'credit_pack', itemName: string) => {
    setCheckoutError(null);
    setVerificationResult(null);
    setCancelNotice(null);

    if (!apiBase) {
      setCheckoutError(
        'FastAPI backend URL (VITE_API_BASE_URL) is not configured to initialize Dodo Payments checkout sessions.',
      );
      return;
    }
    if (!session?.access_token) {
      setCheckoutError('Sign in again to authorize checkout.');
      return;
    }

    setCheckoutBusyItem(`${kind}:${itemName}`);
    try {
      const client = new CleanDataApiClient(apiBase, session.access_token);
      const checkout = await client.createCheckout({
        kind,
        item_name: itemName,
      });

      if (!checkout.checkout_url || !/^https?:\/\//i.test(checkout.checkout_url)) {
        setCheckoutError('Backend did not return a valid Dodo Payments checkout URL.');
        return;
      }

      savePendingCheckout({
        kind,
        order_id: checkout.order_id,
        subscription_id: checkout.subscription_id,
        session_id: checkout.checkout_session_id,
        item_name: itemName,
        created_at: Date.now(),
      });

      window.location.assign(checkout.checkout_url);
    } catch (err) {
      if (err instanceof CleanDataApiError) {
        setCheckoutError(`${err.code}: ${err.message}`);
      } else {
        setCheckoutError('Could not connect to FastAPI Dodo Payments billing endpoint.');
      }
    } finally {
      setCheckoutBusyItem(null);
    }
  };

  const handleManualInputChange = (val: string) => {
    setManualRefId(val);
    const trimmed = val.trim();
    if (trimmed.startsWith('sub_') || trimmed.startsWith('cd_sub_')) {
      setManualKind('subscription');
    } else if (trimmed.startsWith('cd_ord_')) {
      setManualKind('credit_pack');
    }
  };

  const handleManualVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualRefId.trim();
    if (!cleaned) {
      setCheckoutError(
        'Enter a Dodo Payment ID (pay_...), Subscription ID (sub_...), Session ID (cks_...), or Checkout Ref (cd_ord_... / cd_sub_...).',
      );
      return;
    }

    if (cleaned.startsWith('sub_') || cleaned.startsWith('cd_sub_')) {
      await runServerVerification({
        kind: 'subscription',
        subscription_id: cleaned.startsWith('sub_') ? cleaned : undefined,
        order_id: cleaned.startsWith('cd_sub_') ? cleaned : undefined,
      });
      return;
    }

    if (cleaned.startsWith('cd_ord_')) {
      await runServerVerification({
        kind: 'credit_pack',
        order_id: cleaned,
      });
      return;
    }

    if (cleaned.startsWith('cks_')) {
      await runServerVerification({
        kind: manualKind,
        session_id: cleaned,
      });
      return;
    }

    if (cleaned.startsWith('pay_')) {
      await runServerVerification({
        kind: manualKind,
        payment_id: cleaned,
      });
      return;
    }

    await runServerVerification({
      kind: manualKind,
      order_id: cleaned,
      subscription_id: manualKind === 'subscription' ? cleaned : undefined,
    });
  };

  const handleCancelSubscription = async () => {
    if (!session?.access_token) return;
    setCancelingSub(true);
    setCheckoutError(null);
    setCancelNotice(null);
    try {
      const client = new CleanDataApiClient(apiBase, session.access_token);
      const res = await client.cancelSubscription();
      setShowCancelConfirm(false);
      setCancelNotice(res.message);
      clearPendingCheckout();
      await refreshAccountData();
    } catch (err) {
      if (err instanceof CleanDataApiError) {
        setCheckoutError(`${err.code}: ${err.message}`);
      } else {
        setCheckoutError('Unable to cancel subscription right now.');
      }
    } finally {
      setCancelingSub(false);
    }
  };

  if (!isConfigured) {
    return (
      <DashboardShell currentRoute="/dashboard/billing" onNavigate={onNavigate} title="Credits & Billing">
        <div className="bg-surface border border-outline rounded-md p-space-400 space-y-space-200 max-w-2xl">
          <h2 className="font-title text-title-lg text-text-primary">
            Billing unavailable without Supabase Auth
          </h2>
          <p className="font-body text-body-sm text-text-secondary">
            Configure <code className="font-mono text-accent-light">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono text-accent-light">VITE_SUPABASE_ANON_KEY</code> to manage plans,
            credits, and Dodo Payments checkout sessions.
          </p>
        </div>
      </DashboardShell>
    );
  }

  if (isLoading || !user) {
    return (
      <DashboardShell currentRoute="/dashboard/billing" onNavigate={onNavigate} title="Credits & Billing">
        <div className="space-y-space-200">
          <div className="h-24 animate-pulse rounded-md bg-surface" />
          <div className="h-40 animate-pulse rounded-md bg-surface" />
        </div>
      </DashboardShell>
    );
  }

  const displayState = resolveBillingDisplayState({
    billingStatus,
    isDataLoading,
    billingError,
    billingErrorDetail,
    activePlan,
    wallet,
    transactions,
    payments,
  });
  const paidPlans = SUBSCRIPTION_PLANS.filter((p) => p.monthlyPricePaise > 0);
  const currentPlanName = activePlan?.name ?? 'Free';
  const currentPlanPrice = activePlan?.monthly_price ?? 0;
  const canCancelActiveSub =
    displayState.phase === 'loaded' &&
    currentPlanName !== 'Free' &&
    activePlan?.status === 'active' &&
    !activePlan?.cancel_at_period_end &&
    Boolean(activePlan?.provider_subscription_id);
  const pendingCheckTarget =
    lastVerifiedTarget ??
    (activePlan?.provider_subscription_id && activePlan.status !== 'active'
      ? { kind: 'subscription' as const, subscription_id: activePlan.provider_subscription_id }
      : null);

  return (
    <DashboardShell
      currentRoute="/dashboard/billing"
      onNavigate={onNavigate}
      title="Credits & Billing"
      subtitle={`1 credit = up to ${ROWS_PER_CREDIT.toLocaleString()} server rows. Subscription credits are spent before purchased credits. Powered by Dodo Payments.`}
      actions={
        <button
          type="button"
          onClick={() => void refreshAccountData()}
          disabled={isDataLoading}
          className="glass-btn-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isDataLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh Ledger</span>
        </button>
      }
    >
      {displayState.isSyncUnavailable && (
        <div
          role="alert"
          className="flex items-start justify-between gap-space-200 rounded-md border border-warning/40 bg-warning-tint p-space-200 text-xs text-on-warning-tint"
        >
          <div className="flex items-start gap-space-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">{displayState.errorTitle}</p>
              <p>{displayState.errorMessage}</p>
              {(displayState.errorCode || displayState.errorRequestId) && (
                <p className="font-mono text-[11px] opacity-90">
                  {displayState.errorCode ? `Code: ${displayState.errorCode}` : ''}
                  {displayState.errorCode && displayState.errorRequestId ? ' · ' : ''}
                  {displayState.errorRequestId ? `Request ID: ${displayState.errorRequestId}` : ''}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refreshAccountData()}
            disabled={isDataLoading}
            className="shrink-0 rounded border border-warning/40 bg-surface px-space-100 py-1.5 text-[11px] font-medium text-text-primary hover:bg-surface-elevated cursor-pointer disabled:opacity-50"
          >
            {isDataLoading ? 'Retrying...' : 'Retry'}
          </button>
        </div>
      )}

      {/* Split Credit Wallet Summary */}
      <section aria-label="Wallet balances" className="grid grid-cols-1 gap-space-200 md:grid-cols-3">
        <div className="bg-surface border border-outline rounded-md p-space-300 space-y-space-100">
          <div className="flex items-center justify-between gap-2">
            <p className="font-caption text-caption text-text-secondary">Active Subscription</p>
            <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${displayState.badgeTone}`}>
              {displayState.badgeLabel}
            </span>
          </div>
          <p className="font-heading text-heading-card text-text-primary">
            {displayState.planDisplayName}
          </p>
          {displayState.phase === 'loaded' ? (
            <>
              <p className="font-mono text-xs text-text-secondary tabular-nums">
                {formatInrFromPaise(currentPlanPrice)}/mo · {activePlan?.monthly_credits ?? 0} monthly credits
              </p>
              {currentPlanName !== 'Free' && activePlan?.current_period_end && (
                <p className="font-mono text-[11px] text-text-muted tabular-nums">
                  {activePlan.status === 'canceled' || activePlan.cancel_at_period_end
                    ? 'Ends on: '
                    : 'Next cycle: '}
                  {formatDate(activePlan.current_period_end)}
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-text-muted">
              {displayState.phase === 'loading'
                ? 'Synchronizing live subscription status...'
                : 'Live subscription status could not be loaded. Click Retry above.'}
            </p>
          )}

          {canCancelActiveSub && !showCancelConfirm && (
            <button
              type="button"
              onClick={() => setShowCancelConfirm(true)}
              className="mt-1 inline-flex items-center text-xs font-medium text-on-error-tint hover:underline cursor-pointer"
            >
              Cancel monthly auto-renewal
            </button>
          )}

          {showCancelConfirm && (
            <div className="mt-2 rounded border border-error/40 bg-error-tint p-space-100 space-y-2">
              <p className="text-[11px] text-on-error-tint">
                Cancel your Dodo Payments subscription for <strong>{currentPlanName}</strong>?
                Future recurring charges will stop immediately.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={cancelingSub}
                  onClick={() => void handleCancelSubscription()}
                  className="rounded bg-error px-3 py-1.5 text-[11px] font-medium text-on-error hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {cancelingSub ? 'Cancelling...' : 'Confirm Cancel'}
                </button>
                <button
                  type="button"
                  disabled={cancelingSub}
                  onClick={() => setShowCancelConfirm(false)}
                  className="glass-btn-secondary rounded px-3 py-1.5 text-[11px] font-medium cursor-pointer"
                >
                  Keep Plan
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="bg-surface border border-outline rounded-md p-space-300 space-y-space-75">
          <p className="font-caption text-caption text-text-secondary">Subscription Credits (Spent First)</p>
          <p className="font-mono text-heading-card text-text-primary tabular-nums">
            {displayState.subscriptionCreditsText}
          </p>
          <p className="font-mono text-xs text-text-muted tabular-nums">
            {displayState.phase === 'loaded'
              ? `Expires: ${wallet?.subscription_expires_at ? formatDate(wallet.subscription_expires_at) : 'Monthly cycle'}`
              : displayState.phase === 'loading'
              ? 'Loading credit wallet...'
              : 'Live balance sync unavailable'}
          </p>
        </div>

        <div className="bg-surface border border-outline rounded-md p-space-300 space-y-space-75">
          <p className="font-caption text-caption text-text-secondary">Purchased Pack Credits</p>
          <p className="font-mono text-heading-card text-accent-light tabular-nums">
            {displayState.purchasedCreditsText}
          </p>
          <p className="font-mono text-xs text-text-muted tabular-nums">
            {displayState.phase === 'loaded'
              ? `Valid ${PURCHASED_CREDIT_EXPIRY_MONTHS} months · ${wallet?.purchased_expires_at ? formatDate(wallet.purchased_expires_at) : 'No active packs'}`
              : displayState.phase === 'loading'
              ? 'Loading credit wallet...'
              : 'Live balance sync unavailable'}
          </p>
        </div>
      </section>

      {verifyingCheckout && (
        <div className="flex items-center gap-space-100 rounded-md border border-primary/40 bg-accent-dark/25 p-space-200 text-xs text-accent-light">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          <span>Verifying payment &amp; subscription status directly with Dodo Payments...</span>
        </div>
      )}

      {cancelNotice && (
        <div className="flex items-start gap-space-100 rounded-md border border-outline bg-surface p-space-200 text-xs text-text-primary">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{cancelNotice}</span>
        </div>
      )}

      {checkoutError && (
        <div
          role="alert"
          className="flex items-start gap-space-100 rounded-md border border-error/40 bg-error-tint p-space-200 text-xs text-on-error-tint"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{checkoutError}</span>
        </div>
      )}

      {verificationResult && (
        <div
          className={`rounded-md border p-space-200 text-xs space-y-1.5 ${
            verificationResult.status === 'paid' || verificationResult.status === 'active'
              ? 'border-success/40 bg-success-tint text-on-success-tint'
              : verificationResult.status === 'pending'
              ? 'border-warning/40 bg-warning-tint text-on-warning-tint'
              : 'border-error/40 bg-error-tint text-on-error-tint'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              {verificationResult.status === 'paid' || verificationResult.status === 'active' ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              ) : verificationResult.status === 'pending' ? (
                <Clock className="h-4 w-4" aria-hidden="true" />
              ) : (
                <XCircle className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {verificationResult.status === 'paid'
                  ? `Successful — ${verificationResult.item_name ?? 'Credit Pack'}`
                  : verificationResult.status === 'active'
                  ? `Subscription active — ${verificationResult.item_name ?? 'Monthly Plan'}`
                  : verificationResult.status === 'pending'
                  ? 'Pending confirmation'
                  : verificationResult.status === 'canceled'
                  ? 'Cancelled'
                  : verificationResult.status === 'expired'
                  ? 'Subscription expired'
                  : 'Failed'}
              </span>
            </div>

            {verificationResult.status === 'pending' && pendingCheckTarget && (
              <button
                type="button"
                disabled={verifyingCheckout}
                onClick={() => void runServerVerification(pendingCheckTarget)}
                className="inline-flex items-center gap-1 rounded border border-warning/40 bg-surface px-2.5 py-1 text-[11px] font-medium text-text-primary hover:bg-surface-elevated cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${verifyingCheckout ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Check Status Now</span>
              </button>
            )}
          </div>
          <p>{verificationResult.message}</p>
        </div>
      )}

      {/* Manual Dodo Payments Reconciliation */}
      <section className="bg-surface border border-outline rounded-md p-space-300 space-y-space-200">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-body text-body-sm text-text-secondary">
            Completed a Dodo Payments checkout or subscription and don&apos;t see credits yet?
          </p>
          <button
            type="button"
            onClick={() => setShowManualVerify((prev) => !prev)}
            className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary hover:text-accent-light cursor-pointer self-start sm:self-auto"
          >
            <SearchCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {showManualVerify
                ? 'Hide Payment Lookup'
                : 'Verify Dodo Payment / Subscription ID'}
            </span>
          </button>
        </div>

        {showManualVerify && (
          <form
            onSubmit={(e) => void handleManualVerifySubmit(e)}
            className="flex flex-col gap-space-100 sm:flex-row sm:items-center"
          >
            <select
              aria-label="Purchase type"
              value={manualKind}
              onChange={(e) =>
                setManualKind(e.target.value === 'credit_pack' ? 'credit_pack' : 'subscription')
              }
              className="glass-input rounded px-space-100 py-space-75 text-xs font-medium"
            >
              <option value="subscription">Subscription</option>
              <option value="credit_pack">Credit Pack</option>
            </select>
            <input
              type="text"
              value={manualRefId}
              onChange={(e) => handleManualInputChange(e.target.value)}
              placeholder="Enter Payment ID (pay_...), Subscription ID (sub_...), Session (cks_...), or Ref (cd_...)"
              aria-label="Dodo Payment, Subscription, or Session ID to verify"
              className="glass-input w-full sm:flex-1 rounded px-space-200 py-space-75 font-mono text-xs"
            />
            <button
              type="submit"
              disabled={verifyingCheckout}
              className="glass-btn-primary inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer disabled:opacity-50"
            >
              {verifyingCheckout ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Verify &amp; Sync</span>
            </button>
          </form>
        )}
      </section>

      {/* Paid Subscriptions (Dodo Payments) */}
      <section aria-labelledby="billing-plans-heading" className="space-y-space-200">
        <div>
          <h2 id="billing-plans-heading" className="font-title text-title-lg text-text-primary">
            Monthly Recurring Subscriptions
          </h2>
          <p className="font-body text-body-sm text-text-secondary">
            Handled via Dodo Payments hosted checkout. Switching plans cancels your previous
            recurring subscription once the new subscription activates.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-space-200 md:grid-cols-3">
          {paidPlans.map((plan) => {
            const isLoaded = displayState.phase === 'loaded';
            const isCurrent = isLoaded && currentPlanName === plan.name && activePlan?.status === 'active';
            const isUpgrade = isLoaded && currentPlanName !== 'Free' && plan.monthlyPricePaise > currentPlanPrice;
            const isDowngrade = isLoaded && currentPlanName !== 'Free' && plan.monthlyPricePaise < currentPlanPrice;
            const busy = checkoutBusyItem === `subscription:${plan.name}`;
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-md p-space-300 glass-card-hover ${
                  plan.highlighted ? 'glass-card-pro' : 'glass-surface'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-title text-title-md text-text-primary">
                      {plan.name}
                    </h3>
                    <span className="font-mono text-title-lg font-bold tabular-nums text-text-primary">
                      {formatInrFromPaise(plan.monthlyPricePaise)}/mo
                    </span>
                  </div>
                  <p className="mt-1 font-caption text-caption text-text-secondary">{plan.audience}</p>
                  <p className="mt-space-200 font-mono text-xs text-accent-light tabular-nums">
                    {plan.monthlyCredits?.toLocaleString()} credits/mo · {plan.maxFileSizeMb} MB max ·{' '}
                    {plan.apiAccess ? `${plan.apiRateLimitPerMin} API req/min` : 'Studio only'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy || isCurrent || verifyingCheckout}
                  onClick={() => void handleCheckout('subscription', plan.name)}
                  className={`mt-space-300 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer disabled:opacity-50 ${
                    isCurrent
                      ? 'border border-outline bg-surface-elevated text-text-muted cursor-default'
                      : 'glass-btn-primary'
                  }`}
                >
                  <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isCurrent
                      ? 'Current Active Plan'
                      : busy
                      ? 'Redirecting to Dodo Payments...'
                      : isUpgrade
                      ? `Upgrade (${formatInrFromPaise(plan.monthlyPricePaise)}/mo)`
                      : isDowngrade
                      ? `Downgrade (${formatInrFromPaise(plan.monthlyPricePaise)}/mo)`
                      : `Subscribe (${formatInrFromPaise(plan.monthlyPricePaise)}/mo)`}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* One-Time Credit Packs */}
      <section aria-labelledby="billing-packs-heading" className="space-y-space-200">
        <div className="flex flex-col gap-1">
          <h2 id="billing-packs-heading" className="font-title text-title-lg text-text-primary">
            Buy One-Time Credit Packs
          </h2>
          <p className="font-body text-body-sm text-text-secondary">
            Processed via Dodo Payments hosted checkout. Credits remain valid for{' '}
            {PURCHASED_CREDIT_EXPIRY_MONTHS} months and failed server jobs are refunded automatically.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-space-200 sm:grid-cols-2 lg:grid-cols-4">
          {CREDIT_PACKS.map((pack) => {
            const busy = checkoutBusyItem === `credit_pack:${pack.name}`;
            return (
              <div
                key={pack.id}
                className="glass-surface glass-card-hover flex flex-col justify-between rounded-md p-space-300"
              >
                <div>
                  <h3 className="font-title text-title-md text-text-primary">
                    {pack.name}
                  </h3>
                  <p className="mt-1 font-caption text-caption text-text-muted">
                    Up to {pack.maxRowsEquivalent.toLocaleString()} rows
                  </p>
                  <p className="mt-space-200 font-mono text-2xl font-bold tabular-nums text-text-primary">
                    {formatInrFromPaise(pack.pricePaise)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy || verifyingCheckout}
                  onClick={() => void handleCheckout('credit_pack', pack.name)}
                  className="glass-btn-secondary mt-space-200 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md cursor-pointer disabled:opacity-50"
                >
                  <CreditCard className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>{busy ? 'Redirecting to Dodo Payments...' : `Buy ${pack.credits} Credits`}</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Credit Ledger */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="border-b border-outline px-space-300 py-space-200">
          <h2 className="font-title text-title-md text-text-primary">
            Credit Ledger
          </h2>
          <p className="font-caption text-caption text-text-secondary">
            Immutable audit log of credit grants, reservations, commits, automatic failure refunds,
            and expirations.
          </p>
        </div>

        {transactions.length === 0 ? (
          <p className="px-space-300 py-space-400 text-center text-xs text-text-muted">
            {displayState.ledgerEmptyMessage ?? 'No credit ledger transactions recorded yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-outline bg-surface-elevated text-text-secondary">
                <tr>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium text-right">Credits</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-surface-elevated/40 transition-colors">
                    <td className="px-4 py-3 font-mono text-text-primary">{tx.transaction_type}</td>
                    <td className="px-4 py-3 capitalize text-text-secondary">{tx.credit_source}</td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                        tx.amount > 0
                          ? 'text-on-success-tint'
                          : tx.amount < 0
                          ? 'text-text-primary'
                          : 'text-text-muted'
                      }`}
                    >
                      {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                    </td>
                    <td className="px-4 py-3 font-mono text-text-muted">
                      {tx.reference_id || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-text-secondary tabular-nums whitespace-nowrap">
                      {formatDate(tx.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Payment Records */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="flex items-center justify-between border-b border-outline px-space-300 py-space-200">
          <div>
            <h2 className="font-title text-title-md text-text-primary">Payment History</h2>
            <p className="font-caption text-caption text-text-secondary">
              All amounts are stored in INR paise and verified strictly via Dodo Payments server APIs
              and Standard Webhooks signatures.
            </p>
          </div>
          <ShieldCheck className="h-4 w-4 text-success shrink-0" aria-hidden="true" />
        </div>

        {payments.length === 0 ? (
          <p className="px-space-300 py-space-400 text-center text-xs text-text-muted">
            {displayState.paymentsEmptyMessage ?? 'No Dodo Payments transactions recorded yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-outline bg-surface-elevated text-text-secondary">
                <tr>
                  <th className="px-4 py-3 font-medium">Item / Type</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Provider</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-elevated/40 transition-colors">
                    <td className="px-4 py-3 text-text-primary">
                      <span className="font-medium">
                        {p.item_name || (p.kind === 'subscription' ? 'Subscription' : 'Credit Pack')}
                      </span>
                      <span className="ml-1.5 font-mono text-[11px] text-text-muted">
                        ({p.kind || 'payment'})
                      </span>
                    </td>
                    <td
                      className="px-4 py-3 font-mono text-[11px] text-text-secondary"
                      title={p.provider_payment_id || undefined}
                    >
                      {maskRefId(p.provider_payment_id)}
                    </td>
                    <td className="px-4 py-3 capitalize text-text-secondary">{p.provider || 'dodo'}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-text-primary">
                      {formatInrFromPaise(p.amount)}
                    </td>
                    <td
                      className={`px-4 py-3 font-medium capitalize ${
                        p.status === 'paid'
                          ? 'text-on-success-tint'
                          : p.status === 'failed'
                          ? 'text-on-error-tint'
                          : p.status === 'refunded'
                          ? 'text-text-muted'
                          : 'text-on-warning-tint'
                      }`}
                    >
                      {p.status}
                    </td>
                    <td className="px-4 py-3 font-mono text-text-secondary tabular-nums whitespace-nowrap">
                      {formatDate(p.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="glass-surface-subtle rounded-md px-space-300 py-space-200 text-xs text-text-secondary flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>Billing &amp; Support — {MERCHANT_INFO.brandName}:</span>
          <a
            href={`mailto:${MERCHANT_INFO.supportEmail}`}
            className="font-medium text-primary hover:text-accent-light hover:underline"
          >
            {MERCHANT_INFO.supportLabel}
          </a>
          <span className="font-mono text-text-muted">({MERCHANT_INFO.supportEmail})</span>
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <AppLink to="/refund-policy" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            Refund &amp; Cancellation Policy
          </AppLink>
          <AppLink to="/terms" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            Terms &amp; Conditions
          </AppLink>
          <AppLink to="/contact" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            Contact Us
          </AppLink>
        </div>
      </section>
    </DashboardShell>
  );
};
