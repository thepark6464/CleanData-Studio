import React from 'react';
import { MERCHANT_INFO } from '../config/merchant';
import { AppLink, type AppRoute } from '../lib/router';

interface LegalPageProps {
  onNavigate?: (to: AppRoute) => void;
}

const PolicyMetaHeader: React.FC<{ eyebrow: string; title: string }> = ({ eyebrow, title }) => (
  <header className="space-y-space-75">
    <p className="font-label text-label-sm text-primary">{eyebrow}</p>
    <h1 className="font-heading text-heading-section-mobile sm:text-heading-section hero-heading-gradient text-balance">
      {title}
    </h1>
    <p className="font-caption text-caption text-text-secondary">
      Effective / Last Updated:{' '}
      <span className="font-mono text-accent-light">{MERCHANT_INFO.policyLastUpdated}</span> ·{' '}
      <strong className="font-semibold text-text-primary">{MERCHANT_INFO.brandName}</strong>{' '}
      (<a
        href={MERCHANT_INFO.websiteUrl}
        className="font-mono text-primary hover:text-accent-light hover:underline"
      >
        {MERCHANT_INFO.websiteHost}
      </a>
      )
    </p>
  </header>
);

const PolicyContactBlock: React.FC<{ onNavigate?: (to: AppRoute) => void }> = ({ onNavigate }) => (
  <section className="space-y-space-200 border-t border-outline pt-space-300">
    <div className="space-y-space-100">
      <h2 className="font-title text-title-md text-text-primary">
        Support Contact &amp; Website Details
      </h2>
      <p>
        For billing, privacy, or policy questions regarding {MERCHANT_INFO.brandName}, reach out
        through our official support channel below.
      </p>
      <ul className="list-disc pl-5 space-y-1">
        <li>
          Support Email:{' '}
          <a
            href={`mailto:${MERCHANT_INFO.supportEmail}`}
            className="font-medium text-primary hover:text-accent-light hover:underline"
          >
            {MERCHANT_INFO.supportLabel}
          </a>{' '}
          (<span className="font-mono text-xs text-text-primary">{MERCHANT_INFO.supportEmail}</span>)
        </li>
        <li>
          Website:{' '}
          <a href={MERCHANT_INFO.websiteUrl} className="font-mono text-xs text-primary hover:text-accent-light hover:underline">
            {MERCHANT_INFO.websiteUrl}
          </a>
          {onNavigate && (
            <>
              {' · '}
              <AppLink
                to="/contact"
                onNavigate={onNavigate}
                className="font-medium text-primary hover:text-accent-light hover:underline"
              >
                View Contact Us page
              </AppLink>
            </>
          )}
        </li>
      </ul>
    </div>

    <div
      aria-label="Statutory disclosures pending owner or legal counsel confirmation"
      className="rounded border border-outline bg-background-secondary p-space-200 space-y-space-100"
    >
      <h3 className="font-label text-label-sm text-text-primary">
        Statutory Disclosures Pending Owner / Legal Counsel Confirmation
      </h3>
      <p className="text-xs leading-relaxed text-text-secondary">
        &ldquo;{MERCHANT_INFO.brandName}&rdquo; is the public product and service brand name and is
        not represented here as an incorporated company or separate legal contracting entity. The
        following legal disclosures remain clearly marked placeholders and must be confirmed by the
        owner or legal counsel prior to production Live Mode completeness:
      </p>
      <ul className="list-disc pl-5 space-y-1 text-xs text-text-secondary">
        {MERCHANT_INFO.pendingLegalDisclosures.map((item) => (
          <li key={item.id}>
            <strong className="text-text-primary">{item.label}:</strong>{' '}
            <span className="font-mono text-accent-light">[Pending confirmation]</span>{' '}
            <span>{item.status}</span>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

export const PrivacyPage: React.FC<LegalPageProps> = ({ onNavigate }) => {
  return (
    <div className="mx-auto max-w-3xl space-y-space-400 px-space-200 py-space-500 sm:px-space-300 sm:py-space-700">
      <PolicyMetaHeader eyebrow="Privacy & Data Handling" title="Privacy Policy" />

      <div className="bg-surface border border-outline space-y-space-300 rounded-md p-space-300 sm:p-space-400 text-sm leading-relaxed text-text-secondary">
        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            1. Scope &amp; Service Overview
          </h2>
          <p>
            This Privacy Policy explains how {MERCHANT_INFO.brandName} ({MERCHANT_INFO.websiteUrl})
            handles account, billing, and dataset information when you use the browser workbench,
            dashboard, or REST API. Formal contracting entity and statutory grievance officer
            details remain subject to owner/legal counsel confirmation as noted at the bottom of
            this policy.
          </p>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            2. Browser-Only vs. Server Processing Paths
          </h2>
          <p>
            <strong className="text-text-primary">Browser-Local Cleaning (Up to 5 MB):</strong> Files processed in browser-local
            mode execute entirely inside your local browser memory. Spreadsheet bytes, cell values,
            and generated exports are not transmitted to our servers and are never logged.
          </p>
          <p>
            <strong className="text-text-primary">Server API Processing:</strong> When you submit files through the server
            cleaning path or REST API, uploaded datasets are temporarily stored under random UUID
            identifiers and made available via short-lived signed download links so the cleaning job
            can complete.
          </p>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            3. Account, Payment &amp; Usage Information Collected
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-text-primary">Account Data:</strong> When you create an account, we store your email address,
              optional full name, and user preferences via Supabase Authentication and PostgreSQL.
            </li>
            <li>
              <strong className="text-text-primary">Developer API Keys:</strong> Generated <code className="font-mono text-xs text-accent-light">cd_live_</code>{' '}
              keys are shown once at creation and persisted strictly as peppered HMAC-SHA256 hashes.
            </li>
            <li>
              <strong className="text-text-primary">Payment &amp; Billing Records:</strong> Online payments and recurring subscriptions
              are processed by Dodo Payments. We store Dodo payment, checkout session, and
              subscription references, INR amounts, payment status, and credit ledger entries. We
              do not collect or store raw card numbers, CVV, bank credentials, or UPI PINs on our
              servers.
            </li>
            <li>
              <strong className="text-text-primary">Operational Telemetry:</strong> Application logs record request IDs, endpoint
              status codes, and aggregate row counts—never raw spreadsheet rows, emails inside
              datasets, API secrets, or payment secrets.
            </li>
          </ul>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            4. No AI Model Training on Customer Files
          </h2>
          <p>
            {MERCHANT_INFO.brandName} does not use customer spreadsheets or uploaded row contents to
            train AI or machine-learning models. All data cleaning operations run through
            deterministic parsing and validation rules.
          </p>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            5. Retention &amp; Deletion Schedule (Server Path)
          </h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>Uploaded server input files: scheduled for deletion 24 hours after upload/job completion.</li>
            <li>Cleaned output download artifacts: scheduled for deletion 7 days after generation.</li>
            <li>
              Job metadata, quality-score summaries, and billing/credit ledger records: retained while
              your account remains active and as needed for statutory billing and reconciliation obligations.
            </li>
            <li>
              Account deletion requests can be submitted from{' '}
              {onNavigate ? (
                <AppLink
                  to="/dashboard/settings"
                  onNavigate={onNavigate}
                  className="font-medium text-primary hover:text-accent-light hover:underline"
                >
                  Dashboard → Settings
                </AppLink>
              ) : (
                'Dashboard → Settings'
              )}{' '}
              or by contacting us directly.
            </li>
          </ul>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            6. Security Controls &amp; Infrastructure Providers
          </h2>
          <p>
            Traffic is encrypted in transit via HTTPS/TLS. We rely on Vercel for application hosting,
            Supabase for authentication and row-level-security-protected database storage, and
            Dodo Payments for payment processing. Server-side workers must read uploaded bytes
            to execute Pandas/openpyxl transformations, so server-path jobs are not end-to-end
            zero-knowledge encrypted.
          </p>
        </section>

        <PolicyContactBlock onNavigate={onNavigate} />
      </div>
    </div>
  );
};

export const TermsPage: React.FC<LegalPageProps> = ({ onNavigate }) => {
  return (
    <div className="mx-auto max-w-3xl space-y-space-400 px-space-200 py-space-500 sm:px-space-300 sm:py-space-700">
      <PolicyMetaHeader eyebrow="Service Terms" title="Terms & Conditions" />

      <div className="bg-surface border border-outline space-y-space-300 rounded-md p-space-300 sm:p-space-400 text-sm leading-relaxed text-text-secondary">
        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            1. Acceptance of Terms
          </h2>
          <p>
            By accessing or using {MERCHANT_INFO.brandName} ({MERCHANT_INFO.websiteUrl}), you agree
            to these Terms &amp; Conditions, subject to the contracting legal entity and governing-law
            disclosures noted below pending owner/legal counsel confirmation. If you do not agree, do
            not use the service or purchase a paid plan or credit pack.
          </p>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            2. Service Scope &amp; Validation Boundaries
          </h2>
          <p>
            {MERCHANT_INFO.brandName} provides deterministic spreadsheet cleaning (browser-local up
            to 5 MB and server-side processing via web or REST API). Email syntax checks and phone
            formatting validate syntactic structure only and do not verify active mailbox
            deliverability or carrier registration. You are responsible for reviewing before/after
            previews and reports before importing exported datasets into production systems.
          </p>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            3. Accounts, API Keys &amp; Acceptable Use
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              You are responsible for safeguarding your account login and any{' '}
              <code className="font-mono text-xs text-accent-light">cd_live_</code> API keys issued on Pro or Business
              plans.
            </li>
            <li>
              You must only upload or process datasets that you have lawful authority to handle.
            </li>
            <li>
              Automated abuse, circumventing plan/rate limits, credential sharing, or uploading
              malicious payloads (such as archive bombs or executable binaries disguised as
              spreadsheets) is prohibited and may result in immediate suspension.
            </li>
          </ul>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            4. Pricing, Credits, Subscriptions &amp; Taxes
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              All paid plans (Starter ₹299/month, Pro ₹799/month, Business ₹1,999/month) and
              one-time credit packs (10 Credits ₹49, 50 Credits ₹149, 150 Credits ₹349, 500 Credits
              ₹899) are billed in Indian Rupees (INR) through Dodo Payments.
            </li>
            <li>
              <strong className="text-text-primary">Credit Metering:</strong> Server jobs consume{' '}
              <code className="font-mono text-xs text-accent-light">1 credit per up to 1,000 input rows</code>{' '}
              (rounded up). Monthly subscription credits are always deducted before purchased credit
              pack balances.
            </li>
            <li>
              <strong className="text-text-primary">Validity &amp; Expiry:</strong> Monthly subscription credits reset each billing
              cycle and expire at the end of the cycle. Purchased one-time credit packs remain valid
              for 12 months from the date of grant.
            </li>
            <li>
              <strong className="text-text-primary">Automatic Job-Failure Refunds:</strong> Credits reserved for a server cleaning
              job are automatically restored to your credit wallet if the job fails due to a system
              or parsing error.
            </li>
          </ul>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            5. Cancellations &amp; Refunds
          </h2>
          <p>
            Subscription cancellations and refund eligibility are governed strictly by our{' '}
            {onNavigate ? (
              <AppLink
                to="/refund-policy"
                onNavigate={onNavigate}
                className="font-medium text-primary hover:text-accent-light hover:underline"
              >
                Refund &amp; Cancellation Policy
              </AppLink>
            ) : (
              'Refund & Cancellation Policy'
            )}
            .
          </p>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            6. Availability &amp; Limitation of Liability
          </h2>
          <p>
            The service is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis.
            To the maximum extent permitted by applicable law, the operator of {MERCHANT_INFO.brandName}{' '}
            shall not be liable for indirect, incidental, or consequential damages, or for data loss
            arising from improper import configuration or failure to verify exported datasets before
            external use. Aggregate liability for any paid claim is limited to the fees actually paid
            by you for the specific billing period or credit pack giving rise to the claim.
          </p>
        </section>

        <PolicyContactBlock onNavigate={onNavigate} />
      </div>
    </div>
  );
};

export const RefundPolicyPage: React.FC<LegalPageProps> = ({ onNavigate }) => {
  return (
    <div className="mx-auto max-w-3xl space-y-space-400 px-space-200 py-space-500 sm:px-space-300 sm:py-space-700">
      <PolicyMetaHeader
        eyebrow="Billing & Payment Policies"
        title="Refund & Cancellation Policy"
      />

      <div className="bg-surface border border-outline space-y-space-300 rounded-md p-space-300 sm:p-space-400 text-sm leading-relaxed text-text-secondary">
        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            1. Overview
          </h2>
          <p>
            This Refund &amp; Cancellation Policy applies to all paid subscriptions and one-time
            credit packs purchased on {MERCHANT_INFO.brandName} ({MERCHANT_INFO.websiteUrl}) and
            processed via Dodo Payments.
          </p>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            2. Monthly Subscriptions (Starter, Pro, Business)
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-text-primary">Cancellation at Any Time:</strong> You can cancel monthly auto-renewal at any
              time from{' '}
              {onNavigate ? (
                <AppLink
                  to="/dashboard/billing"
                  onNavigate={onNavigate}
                  className="font-medium text-primary hover:text-accent-light hover:underline"
                >
                  Dashboard → Credits &amp; Billing
                </AppLink>
              ) : (
                'Dashboard → Credits & Billing'
              )}{' '}
              using the <em>Cancel monthly auto-renewal</em> action. Cancelling stops all future
              recurring charges on your Dodo Payments subscription immediately.
            </li>
            <li>
              <strong className="text-text-primary">Switching Plans:</strong> Upgrading or downgrading starts a new subscription
              checkout and automatically cancels your previous active recurring subscription once the
              new plan activates.
            </li>
            <li>
              <strong className="text-text-primary">Non-Refundable Active Cycles:</strong> Once a monthly subscription cycle has
              been billed and monthly credits have been provisioned to your wallet, subscription fees
              for that current billing period are non-refundable and unused monthly credits expire at
              the end of the cycle.
            </li>
          </ul>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            3. One-Time Credit Packs (10, 50, 150, 500 Credits)
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              One-time credit packs are digital service credits valid for 12 months from the date of
              purchase and are granted to your account immediately upon Dodo Payments verification.
            </li>
            <li>
              Because digital credits are provisioned immediately upon successful payment, completed
              credit-pack purchases are <strong className="text-text-primary">non-refundable once credits are granted or used</strong>,
              except for the verified billing exceptions listed in Section 5 below.
            </li>
          </ul>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            4. Automatic Service Credit Refunds for Failed Cleaning Jobs
          </h2>
          <p>
            When you run a server cleaning job, credits (<code className="font-mono text-xs text-accent-light">1 credit per up to 1,000 rows</code>)
            are reserved upfront and committed only upon completion. If a server job fails due to a
            system or parsing error, the reserved credits are <strong className="text-text-primary">automatically refunded back to
            your CleanData credit wallet</strong> (credit balance restoration, not a cash/bank refund).
          </p>
        </section>

        <section className="space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            5. Eligible Monetary Refund Exceptions &amp; Request Process
          </h2>
          <p>
            Monetary refunds to your original payment method are supported strictly in the following
            verified cases:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-text-primary">Duplicate Charge:</strong> You were charged more than once for the same
              order or same monthly billing cycle due to a payment gateway or network retry issue.
            </li>
            <li>
              <strong className="text-text-primary">Non-Delivery After Capture:</strong> Your payment was debited and confirmed by
              Dodo Payments, but the corresponding credits or subscription activation could not be
              delivered or reconciled to your account.
            </li>
            <li>
              <strong className="text-text-primary">Verified Unauthorized or Erroneous Billing:</strong> An erroneous charge
              verified against Dodo Payments transaction logs.
            </li>
          </ul>
          <p>
            To initiate a billing reconciliation or refund review, use the server verification tool
            under{' '}
            {onNavigate ? (
              <AppLink
                to="/dashboard/billing"
                onNavigate={onNavigate}
                className="font-medium text-primary hover:text-accent-light hover:underline"
              >
                Dashboard → Credits &amp; Billing
              </AppLink>
            ) : (
              'Dashboard → Credits & Billing'
            )}{' '}
            with your Dodo Payment ID (<code className="font-mono text-xs text-accent-light">pay_...</code>),
            Subscription ID (<code className="font-mono text-xs text-accent-light">sub_...</code>), or checkout
            reference (<code className="font-mono text-xs text-accent-light">cd_ord_...</code> /{' '}
            <code className="font-mono text-xs text-accent-light">cd_sub_...</code>) within 7 days of the transaction.
          </p>
          <p>
            When an approved monetary refund is processed via Dodo Payments, any unspent credits
            associated with that payment are revoked from your CleanData wallet, and the refunded
            amount is returned to your original payment method within 5–7 business days depending on
            your bank, card issuer, or UPI provider.
          </p>
        </section>

        <PolicyContactBlock onNavigate={onNavigate} />
      </div>
    </div>
  );
};
