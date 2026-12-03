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
import { TaglineReveal } from '../components/motion/TaglineReveal';
import { DataCleaningBackground } from '../components/motion/DataCleaningBackground';

interface LandingPageProps {
  onNavigate: (to: AppRoute) => void;
}

const CAPABILITIES = [
  {
    icon: Eraser,
    title: 'Missing values',
    description:
      'Flag empty cells and sentinel strings, fill defaults, or drop incomplete rows with full audit visibility.',
  },
  {
    icon: Copy,
    title: 'Duplicate records',
    description:
      'Detect exact or key-based duplicates, merge non-empty fields deterministically, and review removed rows before exporting.',
  },
  {
    icon: EnvelopeSimple,
    title: 'Email & phone',
    description:
      'Validate address syntax, normalize casing, and format international phone numbers while preserving +91 values.',
  },
  {
    icon: CalendarCheck,
    title: 'Date & numeric',
    description:
      'Standardize mixed date strings to ISO 8601 after explicit day/month order confirmation and guard numeric bounds.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    icon: UploadSimple,
    title: 'Upload spreadsheet',
    description:
      'Drop CSV, TSV, or Excel files up to 5 MB inside browser memory to inspect delimiters, encoding, and quality without upload.',
  },
  {
    step: '02',
    icon: SlidersHorizontal,
    title: 'Select deterministic rules',
    description:
      'Choose deduplication keys, date order, regional phone formatting, and missing-value rules with cell-level previews.',
  },
  {
    step: '03',
    icon: DownloadSimple,
    title: 'Export or automate',
    description:
      'Download formula-guarded CSV or Excel outputs locally or process larger batches through the identical FastAPI engine.',
  },
];

const FAQ_ITEMS = [
  {
    question: 'Do files under 5 MB leave my browser?',
    answer:
      'No. In Studio mode, files up to 5 MB are parsed, cleaned, scored, and exported entirely in browser memory with zero network upload.',
  },
  {
    question: 'How does the deterministic cleaning engine work?',
    answer:
      'Every rule applies predictable, repeatable logic to your columns. Running the same rule set on the same dataset always yields identical results across browser and FastAPI API modes.',
  },
  {
    question: 'Can I review and edit cells before downloading?',
    answer:
      'Yes. Modified cells are highlighted in subtle olive so you can compare original and cleaned values, edit individual cells inline, or undo rules before export.',
  },
  {
    question: 'How are billing and credits handled?',
    answer:
      'Subscriptions and credit packs are processed securely via Dodo Payments. One credit covers up to 1,000 server rows; monthly subscription credits are spent before purchased credit packs (valid 12 months).',
  },
  {
    question: 'What protects exports from spreadsheet formula injection?',
    answer:
      'Formula protection stays active by default and escapes leading equals, plus, minus, at, tab, and carriage return characters across CSV and XLSX outputs without corrupting valid +91 numbers.',
  },
];

const RISK_REVERSALS = [
  'Free browser tier with no credit card required',
  'Local datasets under 5 MB stay strictly on your device',
  'Cancel monthly plans anytime; credit packs remain valid 12 months',
];

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const [previewMode, setPreviewMode] = useState<'after' | 'before'>('after');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Real computation on the golden fixture — zero fabricated telemetry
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
      {/* 1. Centered Editorial Hero + Interactive Product Preview */}
      <section
        aria-labelledby="hero-heading"
        className="relative overflow-hidden pt-space-600 pb-space-700 px-space-200 lg:px-space-400"
      >
        <DataCleaningBackground />

        <div className="relative z-10 mx-auto max-w-[1200px]">
          <div className="mx-auto max-w-[780px] text-center flex flex-col items-center gap-space-200">
            <h1
              id="hero-heading"
              className="hero-heading-gradient font-hero text-hero-mobile md:text-hero text-balance"
            >
              Clean your data.
              <br />
              Trust your results.
            </h1>

            <p className="max-w-[600px] font-body text-body-md text-text-secondary text-pretty">
              Turn messy CSV and Excel files into clean, consistent, analysis-ready datasets. Review every deterministic change right inside your browser before export.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-space-100 pt-space-100">
              <AppLink
                to="/cleaner"
                onNavigate={onNavigate}
                className="glass-btn-primary inline-flex min-h-[44px] items-center justify-center gap-space-75 rounded px-space-300 py-space-100 font-label text-label-lg whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span>Start cleaning for free</span>
                <ArrowRight size={16} weight="bold" aria-hidden="true" />
              </AppLink>
              <AppLink
                to="/pricing"
                onNavigate={onNavigate}
                className="glass-btn-secondary inline-flex min-h-[44px] items-center justify-center gap-space-75 rounded px-space-300 py-space-100 font-label text-label-lg whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span>See pricing</span>
              </AppLink>
            </div>

            <p className="inline-flex items-center gap-space-75 font-caption text-caption text-text-muted pt-space-50">
              <ShieldCheck size={15} weight="fill" className="text-on-success-tint shrink-0" aria-hidden="true" />
              <span>
                Files up to 5 MB stay in browser memory · Zero AI model training on customer spreadsheets
              </span>
            </p>
          </div>

          {/* Interactive Product Preview Frame (Level 2 Dark Surface) */}
          <div
            id="product-preview"
            className="mx-auto mt-space-600 max-w-[1200px] bg-surface border border-outline rounded-lg overflow-hidden shadow-2xl"
          >
            <div className="bg-surface-elevated border-b border-outline px-space-200 py-space-100 flex flex-wrap items-center justify-between gap-space-100">
              <div className="flex items-center gap-space-100">
                <div className="flex items-center gap-space-75" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full bg-surface-deep" />
                  <span className="w-2.5 h-2.5 rounded-full bg-surface-deep" />
                  <span className="w-2.5 h-2.5 rounded-full bg-surface-deep" />
                </div>
                <span className="font-mono text-mono-sm text-text-secondary">
                  messy_customers.csv · Quality {samplePreview.result.report.qualityBefore.score} →{' '}
                  <span className="text-olive-light font-semibold">
                    {samplePreview.result.report.qualityAfter.score}/100
                  </span>
                </span>
              </div>

              <div
                className="glass-segmented inline-flex rounded p-0.5"
                role="tablist"
                aria-label="Preview dataset view"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewMode === 'before'}
                  onClick={() => setPreviewMode('before')}
                  className={`rounded-sm px-space-100 py-space-50 font-label text-label-sm transition-colors cursor-pointer ${
                    previewMode === 'before'
                      ? 'bg-surface-interactive text-text-primary'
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
                  className={`rounded-sm px-space-100 py-space-50 font-label text-label-sm transition-colors cursor-pointer ${
                    previewMode === 'after'
                      ? 'bg-olive-dark/40 text-olive-light'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                >
                  Cleaned output
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left 8 Cols: Solid High-Contrast Spreadsheet Preview */}
              <div className="lg:col-span-8 overflow-x-auto border-b lg:border-b-0 lg:border-r border-outline bg-surface">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-surface-elevated border-b border-outline">
                    <tr>
                      <th className="w-10 px-space-100 py-space-100 border-r border-outline text-center font-mono text-mono-sm text-text-muted">
                        #
                      </th>
                      {previewColumns.map((h) => (
                        <th
                          key={h}
                          className="px-space-200 py-space-100 border-r border-outline last:border-r-0 font-label text-label-sm text-text-primary whitespace-nowrap"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline">
                    {rowsToShow.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-surface-elevated/40">
                        <td className="px-space-100 py-space-75 border-r border-outline text-center bg-surface-elevated font-mono text-mono-sm text-text-secondary tabular-nums">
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
                              className={`max-w-[180px] truncate px-space-200 py-space-75 border-r border-outline last:border-r-0 font-mono text-mono-sm whitespace-nowrap ${
                                isChangedInAfter
                                  ? 'bg-olive-dark/25 text-olive-light'
                                  : isDefectiveInBefore
                                  ? 'bg-error-tint text-on-error-tint'
                                  : 'text-text-secondary'
                              }`}
                            >
                              {cell === '' ? (
                                <span className="text-text-muted italic">empty</span>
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

              {/* Right 4 Cols: Active Cleaning Rules + Cell Diff Preview */}
              <div className="lg:col-span-4 bg-background-secondary p-space-200 flex flex-col justify-between gap-space-200">
                <div className="flex flex-col gap-space-100">
                  <span className="font-label text-label-sm text-text-secondary uppercase tracking-wider">
                    Active cleaning rules
                  </span>

                  {appliedRulesSummary.map((op) => (
                    <div
                      key={op.id}
                      className="p-space-100 rounded bg-surface border border-outline flex items-center justify-between gap-space-100"
                    >
                      <div className="flex items-center gap-space-75 min-w-0">
                        <TextAa size={15} className="text-primary shrink-0" aria-hidden="true" />
                        <span className="font-label text-label-md text-text-primary truncate">
                          {op.label}
                        </span>
                      </div>
                      <span className="font-mono text-mono-sm text-olive-light tabular-nums shrink-0">
                        {op.recordsAffected} fixed
                      </span>
                    </div>
                  ))}
                </div>

                {firstCellDiff && (
                  <div className="p-space-100 rounded bg-surface-elevated border border-outline flex flex-col gap-space-75">
                    <span className="font-label text-label-sm text-text-secondary">
                      Cell diff preview · {firstCellDiff.columnName}
                    </span>
                    <div className="flex flex-wrap items-center justify-between gap-space-75 font-mono text-mono-sm">
                      <span className="text-on-error-tint bg-error-tint px-space-75 py-space-25 rounded-sm truncate max-w-[140px]">
                        {firstCellDiff.before || '(empty)'}
                      </span>
                      <ArrowRight size={14} className="text-text-secondary shrink-0" aria-hidden="true" />
                      <span className="text-olive-light bg-olive-dark/40 px-space-75 py-space-25 rounded-sm truncate max-w-[140px]">
                        {firstCellDiff.after || '(empty)'}
                      </span>
                    </div>
                  </div>
                )}

                <AppLink
                  to="/cleaner"
                  onNavigate={onNavigate}
                  className="inline-flex items-center justify-between font-label text-label-sm text-primary hover:text-olive-light transition-colors"
                >
                  <span>Inspect full cleaner workspace</span>
                  <ArrowRight size={14} weight="bold" aria-hidden="true" />
                </AppLink>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Mandatory Tagline Reveal Section */}
      <section
        aria-label="Core promise"
        className="py-space-900 px-space-200 lg:px-space-400 border-y border-outline bg-background-secondary"
      >
        <TaglineReveal
          lines={[
            'Better data starts with clarity.',
            'Every change should be understandable, reviewable and under your control.',
          ]}
        />
      </section>

      {/* 3. Data Cleaning Capabilities */}
      <RevealSection
        id="capabilities"
        aria-labelledby="capabilities-heading"
        className="py-space-800 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-[680px] mb-space-600 flex flex-col gap-space-100">
            <h2
              id="capabilities-heading"
              className="font-heading text-heading-section-mobile md:text-heading-section text-text-primary text-balance"
            >
              Deterministic rules for every column
            </h2>
            <p className="font-body text-body-md text-text-secondary text-pretty">
              No opaque guesswork. Configure repeatable cleaning operations across text, dates, emails, phone numbers, and numeric fields.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-space-200">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <article
                  key={cap.title}
                  className="bg-surface border border-outline rounded-md p-space-300 flex flex-col gap-space-100 glass-card-hover"
                >
                  <Icon size={22} className="text-primary" aria-hidden="true" />
                  <h3 className="font-title text-title-md text-text-primary">{cap.title}</h3>
                  <p className="font-body text-body-sm text-text-secondary leading-relaxed">
                    {cap.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </RevealSection>

      {/* 4. Before and After Comparison */}
      <RevealSection
        aria-labelledby="compare-heading"
        className="py-space-800 px-space-200 lg:px-space-400 bg-background-secondary border-y border-outline"
      >
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-[680px] mb-space-500 flex flex-col gap-space-100">
            <h2
              id="compare-heading"
              className="font-heading text-subheading-mobile md:text-subheading text-text-primary text-balance"
            >
              Inspect every cell before you export
            </h2>
            <p className="font-body text-body-md text-text-secondary text-pretty">
              Compare raw input alongside cleaned output with subtle olive highlights on every modified cell.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-space-300">
            <div className="bg-surface border border-outline rounded-md overflow-hidden">
              <div className="px-space-200 py-space-100 bg-surface-elevated border-b border-outline flex items-center justify-between">
                <span className="font-label text-label-md text-text-secondary">Original input</span>
                <span className="font-mono text-mono-sm text-on-error-tint">
                  Score {samplePreview.result.report.qualityBefore.score}/100
                </span>
              </div>
              <div className="p-space-200 font-mono text-mono-sm flex flex-col gap-space-100">
                {rawCompareLines.map((line) => (
                  <div
                    key={line.rowNumber}
                    className={`p-space-100 rounded truncate ${
                      line.hasIssue
                        ? 'bg-error-tint text-on-error-tint'
                        : 'bg-surface-elevated text-text-secondary'
                    }`}
                  >
                    {line.rowNumber} | {line.text}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-surface border border-outline rounded-md overflow-hidden">
              <div className="px-space-200 py-space-100 bg-surface-elevated border-b border-outline flex items-center justify-between">
                <span className="font-label text-label-md text-text-primary">Cleaned output</span>
                <span className="font-mono text-mono-sm text-olive-light">
                  Score {samplePreview.result.report.qualityAfter.score}/100
                </span>
              </div>
              <div className="p-space-200 font-mono text-mono-sm flex flex-col gap-space-100">
                {cleanedCompareLines.map((line) => (
                  <div
                    key={line.rowNumber}
                    className="p-space-100 rounded bg-olive-dark/25 text-olive-light truncate"
                  >
                    {line.rowNumber} | {line.text}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </RevealSection>

      {/* 5. How It Works */}
      <RevealSection
        aria-labelledby="workflow-heading"
        className="py-space-800 px-space-200 lg:px-space-400"
      >
        <div className="max-w-[1200px] mx-auto">
          <div className="max-w-[680px] mb-space-500 flex flex-col gap-space-100">
            <h2
              id="workflow-heading"
              className="font-heading text-subheading-mobile md:text-subheading text-text-primary text-balance"
            >
              Three predictable steps from raw upload to clean output
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-space-300">
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.step}
                  className="bg-surface border border-outline rounded-md p-space-300 flex flex-col justify-between gap-space-200 glass-card-hover"
                >
                  <div className="space-y-space-100">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-mono-sm text-primary">Step {item.step}</span>
                      <Icon size={20} className="text-primary" aria-hidden="true" />
                    </div>
                    <h3 className="font-title text-title-md text-text-primary">{item.title}</h3>
                    <p className="font-body text-body-sm text-text-secondary leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </RevealSection>

      {/* 6. Simple INR Pricing */}
      <RevealSection
        id="pricing"
        aria-labelledby="pricing-heading"
        className="py-space-800 px-space-200 lg:px-space-400 bg-background-secondary border-y border-outline"
      >
        <div className="max-w-[1200px] mx-auto flex flex-col gap-space-500">
          <div className="flex flex-col gap-space-200 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-[680px] flex flex-col gap-space-100">
              <h2
                id="pricing-heading"
                className="font-heading text-subheading-mobile md:text-subheading text-text-primary text-balance"
              >
                Simple, predictable INR pricing
              </h2>
              <p className="font-body text-body-md text-text-secondary">
                Clean datasets under 5 MB free in your browser, or run high-volume API jobs with monthly credits.
              </p>
            </div>
            <AppLink
              to="/pricing"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-space-75 font-label text-label-md text-primary hover:text-olive-light whitespace-nowrap shrink-0"
            >
              <span>Open credit estimator</span>
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </AppLink>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-200">
            {SUBSCRIPTION_PLANS.map((plan) => (
              <article
                key={plan.id}
                className={`bg-surface rounded-md p-space-300 flex flex-col justify-between gap-space-300 h-full ${
                  plan.highlighted ? 'border border-primary' : 'border border-outline'
                }`}
              >
                <div className="flex flex-col gap-space-100">
                  <div className="flex items-center justify-between gap-space-75">
                    <h3 className="font-title text-title-lg text-text-primary">{plan.name}</h3>
                    {plan.highlighted && (
                      <span className="px-space-75 py-space-25 rounded-sm bg-olive-dark/40 text-olive-light font-label text-label-sm">
                        Popular
                      </span>
                    )}
                  </div>
                  <p
                    className={`font-mono text-heading-card tabular-nums ${
                      plan.highlighted ? 'text-primary' : 'text-text-primary'
                    }`}
                  >
                    {formatInrFromPaise(plan.monthlyPricePaise)}{' '}
                    <span className="text-body-sm font-sans font-normal text-text-muted">
                      / month
                    </span>
                  </p>
                  <p className="font-body text-body-sm text-text-secondary">{plan.audience}</p>

                  <ul className="space-y-space-75 pt-space-100 font-caption text-caption text-text-secondary">
                    {plan.features.slice(0, 3).map((feat) => (
                      <li key={feat} className="flex items-start gap-space-75">
                        <CheckCircle
                          size={15}
                          weight="fill"
                          className="mt-0.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <AppLink
                  to={plan.id === 'free' ? '/cleaner' : '/pricing'}
                  onNavigate={onNavigate}
                  className={`w-full text-center px-space-100 py-space-75 rounded font-label text-label-lg whitespace-nowrap shrink-0 ${
                    plan.highlighted ? 'glass-btn-primary' : 'glass-btn-secondary'
                  }`}
                >
                  {plan.id === 'free' ? 'Start free' : `Choose ${plan.name}`}
                </AppLink>
              </article>
            ))}
          </div>
        </div>
      </RevealSection>

      {/* 7. FAQ Accordion */}
      <RevealSection id="faq" aria-labelledby="faq-heading" className="py-space-800 px-space-200 lg:px-space-400">
        <div className="max-w-[780px] mx-auto flex flex-col gap-space-300">
          <h2
            id="faq-heading"
            className="font-heading text-subheading-mobile md:text-subheading text-text-primary text-balance"
          >
            Frequently asked questions
          </h2>

          <div className="flex flex-col gap-space-100">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <article
                  key={item.question}
                  className="bg-surface border border-outline rounded-md p-space-200"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full font-title text-title-md text-text-primary flex items-center justify-between gap-space-100 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
                  >
                    <span>{item.question}</span>
                    <CaretDown
                      size={18}
                      weight="bold"
                      className={`shrink-0 text-text-muted transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-primary' : 'rotate-0'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <p className="font-body text-body-sm text-text-secondary mt-space-100 leading-relaxed text-pretty">
                      {item.answer}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </RevealSection>

      {/* 8. Final CTA */}
      <RevealSection
        id="get-started"
        aria-labelledby="final-cta-heading"
        className="py-space-800 px-space-200 lg:px-space-400 border-t border-outline bg-background-secondary"
      >
        <div className="max-w-[680px] mx-auto text-center flex flex-col items-center gap-space-200">
          <h2
            id="final-cta-heading"
            className="font-heading text-subheading-mobile md:text-heading-section text-text-primary text-balance"
          >
            Ready to clean your next dataset?
          </h2>
          <p className="font-body text-body-md text-text-secondary text-pretty">
            Upload your first CSV or spreadsheet and inspect every transformation in seconds.
          </p>
          <ul className="flex flex-wrap items-center justify-center gap-x-space-300 gap-y-space-75 font-caption text-caption text-text-secondary">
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
            className="glass-btn-primary mt-space-100 inline-flex min-h-[44px] items-center justify-center gap-space-75 px-space-300 py-space-100 rounded font-label text-label-lg"
          >
            <span>Start cleaning for free</span>
            <ArrowRight size={16} weight="bold" aria-hidden="true" />
          </AppLink>
        </div>
      </RevealSection>
    </div>
  );
};
