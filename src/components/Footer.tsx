import React from 'react';
import { MERCHANT_INFO } from '../config/merchant';
import { AppLink, type AppRoute } from '../lib/router';

interface FooterProps {
  onNavigate: (to: AppRoute) => void;
}

const LINK_CLASS =
  'rounded-sm py-space-25 text-text-muted transition-colors duration-200 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="relative z-10 border-t border-outline bg-surface py-space-500 px-space-200 lg:px-space-400">
      <div className="mx-auto max-w-[1200px] space-y-space-400">
        <div className="grid grid-cols-1 gap-space-400 md:grid-cols-12">
          <div className="space-y-space-100 md:col-span-5">
            <AppLink
              to="/"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-space-100 rounded-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <img
                src="/favicon.svg"
                alt="CleanData Studio logo"
                width={24}
                height={24}
                className="w-space-300 h-space-300 rounded-sm object-cover"
              />
              <span className="font-label text-label-md text-text-secondary">
                {MERCHANT_INFO.brandName}
              </span>
            </AppLink>
            <p className="max-w-sm font-body text-body-sm text-text-muted leading-relaxed">
              Deterministic CSV and Excel data cleaning workbench and REST API. Browser cleaning runs locally without server uploads.
            </p>
            <p className="font-caption text-caption text-text-muted">
              Support:{' '}
              <a
                href={`mailto:${MERCHANT_INFO.supportEmail}`}
                className="font-medium text-primary hover:text-accent-light hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
              >
                {MERCHANT_INFO.supportLabel}
              </a>
              {' · '}
              <span className="font-mono text-text-secondary">{MERCHANT_INFO.supportEmail}</span>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-space-300 sm:grid-cols-3 md:col-span-7">
            <nav aria-label="Product navigation" className="flex flex-col gap-space-50 font-body text-body-sm">
              <p className="font-label text-label-sm text-text-primary pb-space-50">Product</p>
              <AppLink to="/cleaner" onNavigate={onNavigate} className={LINK_CLASS}>
                Data cleaner
              </AppLink>
              <AppLink to="/pricing" onNavigate={onNavigate} className={LINK_CLASS}>
                Pricing
              </AppLink>
              <AppLink to="/developers" onNavigate={onNavigate} className={LINK_CLASS}>
                API documentation
              </AppLink>
              <AppLink to="/dashboard" onNavigate={onNavigate} className={LINK_CLASS}>
                Dashboard
              </AppLink>
            </nav>

            <nav aria-label="Company navigation" className="flex flex-col gap-space-50 font-body text-body-sm">
              <p className="font-label text-label-sm text-text-primary pb-space-50">Resources &amp; Company</p>
              <AppLink to="/guides/clean-messy-excel-data" onNavigate={onNavigate} className={LINK_CLASS}>
                Excel cleaning guide
              </AppLink>
              <AppLink to="/compare/browser-csv-cleaning-tools" onNavigate={onNavigate} className={LINK_CLASS}>
                Compare CSV tools
              </AppLink>
              <AppLink to="/about" onNavigate={onNavigate} className={LINK_CLASS}>
                About us
              </AppLink>
              <AppLink to="/contact" onNavigate={onNavigate} className={LINK_CLASS}>
                Contact us
              </AppLink>
            </nav>

            <nav
              aria-label="Legal navigation"
              className="flex flex-col gap-space-50 font-body text-body-sm col-span-2 sm:col-span-1"
            >
              <p className="font-label text-label-sm text-text-primary pb-space-50">
                Legal &amp; Policies
              </p>
              <AppLink to="/privacy" onNavigate={onNavigate} className={LINK_CLASS}>
                Privacy policy
              </AppLink>
              <AppLink to="/terms" onNavigate={onNavigate} className={LINK_CLASS}>
                Terms of service
              </AppLink>
              <AppLink to="/refund-policy" onNavigate={onNavigate} className={LINK_CLASS}>
                Refund &amp; cancellation
              </AppLink>
            </nav>
          </div>
        </div>

        <div className="flex flex-col gap-space-100 border-t border-outline pt-space-200 font-caption text-caption text-text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} {MERCHANT_INFO.brandName}. All rights reserved.
          </p>
          <p className="font-mono text-mono-sm text-text-muted">{MERCHANT_INFO.websiteHost}</p>
        </div>
      </div>
    </footer>
  );
};
