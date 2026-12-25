import React from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AppLink, type AppRoute } from '../lib/router';

interface ExcelCleaningGuidePageProps {
  onNavigate: (to: AppRoute) => void;
  onTrySampleFile?: () => void;
}

const GUIDE_STEPS = [
  {
    step: '01',
    title: 'Upload your XLSX or CSV export and inspect structure',
    body: 'Open the online CSV and Excel data cleaner and drop your workbook (.xlsx) or delimited file (.csv, .tsv, .txt). CleanData Studio automatically detects the encoding, delimiter, worksheet tabs, header names, and column types. Files up to 5 MB run locally inside your browser with zero server upload; larger files up to 250 MB can switch to the FastAPI server workflow.',
  },
  {
    step: '02',
    title: 'Review the Data Profiling Dashboard before editing',
    body: 'Check total rows, missing-value percentages, duplicate row counts, unique values per column, numeric minimum/maximum/mean/median, and earliest-to-latest date ranges. Look for completely empty columns and mixed-type columns where text markers like "free" or "N/A" leaked into numeric columns.',
  },
  {
    step: '03',
    title: 'Inspect cell-level Red, Orange, and Yellow highlights',
    body: 'Switch to the Spreadsheet Grid to review individual flagged cells. Red highlights mark invalid emails, junk phone numbers, impossible dates, out-of-range numbers, and formula-injection triggers. Orange highlights mark suspicious or inconsistent values such as ambiguous dates, extra spaces, uppercase emails, or mixed data types. Yellow highlights mark blank cells and placeholder tokens like "N/A", "null", "??", or "-". Use Previous issue, Next issue, or Jump to row to inspect every problem without auto-overwriting data.',
  },
  {
    step: '04',
    title: 'Remove blank rows and deduplicate safely',
    body: 'Drop completely blank separator rows first, then choose exact-row deduplication or key-based deduplication by email or customer ID. Key-based matching preserves populated values cleanly and reports removed duplicates so nothing disappears silently.',
  },
  {
    step: '05',
    title: 'Trim whitespace, fix casing, and clear placeholder tokens',
    body: 'Leading and trailing spaces cause CRM imports to create duplicate records even when two names look identical. Run Trim Whitespace to strip outer spaces and collapse repeated inner spaces, normalize casing on text columns while keeping identifiers untouched, and convert literal placeholders ("N/A", "null", "none", "??") into true empty cells.',
  },
  {
    step: '06',
    title: 'Standardize ambiguous Excel dates explicitly',
    body: 'Dates like 03/04/2025 can mean 3 April (day-first, DD/MM) or 4 March (month-first, MM/DD). CleanData Studio never guesses ambiguous numeric dates silently—confirm your source region format explicitly before converting valid dates to ISO 8601 (YYYY-MM-DD).',
  },
  {
    step: '07',
    title: 'Validate emails, phone numbers, and numeric bounds',
    body: 'Check email syntax (local@domain.tld) and lowercase valid addresses for clean deduplication keys. Normalize phone numbers against your selected default region (for example India +91 or US +1) into E.164, International, or National format while flagging repeated-digit or sequential junk entries.',
  },
  {
    step: '08',
    title: 'Compare before/after diffs and export safely',
    body: 'Review side-by-side diffs and the completion receipt before downloading CSV or XLSX. Formula-injection protection prefixes unsafe leading characters (=, +, -, @, tab, CR) with a plain-text guard while preserving valid +91 phone literals and leading zeros in PIN/ZIP codes and SKUs.',
  },
];

const COMMON_PROBLEMS = [
  {
    symptom: 'Leading/trailing spaces in names or emails',
    impact: 'Breaks CRM email matching and creates duplicate accounts.',
    fix: 'Trim Whitespace + collapse repeated internal spaces.',
  },
  {
    symptom: 'Mixed DD/MM/YYYY and YYYY-MM-DD dates',
    impact: 'Shifts reporting months or fails database import validation.',
    fix: 'Confirm Day-first vs Month-first explicitly, then export YYYY-MM-DD.',
  },
  {
    symptom: 'Literal "N/A", "null", or "??" in numeric columns',
    impact: 'Turns numeric columns into text and breaks Excel SUM/AVG formulas.',
    fix: 'Placeholder-to-Null cleanup converts markers into clean empty cells.',
  },
  {
    symptom: 'Cells starting with =, +, -, or @',
    impact: 'Can trigger active formula execution when reopened in Excel or Sheets.',
    fix: 'Default Formula Guard escapes risky prefixes while keeping valid +91 numbers.',
  },
  {
    symptom: 'Dropped leading zeros in PIN codes or SKUs',
    impact: 'Corrupts postal codes, phone prefixes, and product identifiers.',
    fix: 'Text-safe CSV and XLSX exports preserve identifier strings verbatim.',
  },
];

export const ExcelCleaningGuidePage: React.FC<ExcelCleaningGuidePageProps> = ({
  onNavigate,
  onTrySampleFile,
}) => {
  return (
    <article className="mx-auto max-w-4xl space-y-space-500 px-space-200 py-space-500 sm:px-space-300 sm:py-space-700">
      <header className="space-y-space-200 border-b border-outline pb-space-400">
        <p className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary">
          <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Spreadsheet Preparation Guide</span>
        </p>

        <h1 className="font-heading text-heading-section-mobile sm:text-heading-section hero-heading-gradient text-balance">
          How to Clean Messy Excel Data Before Import
        </h1>

        <p className="font-body text-body-md leading-relaxed text-text-secondary">
          A practical, step-by-step Excel data cleaning walkthrough for preparing raw XLSX and CSV spreadsheets before importing them into CRMs, accounting software, e-commerce catalogs, or SQL databases—using deterministic rules with zero silent guesswork.
        </p>

        <div className="flex flex-wrap items-center gap-space-100 pt-space-50">
          <AppLink
            to="/cleaner"
            onNavigate={onNavigate}
            className="glass-btn-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-space-200 py-space-75 font-label text-label-md"
          >
            <span>Open Online Data Cleaner</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </AppLink>

          <a
            href="/samples/messy_customers.csv"
            download="messy_customers.csv"
            className="glass-btn-secondary inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-space-200 py-space-75 font-label text-label-md"
          >
            <Download className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Download Sample CSV</span>
          </a>

          {onTrySampleFile && (
            <button
              type="button"
              onClick={onTrySampleFile}
              className="inline-flex min-h-[42px] items-center gap-1.5 px-space-100 font-label text-label-md text-primary hover:text-accent-light hover:underline cursor-pointer"
            >
              <span>Load sample right in cleaner</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      <section
        aria-labelledby="sample-dataset-heading"
        className="glass-surface rounded-lg p-space-300 space-y-space-200"
      >
        <div className="space-y-1">
          <h2 id="sample-dataset-heading" className="font-title text-title-lg text-text-primary">
            Practice with a realistic messy dataset
          </h2>
          <p className="text-sm leading-relaxed text-text-secondary">
            The downloadable sample file{' '}
            <code className="font-mono text-xs text-accent-light">messy_customers.csv</code>{' '}
            contains 8 data rows with every common spreadsheet import defect: a blank row, an exact duplicate row, leading/trailing spaces, uppercase and invalid emails, an ambiguous date (
            <code className="font-mono text-xs">03/04/2025</code>), an unparseable date (
            <code className="font-mono text-xs">not-a-date</code>), a placeholder marker (
            <code className="font-mono text-xs">N/A</code>), a negative order total, and formula-injection strings (
            <code className="font-mono text-xs">=CMD(&apos;calc&apos;)</code>,{' '}
            <code className="font-mono text-xs">+1+1</code>,{' '}
            <code className="font-mono text-xs">@SUM(A1:A2)</code>).
          </p>
        </div>

        <div className="overflow-x-auto rounded-md border border-outline bg-surface">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-background-secondary border-b border-outline text-text-secondary">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">Common Excel Defect</th>
                <th scope="col" className="px-3 py-2 font-semibold">Import Impact</th>
                <th scope="col" className="px-3 py-2 font-semibold">Deterministic Fix</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {COMMON_PROBLEMS.map((item) => (
                <tr key={item.symptom}>
                  <td className="px-3 py-2.5 font-medium text-text-primary">{item.symptom}</td>
                  <td className="px-3 py-2.5 text-text-secondary">{item.impact}</td>
                  <td className="px-3 py-2.5 text-text-secondary">{item.fix}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="walkthrough-heading" className="space-y-space-200">
        <h2 id="walkthrough-heading" className="font-heading text-heading-card text-text-primary">
          Step-by-step Excel and CSV data cleaning workflow
        </h2>

        <ol className="space-y-space-200">
          {GUIDE_STEPS.map((item) => (
            <li
              key={item.step}
              className="glass-surface rounded-lg p-space-200 sm:p-space-300 flex gap-space-200"
            >
              <span className="font-mono text-sm font-semibold text-primary tabular-nums shrink-0 pt-0.5">
                {item.step}
              </span>
              <div className="space-y-1">
                <h3 className="font-title text-title-md text-text-primary">{item.title}</h3>
                <p className="text-sm leading-relaxed text-text-secondary">{item.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="pre-import-checklist-heading"
        className="glass-surface rounded-lg p-space-300 space-y-space-200"
      >
        <h2 id="pre-import-checklist-heading" className="font-title text-title-lg text-text-primary">
          Pre-import verification checklist
        </h2>
        <ul className="grid grid-cols-1 gap-space-100 sm:grid-cols-2 text-sm text-text-secondary">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            <span>Zero completely blank or unintended duplicate rows remain.</span>
          </li>
          <li className="flex items-start gap-2">
            <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>Day-first (DD/MM) or Month-first (MM/DD) date order was explicitly confirmed.</span>
          </li>
          <li className="flex items-start gap-2">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>Emails are trimmed, lowercased, and syntax-checked; phones match your target region.</span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            <span>Formula-injection guard is enabled and leading zeros are preserved in IDs/PIN codes.</span>
          </li>
          <li className="flex items-start gap-2 sm:col-span-2">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Download both the cleaned CSV/XLSX file and the Issues CSV audit log when cleaning files for team handoff.
            </span>
          </li>
        </ul>
      </section>

      <section
        aria-labelledby="next-resources-heading"
        className="glass-surface-elevated rounded-lg p-space-300 space-y-space-200"
      >
        <h2 id="next-resources-heading" className="font-title text-title-lg text-text-primary">
          Continue exploring CleanData Studio
        </h2>
        <p className="text-sm leading-relaxed text-text-secondary">
          Ready to run these exact checks on your own file? Start free in your browser (up to 5 MB), compare browser-based CSV cleaning workflows, or review INR server credit plans for larger spreadsheets.
        </p>
        <div className="flex flex-wrap gap-x-space-300 gap-y-space-100 text-sm font-medium">
          <AppLink
            to="/cleaner"
            onNavigate={onNavigate}
            className="text-primary hover:text-accent-light hover:underline"
          >
            Clean CSV and Excel files online →
          </AppLink>
          <AppLink
            to="/compare/browser-csv-cleaning-tools"
            onNavigate={onNavigate}
            className="text-primary hover:text-accent-light hover:underline"
          >
            Compare browser-based CSV cleaning tools →
          </AppLink>
          <AppLink
            to="/pricing"
            onNavigate={onNavigate}
            className="text-primary hover:text-accent-light hover:underline"
          >
            Compare free browser limits and INR plans →
          </AppLink>
          <AppLink
            to="/developers"
            onNavigate={onNavigate}
            className="text-primary hover:text-accent-light hover:underline"
          >
            Automate cleaning with REST API v1 →
          </AppLink>
        </div>
      </section>
    </article>
  );
};
