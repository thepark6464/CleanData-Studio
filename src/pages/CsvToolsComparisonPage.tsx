import React from 'react';
import { ArrowRight, CheckCircle2, Scale, ShieldCheck } from 'lucide-react';
import { AppLink, type AppRoute } from '../lib/router';

interface CsvToolsComparisonPageProps {
  onNavigate: (to: AppRoute) => void;
}

const COMPARISON_ROWS = [
  {
    criterion: 'Data privacy & processing location',
    browserLocal: 'Runs locally inside the user browser. Files up to 5 MB are not uploaded to a server.',
    serverApi: 'Uploaded over HTTPS to CleanData Studio FastAPI backend; input files are scheduled for deletion after 24 hours.',
    openRefine: 'Runs locally on the desktop machine after installing Java/OpenRefine locally.',
    manualSheets: 'Local on desktop (Excel) or stored in cloud account (Google Sheets).',
  },
  {
    criterion: 'File size handling',
    browserLocal: 'Up to 5 MB per file in Browser Local mode (no account required).',
    serverApi: 'Files over 5 MB up to 250 MB via FastAPI REST API (1 credit per 1,000 rows).',
    openRefine: 'Handles large desktop datasets constrained mainly by local RAM.',
    manualSheets: 'Excel supports up to 1,048,576 rows per sheet; browser spreadsheets slow down with complex formulas.',
  },
  {
    criterion: 'Supported spreadsheet formats',
    browserLocal: 'CSV, TSV, TXT, and XLSX input; CSV and XLSX export plus Issues CSV audit report.',
    serverApi: 'CSV and XLSX input/output with JSON quality report and Issues CSV export.',
    openRefine: 'CSV, TSV, Excel, JSON, XML, and custom line/text imports.',
    manualSheets: 'XLSX, CSV, TSV (Excel may auto-convert dates and drop leading zeros on CSV open).',
  },
  {
    criterion: 'Reversible changes & diff preview',
    browserLocal: 'Side-by-side before/after preview, cell-level Red/Orange/Yellow highlights, inline edits, and Undo/Redo before download.',
    serverApi: 'JSON quality before/after summary, row counts, and downloadable Issues CSV audit log.',
    openRefine: 'Full operation history with undo/redo inside the local project workspace.',
    manualSheets: 'Session undo/redo; no automatic cell-level cleaning diff report across formula edits.',
  },
  {
    criterion: 'Ambiguous dates & identifiers',
    browserLocal: 'Explicit Day-first (DD/MM) or Month-first (MM/DD) selection; leading zeros preserved in PIN/SKU exports.',
    serverApi: 'Same deterministic date-order rules and identifier handling as Browser Local mode.',
    openRefine: 'Customizable via GREL expressions configured manually by the user.',
    manualSheets: 'Frequently auto-parses dates using OS locale and strips leading zeros unless imported via Power Query.',
  },
  {
    criterion: 'Formula-injection protection',
    browserLocal: 'Enabled by default on CSV and XLSX exports (protects =, +, -, @ while keeping valid +91 phone numbers).',
    serverApi: 'Enabled by default with escaped-cell counts included in the job report.',
    openRefine: 'Not automated by default; requires manual formula escaping before sharing CSVs.',
    manualSheets: 'No built-in CSV formula-injection guard on export.',
  },
  {
    criterion: 'Setup & installation',
    browserLocal: 'Zero install and zero sign-up needed for browser files up to 5 MB.',
    serverApi: 'Requires a CleanData Studio account, API key, and credit balance.',
    openRefine: 'Requires downloading and running the desktop application locally.',
    manualSheets: 'Requires Microsoft Excel license or a Google account.',
  },
];

export const CsvToolsComparisonPage: React.FC<CsvToolsComparisonPageProps> = ({
  onNavigate,
}) => {
  return (
    <article className="mx-auto max-w-5xl space-y-space-500 px-space-200 py-space-500 sm:px-space-300 sm:py-space-700">
      <header className="max-w-3xl space-y-space-200 border-b border-outline pb-space-400">
        <p className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary">
          <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Verified Workflow Comparison</span>
        </p>

        <h1 className="font-heading text-heading-section-mobile sm:text-heading-section hero-heading-gradient text-balance">
          Compare Browser-Based CSV Cleaning Tools &amp; Workflows
        </h1>

        <p className="font-body text-body-md leading-relaxed text-text-secondary">
          Choosing the right data cleaning tool depends on file size, privacy requirements, setup effort, and whether you need repeatable pre-import checks. Below is a factual comparison of CleanData Studio&apos;s browser and server workflows alongside OpenRefine and manual spreadsheet cleanup.
        </p>

        <div className="flex flex-wrap items-center gap-space-100 pt-space-50">
          <AppLink
            to="/cleaner"
            onNavigate={onNavigate}
            className="glass-btn-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-space-200 py-space-75 font-label text-label-md"
          >
            <span>Try Browser Local Cleaner (Free)</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </AppLink>
          <AppLink
            to="/guides/clean-messy-excel-data"
            onNavigate={onNavigate}
            className="glass-btn-secondary inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-space-200 py-space-75 font-label text-label-md"
          >
            <span>Read Excel Cleaning Guide</span>
          </AppLink>
        </div>
      </header>

      <section aria-labelledby="comparison-matrix-heading" className="space-y-space-200">
        <div className="space-y-1">
          <h2 id="comparison-matrix-heading" className="font-heading text-heading-card text-text-primary">
            Privacy, file limits, formats, and reversible changes
          </h2>
          <p className="text-xs text-text-muted">
            Facts reflect documented product capabilities as of December 2026. CleanData Studio makes no unverified speed claims or third-party pricing estimates.
          </p>
        </div>

        <div className="glass-table-wrap overflow-x-auto rounded-lg">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead className="bg-background-secondary border-b border-outline text-text-secondary">
              <tr>
                <th scope="col" className="w-44 px-3 py-3 font-semibold text-text-primary">
                  Criterion
                </th>
                <th scope="col" className="px-3 py-3 font-semibold text-primary">
                  CleanData Studio (Browser Local)
                </th>
                <th scope="col" className="px-3 py-3 font-semibold text-text-primary">
                  CleanData Studio (Server API)
                </th>
                <th scope="col" className="px-3 py-3 font-semibold text-text-primary">
                  OpenRefine (Desktop)
                </th>
                <th scope="col" className="px-3 py-3 font-semibold text-text-primary">
                  Excel / Google Sheets (Manual)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant align-top">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.criterion} className="hover:bg-surface-elevated">
                  <th scope="row" className="px-3 py-3 font-semibold text-text-primary">
                    {row.criterion}
                  </th>
                  <td className="px-3 py-3 text-text-primary bg-info-tint/25 leading-relaxed">
                    {row.browserLocal}
                  </td>
                  <td className="px-3 py-3 text-text-secondary leading-relaxed">
                    {row.serverApi}
                  </td>
                  <td className="px-3 py-3 text-text-secondary leading-relaxed">
                    {row.openRefine}
                  </td>
                  <td className="px-3 py-3 text-text-secondary leading-relaxed">
                    {row.manualSheets}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-labelledby="when-to-choose-heading"
        className="grid grid-cols-1 gap-space-200 md:grid-cols-2"
      >
        <div className="glass-surface rounded-lg p-space-300 space-y-space-100">
          <div className="flex items-center gap-2 text-text-primary">
            <ShieldCheck className="h-5 w-5 text-success shrink-0" aria-hidden="true" />
            <h2 id="when-to-choose-heading" className="font-title text-title-md">
              When CleanData Studio fits best
            </h2>
          </div>
          <ul className="space-y-2 text-sm text-text-secondary leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <span>You want to inspect, clean, and export CRM/order CSV or XLSX files up to 5 MB immediately in your browser without uploading data or installing software.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <span>You need built-in email syntax checks, +91/global phone validation, explicit DD/MM vs MM/DD date handling, and formula-injection protection on export.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <span>You later want to run the exact same deterministic rules on larger batches up to 250 MB via REST API with transparent INR credit metering.</span>
            </li>
          </ul>
        </div>

        <div className="glass-surface rounded-lg p-space-300 space-y-space-100">
          <h2 className="font-title text-title-md text-text-primary">
            When another tool may fit better
          </h2>
          <ul className="space-y-2 text-sm text-text-secondary leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span><strong>OpenRefine:</strong> Best when you are comfortable installing a local desktop tool and need advanced exploratory faceting, clustering algorithms, or custom XML/JSON reconciliation pipelines.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span><strong>Excel / Google Sheets:</strong> Best for ad-hoc collaborative modeling, pivot tables, financial formulas, and charts after raw CSV/XLSX imports are already cleaned.</span>
            </li>
          </ul>
        </div>
      </section>

      <section
        aria-labelledby="compare-cta-heading"
        className="glass-surface-elevated rounded-lg p-space-300 space-y-space-200"
      >
        <h2 id="compare-cta-heading" className="font-title text-title-lg text-text-primary">
          Next steps for your spreadsheet workflow
        </h2>
        <div className="flex flex-wrap gap-x-space-300 gap-y-space-100 text-sm font-medium">
          <AppLink
            to="/cleaner"
            onNavigate={onNavigate}
            className="text-primary hover:text-accent-light hover:underline"
          >
            Open the online CSV and Excel data cleaner →
          </AppLink>
          <AppLink
            to="/guides/clean-messy-excel-data"
            onNavigate={onNavigate}
            className="text-primary hover:text-accent-light hover:underline"
          >
            Follow the step-by-step Excel cleaning guide →
          </AppLink>
          <AppLink
            to="/pricing"
            onNavigate={onNavigate}
            className="text-primary hover:text-accent-light hover:underline"
          >
            View free browser limits and INR server plans →
          </AppLink>
          <AppLink
            to="/developers"
            onNavigate={onNavigate}
            className="text-primary hover:text-accent-light hover:underline"
          >
            Explore REST API v1 documentation →
          </AppLink>
        </div>
      </section>
    </article>
  );
};
