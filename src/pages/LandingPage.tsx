import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CalendarCheck,
  CaretDown,
  ChartBar,
  CheckCircle,
  Code,
  Copy,
  DownloadSimple,
  EnvelopeSimple,
  Eraser,
  LockKey,
  Receipt,
  ShieldCheck,
  SlidersHorizontal,
  Sparkle,
  Storefront,
  TextAa,
  UploadSimple,
  UsersThree,
} from '@phosphor-icons/react';
import { formatInrFromPaise, SUBSCRIPTION_PLANS } from '../config/pricing';
import { AppLink, type AppRoute } from '../lib/router';
import { RevealSection } from '../components/motion/RevealSection';
import {
  RevealHeading,
  RevealMedia,
  RevealStaggerGrid,
  RevealStaggerItem,
  RevealText,
} from '../components/motion/ScrollReveal';
import { DataCleaningBackground } from '../components/motion/DataCleaningBackground';

interface LandingPageProps {
  onNavigate: (to: AppRoute) => void;
  onTrySampleFile?: () => void;
}

const FEATURES = [
  {
    icon: Copy,
    toneClass: 'bg-info-tint border-primary/25 text-primary',
    title: 'Exact & Key Deduplication',
    description:
      'Remove duplicate rows safely or merge near-duplicates by email or order ID while keeping a clear conflict audit trail.',
  },
  {
    icon: TextAa,
    toneClass: 'bg-accent-dark border-primary/25 text-accent-light',
    title: 'Spaces & Smart Capitalization',
    description:
      'Trim trailing spaces, collapse extra whitespace, and fix inconsistent casing across names and cities while keeping IDs untouched.',
  },
  {
    icon: CalendarCheck,
    toneClass: 'bg-success-tint border-success/30 text-on-success-tint',
    title: 'Explicit Date Standardization',
    description:
      'Choose Day-first (DD/MM) or Month-first (MM/DD) explicitly so ambiguous dates convert accurately to clean YYYY-MM-DD format.',
  },
  {
    icon: EnvelopeSimple,
    toneClass: 'bg-info-tint border-primary/25 text-primary',
    title: 'Email & Phone Verification',
    description:
      'Validate email syntax, lowercase addresses, and format mobile numbers with +91 or global region rules.',
  },
  {
    icon: Eraser,
    toneClass: 'bg-warning-tint border-warning/30 text-on-warning-tint',
    title: 'Placeholder & Number Checks',
    description:
      'Convert "N/A", "null", and "??" markers to clean blanks and validate quantities or prices against clear numeric bounds.',
  },
  {
    icon: ShieldCheck,
    toneClass: 'bg-success-tint border-success/30 text-on-success-tint',
    title: 'Safe Exports & Audit Receipts',
    description:
      'Preserve leading zeros in ZIP/PIN and SKU codes, block formula injection automatically, and copy or download CSV & XLSX.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    icon: UploadSimple,
    title: 'Upload your spreadsheet',
    description:
      'Drop any CSV, TSV, TXT, or XLSX file—or click Try Sample File to test immediately with messy data.',
  },
  {
    step: '02',
    icon: SlidersHorizontal,
    title: 'Pick a preset or toggle plain rules',
    description:
      'Start with Customer/CRM, Sales & Orders, Inventory, or Quick Tidy, and see exact before-to-after rule previews.',
  },
  {
    step: '03',
    icon: DownloadSimple,
    title: 'Review changes and export',
    description:
      'Inspect highlighted fixes row by row, check your completion receipt, copy to clipboard, or download CSV & XLSX.',
  },
];

const WHO_IT_HELPS = [
  {
    icon: UsersThree,
    role: 'CRM & Marketing Teams',
    useCase: 'Clean subscriber lists, standardize customer names, and catch bad emails before HubSpot or Mailchimp imports.',
  },
  {
    icon: Storefront,
    role: 'E-commerce & Operations',
    useCase: 'Tidy SKU catalogs, protect leading-zero PIN/postal codes, uppercase coupons, and validate order quantities.',
  },
  {
    icon: Receipt,
    role: 'Finance & Accounting',
    useCase: 'Align mixed invoice dates to ISO format, strip sentinel placeholders, and prevent spreadsheet formula risks.',
  },
  {
    icon: Briefcase,
    role: 'Sales & RevOps',
    useCase: 'Merge duplicate lead exports by email or customer ID without overwriting populated fields silently.',
  },
  {
    icon: Code,
    role: 'Developers & Analysts',
    useCase: 'Use identical deterministic cleaning rules locally in browser or automate up to 250 MB batches via REST API.',
  },
];

const FAQ_ITEMS = [
  {
    question: 'Do files under 5 MB leave my browser?',
    answer:
      'No. In Browser Local mode, files up to 5 MB are parsed, cleaned, scored, and exported entirely inside your browser with zero network upload.',
  },
  {
    question: 'How does the deterministic cleaning engine work?',
    answer:
      'Every rule applies predictable, repeatable logic to your columns—no random AI rewrites. Running the same preset on the same spreadsheet always yields the exact same output.',
  },
  {
    question: 'Can I preview every change and save my own presets?',
    answer:
      'Yes. Side-by-Side Compare and Changed Rows views mark fixed cells in emerald green, warnings in amber, and removed or invalid entries in rose. You can also save custom rule combinations to reuse later.',
  },
  {
    question: 'How do you handle ambiguous numeric dates like 03/04/2025?',
    answer:
      'Ambiguous dates are never guessed silently. You confirm Day-first (DD/MM) or Month-first (MM/DD) explicitly before converting valid dates to YYYY-MM-DD.',
  },
  {
    question: 'Does CleanData Studio protect leading zeros and spreadsheet formulas?',
    answer:
      'Yes. Identifier columns like PIN/ZIP codes and SKUs preserve leading zeros in XLSX and CSV exports, and formula-injection protection shields unsafe leading characters (=, +, -, @) while keeping valid +91 phone numbers intact.',
  },
  {
    question: 'When should I use Server Processing & how are credits billed?',
    answer:
      'Use Server mode via FastAPI for large files over 5 MB or automated REST API workflows. 1 credit covers up to 1,000 rows, processed through Dodo Payments subscriptions or 12-month credit packs.',
  },
];

const TRUST_SIGNALS = [
  'CSV · TSV · TXT · XLSX supported',
  'Zero sign-up needed for browser files up to 5 MB',
  'Leading zeros & +91 phone numbers preserved',
  'Formula-injection protection enabled by default',
];

// Precomputed from fixtures/messy_customers.csv with the built-in sales_orders preset
// and formulaProtection: true so the homepage ships zero cleaner-engine/Excel JS.
// Parity is asserted directly in src/tests/seo.test.ts.
export interface LandingSamplePreview {
  headers: readonly string[];
  originalRows: readonly (readonly string[])[];
  cleanedRows: readonly (readonly string[])[];
  qualityBefore: number;
  qualityAfter: number;
  appliedRules: ReadonlyArray<{ id: string; label: string; recordsAffected: number }>;
  firstCellDiff: { columnIndex: number; columnName: string; before: string; after: string };
}

export const LANDING_SAMPLE_PREVIEW: LandingSamplePreview = {
  headers: ['Full Name', 'Email Address', 'Signup Date', 'Order Total', 'Notes'],
  originalRows: [
    ['  Alice  Johnson ', 'ALICE.JOHNSON@EXAMPLE.COM', '15/03/2025', '120.50', 'VIP customer'],
    ['Bob Smith', 'bob.smith@example.com', '03/04/2025', '', 'Returned item'],
    ['', '', '', '', ''],
    ['  Alice  Johnson ', 'ALICE.JOHNSON@EXAMPLE.COM', '15/03/2025', '120.50', 'VIP customer'],
  ],
  cleanedRows: [
    ['Alice Johnson', 'alice.johnson@example.com', '2025-03-15', '120.50', 'VIP customer'],
    ['Bob Smith', 'bob.smith@example.com', '2025-04-03', '', 'Returned item'],
    ['Carol Lee', '', '2025-03-20', '89.00', "=CMD('calc')"],
    ['Dave Patel', 'dave@company.org', '2025-03-22', '', '+1+1 formula risk'],
  ],
  qualityBefore: 55,
  qualityAfter: 73.3,
  appliedRules: [
    { id: 'remove_empty_rows', label: 'Remove Empty Rows', recordsAffected: 1 },
    { id: 'trim_whitespace', label: 'Trim Whitespace', recordsAffected: 2 },
    { id: 'placeholder_to_null', label: 'Placeholder-to-Null Cleanup', recordsAffected: 2 },
    { id: 'normalize_emails', label: 'Normalize & Validate Emails', recordsAffected: 3 },
  ],
  firstCellDiff: {
    columnIndex: 0,
    columnName: 'Full Name',
    before: '  Alice  Johnson ',
    after: 'Alice Johnson',
  },
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  onTrySampleFile,
}) => {
  const [previewMode, setPreviewMode] = useState<'after' | 'before'>('after');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const previewColumns = LANDING_SAMPLE_PREVIEW.headers.slice(0, 4);
  const rowsToShow =
    previewMode === 'after'
      ? LANDING_SAMPLE_PREVIEW.cleanedRows
      : LANDING_SAMPLE_PREVIEW.originalRows;

  const firstCellDiff = LANDING_SAMPLE_PREVIEW.firstCellDiff;
  const appliedRulesSummary = LANDING_SAMPLE_PREVIEW.appliedRules;

  const rawCompareLines = useMemo(
    () =>
      LANDING_SAMPLE_PREVIEW.originalRows.slice(0, 3).map((r, idx) => ({
        rowNumber: idx + 1,
        text: r.slice(0, 4).map((c) => (c === '' ? '(empty)' : c)).join(' · '),
        hasIssue: r.some((c) => c === '' || c === 'invalid-email' || /^\s|\s$/.test(c)),
      })),
    [],
  );

  const cleanedCompareLines = useMemo(
    () =>
      LANDING_SAMPLE_PREVIEW.cleanedRows.slice(0, 3).map((r, idx) => ({
        rowNumber: idx + 1,
        text: r.slice(0, 4).map((c) => (c === '' ? '(empty)' : c)).join(' · '),
      })),
    [],
  );

  const handleSampleTrigger = () => {
    if (onTrySampleFile) {
      onTrySampleFile();
    } else {
      onNavigate('/cleaner');
    }
  };

  return (
    <div className="relative">
      {/* 1. Hero Section: Clear Value Prop + Two Focused CTAs + Live Interactive Sample Preview */}
      <section
        aria-labelledby="hero-heading"
        className="relative overflow-hidden pt-space-500 pb-space-700 px-space-200 lg:px-space-400"
      >
        <DataCleaningBackground />

        <div className="relative z-10 mx-auto max-w-[1200px]">
          <div className="mx-auto max-w-[740px] text-center flex flex-col items-center gap-space-200">
            <p className="inline-flex items-center gap-space-75 border border-outline bg-surface px-space-200 py-space-50 rounded-md shadow-xs caption-3 text-accent-light">
              <Sparkle size={14} weight="fill" className="text-primary shrink-0" aria-hidden="true" />
              <span>Deterministic spreadsheet cleaner · Browser &amp; REST API</span>
            </p>

            <RevealHeading
              as="h1"
              id="hero-heading"
              immediate
              delay={0.04}
              className="heading-1 hero-heading-gradient"
            >
              Clean messy spreadsheets before import.
            </RevealHeading>

            <RevealText immediate delay={0.12} className="max-w-[660px] body-3 text-text-secondary sm:text-lg">
              Fix duplicates, messy formatting, invalid values and spreadsheet errors in minutes. Preview every change before downloading.
            </RevealText>

            <RevealText
              as="div"
              immediate
              delay={0.18}
              className="pt-space-100 flex flex-wrap items-center justify-center gap-space-100"
            >
              <AppLink
                to="/cleaner"
                onNavigate={onNavigate}
                className="glass-btn-primary inline-flex min-h-[46px] items-center justify-center gap-space-75 rounded-lg px-space-300 py-space-100 button-md whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span>Start Cleaning Free</span>
                <ArrowRight size={16} weight="bold" aria-hidden="true" />
              </AppLink>

              <button
                type="button"
                onClick={handleSampleTrigger}
                className="glass-btn-secondary inline-flex min-h-[46px] items-center justify-center gap-space-75 rounded-lg px-space-300 py-space-100 button-md whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ChartBar size={16} weight="duotone" className="text-primary" aria-hidden="true" />
                <span>Try Sample File</span>
              </button>
            </RevealText>

            <p className="inline-flex flex-wrap items-center justify-center gap-space-75 caption-2 text-text-secondary pt-space-50">
              <ShieldCheck size={16} weight="fill" className="text-success shrink-0" aria-hidden="true" />
              <span>
                <strong>Your file is processed locally in your browser.</strong> No account needed for files up to 5 MB.
              </span>
            </p>

            {/* Concrete Capability & Trust Bar */}
            <ul className="mt-space-100 flex flex-wrap items-center justify-center gap-x-space-300 gap-y-space-75 border-t border-outline pt-space-200 caption-4 text-text-muted">
              {TRUST_SIGNALS.map((signal) => (
                <li key={signal} className="inline-flex items-center gap-space-50">
                  <CheckCircle size={14} weight="fill" className="text-primary shrink-0" aria-hidden="true" />
                  <span>{signal}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Authentic Interactive Product Preview Card */}
          <RevealMedia
            id="product-preview"
            immediate
            delay={0.24}
            className="mx-auto mt-space-500 max-w-[1200px] glass-surface-elevated rounded-xl overflow-hidden"
          >
            <div className="bg-background-secondary border-b border-outline px-space-200 py-space-100 flex flex-wrap items-center justify-between gap-space-100">
              <div className="flex items-center gap-space-100">
                <span className="font-mono text-xs font-medium text-text-primary">
                  messy_customers.csv
                </span>
                <span className="font-mono text-xs text-text-muted tabular-nums">
                  Quality{' '}
                  <span className="text-text-secondary">
                    {LANDING_SAMPLE_PREVIEW.qualityBefore}
                  </span>{' '}
                  →{' '}
                  <span className="font-semibold text-on-success-tint">
                    {LANDING_SAMPLE_PREVIEW.qualityAfter}/100
                  </span>
                </span>
              </div>

              <div
                className="glass-segmented inline-flex rounded-lg p-1"
                role="tablist"
                aria-label="Preview dataset view"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewMode === 'before'}
                  onClick={() => setPreviewMode('before')}
                  className={`rounded-md px-space-100 py-space-50 button-sm transition-colors duration-200 cursor-pointer ${
                    previewMode === 'before'
                      ? 'bg-surface text-text-primary shadow-xs'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                >
                  Original input
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewMode === 'after'}
                  onClick={() => setPreviewMode('after')}
                  className={`rounded-md px-space-100 py-space-50 button-sm transition-colors duration-200 cursor-pointer ${
                    previewMode === 'after'
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                >
                  Cleaned output
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left 8 Cols: High-Readability Spreadsheet Table */}
              <div className="lg:col-span-8 overflow-x-auto border-b lg:border-b-0 lg:border-r border-outline bg-surface">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-background-secondary border-b border-outline">
                    <tr>
                      <th className="w-10 px-space-100 py-space-100 border-r border-outline text-center font-mono text-xs text-text-muted">
                        #
                      </th>
                      {previewColumns.map((h) => (
                        <th
                          key={h}
                          className="px-space-200 py-space-100 border-r border-outline last:border-r-0 title-5 text-text-primary whitespace-nowrap"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline">
                    {rowsToShow.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-surface-elevated transition-colors duration-150">
                        <td className="px-space-100 py-space-75 border-r border-outline text-center bg-surface-elevated font-mono text-xs text-text-muted tabular-nums">
                          {rIdx + 1}
                        </td>
                        {previewColumns.map((_, cIdx) => {
                          const cell = row[cIdx] ?? '';
                          const origCell = LANDING_SAMPLE_PREVIEW.originalRows[rIdx]?.[cIdx] ?? '';
                          const isChangedInAfter = previewMode === 'after' && cell !== origCell;
                          const isDefectiveInBefore =
                            previewMode === 'before' &&
                            (cell === 'invalid-email' || /^\s|\s$/.test(cell) || cell === '');

                          return (
                            <td
                              key={cIdx}
                              className={`max-w-[190px] truncate px-space-200 py-space-75 border-r border-outline last:border-r-0 font-mono text-xs whitespace-nowrap ${
                                isChangedInAfter
                                  ? 'bg-success-tint text-on-success-tint font-medium'
                                  : isDefectiveInBefore
                                  ? 'bg-error-tint text-on-error-tint'
                                  : 'text-text-secondary'
                              }`}
                            >
                              {cell === '' ? (
                                <span className="italic text-text-muted">empty</span>
                              ) : (
                                cell
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Right 4 Cols: Applied Rules & Cell Change Callout */}
              <div className="lg:col-span-4 bg-background-secondary p-space-200 flex flex-col justify-between gap-space-200">
                <div className="flex flex-col gap-space-100">
                  <div className="flex items-center justify-between gap-space-75">
                    <span className="caption-3 text-text-secondary uppercase tracking-wider">
                      Automatic fixes applied
                    </span>
                    <span className="font-mono text-xs font-semibold text-on-success-tint">
                      Fixed preview
                    </span>
                  </div>

                  {appliedRulesSummary.map((op) => (
                    <div
                      key={op.id}
                      className="p-space-100 rounded-lg bg-surface border border-outline flex items-center justify-between gap-space-100"
                    >
                      <span className="title-5 text-text-primary truncate">{op.label}</span>
                      <span className="font-mono text-xs font-semibold text-on-success-tint tabular-nums shrink-0">
                        {op.recordsAffected} fixed
                      </span>
                    </div>
                  ))}
                </div>

                {firstCellDiff && (
                  <div className="p-space-100 rounded-lg bg-surface border border-outline flex flex-col gap-space-75">
                    <span className="caption-4 text-text-secondary">
                      Sample fix · {firstCellDiff.columnName}
                    </span>
                    <div className="flex flex-wrap items-center justify-between gap-space-75 font-mono text-xs">
                      <span className="text-on-error-tint bg-error-tint px-space-75 py-space-25 rounded truncate max-w-[130px] line-through">
                        {firstCellDiff.before || '(empty)'}
                      </span>
                      <ArrowRight size={14} className="text-text-muted shrink-0" aria-hidden="true" />
                      <span className="text-on-success-tint bg-success-tint px-space-75 py-space-25 rounded truncate max-w-[130px] font-medium">
                        {firstCellDiff.after || '(empty)'}
                      </span>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSampleTrigger}
                  className="inline-flex items-center justify-between button-sm text-primary hover:text-accent-light cursor-pointer transition-colors"
                >
                  <span>Open this sample in Step 2 cleaner</span>
                  <ArrowRight size={14} weight="bold" aria-hidden="true" />
                </button>
              </div>
            </div>
          </RevealMedia>
        </div>
      </section>

      {/* 2. Before vs After Visual Comparison */}
      <RevealSection
        id="problem-solution"
        aria-labelledby="compare-heading"
        className="py-space-700 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-[680px] mb-space-400 flex flex-col gap-space-100">
            <RevealHeading id="compare-heading" className="heading-2 text-text-primary">
              See every fix before you export
            </RevealHeading>
            <RevealText delay={0.1} className="body-3 text-text-secondary">
              Compare your original spreadsheet rows alongside the cleaned output. Fixed cells highlight in green, review items in amber, and invalid entries in rose.
            </RevealText>
          </div>

          <RevealStaggerGrid className="grid grid-cols-1 lg:grid-cols-2 gap-space-300" staggerDelay={0.1}>
            <RevealStaggerItem className="glass-surface rounded-xl p-space-200 sm:p-space-300 flex flex-col gap-space-200">
              <div className="px-space-200 py-space-100 rounded-lg bg-error-tint border border-error/25 flex items-center justify-between">
                <span className="title-4 text-text-primary">Before cleaning (Original export)</span>
                <span className="font-mono text-xs font-semibold text-on-error-tint tabular-nums">
                  Health {LANDING_SAMPLE_PREVIEW.qualityBefore}/100
                </span>
              </div>
              <div className="font-mono text-xs flex flex-col gap-space-100">
                {rawCompareLines.map((line) => (
                  <div
                    key={line.rowNumber}
                    className={`p-space-100 rounded-lg border truncate ${
                      line.hasIssue
                        ? 'bg-error-tint/70 border-error/25 text-on-error-tint'
                        : 'bg-background-secondary border-outline text-text-secondary'
                    }`}
                  >
                    {line.rowNumber} | {line.text}
                  </div>
                ))}
              </div>
            </RevealStaggerItem>

            <RevealStaggerItem className="glass-card-pro rounded-xl p-space-200 sm:p-space-300 flex flex-col gap-space-200">
              <div className="px-space-200 py-space-100 rounded-lg bg-success-tint border border-success/30 flex items-center justify-between">
                <span className="title-4 text-text-primary">After cleaning (Import-ready)</span>
                <span className="font-mono text-xs font-semibold text-on-success-tint tabular-nums">
                  Health {LANDING_SAMPLE_PREVIEW.qualityAfter}/100
                </span>
              </div>
              <div className="font-mono text-xs flex flex-col gap-space-100">
                {cleanedCompareLines.map((line) => (
                  <div
                    key={line.rowNumber}
                    className="p-space-100 rounded-lg bg-success-tint/60 border border-success/25 text-on-success-tint truncate font-medium"
                  >
                    {line.rowNumber} | {line.text}
                  </div>
                ))}
              </div>
            </RevealStaggerItem>
          </RevealStaggerGrid>
        </div>
      </RevealSection>

      {/* 3. How It Works (3 Clear Steps) */}
      <RevealSection
        id="how-it-works"
        aria-labelledby="workflow-heading"
        className="py-space-700 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-[700px] mb-space-400 flex flex-col gap-space-100">
            <RevealHeading id="workflow-heading" className="heading-2 text-text-primary">
              Three simple steps from messy file to ready export
            </RevealHeading>
            <RevealText delay={0.1} className="body-3 text-text-secondary">
              No formulas, scripts, or manual copy-pasting required. Inspect issues automatically, apply a smart preset or toggle plain-English rules, and download when satisfied.
            </RevealText>
          </div>

          <RevealStaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-space-300" staggerDelay={0.09}>
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon;
              return (
                <RevealStaggerItem
                  as="article"
                  key={item.step}
                  className="glass-surface glass-card-hover rounded-xl p-space-300 flex flex-col justify-between gap-space-200"
                >
                  <div className="space-y-space-100">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-primary">
                        Step {item.step}
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-outline bg-info-tint text-primary">
                        <Icon size={18} weight="duotone" aria-hidden="true" />
                      </div>
                    </div>
                    <h3 className="title-2 text-text-primary">{item.title}</h3>
                    <p className="body-6 text-text-secondary">{item.description}</p>
                  </div>
                </RevealStaggerItem>
              );
            })}
          </RevealStaggerGrid>
        </div>
      </RevealSection>

      {/* 4. 6 Core Capabilities */}
      <RevealSection
        id="features"
        aria-labelledby="benefits-heading"
        className="py-space-700 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-[720px] mb-space-500 flex flex-col gap-space-100">
            <RevealHeading id="benefits-heading" className="heading-2 text-text-primary">
              Everything needed to clean spreadsheets safely
            </RevealHeading>
            <RevealText delay={0.1} className="body-3 text-text-secondary">
              Deterministic rules clean CSV, TSV, TXT, and XLSX spreadsheets cleanly without unpredictable AI hallucinations—available right in the{' '}
              <AppLink to="/cleaner" onNavigate={onNavigate} className="text-primary font-medium hover:underline">
                browser cleaner
              </AppLink>{' '}
              or via our{' '}
              <AppLink to="/developers" onNavigate={onNavigate} className="text-primary font-medium hover:underline">
                FastAPI REST API
              </AppLink>
              .
            </RevealText>
          </div>

          <RevealStaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-space-200" staggerDelay={0.08}>
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <RevealStaggerItem
                  as="article"
                  key={feature.title}
                  className="glass-surface glass-card-hover rounded-xl p-space-300 flex flex-col gap-space-200"
                >
                  <div
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center ${feature.toneClass}`}
                  >
                    <Icon size={20} weight="duotone" aria-hidden="true" />
                  </div>
                  <div className="flex flex-col gap-space-75">
                    <h3 className="title-3 text-text-primary">{feature.title}</h3>
                    <p className="body-6 text-text-secondary">{feature.description}</p>
                  </div>
                </RevealStaggerItem>
              );
            })}
          </RevealStaggerGrid>
        </div>
      </RevealSection>

      {/* 5. Who It Helps (5 Audiences) */}
      <RevealSection
        id="audiences"
        aria-labelledby="audiences-heading"
        className="py-space-700 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-[680px] mb-space-400 flex flex-col gap-space-100">
            <RevealHeading id="audiences-heading" className="heading-2 text-text-primary">
              Built for teams working with real-world CSV &amp; Excel exports
            </RevealHeading>
            <RevealText delay={0.1} className="body-3 text-text-secondary">
              Column-aware presets adapt cleaning rules automatically so each workflow protects important codes while fixing formatting errors.
            </RevealText>
          </div>

          <RevealStaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-space-200" staggerDelay={0.07}>
            {WHO_IT_HELPS.map((item) => {
              const Icon = item.icon;
              return (
                <RevealStaggerItem
                  as="article"
                  key={item.role}
                  className="glass-surface rounded-xl p-space-200 flex flex-col gap-space-100"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-outline bg-surface-elevated text-primary">
                    <Icon size={18} weight="duotone" aria-hidden="true" />
                  </div>
                  <h3 className="title-4 text-text-primary">{item.role}</h3>
                  <p className="caption-2 text-text-secondary leading-relaxed">{item.useCase}</p>
                </RevealStaggerItem>
              );
            })}
          </RevealStaggerGrid>
        </div>
      </RevealSection>

      {/* 6. Explicit Privacy & Two-Mode Architecture */}
      <RevealSection
        id="privacy"
        aria-labelledby="privacy-heading"
        className="py-space-600 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto glass-surface rounded-xl p-space-300 sm:p-space-500">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-300 items-center">
            <div className="lg:col-span-5 space-y-space-100">
              <div className="inline-flex items-center gap-space-75 text-on-success-tint font-label text-label-sm">
                <LockKey size={16} weight="duotone" aria-hidden="true" />
                <span>Explicit Processing Transparency</span>
              </div>
              <RevealHeading id="privacy-heading" className="heading-3 text-text-primary">
                Browser privacy by default, Server scale when needed
              </RevealHeading>
              <p className="body-6 text-text-secondary">
                CleanData Studio never claims server jobs happen locally or uploads browser-local files in the background. You always see which mode is active.
              </p>
              <div className="pt-space-50">
                <AppLink
                  to="/privacy"
                  onNavigate={onNavigate}
                  className="inline-flex items-center gap-1.5 button-sm text-primary hover:underline"
                >
                  <span>Read our Privacy Policy</span>
                  <ArrowRight size={14} weight="bold" aria-hidden="true" />
                </AppLink>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-space-200">
              <div className="rounded-xl border border-success/30 bg-success-tint p-space-200 space-y-space-75">
                <p className="title-4 text-text-primary">Browser Local Mode (Free, ≤5 MB)</p>
                <p className="caption-2 text-on-success-tint font-medium">
                  Your file is processed locally in your browser.
                </p>
                <p className="caption-2 text-text-secondary">
                  Zero network upload, zero account required, instant inline cell edits, and local CSV/XLSX downloads.
                </p>
              </div>
              <div className="rounded-xl border border-primary/25 bg-info-tint p-space-200 space-y-space-75">
                <p className="title-4 text-text-primary">Server API Mode (FastAPI, up to 250 MB)</p>
                <p className="caption-2 text-accent-light font-medium">
                  Your file is processed securely through CleanData Studio&apos;s server processing workflow.
                </p>
                <p className="caption-2 text-text-secondary">
                  Runs the identical deterministic rule engine with 24-hour automatic input deletion and signed downloads.
                </p>
              </div>
            </div>
          </div>
        </div>
      </RevealSection>

      {/* 7. Transparent INR Pricing */}
      <RevealSection
        id="pricing"
        aria-labelledby="pricing-heading"
        className="py-space-700 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto flex flex-col gap-space-400">
          <div className="flex flex-col gap-space-200 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-[680px] flex flex-col gap-space-100">
              <RevealHeading id="pricing-heading" className="heading-3 text-text-primary">
                Simple, predictable INR pricing
              </RevealHeading>
              <RevealText delay={0.1} className="body-3 text-text-secondary">
                Clean files under 5 MB free in your browser, or run larger server &amp; API jobs with transparent credits.
              </RevealText>
            </div>
            <AppLink
              to="/pricing"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-space-75 button-sm text-primary hover:underline whitespace-nowrap shrink-0"
            >
              <span>Open credit estimator</span>
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </AppLink>
          </div>

          <RevealStaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-200" staggerDelay={0.08}>
            {SUBSCRIPTION_PLANS.map((plan) => (
              <RevealStaggerItem
                as="article"
                key={plan.id}
                className={`rounded-xl p-space-300 flex flex-col justify-between gap-space-300 h-full glass-card-hover ${
                  plan.highlighted ? 'glass-card-pro' : 'glass-surface'
                }`}
              >
                <div className="flex flex-col gap-space-100">
                  <div className="flex items-center justify-between gap-space-75">
                    <h3 className="title-2 text-text-primary">{plan.name}</h3>
                    {plan.highlighted && (
                      <span className="px-space-100 py-space-25 rounded bg-accent-dark border border-primary/25 text-accent-light caption-3">
                        Popular
                      </span>
                    )}
                  </div>
                  <p
                    className={`font-mono text-2xl font-bold tabular-nums ${
                      plan.highlighted ? 'text-primary' : 'text-text-primary'
                    }`}
                  >
                    {formatInrFromPaise(plan.monthlyPricePaise)}{' '}
                    <span className="body-6 font-sans font-normal text-text-muted">/ month</span>
                  </p>
                  <p className="body-6 text-text-secondary">{plan.audience}</p>

                  <ul className="space-y-space-75 pt-space-100 caption-2 text-text-secondary">
                    {plan.features.slice(0, 3).map((feat) => (
                      <li key={feat} className="flex items-start gap-space-75">
                        <CheckCircle
                          size={15}
                          weight="fill"
                          className="mt-0.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>{feat.replace(/-/g, ' ')}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <AppLink
                  to={plan.id === 'free' ? '/cleaner' : '/pricing'}
                  onNavigate={onNavigate}
                  className={`w-full text-center px-space-100 py-space-75 rounded-lg button-sm whitespace-nowrap shrink-0 ${
                    plan.highlighted ? 'glass-btn-primary' : 'glass-btn-secondary'
                  }`}
                >
                  {plan.id === 'free' ? 'Start Cleaning Free' : `Choose ${plan.name}`}
                </AppLink>
              </RevealStaggerItem>
            ))}
          </RevealStaggerGrid>
        </div>
      </RevealSection>

      {/* 8. FAQ Accordion */}
      <RevealSection id="faq" aria-labelledby="faq-heading" className="py-space-700 px-space-200 lg:px-space-400">
        <div className="max-w-[780px] mx-auto flex flex-col gap-space-300">
          <RevealHeading id="faq-heading" className="heading-3 text-text-primary">
            Frequently asked questions
          </RevealHeading>

          <RevealStaggerGrid className="flex flex-col gap-space-100" staggerDelay={0.07}>
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <RevealStaggerItem
                  as="article"
                  key={item.question}
                  className="glass-surface rounded-xl p-space-200"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full title-3 text-text-primary flex items-center justify-between gap-space-100 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
                  >
                    <span>{item.question}</span>
                    <CaretDown
                      size={18}
                      weight="bold"
                      className={`shrink-0 text-text-muted transition-transform duration-250 ${
                        isOpen ? 'rotate-180 text-primary' : 'rotate-0'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <p className={isOpen ? 'body-6 text-text-secondary mt-space-100' : 'hidden'}>
                    {item.answer}
                  </p>
                </RevealStaggerItem>
              );
            })}
          </RevealStaggerGrid>

          <div className="mt-space-200 grid grid-cols-1 sm:grid-cols-2 gap-space-200">
            <AppLink
              to="/guides/clean-messy-excel-data"
              onNavigate={onNavigate}
              className="glass-surface glass-card-hover rounded-xl p-space-200 flex items-center justify-between gap-space-100"
            >
              <div className="space-y-space-25">
                <p className="title-4 text-text-primary">How to clean messy Excel data before import</p>
                <p className="caption-2 text-text-secondary">8-step walkthrough with a downloadable sample CSV.</p>
              </div>
              <ArrowRight size={16} weight="bold" className="text-primary shrink-0" aria-hidden="true" />
            </AppLink>
            <AppLink
              to="/compare/browser-csv-cleaning-tools"
              onNavigate={onNavigate}
              className="glass-surface glass-card-hover rounded-xl p-space-200 flex items-center justify-between gap-space-100"
            >
              <div className="space-y-space-25">
                <p className="title-4 text-text-primary">Compare browser-based CSV cleaning tools</p>
                <p className="caption-2 text-text-secondary">Privacy, file limits, formats, diffs, and formula safety.</p>
              </div>
              <ArrowRight size={16} weight="bold" className="text-primary shrink-0" aria-hidden="true" />
            </AppLink>
          </div>
        </div>
      </RevealSection>

      {/* 9. Final CTA */}
      <RevealSection
        id="get-started"
        aria-labelledby="final-cta-heading"
        className="py-space-700 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1000px] mx-auto glass-surface-elevated rounded-2xl py-space-600 px-space-300 sm:px-space-600 text-center flex flex-col items-center gap-space-200">
          <RevealHeading id="final-cta-heading" className="heading-2 max-w-[680px] text-text-primary">
            Clean your spreadsheet in minutes—before import errors happen
          </RevealHeading>
          <RevealText delay={0.1} className="max-w-[580px] body-3 text-text-secondary">
            Upload your CSV, TSV, TXT, or XLSX file right in your browser or test with our built-in sample dataset.
          </RevealText>
          <div className="mt-space-100 flex flex-wrap items-center justify-center gap-space-100">
            <AppLink
              to="/cleaner"
              onNavigate={onNavigate}
              className="glass-btn-primary inline-flex min-h-[46px] items-center justify-center gap-space-75 px-space-300 py-space-100 rounded-lg button-md"
            >
              <span>Start Cleaning Free</span>
              <ArrowRight size={16} weight="bold" aria-hidden="true" />
            </AppLink>
            <button
              type="button"
              onClick={handleSampleTrigger}
              className="glass-btn-secondary inline-flex min-h-[46px] items-center justify-center gap-space-75 px-space-300 py-space-100 rounded-lg button-md cursor-pointer"
            >
              <span>Try Sample File</span>
            </button>
          </div>
        </div>
      </RevealSection>
    </div>
  );
};
