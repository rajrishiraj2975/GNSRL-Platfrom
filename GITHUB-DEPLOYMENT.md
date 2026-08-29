# GitHub and Vercel deployment

This v3.5.2 folder is prepared for a private GitHub repository and deployment
through Vercel's Git integration. Runtime source and production assets are separated
from the local-to-Turso transfer bundle. Local secrets, database snapshots, source
uploads, dependencies, caches and build output are excluded by Git/Vercel rules.

## 1. Create the GitHub repository

1. Create a new **private** GitHub repository without adding a README, license
   or `.gitignore`.
2. Add the contents of this folder at the repository root.
3. Use `main` as the protected release branch.
4. Require the included **Validate** GitHub Actions check before pull requests
   can merge into `main`.
5. Do not add application secrets to GitHub files or commit history.

The workflow in `.github/workflows/validate.yml` installs the locked dependency
versions and runs the complete release check for each pull request and push to
`main`.

## 2. Connect Vercel

1. In Vercel, select **Add New → Project** and import the private GitHub
   repository.
2. Keep the repository root as the Vercel root directory.
3. Configure independent **Preview** and **Production** environment values.
4. Deploy Preview first. Promote to Production only after validation.

Do not store `VERCEL_TOKEN`, Vercel project identifiers, Turso credentials or
application secrets in the repository. Vercel's Git integration does not need
a committed `.vercel` folder.

## 3. Configure services

Required values are documented in `.env.example` and `DEPLOYMENT-NOTES.md`:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `TOKEN_SECRET`
- `PUBLIC_SITE_URL`
- `CRON_SECRET`

Configure Vercel Blob and Resend values when managed uploads and production
E-mail delivery are enabled. Preview must use a separate database, Blob store,
sender identity and secrets; it must never send live member or Audit E-mails.

## 4. Verify Preview

1. Confirm the GitHub **Validate** check passed.
2. Confirm `/api/health` reports version `3.5.2` and a connected, initialized
   database.
3. Test Website, Membership, Library and Insights public routes.
4. Test Admin login, direct Admin URLs, permissions and a non-destructive save.
5. Confirm the System Sender is configured before enabling mail flows.
6. Confirm scheduled E-mail processing rejects unauthenticated requests.

## 5. Release control

Use pull requests for all future changes. Keep database migrations numbered and
immutable, stable permission codes in shared access control, transactional Audit
and outbox records for business changes, and tests for every affected workflow.
Vercel Production promotion remains an explicit release decision after Preview
verification.
