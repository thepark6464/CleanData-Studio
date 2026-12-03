import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  CaretDown,
  CheckCircle,
  Copy,
  DownloadSimple,
  EnvelopeSimple,
  Eraser,
  ShieldCheck,
  SlidersHorizontal,
  Sparkle,
  TextAa,
  UploadSimple,
} from '@phosphor-icons/react';
import {
  buildDefaultOperations,
  parseCsvBuffer,
  runCleaningPipeline,
} from '../lib/cleaner';
import messyCustomersFixture from '../../fixtures/messy_customers.csv?raw';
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
import { TaglineReveal } from '../components/motion/TaglineReveal';
import { DataCleaningBackground } from '../components/motion/DataCleaningBackground';

interface LandingPageProps {
  onNavigate: (to: AppRoute) => void;
}

const BENEFITS = [
  {
    icon: Eraser,
    accentClass: 'bg-sky-500/15 border-sky-400/30 text-accent-light',
    title: 'Zero silent data loss',
    description:
      'Flag empty cells and sentinel markers, apply deterministic fills, or drop incomplete rows with a complete change log.',
  },
  {
    icon: Copy,
    accentClass: 'bg-indigo-500/15 border-indigo-400/30 text-indigo-300',
    title: 'Exact and key deduplication',
    description:
      'Merge duplicate records deterministically across email or order keys and review every dropped row before exporting.',
  },
  {
    icon: EnvelopeSimple,
    accentClass: 'bg-violet-500/15 border-violet-400/30 text-violet-300',
    title: 'Verified contacts ready for CRM',
    description:
      'Validate email syntax, normalize casing, and format mobile numbers while preserving +91 international codes.',
  },
  {
    icon: CalendarCheck,
    accentClass: 'bg-emerald-500/15 border-emerald-400/30 text-on-success-tint',
    title: 'Explicit date and injection safety',
    description:
      'Confirm day or month order before converting to ISO dates and guard leading spreadsheet formulas automatically.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    icon: UploadSimple,
    accentText: 'text-accent-light',
    title: 'Drop your spreadsheet',
    description:
      'Load CSV, TSV, or Excel files up to 5 MB right inside browser memory to inspect delimiters, encoding, and column issues.',
  },
  {
    step: '02',
    icon: SlidersHorizontal,
    accentText: 'text-indigo-300',
    title: 'Configure deterministic rules',
    description:
      'Pick deduplication keys, date parsing order, contact formatting, and missing value behavior with live cell previews.',
  },
  {
    step: '03',
    icon: DownloadSimple,
    accentText: 'text-violet-300',
    title: 'Export or scale via API',
    description:
      'Download formula guarded CSV or Excel outputs locally, or run larger batches through the identical FastAPI engine.',
  },
];

const FAQ_ITEMS = [
  {
    question: 'Do files under 5 MB leave my browser?',
    answer:
      'No. In Studio mode, files up to 5 MB are parsed, cleaned, scored, and exported entirely inside browser memory with zero network upload.',
  },
  {
    question: 'How does the deterministic cleaning engine work?',
    answer:
      'Every rule applies predictable, repeatable logic to your columns. Running the same rule set on the same dataset always yields identical outputs across browser and FastAPI modes.',
  },
  {
    question: 'Can I review and edit cells before downloading?',
    answer:
      'Yes. Modified cells highlight in crisp cyan glass so you can compare original and cleaned values, edit individual cells inline, or undo rules before export.',
  },
  {
    question: 'How do you handle ambiguous numeric dates like 03/04/2025?',
    answer:
      'Ambiguous dates are never guessed silently. You confirm day first or month first explicitly before normalization converts valid dates to ISO format.',
  },
  {
    question: 'What protects exports from spreadsheet formula injection?',
    answer:
      'Formula protection stays active by default and guards leading equals, plus, minus, at, tab, and carriage return characters across CSV and XLSX files without corrupting valid +91 numbers.',
  },
  {
    question: 'How are billing and API credits calculated?',
    answer:
      'Subscriptions and credit packs are processed securely via Dodo Payments. One credit covers up to 1,000 server rows; monthly subscription credits are used before purchased credit packs valid for 12 months.',
  },
];

const RISK_REVERSALS = [
  'Free browser tier with no credit card required',
  'Datasets under 5 MB stay strictly on your device',
  'Cancel monthly plans anytime with 12 month credit packs',
];

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const [previewMode, setPreviewMode] = useState<'after' | 'before'>('after');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Real deterministic computation on the golden fixture
  const samplePreview = useMemo(() => {
    const bytes = new TextEncoder().encode(messyCustomersFixture);
    const inspection = parseCsvBuffer(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      'messy_customers.csv',
    );
    const ops = buildDefaultOperations(inspection).map((op) =>
      op.id === 'trim_whitespace'
        ? { ...op, enabled: true, params: { columns: [], collapseInternal: true } }
        : op,
    );
    const result = runCleaningPipeline(inspection, ops, { formulaProtection: true });
    return { inspection, result };
  }, []);

  const previewColumns = samplePreview.result.headers.slice(0, 4);
  const rowsToShow =
    previewMode === 'after'
      ? samplePreview.result.rows.slice(0, 4)
      : samplePreview.inspection.rows.slice(0, 4);

  const firstCellDiff = useMemo(() => {
    for (const diff of samplePreview.result.diffRows) {
      if (diff.status === 'modified' && diff.cellChanges.length > 0) {
        return diff.cellChanges[0];
      }
    }
    return null;
  }, [samplePreview]);

  const appliedRulesSummary = useMemo(
    () =>
      samplePreview.result.report.operationsApplied
        .filter((op) => op.recordsAffected > 0)
        .slice(0, 3),
    [samplePreview],
  );

  const rawCompareLines = useMemo(
    () =>
      samplePreview.inspection.rows.slice(0, 3).map((r, idx) => ({
        rowNumber: idx + 1,
        text: r.slice(0, 4).map((c) => (c === '' ? '(empty)' : c)).join(' | '),
        hasIssue: r.some((c) => c === '' || c === 'invalid-email' || /^\s|\s$/.test(c)),
      })),
    [samplePreview],
  );

  const cleanedCompareLines = useMemo(
    () =>
      samplePreview.result.rows.slice(0, 3).map((r, idx) => ({
        rowNumber: idx + 1,
        text: r.slice(0, 4).map((c) => (c === '' ? '(empty)' : c)).join(' | '),
      })),
    [samplePreview],
  );

  return (
    <div className="relative">
      {/* 1. Hero Section: One Offer, One Audience, One Primary Action + Glass Workbench Preview */}
      <section
        aria-labelledby="hero-heading"
        className="relative overflow-hidden pt-space-600 pb-space-800 px-space-200 lg:px-space-400"
      >
        <DataCleaningBackground />

        <div className="relative z-10 mx-auto max-w-[1200px]">
          <div className="mx-auto max-w-[680px] text-center flex flex-col items-center gap-space-200">
            <div className="inline-flex items-center gap-space-75 rounded-full border border-white/15 bg-white/5 px-space-200 py-space-50 backdrop-blur-md">
              <Sparkle size={14} weight="fill" className="text-accent-light shrink-0" aria-hidden="true" />
              <span className="caption-4 text-accent-light">
                Deterministic browser and API spreadsheet cleaner
              </span>
            </div>

            <RevealHeading as="h1" id="hero-heading" immediate delay={0.04} className="heading-1 hero-heading-gradient">
              Clean messy spreadsheets
              <br />
              before they break imports
            </RevealHeading>

            <RevealText immediate delay={0.14} className="max-w-[680px] body-3 text-text-secondary">
              Inspect CSV and Excel files, resolve ambiguous dates, validate emails and phone numbers, and preview every deterministic cell change locally in your browser.
            </RevealText>

            {/* Single Primary CTA Above the Fold (Part A4) */}
            <RevealText as="div" immediate delay={0.2} className="pt-space-100 flex flex-col items-center gap-space-100">
              <AppLink
                to="/cleaner"
                onNavigate={onNavigate}
                className="glass-btn-primary inline-flex min-h-[44px] items-center justify-center gap-space-75 rounded-xl px-space-300 py-space-100 button-md whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span>Start cleaning free</span>
                <ArrowRight size={16} weight="bold" aria-hidden="true" />
              </AppLink>

              {/* Proof Signal Directly Under Primary CTA */}
              <p className="inline-flex flex-wrap items-center justify-center gap-space-75 caption-2 text-text-muted pt-space-50">
                <ShieldCheck size={16} weight="fill" className="text-on-success-tint shrink-0" aria-hidden="true" />
                <span>
                  Fixture quality rises from{' '}
                  <span className="font-mono text-text-secondary tabular-nums">
                    {samplePreview.result.report.qualityBefore.score}
                  </span>{' '}
                  to{' '}
                  <span className="font-mono text-accent-light tabular-nums">
                    {samplePreview.result.report.qualityAfter.score}/100
                  </span>{' '}
                  · Files under 5 MB stay in browser memory
                </span>
              </p>
            </RevealText>
          </div>

          {/* Interactive Frosted Glass Product Preview Frame */}
          <RevealMedia
            id="product-preview"
            immediate
            delay={0.26}
            className="mx-auto mt-space-600 max-w-[1200px] glass-surface-elevated rounded-2xl overflow-hidden"
          >
            <div className="bg-white/[0.04] border-b border-white/10 px-space-200 py-space-100 flex flex-wrap items-center justify-between gap-space-100">
              <div className="flex items-center gap-space-100">
                <div className="flex items-center gap-space-75" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-400/55" />
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-400/55" />
                  <span className="w-2.5 h-2.5 rounded-full bg-violet-400/55" />
                </div>
                <span className="font-mono text-xs text-text-secondary">
                  messy_customers.csv · Quality{' '}
                  <span className="tabular-nums">
                    {samplePreview.result.report.qualityBefore.score}
                  </span>{' '}
                  →{' '}
                  <span className="text-accent-light font-semibold tabular-nums">
                    {samplePreview.result.report.qualityAfter.score}/100
                  </span>
                </span>
              </div>

              <div
                className="glass-segmented inline-flex rounded-lg p-space-50"
                role="tablist"
                aria-label="Preview dataset view"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewMode === 'before'}
                  onClick={() => setPreviewMode('before')}
                  className={`rounded-sm px-space-100 py-space-50 button-sm transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    previewMode === 'before'
                      ? 'bg-white/15 text-text-primary'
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
                  className={`rounded-sm px-space-100 py-space-50 button-sm transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    previewMode === 'after'
                      ? 'bg-sky-500/25 text-accent-light'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                >
                  Cleaned output
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left 8 Cols: High-Contrast Frosted Glass Data Grid */}
              <div className="lg:col-span-8 overflow-x-auto border-b lg:border-b-0 lg:border-r border-white/10 bg-black/25">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-white/[0.04] border-b border-white/10">
                    <tr>
                      <th className="w-10 px-space-100 py-space-100 border-r border-white/10 text-center font-mono text-xs text-text-muted">
                        #
                      </th>
                      {previewColumns.map((h) => (
                        <th
                          key={h}
                          className="px-space-200 py-space-100 border-r border-white/10 last:border-r-0 title-4 text-text-primary whitespace-nowrap"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {rowsToShow.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-white/[0.03] transition-colors duration-200">
                        <td className="px-space-100 py-space-75 border-r border-white/10 text-center bg-white/[0.02] font-mono text-xs text-text-secondary tabular-nums">
                          {rIdx + 1}
                        </td>
                        {previewColumns.map((_, cIdx) => {
                          const cell = row[cIdx] ?? '';
                          const origCell = samplePreview.inspection.rows[rIdx]?.[cIdx] ?? '';
                          const isChangedInAfter = previewMode === 'after' && cell !== origCell;
                          const isDefectiveInBefore =
                            previewMode === 'before' &&
                            (cell === 'invalid-email' || /^\s|\s$/.test(cell) || cell === '');

                          return (
                            <td
                              key={cIdx}
                              className={`max-w-[180px] truncate px-space-200 py-space-75 border-r border-white/10 last:border-r-0 font-mono text-xs whitespace-nowrap ${
                                isChangedInAfter
                                  ? 'bg-sky-500/20 text-accent-light'
                                  : isDefectiveInBefore
                                  ? 'bg-error-tint text-on-error-tint'
                                  : 'text-text-secondary'
                              }`}
                            >
                              {cell === '' ? (
                                <span className="text-text-muted">empty</span>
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

              {/* Right 4 Cols: Active Cleaning Rules + Cell Diff Cards */}
              <div className="lg:col-span-4 bg-white/[0.02] p-space-200 flex flex-col justify-between gap-space-200">
                <div className="flex flex-col gap-space-100">
                  <span className="caption-3 text-text-secondary uppercase tracking-wider">
                    Active cleaning rules
                  </span>

                  {appliedRulesSummary.map((op) => (
                    <div
                      key={op.id}
                      className="p-space-100 rounded-lg bg-white/[0.04] border border-white/12 flex items-center justify-between gap-space-100"
                    >
                      <div className="flex items-center gap-space-75 min-w-0">
                        <TextAa size={15} className="text-primary shrink-0" aria-hidden="true" />
                        <span className="title-4 text-text-primary truncate">
                          {op.label}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-accent-light tabular-nums shrink-0">
                        {op.recordsAffected} fixed
                      </span>
                    </div>
                  ))}
                </div>

                {firstCellDiff && (
                  <div className="p-space-100 rounded-lg bg-white/[0.05] border border-white/12 flex flex-col gap-space-75">
                    <span className="caption-4 text-text-secondary">
                      Cell diff preview · {firstCellDiff.columnName}
                    </span>
                    <div className="flex flex-wrap items-center justify-between gap-space-75 font-mono text-xs">
                      <span className="text-on-error-tint bg-error-tint px-space-75 py-space-25 rounded-sm truncate max-w-[140px]">
                        {firstCellDiff.before || '(empty)'}
                      </span>
                      <ArrowRight size={14} className="text-text-secondary shrink-0" aria-hidden="true" />
                      <span className="text-accent-light bg-sky-500/20 px-space-75 py-space-25 rounded-sm truncate max-w-[140px]">
                        {firstCellDiff.after || '(empty)'}
                      </span>
                    </div>
                  </div>
                )}

                <AppLink
                  to="/cleaner"
                  onNavigate={onNavigate}
                  className="inline-flex items-center justify-between button-sm text-primary hover:text-accent-light transition-colors duration-300"
                >
                  <span>Inspect full cleaner workspace</span>
                  <ArrowRight size={14} weight="bold" aria-hidden="true" />
                </AppLink>
              </div>
            </div>
          </RevealMedia>
        </div>
      </section>

      {/* 2. Problem to Solution: Raw Broken Exports vs Clean Deterministic Output */}
      <RevealSection
        id="problem-solution"
        aria-labelledby="compare-heading"
        className="py-space-800 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-[680px] mb-space-500 flex flex-col gap-space-100">
            <RevealHeading id="compare-heading" className="heading-2 text-text-primary">
              Stop fixing broken imports by hand
            </RevealHeading>
            <RevealText delay={0.12} className="body-3 text-text-secondary">
              Compare raw CRM and order exports alongside cleaned rows with translucent cyan highlights marking every modified cell.
            </RevealText>
          </div>

          <RevealStaggerGrid className="grid grid-cols-1 lg:grid-cols-2 gap-space-300" staggerDelay={0.11}>
            <RevealStaggerItem className="glass-surface rounded-2xl p-space-200 flex flex-col gap-space-200">
              <div className="px-space-200 py-space-100 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-between">
                <span className="title-4 text-text-secondary">Original messy export</span>
                <span className="font-mono text-xs text-on-error-tint tabular-nums">
                  Score {samplePreview.result.report.qualityBefore.score}/100
                </span>
              </div>
              <div className="font-mono text-xs flex flex-col gap-space-100">
                {rawCompareLines.map((line) => (
                  <div
                    key={line.rowNumber}
                    className={`p-space-100 rounded-lg border truncate ${
                      line.hasIssue
                        ? 'bg-error-tint border-error/25 text-on-error-tint'
                        : 'bg-white/[0.03] border-white/10 text-text-secondary'
                    }`}
                  >
                    {line.rowNumber} | {line.text}
                  </div>
                ))}
              </div>
            </RevealStaggerItem>

            <RevealStaggerItem className="glass-card-pro rounded-2xl p-space-200 flex flex-col gap-space-200">
              <div className="px-space-200 py-space-100 rounded-lg bg-sky-500/15 border border-sky-400/25 flex items-center justify-between">
                <span className="title-4 text-text-primary">Cleaned deterministic output</span>
                <span className="font-mono text-xs text-accent-light tabular-nums">
                  Score {samplePreview.result.report.qualityAfter.score}/100
                </span>
              </div>
              <div className="font-mono text-xs flex flex-col gap-space-100">
                {cleanedCompareLines.map((line) => (
                  <div
                    key={line.rowNumber}
                    className="p-space-100 rounded-lg bg-sky-500/15 border border-sky-400/20 text-accent-light truncate"
                  >
                    {line.rowNumber} | {line.text}
                  </div>
                ))}
              </div>
            </RevealStaggerItem>
          </RevealStaggerGrid>
        </div>
      </RevealSection>

      {/* 3. Mandatory Mid-Page Tagline Reveal Section (B11) */}
      <section
        aria-label="Core promise"
        className="py-space-800 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto glass-surface-subtle rounded-2xl py-space-700 px-space-300 sm:px-space-600">
          <TaglineReveal
            lines={[
              'Better spreadsheets start with clarity.',
              'Every rule runs deterministically, previews live, and exports safely.',
            ]}
          />
        </div>
      </section>

      {/* 4. Outcome Driven Benefits */}
      <RevealSection
        id="benefits"
        aria-labelledby="benefits-heading"
        className="py-space-800 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-[680px] mb-space-600 flex flex-col gap-space-100">
            <RevealHeading id="benefits-heading" className="heading-2 text-text-primary">
              Deterministic rules built for real datasets
            </RevealHeading>
            <RevealText delay={0.12} className="body-3 text-text-secondary">
              No opaque guesswork. Configure repeatable cleaning operations across text, dates, emails, phone numbers, and numeric fields.
            </RevealText>
          </div>

          <RevealStaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-space-200" staggerDelay={0.095}>
            {BENEFITS.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <RevealStaggerItem
                  as="article"
                  key={benefit.title}
                  className="glass-surface glass-card-hover rounded-2xl p-space-300 flex flex-col gap-space-200"
                >
                  <div
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center ${benefit.accentClass}`}
                  >
                    <Icon size={20} weight="duotone" aria-hidden="true" />
                  </div>
                  <div className="flex flex-col gap-space-75">
                    <h3 className="title-2 text-text-primary">{benefit.title}</h3>
                    <p className="body-6 text-text-secondary">{benefit.description}</p>
                  </div>
                </RevealStaggerItem>
              );
            })}
          </RevealStaggerGrid>
        </div>
      </RevealSection>

      {/* 5. How It Works */}
      <RevealSection
        aria-labelledby="workflow-heading"
        className="py-space-800 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-[680px] mb-space-500 flex flex-col gap-space-100">
            <RevealHeading id="workflow-heading" className="heading-3 text-text-primary">
              Three predictable steps from raw upload to clean export
            </RevealHeading>
          </div>

          <RevealStaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-space-300" staggerDelay={0.1}>
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon;
              return (
                <RevealStaggerItem
                  as="article"
                  key={item.step}
                  className="glass-surface glass-card-hover rounded-2xl p-space-300 flex flex-col justify-between gap-space-200"
                >
                  <div className="space-y-space-100">
                    <div className="flex items-center justify-between">
                      <span className={`font-mono text-xs font-semibold ${item.accentText}`}>
                        Step {item.step}
                      </span>
                      <Icon size={20} weight="duotone" className={item.accentText} aria-hidden="true" />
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

      {/* 6. Real Proof & Transparent INR Pricing */}
      <RevealSection
        id="pricing"
        aria-labelledby="pricing-heading"
        className="py-space-800 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto flex flex-col gap-space-500">
          <div className="flex flex-col gap-space-200 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-[680px] flex flex-col gap-space-100">
              <RevealHeading id="pricing-heading" className="heading-3 text-text-primary">
                Simple, predictable INR pricing
              </RevealHeading>
              <RevealText delay={0.12} className="body-3 text-text-secondary">
                Clean datasets under 5 MB free in your browser, or run high volume API jobs with monthly credits.
              </RevealText>
            </div>
            <AppLink
              to="/pricing"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-space-75 button-sm text-primary hover:text-accent-light whitespace-nowrap shrink-0 transition-colors duration-300"
            >
              <span>Open credit estimator</span>
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </AppLink>
          </div>

          <RevealStaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-200" staggerDelay={0.095}>
            {SUBSCRIPTION_PLANS.map((plan) => (
              <RevealStaggerItem
                as="article"
                key={plan.id}
                className={`rounded-2xl p-space-300 flex flex-col justify-between gap-space-300 h-full glass-card-hover ${
                  plan.highlighted ? 'glass-card-pro' : 'glass-surface'
                }`}
              >
                <div className="flex flex-col gap-space-100">
                  <div className="flex items-center justify-between gap-space-75">
                    <h3 className="title-1 text-text-primary">{plan.name}</h3>
                    {plan.highlighted && (
                      <span className="px-space-100 py-space-25 rounded-full bg-sky-500/20 border border-sky-400/40 text-accent-light caption-3">
                        Popular
                      </span>
                    )}
                  </div>
                  <p
                    className={`font-mono text-2xl font-semibold tabular-nums ${
                      plan.highlighted ? 'text-accent-light' : 'text-text-primary'
                    }`}
                  >
                    {formatInrFromPaise(plan.monthlyPricePaise)}{' '}
                    <span className="body-6 font-sans text-text-muted">/ month</span>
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
                  {plan.id === 'free' ? 'Start cleaning free' : `Choose ${plan.name}`}
                </AppLink>
              </RevealStaggerItem>
            ))}
          </RevealStaggerGrid>
        </div>
      </RevealSection>

      {/* 7. FAQ Accordion (6 Real Questions per A2) */}
      <RevealSection id="faq" aria-labelledby="faq-heading" className="py-space-800 px-space-200 lg:px-space-400">
        <div className="max-w-[780px] mx-auto flex flex-col gap-space-300">
          <RevealHeading id="faq-heading" className="heading-3 text-text-primary">
            Frequently asked questions
          </RevealHeading>

          <RevealStaggerGrid className="flex flex-col gap-space-100" staggerDelay={0.08}>
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <RevealStaggerItem
                  as="article"
                  key={item.question}
                  className="glass-surface rounded-2xl p-space-200 transition-colors duration-300 hover:border-white/25"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full title-2 text-text-primary flex items-center justify-between gap-space-100 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
                  >
                    <span>{item.question}</span>
                    <CaretDown
                      size={18}
                      weight="bold"
                      className={`shrink-0 text-text-muted transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isOpen ? 'rotate-180 text-primary' : 'rotate-0'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <p className="body-6 text-text-secondary mt-space-100">{item.answer}</p>
                  )}
                </RevealStaggerItem>
              );
            })}
          </RevealStaggerGrid>
        </div>
      </RevealSection>

      {/* 8. Risk Reversal & Identical Final CTA */}
      <RevealSection
        id="get-started"
        aria-labelledby="final-cta-heading"
        className="py-space-800 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1000px] mx-auto glass-surface-elevated rounded-2xl py-space-700 px-space-300 sm:px-space-600 text-center flex flex-col items-center gap-space-200">
          <RevealHeading id="final-cta-heading" className="heading-2 max-w-[680px] text-text-primary">
            Ready to clean your next spreadsheet
          </RevealHeading>
          <RevealText delay={0.12} className="max-w-[580px] body-3 text-text-secondary">
            Upload your first CSV or Excel file and inspect every deterministic rule right inside your browser.
          </RevealText>
          <ul className="flex flex-wrap items-center justify-center gap-x-space-300 gap-y-space-75 caption-2 text-text-secondary">
            {RISK_REVERSALS.map((line) => (
              <li key={line} className="inline-flex items-center gap-space-50">
                <CheckCircle size={14} weight="fill" className="text-primary shrink-0" aria-hidden="true" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <AppLink
            to="/cleaner"
            onNavigate={onNavigate}
            className="glass-btn-primary mt-space-100 inline-flex min-h-[44px] items-center justify-center gap-space-75 px-space-300 py-space-100 rounded-xl button-md"
          >
            <span>Start cleaning free</span>
            <ArrowRight size={16} weight="bold" aria-hidden="true" />
          </AppLink>
        </div>
      </RevealSection>
    </div>
  );
};
