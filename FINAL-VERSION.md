# GNSRL Website v3.5.0 Final

## Release identity

- Version: `v3.5.0`
- GitHub package: `GNSRL-Website-V3.5.0-GitHub-Deployable`
- Architecture: Vinext/React frontend with same-origin TypeScript API
- Database: one external Turso database
- Release date: 26 August 2026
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
- No database contents, credentials, tokens, local uploads, dependency folders,
  build outputs, caches, or raw image masters are stored in this package

## Required Vercel variables

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `TOKEN_SECRET`
- `PUBLIC_SITE_URL`
- `CRON_SECRET`

Optional integrations are documented in `DEPLOYMENT-NOTES.md` and
`.env.example`. Redeploying this package does not replace or erase the external
Turso database.

## Verification

After deployment, the release health endpoint is:

`https://<your-vercel-domain>/api/health`

The expected response identifies version `3.5.0`, includes the public build
record and reports the database as configured, connected, and initialized.

Before export, the release passed lint, strict TypeScript, unit and integration
tests, workspace tests, architecture, line-count, asset and route validation,
Python compilation and the production build.
