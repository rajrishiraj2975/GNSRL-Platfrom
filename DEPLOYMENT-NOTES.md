# GNSRL Website v3.5.2

This is the clean, deployable Vercel package for the GNSRL website and administration application.

## Included

- Current website and administration source code
- Optimized runtime images in `public/images`
- Vercel configuration and serverless API handlers
- Single Turso database architecture
- Safe environment-variable templates

Local build outputs, dependencies, caches, secrets and large master-image working files
are excluded from the Vercel bundle. At the owner's request, this handover folder also
contains an import-ready Turso snapshot and its source upload archive under
`deployment-data/`; `.vercelignore` and `.gitignore` prevent those private transfer
artifacts from entering the application bundle or source control.

## Vercel environment variables

Configure these variables separately for each Vercel environment:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `TOKEN_SECRET`
- `EMAIL_CREDENTIAL_ENCRYPTION_KEY`
- `PUBLIC_SITE_URL`
- `CRON_SECRET`

Optional service variables:

- `BLOB_READ_WRITE_TOKEN`
- `RESEND_API_KEY`
- `EMAIL_CREDENTIAL_ENCRYPTION_PREVIOUS_KEYS` (temporary, rotation only)
- `RESET_EMAIL_FROM`
- `MAX_UPLOAD_BYTES`
- `GNSRL_PRIMARY_SUPER_ADMIN_EMAIL` (one-time protected-owner binding for an existing database)
- `ADMIN_INVITATION_HOURS` (defaults to 24 hours)
- `AUDIT_EMAIL_ATTACHMENT_LIMIT_MB` (defaults to 5 MB; larger archives use a protected link)

Use a long, random value for `TOKEN_SECRET`. Do not reuse a database token or commit secrets into this folder.
Use a separate high-entropy value of at least 32 characters for
`EMAIL_CREDENTIAL_ENCRYPTION_KEY`. It protects saved Resend/SMTP credentials with
AES-256-GCM. The application accepts `TOKEN_SECRET` as a compatibility fallback,
but sharing one key couples token and E-mail-credential rotation and increases outage
risk; production should always configure the dedicated key.
Use a separate long, random value for `CRON_SECRET`. Vercel uses it to authenticate
the daily E-mail and renewal-reminder worker.

### E-mail credential key rotation

1. Keep the old dedicated key available and deploy a new high-entropy
   `EMAIL_CREDENTIAL_ENCRYPTION_KEY`.
2. Temporarily put the old key in the comma-separated
   `EMAIL_CREDENTIAL_ENCRYPTION_PREVIOUS_KEYS` value. Never expose the values in logs,
   tickets or source control. When moving from the legacy `TOKEN_SECRET` fallback to a
   dedicated key, the old `TOKEN_SECRET` must be listed here explicitly for this one-time
   transition; it is never appended to the decrypt keyring silently.
3. In **E-mail → Delivery**, verify the saved candidate. Successful verification
   decrypts the compatible old envelope, rewraps it with the current key and promotes
   that exact verified candidate without interrupting the existing active provider.
4. Confirm provider acceptance with a one-member Messages test. This does not prove
   inbox placement or final delivery.
5. Remove the retired key from `EMAIL_CREDENTIAL_ENCRYPTION_PREVIOUS_KEYS` and redeploy.
   Do not retire it before rewrap succeeds; doing so makes the old envelope unreadable.

Delivery logs persist `accepted` only after the provider accepts a submission and retain
the provider message ID when one is returned. `Delivered` is a separate outcome that is
not currently populated because delivery/bounce webhook ingestion is not implemented.
Resend API retries reuse the durable internal key, but Resend retains provider-side
idempotency keys for 24 hours; a retry outside that window is at-least-once. Generic SMTP
has no universal idempotency protocol: it uses a stable Message-ID, but an interrupted or
ambiguous attempt followed by a retry can rarely duplicate a message.

Custom SMTP accepts ports 1–65535 for legitimate hosted-provider variants, but resolves
and pins only public DNS addresses and requires TLS or STARTTLS. Prefer the provider's
documented submission ports—normally 465 (TLS), 587 or 2525 (STARTTLS)—and never point it
at an unrelated public service.

## Environment isolation

- Production uses the production Turso database, production Blob store,
  production sender and a production-only `TOKEN_SECRET`.
- Preview uses a separate preview Turso database, separate Blob store, separate
  `TOKEN_SECRET`, preview URL and a non-production/test sender configuration.
- Development uses local-only resources from `.env.local`.
- Never copy production database or Blob credentials into Preview. A Preview
  build must not send live member or Audit e-mails.

For a new empty database, the deployable source creates Saksham Arora as the
protected Primary Super Admin. The owner-approved initial credential is stored
only as a one-way PBKDF2 hash and the first session is restricted to completing
the mandatory password change. Once established, later restarts or deployments
never replace the Primary identity or reset its password.

For the first v3.5 deployment against an existing database, set
`GNSRL_PRIMARY_SUPER_ADMIN_EMAIL` to the existing account that must own the
permanent Primary SA position. The migration fails closed if that E-mail does
not match an existing Admin login identity. After the protected position is bound, later changes
must use the Super Admins screen and this variable cannot replace the owner.

## Deployment

1. Complete the one-time local-data transfer in `deployment-data/README.md` and retain
   its manifest as the release evidence.
2. Upload the clean source files to a private GitHub repository by following
   `GITHUB-DEPLOYMENT.md`.
3. Import that GitHub repository into Vercel with the repository root selected.
4. Add the environment variables above, using the URL and token of the Turso database
   created from the V3.5.2 import snapshot.
5. Deploy. The included `vercel.json` supplies the project configuration.
6. Verify `/api/health` after deployment. It should report version `3.5.2` and the
   database as configured, connected, and initialized.
7. In **E-mail**, configure the System Sender, save a Delivery candidate, verify it to
   promote it as Active, and authorise the sender domain at the selected provider.
8. Confirm `/api/cron/email` rejects an ordinary request and that the first scheduled run processes the outbox.

Deploy to Preview first and run the automated, database and browser smoke
checks. Production promotion remains a separate, explicit approval step.

Redeploying this package does not replace or erase the external Turso database.

## Local validation

```bash
npm ci
npm run check
```

Current production URL: https://gnsrl-vercel-deployment-v01.vercel.app
