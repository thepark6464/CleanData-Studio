# Backend persistence reliability assessment

Date: 2026-12-26
Repository baseline: `main` at `5009a85a62a06cb4617424887c96611ea80fb673`

## Finding

The current FastAPI backend uses `LocalPrivateStorage` initialized with `/tmp/cleandata_storage`. Its upload registry, job registry, and idempotency index are Python in-memory dictionaries. The file and job routes rely on these objects for later processing, status, report, and download requests.

On Vercel serverless, separate requests are not guaranteed to reach the same instance. The temporary filesystem and process memory are not durable or shared. Consequently, an upload followed by a processing/status/download request can fail when requests are routed to different instances or after an instance is recycled.

The code does write some authenticated job metadata and reports to Supabase, but the route handlers still read the active job and artifact from the in-memory registry and local filesystem. This does not close the reliability gap.

## Live Supabase inspection

Read-only inspection of the connected CleanData Studio Supabase project found:

- No rows in `storage.buckets` (no Storage bucket currently provisioned).
- `public.cleaning_jobs` exists, but currently contains zero rows.
- The existing `cleaning_jobs` table has `input_path` and `output_path`, but no stable public job key for looking up a job across serverless instances.

These are observations at the time of inspection, not a claim that the app has never processed jobs. Anonymous jobs are not currently persisted by the route code.

## Proposed remediation

1. Add a private Supabase Storage bucket for source and output artifacts. Do not make it public.
2. Store only object keys in `cleaning_jobs.input_path` and `output_path`; use the service-role key exclusively on the backend.
3. Add a stable, opaque `job_key` to `cleaning_jobs` so API-facing job IDs can be resolved across instances, including anonymous jobs if anonymous job history remains supported.
4. Persist upload metadata and idempotency mapping in Supabase instead of relying on process memory.
5. Update upload, clean, list/status/report, signed-download, and cleanup paths to read/write durable storage and database records.
6. Keep ownership checks, signed download TTL, input retention (24 hours), and output retention (7 days).
7. Add tests that deliberately create separate app instances between upload, processing, status, report, and download requests. Verify authorization isolation, expiry, idempotency, and failure cleanup.
8. Roll out only after the migration and private bucket are provisioned and preview integration tests pass.

## Safety and rollout

- This assessment does not modify the production database, Storage buckets, Vercel environment variables, or production deployment.
- The remediation must be implemented and tested on this branch and a preview deployment first.
- Do not merge to `main` or deploy to production without explicit approval.
- If a migration is needed, create it using the Supabase CLI migration workflow and inspect its SQL before applying it to production.
