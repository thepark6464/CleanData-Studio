import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import {
  CREDIT_PACKS,
  estimateCreditsForRows,
  formatInrFromPaise,
  PURCHASED_CREDIT_EXPIRY_MONTHS,
  ROWS_PER_CREDIT,
  SUBSCRIPTION_PLANS,
} from '../config/pricing';
import { useAuth } from '../lib/auth/AuthContext';
import { AppLink, type AppRoute } from '../lib/router';
import { RevealSection } from '../components/motion/RevealSection';
import {
  RevealHeading,
  RevealMedia,
  RevealStaggerGrid,
  RevealStaggerItem,
  RevealText,
} from '../components/motion/ScrollReveal';

interface PricingPageProps {
  onNavigate: (to: AppRoute) => void;
}

export const PricingPage: React.FC<PricingPageProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [sampleRows, setSampleRows] = useState<number>(5000);
  const estimatedCredits = estimateCreditsForRows(sampleRows);
  const billingOrAuthRoute: AppRoute = user ? '/dashboard/billing' : '/auth';

  return (
    <div className="mx-auto max-w-[1160px] space-y-space-600 px-space-200 py-space-500 sm:px-space-300 sm:py-space-700">
      <div className="max-w-2xl space-y-space-100">
        <p className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary">
          <Sparkles className="h-3.5 w-3.5 text-accent-light" aria-hidden="true" />
          <span>Transparent INR Pricing</span>
        </p>
        <RevealHeading
          as="h1"
          immediate
          className="font-heading text-heading-section-mobile sm:text-heading-section hero-heading-gradient text-balance"
        >
          Predictable plans and pay-as-you-go credit packs
        </RevealHeading>
        <RevealText immediate delay={0.12} className="font-body text-body-md text-text-secondary leading-relaxed">
          Browser cleaning for files up to 5 MB is free with no registration. Server-side processing and API jobs consume 1 credit per {ROWS_PER_CREDIT.toLocaleString()} rows (rounded up), reserved at job creation and fully refunded if a job fails.
        </RevealText>
      </div>

      {/* Interactive Credit Estimator */}
      <RevealSection
        aria-labelledby="credit-calc-heading"
        className="glass-surface rounded-md p-space-300 sm:p-space-400"
      >
        <div className="flex flex-col gap-space-300 md:flex-row md:items-center md:justify-between">
          <div className="space-y-space-75 md:max-w-md">
            <RevealHeading
              id="credit-calc-heading"
              className="font-title text-title-lg text-text-primary"
            >
              Row-to-Credit Estimator
            </RevealHeading>
            <RevealText delay={0.1} className="font-body text-body-sm text-text-secondary leading-relaxed">
              1 credit = up to 1,000 rows (<code className="font-mono text-accent-light">ceil(rows / 1000)</code>). Estimate server credit consumption before submitting a file.
            </RevealText>
          </div>

          <div className="flex flex-1 flex-col gap-space-200 sm:flex-row sm:items-center sm:justify-end">
            <label className="flex flex-col gap-1.5 text-xs">
              <span className="font-label text-label-sm text-text-secondary">Dataset rows</span>
              <input
                type="number"
                min={1}
                max={2000000}
                step={500}
                value={sampleRows}
                onChange={(e) => setSampleRows(Math.max(0, Number(e.target.value) || 0))}
                className="glass-input w-44 rounded px-space-200 py-space-100 font-mono text-sm tabular-nums"
              />
            </label>

            <div className="rounded-md border border-outline bg-background-secondary px-space-300 py-space-100 text-right">
              <p className="font-caption text-caption text-text-muted">Estimated Server Cost</p>
              <p className="font-mono text-heading-card font-bold tabular-nums text-primary">
                {estimatedCredits.toLocaleString()} credit{estimatedCredits === 1 ? '' : 's'}
              </p>
            </div>
          </div>
        </div>
      </RevealSection>

      {/* Subscription Plans */}
      <RevealSection aria-labelledby="plans-heading" className="space-y-space-300">
        <RevealHeading id="plans-heading" className="font-heading text-heading-card text-text-primary">
          Monthly Subscription Plans
        </RevealHeading>

        <RevealStaggerGrid className="grid grid-cols-1 gap-space-200 sm:grid-cols-2 lg:grid-cols-4" staggerDelay={0.095}>
          {SUBSCRIPTION_PLANS.map((plan) => (
            <RevealStaggerItem
              key={plan.id}
              className={`flex flex-col justify-between rounded-md p-space-300 glass-card-hover ${
                plan.highlighted ? 'glass-card-pro' : 'glass-surface'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-title text-title-lg text-text-primary">
                    {plan.name}
                  </h3>
                  {plan.highlighted && (
                    <span className="inline-flex items-center rounded-sm bg-accent-dark border border-primary/30 px-2 py-0.5 font-label text-[10px] text-accent-light whitespace-nowrap shrink-0">
                      Most Popular
                    </span>
                  )}
                </div>
                <p className="mt-1 font-caption text-caption text-text-secondary">{plan.audience}</p>
                <p className="mt-space-200 font-mono text-3xl font-bold tabular-nums text-text-primary">
                  {formatInrFromPaise(plan.monthlyPricePaise)}
                  <span className="text-xs font-sans font-normal text-text-muted"> / month</span>
                </p>

                <ul className="mt-space-200 space-y-space-100 text-xs text-text-secondary">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-space-300">
                <AppLink
                  to={plan.id === 'free' ? '/cleaner' : billingOrAuthRoute}
                  onNavigate={onNavigate}
                  className={`inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md whitespace-nowrap shrink-0 ${
                    plan.highlighted ? 'glass-btn-primary' : 'glass-btn-secondary'
                  }`}
                >
                  <span>
                    {plan.id === 'free'
                      ? 'Use Browser Cleaner Now'
                      : user
                      ? `Choose ${plan.name} in Billing`
                      : `Sign In to Choose ${plan.name}`}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </AppLink>
              </div>
            </RevealStaggerItem>
          ))}
        </RevealStaggerGrid>
      </RevealSection>

      {/* Plan Limits Matrix */}
      <RevealSection aria-labelledby="matrix-heading" className="space-y-space-200">
        <RevealHeading id="matrix-heading" className="font-heading text-heading-card text-text-primary">
          Plan Limits Matrix
        </RevealHeading>

        <RevealMedia className="glass-table-wrap overflow-x-auto rounded-md">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-outline bg-surface-elevated text-text-secondary">
              <tr>
                <th scope="col" className="px-4 py-3.5 font-semibold">Limit / Capability</th>
                {SUBSCRIPTION_PLANS.map((plan) => (
                  <th key={plan.id} scope="col" className="px-4 py-3.5 font-semibold text-text-primary whitespace-nowrap">
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              <tr>
                <th scope="row" className="px-4 py-3 font-medium text-text-primary">Monthly Price</th>
                {SUBSCRIPTION_PLANS.map((plan) => (
                  <td key={plan.id} className="px-4 py-3 font-mono tabular-nums text-text-secondary">
                    {formatInrFromPaise(plan.monthlyPricePaise)}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="px-4 py-3 font-medium text-text-primary">Monthly Credits</th>
                {SUBSCRIPTION_PLANS.map((plan) => (
                  <td key={plan.id} className="px-4 py-3 font-mono tabular-nums text-text-secondary">
                    {plan.monthlyCredits !== null ? `${plan.monthlyCredits.toLocaleString()} / mo` : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="px-4 py-3 font-medium text-text-primary">Server Job Limit</th>
                {SUBSCRIPTION_PLANS.map((plan) => (
                  <td key={plan.id} className="px-4 py-3 font-mono tabular-nums text-text-secondary">
                    {plan.dailyJobLimit !== null ? `${plan.dailyJobLimit} / day` : 'Credit-based'}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="px-4 py-3 font-medium text-text-primary">Max File Size</th>
                {SUBSCRIPTION_PLANS.map((plan) => (
                  <td key={plan.id} className="px-4 py-3 font-mono tabular-nums text-text-secondary">
                    {plan.maxFileSizeMb} MB
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="px-4 py-3 font-medium text-text-primary">REST API Access</th>
                {SUBSCRIPTION_PLANS.map((plan) => (
                  <td key={plan.id} className="px-4 py-3 font-mono tabular-nums text-text-secondary">
                    {plan.apiAccess ? `${plan.apiRateLimitPerMin} req/min` : 'Not included'}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="px-4 py-3 font-medium text-text-primary">Export Formats</th>
                {SUBSCRIPTION_PLANS.map((plan) => (
                  <td key={plan.id} className="px-4 py-3 text-text-secondary">
                    {plan.exports}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </RevealMedia>
      </RevealSection>

      {/* One-Time Credit Packs */}
      <RevealSection aria-labelledby="packs-heading" className="space-y-space-200">
        <div className="space-y-1">
          <RevealHeading id="packs-heading" className="font-heading text-heading-card text-text-primary">
            One-Time Credit Packs
          </RevealHeading>
          <RevealText delay={0.1} className="font-body text-body-sm text-text-secondary">
            Purchased credits remain valid for {PURCHASED_CREDIT_EXPIRY_MONTHS} months and are spent only after monthly subscription credits are used.
          </RevealText>
        </div>

        <RevealStaggerGrid className="grid grid-cols-1 gap-space-200 sm:grid-cols-2 lg:grid-cols-4" staggerDelay={0.095}>
          {CREDIT_PACKS.map((pack) => (
            <RevealStaggerItem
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
                <p className="mt-1 font-mono text-[11px] text-accent-light tabular-nums">
                  ₹{(pack.pricePaise / 100 / pack.credits).toFixed(2)} / credit
                </p>
              </div>
              <AppLink
                to={billingOrAuthRoute}
                onNavigate={onNavigate}
                className="glass-btn-secondary mt-space-200 inline-flex min-h-[38px] w-full items-center justify-center rounded px-space-200 py-space-75 font-label text-label-md whitespace-nowrap shrink-0"
              >
                {user ? `Buy ${pack.credits} Credits` : 'Sign In to Buy'}
              </AppLink>
            </RevealStaggerItem>
          ))}
        </RevealStaggerGrid>
      </RevealSection>

      {/* Pricing Questions & Policy Footer */}
      <RevealSection aria-labelledby="pricing-faq-heading" className="glass-surface-subtle rounded-md p-space-300 space-y-space-200 text-xs text-text-secondary">
        <h2 id="pricing-faq-heading" className="font-title text-title-md text-text-primary">
          Pricing &amp; Credit Metering Questions
        </h2>

        <div className="grid grid-cols-1 gap-space-200 md:grid-cols-3">
          <div className="space-y-1">
            <h3 className="font-label text-label-sm text-text-primary">
              Is CleanData Studio free for browser cleaning?
            </h3>
            <p className="leading-relaxed">
              Yes. Cleaning CSV, TSV, and XLSX spreadsheets up to 5 MB in browser memory is free with no credit card or account required. Registered free accounts also include up to 3 small server jobs per day.
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="font-label text-label-sm text-text-primary">
              How does server credit calculation work?
            </h3>
            <p className="leading-relaxed">
              Server jobs and REST API calls consume 1 credit per up to 1,000 input rows (rounded up). Monthly plan credits are deducted before purchased packs, and failed jobs refund reserved credits automatically.
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="font-label text-label-sm text-text-primary">
              Do unused monthly or purchased credits roll over?
            </h3>
            <p className="leading-relaxed">
              Monthly Starter, Pro, and Business credits reset at the end of each billing cycle. One-time credit packs remain valid for {PURCHASED_CREDIT_EXPIRY_MONTHS} months from purchase via Dodo Payments.
            </p>
          </div>
        </div>

        <p className="pt-space-100 border-t border-outline flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-medium text-text-primary">Next Steps &amp; Policies:</span>
          <AppLink to="/cleaner" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            Open Browser Cleaner
          </AppLink>
          <AppLink to="/developers" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            REST API Documentation
          </AppLink>
          <AppLink to="/refund-policy" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            Refund &amp; Cancellation Policy
          </AppLink>
          <AppLink to="/terms" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            Terms &amp; Conditions
          </AppLink>
          <AppLink to="/privacy" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            Privacy Policy
          </AppLink>
          <AppLink to="/contact" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            Contact Us
          </AppLink>
        </p>
      </RevealSection>
    </div>
  );
};
