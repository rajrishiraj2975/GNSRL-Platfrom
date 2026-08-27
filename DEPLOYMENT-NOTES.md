# GNSRL Website v3.5.1

This is the clean, deployable Vercel package for the GNSRL website and administration application.

## Included

- Current website and administration source code
- Optimized runtime images in `public/images`
- Vercel configuration and serverless API handlers
- Single Turso database architecture
- Safe environment-variable templates

Local build outputs, dependencies, caches, secrets, database files, uploads, and large master-image working files are intentionally excluded.

## Vercel environment variables

Configure these variables separately for each Vercel environment:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `TOKEN_SECRET`
- `PUBLIC_SITE_URL`
- `CRON_SECRET`

Optional service variables:

- `BLOB_READ_WRITE_TOKEN`
- `RESEND_API_KEY`
- `RESET_EMAIL_FROM`
- `MAX_UPLOAD_BYTES`
- `GNSRL_PRIMARY_SUPER_ADMIN_EMAIL` (one-time protected-owner binding for an existing database)
- `ADMIN_INVITATION_HOURS` (defaults to 24 hours)
- `AUDIT_EMAIL_ATTACHMENT_LIMIT_MB` (defaults to 5 MB; larger archives use a protected link)

Use a long, random value for `TOKEN_SECRET`. Do not reuse a database token or commit secrets into this folder.
Use a separate long, random value for `CRON_SECRET`. Vercel uses it to authenticate
the daily E-mail and renewal-reminder worker.

## Environment isolation

- Production uses the production Turso database, production Blob store,
  production sender and a production-only `TOKEN_SECRET`.
- Preview uses a separate preview Turso database, separate Blob store, separate
  `TOKEN_SECRET`, preview URL and a non-production/test sender configuration.
- Development uses local-only resources from `.env.local`.
- Never copy production database or Blob credentials into Preview. A Preview
  build must not send live member or Audit e-mails.

For a new empty database only, an initial administrator can be provisioned with
`GNSRL_BOOTSTRAP_ADMIN_EMAIL`, `GNSRL_BOOTSTRAP_ADMIN_PASSWORD` and optional
`GNSRL_BOOTSTRAP_ADMIN_NAME`. Remove the bootstrap password variable after the
first successful deployment. Existing databases do not require these values.

For the first v3.5 deployment against an existing database, set
`GNSRL_PRIMARY_SUPER_ADMIN_EMAIL` to the existing account that must own the
permanent Primary SA position. The migration fails closed if that E-mail does
not match an existing Admin login identity; no name, E-mail or password is
embedded in the package. After the protected position is bound, later changes
must use the Super Admins screen and this variable cannot replace the owner.

## Deployment

1. Upload the clean folder to a private GitHub repository by following
   `GITHUB-DEPLOYMENT.md`.
2. Import that GitHub repository into Vercel with the repository root selected.
3. Add the environment variables above.
4. Deploy. The included `vercel.json` supplies the project configuration.
5. Verify `/api/health` after deployment. It should report the database as configured, connected, and initialized.
6. In **Contact → E-mail**, configure the System Sender and verify the sending domain before enabling production delivery.
7. Confirm `/api/cron/email` rejects an ordinary request and that the first scheduled run processes the outbox.

Deploy to Preview first and run the automated, database and browser smoke
checks. Production promotion remains a separate, explicit approval step.

Redeploying this package does not replace or erase the external Turso database.

## Local validation

```bash
npm ci
npm run check
```

Current production URL: https://gnsrl-vercel-deployment-v01.vercel.app
