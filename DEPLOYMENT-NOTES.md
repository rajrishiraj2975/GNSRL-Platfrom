# GNSRL Website v3.5.2

This is the clean, deployable package for the GNSRL website and administration
application. It supports Vercel and a standalone Docker/OCI build for AWS or another
container host.

## Included

- Current website and administration source code
- Optimized runtime images in `public/images`
- Vercel configuration and serverless API handlers
- AWS/self-hosted container configuration and standalone runtime build
- Single Turso database architecture
- Safe environment-variable templates
- Host-independent branded PDF generation with complete embedded Manrope fonts and
  an embedded approved GNSRL page-header logo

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
Use a separate long, random value for `CRON_SECRET`. Every transaction-triggered
workflow E-mail is dispatched immediately in background execution after the business
transaction commits. On the current Vercel Hobby setup, the authenticated daily worker
is the safety retry and renewal-reminder path. AWS deployments call the same route hourly
through EventBridge Scheduler, so configured delays and temporary failures are checked
every hour there.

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

The successfully verified Delivery mailbox is the single authoritative Sender E-mail.
Activating a different mailbox replaces any previously prefilled System Sender and all
template Sender addresses, including queued, scheduled and failed mail awaiting delivery.
Already accepted or delivered records retain their original Sender as immutable Audit and
provider evidence. Numbered migration `0014` performs the same reconciliation automatically
for an existing database on the first deployment of this release.

Custom SMTP accepts ports 1–65535 for legitimate hosted-provider variants, but resolves
and pins only public DNS addresses and requires TLS or STARTTLS. Prefer the provider's
documented submission ports—normally 465 (TLS), 587 or 2525 (STARTTLS)—and never point it
at an unrelated public service.

PDF generation does not read the page-header logo from the deployed filesystem. The logo
is embedded in the server function, and managed content images that are not present in a
Vercel function bundle are loaded from the trusted public deployment origin. A successful
download must return HTTP 200 with `Content-Type: application/pdf`; a `.json` browser
download indicates an API error response and must not be treated as a generated PDF.

Member deletion is recoverable from **Membership → Members → Inactive** by a Super
Admin. Recovery updates the existing soft-deleted record instead of creating a new
member, so the internal record, Membership ID, application link and any retained form
answers stay unchanged. Recovery deliberately leaves the membership inactive (or
Expired when its end date has passed), hidden from public pages, and without former
Admin roles or login access. Review and reactivate or renew it separately. A membership
application that was independently deleted before recovery is not recreated.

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
   During startup, numbered migration `0013` safely removes stale Library placements
   and compacts Current Research and Latest Research into contiguous positions. It does
   not remove published Library records or their Search List eligibility.
   Numbered migration `0014` then synchronises the System Sender, message templates and
   unsent mail to the currently active verified Delivery mailbox.
   Migration `0014` is checksum-locked to the production value
   `96706c0e56d6bb331ebe53d04fa68cefd527f7207289ba0b15a3a74d7f276ab8`.
   Never reformat or edit an applied migration; place every later database change in a
   new migration number. The automated migration test enforces this production checksum.
   Numbered migration `0015` keeps only the first four ranked documents in each of
   Current Research and Latest Research. Older overflow is not deleted or unpublished;
   it automatically returns to the unlimited Search List.
   Numbered migration `0016` clears legacy delay values from the Membership Deactivated
   template and immediately releases any older scheduled deactivation message. New
   deactivation events are queued when the deactivation transaction commits.
6. Verify `/api/health` after deployment. It should report version `3.5.2` and the
   database as configured, connected, and initialized.
7. In **E-mail**, save a Delivery candidate, verify it to promote it as Active, and
   authorise the sender domain at the selected provider. Verification automatically
   replaces the System Sender E-mail everywhere, even when the old field is prefilled.
8. Confirm `/api/cron/email` rejects an ordinary request and that the first scheduled run processes the outbox.

For AWS App Runner, ECS/Fargate or another OCI-compatible host, follow
`AWS-DEPLOYMENT.md`. The Vercel build remains `npm run build`; the host-independent
standalone build is `npm run build:self-hosted` and is used by the included Dockerfile.

Deploy to Preview first and run the automated, database and browser smoke
checks. Production promotion remains a separate, explicit approval step.

Redeploying this package does not replace or erase the external Turso database.

## Local validation

```bash
npm ci
npm run check
```

Current production URL: https://gnsrl-vercel-deployment-v01.vercel.app
