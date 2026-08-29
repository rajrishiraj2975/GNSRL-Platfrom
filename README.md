# GNSRL Website v3.5.2

The official web platform for GenNeuroSociety Research Lab (GNSRL), a brand
under the Interdisciplinary Research Foundation (India). This release contains
the public website, administration panel, administration API, Turso-ready
database support, validation scripts, documentation and all production image assets.

## Technology

- Next.js-compatible frontend powered by Vinext, React and TypeScript
- Same-origin TypeScript administration API deployed with the Vercel application
- One Turso database for all website configuration and operational records
- FastAPI and SQLite compatibility backend for local development and API tests
- Local managed-image uploads with Vercel Blob production storage
- Separate Vercel and AWS/self-hosted standalone production builds
- npm workspaces and Turborepo for gradual modularisation
- Vitest regression tests, package tests and architecture-boundary checks
- ESLint, backend syntax checks and project-specific release validation

## Local setup

Requirements: Node.js 22.13 or newer and Python 3.11 or newer.

```bash
npm install
cp .env.example .env.local
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements-dev.txt
cp backend/.env.example backend/.env
```

Start the complete website and same-origin TypeScript API:

```bash
npm run dev
```

Optionally start the FastAPI compatibility service in a second terminal:

```bash
backend/.venv/bin/uvicorn backend.app.main:app --host 127.0.0.1 --port 8010 --reload
```

The website is normally available at `http://localhost:3000`, the admin panel
at `http://localhost:3000/admin`, and API documentation at
`http://localhost:8010/api/docs`. A new database receives Saksham Arora's
protected Primary-SA identity from the deployable package. Its owner-approved
initial credential is stored only as a one-way PBKDF2 hash, and the account must
change that password after first sign-in. Restarts never restore the initial password.

## Validation

```bash
npm run check
```

The check runs linting, root and shared-package type checks, automated tests,
architecture boundaries, line/asset/route validation, backend syntax checks,
and the production build. Run `npm test` while developing a focused change.

## Documentation

- [Final v3.5.2 release record](FINAL-VERSION.md)
- [V3.5.2 Turso data-transfer record](deployment-data/README.md)
- [V3.5.2 release changes](docs/RELEASE-v3.5.2.md)
- [Complete v3.5.1 project handover manual](docs/GNSRL-v3.5.1-PROJECT-HANDOVER.md)
- [GitHub and Vercel deployment guide](GITHUB-DEPLOYMENT.md)
- [AWS and self-hosted container deployment guide](AWS-DEPLOYMENT.md)
- [Complete application standards](docs/APPLICATION-STANDARDS.md)
- [Interface standards](docs/UI-STANDARDS.md)
- [Image and asset standards](docs/ASSET-STANDARDS.md)
- [Engineering standards](docs/ENGINEERING-STANDARDS.md)
- [Modular architecture and migration boundaries](docs/ARCHITECTURE.md)
- [Automated testing strategy](docs/TESTING-STRATEGY.md)
- [Approved v3.5.0 process specification draft](docs/PROCESS-SPECIFICATION-v3.5.0-DRAFT.md)
- [V3.4.0 release notes](docs/RELEASE-v3.4.0.md)
- [Deployment and environment notes](DEPLOYMENT-NOTES.md)
- [Environment variable template](.env.example)

## Production notes

Create one production Turso database and configure `TURSO_DATABASE_URL` and
`TURSO_AUTH_TOKEN` as documented in `.env.example`. Set a long random
`TOKEN_SECRET` and connect a public Vercel
Blob store if administrators will upload managed content images. The Vercel
build packages `/api` inside the same Node.js function as the website, so no
separate backend deployment or public API URL is needed. Never commit `.env`,
database tokens, uploaded user files or administrator credentials.

Vercel Preview and AWS staging deployments must use separate preview database, storage,
secrets and e-mail settings. They must never connect to production resources.

The repository includes a GitHub Actions validation workflow. Keep the GitHub
repository private, let every pull request pass `npm run check`, and connect
Vercel through its Git integration only after the required environment
variables have been configured.
