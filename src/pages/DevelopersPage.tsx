import React, { useState } from 'react';
import { ArrowRight, KeyRound, ShieldCheck, Terminal } from 'lucide-react';
import { CodeBlock } from '../components/ui/CodeBlock';
import { useAuth } from '../lib/auth/AuthContext';
import { AppLink, type AppRoute } from '../lib/router';
import { RevealSection } from '../components/motion/RevealSection';
import {
  RevealHeading,
  RevealMedia,
  RevealStaggerGrid,
  RevealStaggerItem,
  RevealText,
} from '../components/motion/ScrollReveal';

interface DevelopersPageProps {
  onNavigate?: (to: AppRoute) => void;
}

const PYTHON_EXAMPLE = `import requests

API_KEY = "cd_live_your_api_key_here"
BASE_URL = "https://cleandata-studio.vercel.app/api/v1"

with open("customers.csv", "rb") as f:
    resp = requests.post(
        f"{BASE_URL}/clean",
        headers={
            "Authorization": f"Bearer {API_KEY}",
            "Idempotency-Key": "job-customers-2026-11-19",
        },
        files={"file": ("customers.csv", f, "text/csv")},
        data={
            "operations": "remove_empty_rows,remove_duplicates,trim_whitespace,normalize_emails",
            "output_format": "csv",
        },
        timeout=30,
    )

resp.raise_for_status()
job = resp.json()
print("Job ID:", job["job_id"], "Status:", job["status"])`;

const JS_EXAMPLE = `const form = new FormData();
form.append("file", fileInput.files[0]);
form.append("operations", "remove_empty_rows,remove_duplicates,trim_whitespace,normalize_emails");
form.append("output_format", "csv");

const response = await fetch("https://cleandata-studio.vercel.app/api/v1/clean", {
  method: "POST",
  headers: {
    Authorization: "Bearer cd_live_your_api_key_here",
    "Idempotency-Key": "job-customers-2026-11-19",
  },
  body: form,
});

const result = await response.json();
console.log(result.job_id, result.status);`;

const CREDITS_SAMPLE_JSON = `{
  "success": true,
  "plan_name": "Pro",
  "wallet": {
    "subscription_balance": 482,
    "purchased_balance": 150,
    "total_credits": 632,
    "credit_unit_rows": 1000
  }
}`;

const USAGE_SAMPLE_JSON = `{
  "success": true,
  "plan_name": "Pro",
  "rate_limit_per_min": 60,
  "items": [
    {
      "id": "usg_01j9k...",
      "endpoint": "/v1/clean",
      "credits_used": 2,
      "response_status": 200,
      "created_at": "2026-11-19T10:42:18Z"
    }
  ]
}`;

const ERROR_JSON_EXAMPLE = `{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_CREDITS",
    "message": "This job requires 12 credits, but your wallet has 5 available.",
    "request_id": "req_9f2c8b1a"
  }
}`;

const ENDPOINTS = [
  { method: 'POST', path: '/v1/files/upload', purpose: 'Upload dataset (multipart) and receive file_id' },
  { method: 'POST', path: '/v1/clean', purpose: 'Create cleaning job from file_id or inline multipart file' },
  { method: 'GET', path: '/v1/jobs/{job_id}', purpose: 'Fetch job status, row counts, and summary' },
  { method: 'GET', path: '/v1/jobs/{job_id}/report', purpose: 'Retrieve validation report and quality score breakdown' },
  { method: 'GET', path: '/v1/jobs/{job_id}/download', purpose: 'Issue short-lived signed download URL' },
  { method: 'GET', path: '/v1/usage', purpose: 'Inspect API rate limits and recent request usage' },
  { method: 'GET', path: '/v1/credits', purpose: 'Inspect subscription vs. purchased credit balances' },
];

export const DevelopersPage: React.FC<DevelopersPageProps> = ({ onNavigate }) => {
  const [sdkTab, setSdkTab] = useState<'python' | 'javascript'>('python');
  const { user } = useAuth();

  return (
    <div className="mx-auto max-w-[1160px] space-y-space-500 px-space-200 py-space-500 sm:px-space-300 sm:py-space-700">
      <div className="glass-surface rounded-md p-space-300 sm:p-space-400 flex flex-col gap-space-200 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl space-y-space-100">
          <p className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary">
            <Terminal className="h-3.5 w-3.5 text-accent-light" aria-hidden="true" />
            <span>CleanData REST API v1</span>
          </p>
          <RevealHeading
            as="h1"
            immediate
            className="font-heading text-heading-section-mobile sm:text-heading-section hero-heading-gradient text-balance"
          >
            One cleaning engine behind a predictable REST API
          </RevealHeading>
          <RevealText immediate delay={0.12} className="font-body text-body-md leading-relaxed text-text-secondary">
            Submit CSV and XLSX files via multipart upload, apply deterministic cleaning rules with idempotency keys, and inspect structured quality reports. Authenticate with{' '}
            <code className="font-mono text-xs text-accent-light bg-surface-elevated px-1.5 py-0.5 rounded border border-outline">
              Authorization: Bearer cd_live_...
            </code>{' '}
            on Pro (60 req/min) or Business (240 req/min).
          </RevealText>
        </div>

        {onNavigate && (
          <div className="flex shrink-0 flex-wrap items-center gap-space-100">
            <AppLink
              to={user ? '/dashboard/api-keys' : '/auth'}
              onNavigate={onNavigate}
              className="glass-btn-primary inline-flex min-h-[42px] items-center gap-2 rounded px-space-200 py-space-75 font-label text-label-md whitespace-nowrap shrink-0"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>{user ? 'Manage API Keys' : 'Sign in for API Access'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </AppLink>
            <AppLink
              to="/pricing"
              onNavigate={onNavigate}
              className="glass-btn-secondary inline-flex min-h-[42px] items-center rounded px-space-200 py-space-75 font-label text-label-md whitespace-nowrap shrink-0"
            >
              <span>API Plans &amp; Limits</span>
            </AppLink>
          </div>
        )}
      </div>

      {/* Quick Start */}
      <RevealSection aria-labelledby="quickstart-heading" className="space-y-space-200">
        <div className="flex flex-wrap items-center justify-between gap-space-100">
          <RevealHeading id="quickstart-heading" className="font-heading text-heading-card text-text-primary">
            Quick Start Example
          </RevealHeading>
          <div className="glass-segmented inline-flex rounded p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={sdkTab === 'python'}
              onClick={() => setSdkTab('python')}
              className={`rounded px-space-200 py-1.5 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sdkTab === 'python'
                  ? 'bg-primary text-on-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Python
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sdkTab === 'javascript'}
              onClick={() => setSdkTab('javascript')}
              className={`rounded px-space-200 py-1.5 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sdkTab === 'javascript'
                  ? 'bg-primary text-on-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              JavaScript
            </button>
          </div>
        </div>

        <RevealMedia>
          <CodeBlock
            language={sdkTab}
            label={sdkTab === 'python' ? 'python · POST /v1/clean' : 'javascript · POST /v1/clean'}
            code={sdkTab === 'python' ? PYTHON_EXAMPLE : JS_EXAMPLE}
          />
        </RevealMedia>
      </RevealSection>

      {/* Endpoint Reference */}
      <RevealSection aria-labelledby="endpoints-heading" className="space-y-space-200">
        <RevealHeading id="endpoints-heading" className="font-heading text-heading-card text-text-primary">
          REST Endpoints Contract (<code className="font-mono text-accent-light">/v1</code>)
        </RevealHeading>

        <RevealMedia className="glass-table-wrap overflow-x-auto rounded-md">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-outline bg-surface-elevated text-text-secondary">
              <tr>
                <th scope="col" className="px-4 py-3.5 font-semibold">Method</th>
                <th scope="col" className="px-4 py-3.5 font-semibold">Endpoint</th>
                <th scope="col" className="px-4 py-3.5 font-semibold">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {ENDPOINTS.map((ep) => (
                <tr key={ep.path} className="hover:bg-surface-elevated/40 transition-colors">
                  <td className="px-4 py-3 font-mono font-semibold text-accent-light whitespace-nowrap">
                    {ep.method}
                  </td>
                  <td className="px-4 py-3 font-mono text-text-primary whitespace-nowrap">
                    {ep.path}
                  </td>
                  <td className="px-4 py-3 text-text-secondary">{ep.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </RevealMedia>
      </RevealSection>

      {/* Credits & Usage Sample Payloads */}
      <RevealSection aria-labelledby="account-endpoints-heading" className="space-y-space-200">
        <RevealHeading id="account-endpoints-heading" className="font-heading text-heading-card text-text-primary">
          Credits &amp; Usage Responses
        </RevealHeading>
        <RevealStaggerGrid className="grid grid-cols-1 gap-space-300 lg:grid-cols-2" staggerDelay={0.1}>
          <RevealStaggerItem className="space-y-space-100">
            <h3 className="font-label text-label-sm text-text-secondary">
              <code className="font-mono text-accent-light">GET /v1/credits</code> — Wallet Balances
            </h3>
            <CodeBlock language="json" label="application/json · 200" code={CREDITS_SAMPLE_JSON} />
          </RevealStaggerItem>
          <RevealStaggerItem className="space-y-space-100">
            <h3 className="font-label text-label-sm text-text-secondary">
              <code className="font-mono text-accent-light">GET /v1/usage</code> — Rate Limit &amp; Logs
            </h3>
            <CodeBlock language="json" label="application/json · 200" code={USAGE_SAMPLE_JSON} />
          </RevealStaggerItem>
        </RevealStaggerGrid>
      </RevealSection>

      {/* Error format & SSRF note */}
      <RevealSection className="space-y-space-200">
        <RevealStaggerGrid className="grid grid-cols-1 gap-space-300 lg:grid-cols-2" staggerDelay={0.1}>
          <RevealStaggerItem className="space-y-space-100">
            <h2 className="font-title text-title-md text-text-primary">
              Consistent JSON Error Format
            </h2>
            <CodeBlock language="json" label="application/json · 402" code={ERROR_JSON_EXAMPLE} />
          </RevealStaggerItem>

          <RevealStaggerItem className="glass-surface rounded-md p-space-300 space-y-space-100 text-xs text-text-secondary leading-relaxed">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
              <h2 className="font-title text-title-md text-text-primary">
                Security &amp; Ingestion Rules
              </h2>
            </div>
          <p>
            <strong className="font-semibold text-text-primary">Uploaded Files Only (No Remote URLs):</strong>{' '}
            First-release API endpoints accept multipart file uploads only—remote dataset URL fetching is intentionally disabled to eliminate SSRF exposure.
          </p>
          <p>
            <strong className="font-semibold text-text-primary">API Key Handling:</strong>{' '}
            Keys use the <code className="font-mono text-accent-light">cd_live_</code> prefix, are displayed once at creation, and only a peppered HMAC-SHA256 hash is persisted.
          </p>
          <p>
            <strong className="font-semibold text-text-primary">Idempotency &amp; Rate Limits:</strong>{' '}
            Include <code className="font-mono text-accent-light">Idempotency-Key</code> on <code className="font-mono text-accent-light">POST /v1/clean</code> retries to prevent duplicate credit reservation. Rate-limited responses return <code className="font-mono text-accent-light">429</code> with <code className="font-mono text-accent-light">Retry-After</code> and <code className="font-mono text-accent-light">X-RateLimit-*</code> headers.
          </p>
          </RevealStaggerItem>
        </RevealStaggerGrid>
      </RevealSection>

      {/* Developer AEO FAQ & Cross-links */}
      <RevealSection aria-labelledby="dev-faq-heading" className="glass-surface-subtle rounded-md p-space-300 space-y-space-200 text-xs text-text-secondary">
        <h2 id="dev-faq-heading" className="font-title text-title-md text-text-primary">
          REST API Authentication, Quotas &amp; Billing Questions
        </h2>
        <div className="grid grid-cols-1 gap-space-200 md:grid-cols-3">
          <div className="space-y-1">
            <h3 className="font-label text-label-sm text-text-primary">
              How do I authenticate with CleanData REST API v1?
            </h3>
            <p className="leading-relaxed">
              Send <code className="font-mono text-accent-light">Authorization: Bearer cd_live_...</code> against <code className="font-mono text-accent-light">https://cleandata-studio.vercel.app/api/v1</code>. Keys are available on Pro (60 req/min) and Business (240 req/min) plans.
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="font-label text-label-sm text-text-primary">
              What files and exports does /v1/clean support?
            </h3>
            <p className="leading-relaxed">
              Submit CSV, TSV, TXT, or static XLSX files via multipart form upload (100 MB on Pro, 250 MB on Business) and receive cleaned CSV/XLSX outputs plus structured JSON quality score reports.
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="font-label text-label-sm text-text-primary">
              How does Idempotency-Key protect my credits?
            </h3>
            <p className="leading-relaxed">
              Passing an <code className="font-mono text-accent-light">Idempotency-Key</code> header prevents duplicate job creation or double credit charges across network retries, at 1 credit per 1,000 rows processed.
            </p>
          </div>
        </div>
        {onNavigate && (
          <p className="pt-space-100 border-t border-outline flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-medium text-text-primary">Explore CleanData Studio:</span>
            <AppLink to="/cleaner" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
              Try Browser Cleaner (≤5 MB Free)
            </AppLink>
            <AppLink to="/pricing" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
              Compare Pro &amp; Business Plans
            </AppLink>
            <AppLink to="/privacy" onNavigate={onNavigate} className="text-primary hover:text-accent-light hover:underline">
              Data Retention &amp; Privacy
            </AppLink>
          </p>
        )}
      </RevealSection>
    </div>
  );
};
