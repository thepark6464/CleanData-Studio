import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { MERCHANT_INFO } from '../config/merchant';
import { AppLink, type AppRoute } from '../lib/router';
import { RevealSection } from '../components/motion/RevealSection';
import {
  RevealHeading,
  RevealStaggerGrid,
  RevealStaggerItem,
  RevealText,
} from '../components/motion/ScrollReveal';

interface AboutPageProps {
  onNavigate: (to: AppRoute) => void;
}

const CAPABILITIES = [
  {
    icon: FileSpreadsheet,
    title: 'Deterministic CSV & Excel Cleaning',
    description:
      'Parse, inspect, deduplicate, trim whitespace, standardize dates only with explicit day-first or month-first selection, and validate email and regional phone formats.',
  },
  {
    icon: ShieldCheck,
    title: 'Privacy-First Local Mode & Formula Guard',
    description:
      'Datasets up to 5 MB run directly in your browser with zero network upload. Exported CSV and XLSX files apply spreadsheet formula-injection protection by default.',
  },
  {
    icon: Database,
    title: 'Scalable Server API & Transparent Metering',
    description:
      'Larger spreadsheets and automated workflows run on the shared REST API with 1 credit per 1,000 rows (rounded up), upfront reservation, and automatic credit refunds on job failure.',
  },
];

export const AboutPage: React.FC<AboutPageProps> = ({ onNavigate }) => {
  return (
    <div className="mx-auto max-w-4xl space-y-space-400 px-space-200 py-space-500 sm:px-space-300 sm:py-space-700">
      <header className="space-y-space-100">
        <p className="font-label text-label-sm text-primary">About Us</p>
        <RevealHeading
          as="h1"
          immediate
          className="font-heading text-heading-section-mobile sm:text-heading-section hero-heading-gradient text-balance"
        >
          About {MERCHANT_INFO.brandName}
        </RevealHeading>
        <RevealText immediate delay={0.12} className="font-body text-body-md leading-relaxed text-text-secondary">
          {MERCHANT_INFO.brandName} is an independent software workbench and REST API built to help teams inspect, clean, validate, and safely export CSV and Excel datasets before importing them into CRMs, billing tools, or databases.
        </RevealText>
      </header>

      <RevealSection
        aria-labelledby="about-operator-heading"
        className="glass-surface rounded-md p-space-300 sm:p-space-400 space-y-space-300"
      >
        <div className="flex items-start gap-space-100">
          <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-outline bg-surface-elevated text-primary">
            <Mail className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <RevealHeading
              id="about-operator-heading"
              className="font-title text-title-lg text-text-primary"
            >
              Official Brand &amp; Support Details
            </RevealHeading>
            <RevealText delay={0.1} className="font-body text-body-sm leading-relaxed text-text-secondary">
              {MERCHANT_INFO.brandName} (available at{' '}
              <a
                href={MERCHANT_INFO.websiteUrl}
                className="font-mono text-xs text-primary underline underline-offset-2 hover:text-accent-light"
              >
                {MERCHANT_INFO.websiteUrl}
              </a>
              ) provides deterministic spreadsheet cleaning and REST API tooling. Direct customer support is available at{' '}
              <a
                href={`mailto:${MERCHANT_INFO.supportEmail}`}
                className="font-mono text-xs text-primary underline underline-offset-2 hover:text-accent-light"
              >
                {MERCHANT_INFO.supportEmail}
              </a>
              .
            </RevealText>
          </div>
        </div>

        <dl className="bg-background-secondary border border-outline grid grid-cols-1 gap-space-200 rounded p-space-200 sm:grid-cols-2">
          <div className="space-y-1">
            <dt className="font-caption text-caption text-text-muted">Customer Support</dt>
            <dd className="space-y-1">
              <a
                href={`mailto:${MERCHANT_INFO.supportEmail}`}
                className="block font-title text-title-md text-primary hover:text-accent-light hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
              >
                {MERCHANT_INFO.supportLabel}
              </a>
              <span className="block font-mono text-xs text-text-secondary">
                {MERCHANT_INFO.supportEmail}
              </span>
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="font-caption text-caption text-text-muted">Official Website</dt>
            <dd className="text-sm font-mono text-text-primary break-all">
              <a
                href={MERCHANT_INFO.websiteUrl}
                className="text-primary hover:text-accent-light hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
              >
                {MERCHANT_INFO.websiteUrl}
              </a>
            </dd>
          </div>
        </dl>
      </RevealSection>

      <RevealSection aria-labelledby="about-what-we-do-heading" className="space-y-space-200">
        <div className="space-y-space-75">
          <RevealHeading
            id="about-what-we-do-heading"
            className="font-heading text-heading-card text-text-primary"
          >
            What does {MERCHANT_INFO.brandName} do and how does it handle spreadsheets?
          </RevealHeading>
          <RevealText delay={0.1} className="font-body text-body-sm leading-relaxed text-text-secondary">
            {MERCHANT_INFO.brandName} cleans messy CSV, TSV, and Excel workbooks deterministically before CRM or database import. Small spreadsheets up to 5 MB stay strictly inside your browser memory, while larger batch jobs run on a FastAPI backend metered in INR credits with zero AI training on customer files.
          </RevealText>
        </div>
        <RevealStaggerGrid className="grid grid-cols-1 gap-space-200 md:grid-cols-3" staggerDelay={0.1}>
          {CAPABILITIES.map((item) => {
            const Icon = item.icon;
            return (
              <RevealStaggerItem
                as="article"
                key={item.title}
                className="glass-surface glass-card-hover rounded-md p-space-300 space-y-space-100"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded border border-outline bg-surface-elevated text-primary">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-title text-title-md text-text-primary">{item.title}</h3>
                <p className="font-body text-body-sm leading-relaxed text-text-secondary">{item.description}</p>
              </RevealStaggerItem>
            );
          })}
        </RevealStaggerGrid>
      </RevealSection>

      <RevealSection
        aria-labelledby="about-standards-heading"
        className="glass-surface rounded-md p-space-300 sm:p-space-400 space-y-space-200"
      >
        <RevealHeading
          id="about-standards-heading"
          className="font-title text-title-lg text-text-primary"
        >
          Our Operating Commitments
        </RevealHeading>
        <ul className="space-y-space-100 font-body text-body-sm text-text-secondary">
          <li className="flex items-start gap-space-100">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              <strong className="text-text-primary">Transparent pricing in INR:</strong> Clear free browser tier, monthly recurring plans (Starter, Pro, Business), and 12-month one-time credit packs processed via Dodo Payments.
            </span>
          </li>
          <li className="flex items-start gap-space-100">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              <strong className="text-text-primary">Zero AI model training on customer files:</strong> Every transformation is deterministic and rule-based, with before-and-after quality scoring so nothing is silently altered.
            </span>
          </li>
          <li className="flex items-start gap-space-100">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              <strong className="text-text-primary">Clear billing &amp; policy controls:</strong> Self-service subscription cancellation, server-side payment reconciliation, and transparent privacy and refund policies.
            </span>
          </li>
        </ul>

        <div className="flex flex-wrap items-center gap-space-100 pt-space-200 border-t border-outline">
          <AppLink
            to="/contact"
            onNavigate={onNavigate}
            className="glass-btn-primary inline-flex min-h-[40px] items-center gap-2 rounded px-space-200 py-space-75 font-label text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>Contact &amp; Support</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </AppLink>
          <AppLink
            to="/pricing"
            onNavigate={onNavigate}
            className="glass-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>View Pricing</span>
          </AppLink>
          <AppLink
            to="/cleaner"
            onNavigate={onNavigate}
            className="glass-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>Open Browser Cleaner</span>
          </AppLink>
          <AppLink
            to="/developers"
            onNavigate={onNavigate}
            className="glass-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>REST API Docs</span>
          </AppLink>
          <AppLink
            to="/refund-policy"
            onNavigate={onNavigate}
            className="glass-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded px-space-200 py-space-75 font-label text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>Refund &amp; Cancellation Policy</span>
          </AppLink>
        </div>
      </RevealSection>
    </div>
  );
};
