import type {
  ActivePlanInfo,
  BillingErrorInfo,
  BillingSyncStatus,
  CreditTransactionRecord,
  CreditWallet,
  PaymentRecord,
} from '../auth/AuthContext';

export type BillingUiPhase = 'loading' | 'error' | 'loaded';

export interface BillingDisplayState {
  phase: BillingUiPhase;
  isSyncUnavailable: boolean;
  badgeLabel: string;
  badgeTone: string;
  planDisplayName: string;
  subscriptionCreditsText: string;
  purchasedCreditsText: string;
  totalCreditsText: string;
  ledgerEmptyMessage: string | null;
  paymentsEmptyMessage: string | null;
  errorTitle: string | null;
  errorMessage: string | null;
  errorCode: string | null;
  errorRequestId: string | null;
}

export function getSubscriptionStatusBadge(
  status: string | undefined,
  planName: string,
  cancelAtPeriodEnd = false,
): { label: string; tone: string } {
  if (planName === 'Free') {
    return { label: 'Free Tier', tone: 'border-outline bg-surface-elevated text-text-secondary' };
  }
  switch ((status || '').toLowerCase()) {
    case 'active':
      if (cancelAtPeriodEnd) {
        return {
          label: 'Cancelling at period end',
          tone: 'border-warning/40 bg-warning-tint text-on-warning-tint',
        };
      }
      return {
        label: 'Subscription active',
        tone: 'border-success/40 bg-success-tint text-on-success-tint',
      };
    case 'past_due':
      return { label: 'Payment due', tone: 'border-warning/40 bg-warning-tint text-on-warning-tint' };
    case 'canceled':
      return { label: 'Cancelled', tone: 'border-outline bg-surface-elevated text-text-muted' };
    case 'expired':
      return { label: 'Subscription expired', tone: 'border-error/40 bg-error-tint text-on-error-tint' };
    default:
      return { label: 'Pending', tone: 'border-warning/40 bg-warning-tint text-on-warning-tint' };
  }
}

export function resolveBillingDisplayState(params: {
  billingStatus: BillingSyncStatus;
  isDataLoading: boolean;
  billingError: string | null;
  billingErrorDetail: BillingErrorInfo | null;
  activePlan: ActivePlanInfo | null;
  wallet: CreditWallet | null;
  transactions: CreditTransactionRecord[];
  payments: PaymentRecord[];
}): BillingDisplayState {
  const {
    billingStatus,
    isDataLoading,
    billingError,
    billingErrorDetail,
    activePlan,
    wallet,
    transactions,
    payments,
  } = params;

  const hasError = billingStatus === 'error' || Boolean(billingError) || Boolean(billingErrorDetail);

  if (!hasError && (billingStatus === 'loading' || (billingStatus === 'idle' && isDataLoading)) && !activePlan) {
    return {
      phase: 'loading',
      isSyncUnavailable: false,
      badgeLabel: 'Syncing...',
      badgeTone: 'border-outline bg-surface-elevated text-text-muted',
      planDisplayName: 'Loading...',
      subscriptionCreditsText: '—',
      purchasedCreditsText: '—',
      totalCreditsText: '—',
      ledgerEmptyMessage: 'Loading credit ledger...',
      paymentsEmptyMessage: 'Loading payment history...',
      errorTitle: null,
      errorMessage: null,
      errorCode: null,
      errorRequestId: null,
    };
  }

  if (hasError || billingStatus !== 'loaded' || !activePlan) {
    return {
      phase: 'error',
      isSyncUnavailable: true,
      badgeLabel: 'Sync unavailable',
      badgeTone: 'border-warning/40 bg-warning-tint text-on-warning-tint',
      planDisplayName: 'Temporarily unavailable',
      subscriptionCreditsText: '—',
      purchasedCreditsText: '—',
      totalCreditsText: '—',
      ledgerEmptyMessage:
        'Credit ledger is temporarily unavailable until live billing sync succeeds.',
      paymentsEmptyMessage:
        'Payment history is temporarily unavailable until live billing sync succeeds.',
      errorTitle: 'Unable to synchronize live billing status from backend',
      errorMessage:
        billingErrorDetail?.message ||
        billingError ||
        'Billing status could not be loaded from the backend.',
      errorCode: billingErrorDetail?.code ?? null,
      errorRequestId: billingErrorDetail?.requestId ?? null,
    };
  }

  const badge = getSubscriptionStatusBadge(
    activePlan.status,
    activePlan.name,
    Boolean(activePlan.cancel_at_period_end),
  );
  const subBalance = wallet?.subscription_balance ?? 0;
  const purBalance = wallet?.purchased_balance ?? 0;

  return {
    phase: 'loaded',
    isSyncUnavailable: false,
    badgeLabel: badge.label,
    badgeTone: badge.tone,
    planDisplayName: activePlan.name,
    subscriptionCreditsText: subBalance.toLocaleString(),
    purchasedCreditsText: purBalance.toLocaleString(),
    totalCreditsText: (subBalance + purBalance).toLocaleString(),
    ledgerEmptyMessage:
      transactions.length === 0 ? 'No credit ledger transactions recorded yet.' : null,
    paymentsEmptyMessage:
      payments.length === 0 ? 'No Dodo Payments transactions recorded yet.' : null,
    errorTitle: null,
    errorMessage: null,
    errorCode: null,
    errorRequestId: null,
  };
}
