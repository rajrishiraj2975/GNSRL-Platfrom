# GNSRL Website v3.5.2 Final

## Release identity

- Version: `v3.5.2`
- GitHub package: `GNSRL-Website-V3.5.2-Deployable`
- Architecture: Vinext/React frontend with same-origin TypeScript API
- Database: one external Turso database
- Release date: 29 August 2026
- Deployment targets: GitHub source control, Vercel and AWS/OCI container hosts

## Final production state

- Public website and administration panel included
- Real public and Admin routes with same-origin API handlers included
- Membership application, approval, member, renewal and payment workflows included
- Deleted members can be recovered by a Super Admin on the same database record and
  Membership ID. Their retained application and form answers remain linked, while
  public visibility, former Admin roles and login access stay disabled pending review
- Role, permission, Super Admin, password and single-session controls included
- Audit, e-mail outbox, scheduled delivery and protected workflow records included
- Library and Insights placement, ordering, searchable records and detail pages included
- Numbered migration `0013` repairs legacy Library Current/Latest ordering gaps on
  deployment, and every later placement change persists a complete contiguous sequence
- Numbered migration `0014` makes the active verified Delivery mailbox the authoritative
  System Sender, replacing any prefilled Sender/template address and updating unsent mail
  while preserving accepted delivery history. Its production checksum is regression-tested
  so even formatting-only edits cannot block Turso initialization
- Numbered migration `0015` enforces four-document Current Research and Latest Research
  sections. Any older overflow safely returns to Search List without unpublishing content
- Numbered migration `0016` makes Membership Deactivated mail immediate and releases any
  older deactivation delivery that was left waiting under a saved template delay
- Library placement now supports explicit full-section replacement, two-way movement and
  gap-free ordering; its shared Library/Insights capacity dialog has visible Close and
  Escape-key dismissal; the public page shows 4 Current, 4 Latest and the first 8 Search List records
- Managed Website, Contact and Access settings included
- Shared contracts, access control, design tokens and architecture boundaries included
- Responsive interface and image-display standards included
- Optimized production assets included under `public/images`
- GitHub validation and Vercel deployment configuration included
- Docker/OCI standalone build, AWS deployment guide and runtime health check included
- Branded PDF downloads embed their complete fonts and approved header logo, and deployed
  content images fall back to the trusted site origin instead of relying on Vercel function files
- Every workflow E-mail dispatches immediately after a successful transaction; Vercel
  retains a daily safety worker and AWS uses an hourly worker for delays and durable retries
- The handover folder contains a private, import-ready Turso data snapshot and source
  upload archive under `deployment-data`; both are explicitly excluded from Git and
  the Vercel bundle
- Dependency folders, build outputs, caches, credentials, tokens and raw image masters
  are not included

## Required Vercel variables

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `TOKEN_SECRET`
- `EMAIL_CREDENTIAL_ENCRYPTION_KEY`
- `PUBLIC_SITE_URL`
- `CRON_SECRET`

Optional integrations are documented in `DEPLOYMENT-NOTES.md` and
`.env.example`. Redeploying this package does not replace or erase the external
Turso database.

## E-mail delivery evidence

`Provider Accepted` means the configured provider accepted the submission; it does
not mean the message reached an inbox. Delivery/bounce webhooks are deferred. Resend
API retries reuse the same key, with provider-side deduplication limited to 24 hours;
later retries are at-least-once. Generic SMTP uses a stable Message-ID but is also
at-least-once after an ambiguous timeout, so a retry can rarely duplicate a message.

## Verification

After deployment, the release health endpoint is:

`https://<your-vercel-domain>/api/health`

The expected response identifies version `3.5.2`, includes the public build
record and reports the database as configured, connected, and initialized.

Before export, the release passed lint, strict TypeScript, unit and integration
tests, workspace tests, architecture, line-count, asset and route validation,
Python compilation and the production build.

Final evidence: 60 test files and 312 tests passed; 438 named production images
were present and referenced; the production dependency audit reported zero known
vulnerabilities; local Website, Admin, Library, Insights, Membership, managed-image
and health requests returned HTTP 200. Both the ordinary Vercel-style production build
and the AWS/self-hosted standalone build served a branded PDF as `application/pdf`.
The health response identified `3.5.2` and reported the copied local database as
configured, connected and initialized.
