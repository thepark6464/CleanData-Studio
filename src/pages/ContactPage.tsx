import React from 'react';
import { CreditCard, Globe, Mail, Settings, ShieldCheck } from 'lucide-react';
import { MERCHANT_INFO } from '../config/merchant';
import { AppLink, type AppRoute } from '../lib/router';
import { RevealSection } from '../components/motion/RevealSection';
import {
  RevealHeading,
  RevealStaggerGrid,
  RevealStaggerItem,
  RevealText,
} from '../components/motion/ScrollReveal';

interface ContactPageProps {
  onNavigate: (to: AppRoute) => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({ onNavigate }) => {
  return (
    <div className="mx-auto max-w-4xl space-y-space-400 px-space-200 py-space-500 sm:px-space-300 sm:py-space-700">
      <header className="space-y-space-100">
        <p className="font-label text-label-sm text-primary">Contact Us</p>
        <RevealHeading
          as="h1"
          immediate
          className="font-heading text-heading-section-mobile sm:text-heading-section hero-heading-gradient text-balance"
        >
          Contact {MERCHANT_INFO.brandName}
        </RevealHeading>
        <RevealText immediate delay={0.12} className="font-body text-body-md leading-relaxed text-text-secondary">
          Official support contact and self-service resources for billing verification, subscription management, and account settings.
        </RevealText>
      </header>

      <RevealSection
        aria-labelledby="contact-details-heading"
        className="glass-surface rounded-md p-space-300 sm:p-space-400 space-y-space-300"
      >
        <div className="flex flex-col gap-2 border-b border-outline pb-space-200 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <RevealHeading
              id="contact-details-heading"
              className="font-title text-title-lg text-text-primary"
            >
              Support &amp; Website Details
            </RevealHeading>
            <RevealText delay={0.1} className="font-caption text-caption text-text-secondary">
              Official support channel for {MERCHANT_INFO.brandName}.
            </RevealText>
          </div>
          <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-success-tint">
            <ShieldCheck className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            <span>Verified Service Portal</span>
          </span>
        </div>

        <RevealStaggerGrid className="grid grid-cols-1 gap-space-200 sm:grid-cols-2" staggerDelay={0.1}>
          <RevealStaggerItem className="bg-background-secondary border border-outline rounded p-space-200 space-y-space-75">
            <div className="flex items-center gap-2 font-caption text-caption text-text-muted">
              <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Customer Support Email</span>
            </div>
            <p>
              <a
                href={`mailto:${MERCHANT_INFO.supportEmail}`}
                className="font-title text-title-md text-primary hover:text-accent-light hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
              >
                {MERCHANT_INFO.supportLabel}
              </a>
            </p>
            <p className="font-mono text-xs text-text-secondary break-all">
              {MERCHANT_INFO.supportEmail}
            </p>
          </RevealStaggerItem>

          <RevealStaggerItem className="bg-background-secondary border border-outline rounded p-space-200 space-y-space-75">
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
          </RevealStaggerItem>
        </RevealStaggerGrid>
      </RevealSection>

      <RevealSection
        aria-labelledby="contact-support-guide-heading"
        className="glass-surface rounded-md p-space-300 sm:p-space-400 space-y-space-200"
      >
        <RevealHeading
          id="contact-support-guide-heading"
          className="font-title text-title-lg text-text-primary"
        >
          Billing, Account &amp; Policy Resources
        </RevealHeading>
        <RevealStaggerGrid className="grid grid-cols-1 gap-space-200 md:grid-cols-2 text-sm text-text-secondary" staggerDelay={0.1}>
          <RevealStaggerItem className="bg-background-secondary border border-outline rounded p-space-200 space-y-space-100">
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
          </RevealStaggerItem>

          <RevealStaggerItem className="bg-background-secondary border border-outline rounded p-space-200 space-y-space-100">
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
          </RevealStaggerItem>
        </RevealStaggerGrid>

        <p className="pt-space-100 border-t border-outline flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary">
          <span className="font-medium text-text-primary">Quick Links:</span>
          <AppLink to="/cleaner" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            Browser Data Cleaner
          </AppLink>
          <AppLink to="/pricing" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            INR Pricing &amp; Credits
          </AppLink>
          <AppLink to="/developers" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            REST API Documentation
          </AppLink>
          <AppLink to="/about" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
            About CleanData Studio
          </AppLink>
        </p>
      </RevealSection>
    </div>
  );
};
