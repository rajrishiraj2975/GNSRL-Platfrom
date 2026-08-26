# GNSRL Website v3.4.0

## Scope

This deployable folder preserves the complete GNSRL public website and Admin
Panel state through 25 August 2026. It supersedes the v3.3.0 source handoff
while retaining the existing external Turso database architecture and data.

## Release changes

- Promoted the application and package metadata to v3.4.0.
- Synchronized the Next/Vinext health endpoint, FastAPI compatibility health
  endpoint, package metadata, version file and public build record.
- Corrected the stale public build record so it now reports the active release.
- Restored the Account and Password Approvals workspace to the Admin navigation,
  including role permission and password-reset approval controls.
- Enforced the configured password policy for Admin profile password-change
  requests as well as forgot-password resets.
- Corrected the OnScreen content-order normalization used by Admin content
  placement and resolved the remaining strict TypeScript release errors.
- Added strict TypeScript validation to the standard release check.
- Retained the current public website, Admin Panel, membership, content,
  permission, audit, E-mail, contact and upload implementations.
- Preserved the Vercel, Turso, Blob and Resend environment-variable design.
- Prepared a clean deployment package without secrets, database contents,
  dependency folders, build output, caches or local uploads.

## Included

- Complete public website, shared header, pre-footer and footer
- Administration panel and same-origin TypeScript production API
- FastAPI compatibility backend for local development and API tests
- Programs, Research Library and Insights content workflows
- Research Library DOCX import and scholarly record rendering
- Membership application, member management, visibility and ordering tools
- Role, permission, notification and Audit Log administration
- Optimized, referenced production assets under `public/images`
- Vercel configuration, Turso integration and environment templates

## Database safety

Redeploying this package does not replace or erase the external Turso database.
Use the existing `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in Vercel. Bootstrap
administrator variables are only for a genuinely empty database and must not be
left configured after initial provisioning.

## Release validation

The handoff gate consists of the repository `npm run check` command (including
lint, strict TypeScript, structure, assets, production build and Python compile
checks), a running route smoke test, version/health verification and an archive
safety inspection.
Provider-backed E-mail and Blob mutations require controlled Preview/Staging
credentials and are not simulated during source packaging.
