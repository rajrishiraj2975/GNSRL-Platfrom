# GNSRL Website v3.5.2 Final

## Release identity

- Version: `v3.5.2`
- GitHub package: `GNSRL-Website-V3.5.2-Deployable`
- Architecture: Vinext/React frontend with same-origin TypeScript API
- Database: one external Turso database
- Release date: 29 August 2026
- Deployment targets: GitHub source control and Vercel

## Final production state

- Public website and administration panel included
- Real public and Admin routes with same-origin API handlers included
- Membership application, approval, member, renewal and payment workflows included
- Role, permission, Super Admin, password and single-session controls included
- Audit, e-mail outbox, scheduled delivery and protected workflow records included
- Library and Insights placement, ordering, searchable records and detail pages included
- Managed Website, Contact and Access settings included
- Shared contracts, access control, design tokens and architecture boundaries included
- Responsive interface and image-display standards included
- Optimized production assets included under `public/images`
- GitHub validation and Vercel deployment configuration included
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

Final evidence: 55 test files and 294 tests passed; 438 named production images
were present and referenced; the production dependency audit reported zero known
vulnerabilities; local Website, Admin, Library, Insights, Membership, managed-image
and health requests returned HTTP 200. The health response identified `3.5.2` and
reported the copied local database as configured, connected and initialized.
