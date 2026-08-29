# GNSRL v3.5.2 AWS and self-hosted deployment

This release supports two independent build paths:

- Vercel continues to use `npm run build` and `vercel.json`.
- AWS and other container hosts use `npm run build:self-hosted` through the included `Dockerfile`.

The container follows the Open Container Initiative format and can run on AWS App
Runner, Amazon ECS/Fargate, Kubernetes, an EC2 container service, or another host that
accepts Docker/OCI images. AWS App Runner or ECS/Fargate is recommended; a direct AWS
Lambda deployment requires a separate Lambda adapter and is not the supported path for
this release.

## Portable runtime design

- The running container is stateless. It does not store production records or uploads
  on its local filesystem.
- The Turso database remains external and is shared safely across replacement
  containers through `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
- Managed uploads remain in Vercel Blob for this release. On AWS, provide a scoped
  `BLOB_READ_WRITE_TOKEN`; Vercel hosting itself is not required to use the Blob API.
- PDF downloads embed the complete approved Manrope fonts and GNSRL branding. They do
  not depend on fonts or files installed by Vercel, AWS, Linux, or the container host.
- E-mail provider credentials remain encrypted in the database. The encryption key and
  all other secrets are supplied at runtime, never included in the image.

This means the same image can be promoted between environments. Only environment
configuration and external service credentials change.

## Build and run locally

Build the production image from the repository root:

```bash
docker build -t gnsrl-web:3.5.2 .
```

Create a local environment file from `.env.example`, fill in non-production values,
then run:

```bash
docker run --rm --env-file .env.local -p 3000:3000 gnsrl-web:3.5.2
```

Confirm `http://127.0.0.1:3000/api/health` identifies version `3.5.2` and reports the
database as configured, connected and initialized. Never copy `.env.local` into an
image or upload it to GitHub.

## Required runtime settings

Set these through AWS Secrets Manager, App Runner secrets or the ECS task definition:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `TOKEN_SECRET`
- `EMAIL_CREDENTIAL_ENCRYPTION_KEY`
- `PUBLIC_SITE_URL`
- `CRON_SECRET`

Set `PUBLIC_SITE_URL` to the final public HTTPS origin without a trailing path. Set a
separate database, Blob store, token secrets and E-mail sender for preview/staging.

If Admin users will upload images or documents, also set `BLOB_READ_WRITE_TOKEN`.
Optional variables and credential-key rotation are documented in `.env.example` and
`DEPLOYMENT-NOTES.md`.

## AWS App Runner

1. Push the repository to a private GitHub repository or publish the built image to
   Amazon ECR.
2. Create an App Runner service from the Dockerfile or ECR image.
3. Configure container port `3000` and health-check path `/api/health`.
4. Add ordinary configuration as environment variables and sensitive values as
   referenced secrets.
5. Attach the final custom domain and TLS certificate, then set `PUBLIC_SITE_URL` to
   that HTTPS domain and redeploy.
6. Keep at least one running instance for predictable Admin and scheduled-workflow
   response times.

## AWS ECS/Fargate

1. Build the image and push it to a private Amazon ECR repository.
2. Create a Fargate task with container port `3000`, read-only application image and
   runtime secrets from AWS Secrets Manager.
3. Put the service behind an Application Load Balancer with an HTTPS listener and
   `/api/health` target-group health check.
4. Allow outbound HTTPS for Turso and Blob, DNS resolution, and the outbound SMTP/TLS
   port required by the selected mail provider.
5. Do not attach a writable shared volume for application data; production state must
   remain in Turso and Blob.

## Scheduled workers outside Vercel

`vercel.json` schedules two authenticated routes only when hosted on Vercel. On AWS,
configure EventBridge Scheduler, an API Destination, or an equivalent scheduler to
make these HTTPS requests:

- Hourly E-mail scheduling, renewal reminders and retries: `GET /api/cron/email`
- Insights news-source refresh: `GET /api/cron/insights-news`

Every request must include `Authorization: Bearer <CRON_SECRET>`. An unauthenticated or
incorrect request must return HTTP 401. Store the token in Secrets Manager and never
place it in a URL or log. Configure the E-mail route every hour at minute `0`; configure
the Insights news-source route once daily.

## Release checks before switching traffic

1. Run `npm ci` and `npm run check` from a clean checkout.
2. Build the container and confirm its health check becomes healthy.
3. Test Website, Admin login, membership form save, managed uploads, E-mail delivery,
   Library/Insights detail pages and branded PDF download in staging.
4. Confirm the two scheduled routes reject ordinary requests and succeed only with the
   configured Bearer token.
5. Confirm staging uses no production database, Blob, E-mail or secret values.
6. Switch DNS only after the staging evidence is accepted. Keep the previous deployment
   available for rollback; an application rollback does not erase the external Turso
   database.

## Portability boundary

The application image is host-independent, but production services still require
valid network access and credentials for Turso, Blob and the chosen E-mail provider.
Changing from Vercel Blob to Amazon S3 is a storage-provider migration and should be
implemented through a tested storage adapter before removing the Blob token. It is not
safe to store uploads only inside a replaceable AWS container.
