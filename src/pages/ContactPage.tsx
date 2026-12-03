import React from 'react';
import { CreditCard, Globe, Settings, ShieldCheck, User } from 'lucide-react';
import { MERCHANT_INFO } from '../config/merchant';
import { AppLink, type AppRoute } from '../lib/router';

interface ContactPageProps {
  onNavigate: (to: AppRoute) => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({ onNavigate }) => {
  return (
    <div className="mx-auto max-w-4xl space-y-space-400 px-space-200 py-space-500 sm:px-space-300 sm:py-space-700">
      <header className="space-y-space-100">
        <p className="font-label text-label-sm text-primary">Contact Us</p>
        <h1 className="font-heading text-heading-section-mobile sm:text-heading-section hero-heading-gradient text-balance">
          Contact {MERCHANT_INFO.brandName}
        </h1>
        <p className="font-body text-body-md leading-relaxed text-text-secondary">
          Operator information and self-service support resources for billing verification, subscription management, and account settings.
        </p>
      </header>

      <section
        aria-labelledby="contact-details-heading"
        className="bg-surface border border-outline rounded-md p-space-300 sm:p-space-400 space-y-space-300"
      >
        <div className="flex flex-col gap-2 border-b border-outline pb-space-200 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="contact-details-heading"
              className="font-title text-title-lg text-text-primary"
            >
              Merchant &amp; Operator Details
            </h2>
            <p className="font-caption text-caption text-text-secondary">
              Official operator information for {MERCHANT_INFO.brandName}.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-success-tint">
            <ShieldCheck className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            <span>Verified Service Portal</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-space-200 sm:grid-cols-2">
          <div className="bg-background-secondary border border-outline rounded p-space-200 space-y-space-75">
            <div className="flex items-center gap-2 font-caption text-caption text-text-muted">
              <User className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Legal Name</span>
            </div>
            <p className="font-title text-title-md text-text-primary">
              {MERCHANT_INFO.legalName}
            </p>
            <p className="font-caption text-caption text-text-secondary">
              Owner &amp; Operator of {MERCHANT_INFO.brandName}
            </p>
          </div>

          <div className="bg-background-secondary border border-outline rounded p-space-200 space-y-space-75">
            <div className="flex items-center gap-2 font-caption text-caption text-text-muted">
              <Globe className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Official Website</span>
            </div>
            <p className="font-mono text-xs sm:text-sm font-semibold text-text-primary break-all">
              <a
                href={MERCHANT_INFO.websiteUrl}
                className="text-primary hover:text-accent-light hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
              >
                {MERCHANT_INFO.websiteUrl}
              </a>
            </p>
            <p className="font-caption text-caption text-text-secondary">Web Workbench &amp; REST API</p>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="contact-support-guide-heading"
        className="bg-surface border border-outline rounded-md p-space-300 sm:p-space-400 space-y-space-200"
      >
        <h2
          id="contact-support-guide-heading"
          className="font-title text-title-lg text-text-primary"
        >
          Billing, Account &amp; Policy Resources
        </h2>
        <div className="grid grid-cols-1 gap-space-200 md:grid-cols-2 text-sm text-text-secondary">
          <div className="bg-background-secondary border border-outline rounded p-space-200 space-y-space-100">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary" aria-hidden="true" />
              <h3 className="font-title text-title-md text-text-primary">
                Payment &amp; Subscription Verification
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-text-secondary">
              Check live Dodo Payments payment (<code className="font-mono text-accent-light">pay_...</code>), subscription (<code className="font-mono text-accent-light">sub_...</code>), or checkout reference status, reconcile pending credits, or cancel monthly auto-renewal directly inside{' '}
              <AppLink
                to="/dashboard/billing"
                onNavigate={onNavigate}
                className="font-medium text-primary hover:text-accent-light hover:underline"
              >
                Dashboard → Credits &amp; Billing
              </AppLink>
              .
            </p>
          </div>

          <div className="bg-background-secondary border border-outline rounded p-space-200 space-y-space-100">
            <div className="flex items-center gap-2">
              <Settings className="h-4 w-4 text-primary" aria-hidden="true" />
              <h3 className="font-title text-title-md text-text-primary">
                Account Deletion &amp; Legal Policies
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-text-secondary">
              Signed-in users can submit account deletion requests under{' '}
              <AppLink
                to="/dashboard/settings"
                onNavigate={onNavigate}
                className="font-medium text-primary hover:text-accent-light hover:underline"
              >
                Dashboard → Settings
              </AppLink>{' '}
              or review our{' '}
              <AppLink
                to="/refund-policy"
                onNavigate={onNavigate}
                className="font-medium text-primary hover:text-accent-light hover:underline"
              >
                Refund &amp; Cancellation Policy
              </AppLink>
              ,{' '}
              <AppLink
                to="/privacy"
                onNavigate={onNavigate}
                className="font-medium text-primary hover:text-accent-light hover:underline"
              >
                Privacy Policy
              </AppLink>
              , and{' '}
              <AppLink
                to="/terms"
                onNavigate={onNavigate}
                className="font-medium text-primary hover:text-accent-light hover:underline"
              >
                Terms &amp; Conditions
              </AppLink>
              .
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
