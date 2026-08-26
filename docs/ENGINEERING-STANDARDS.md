# GNSRL Engineering Standards

## Architecture

- Frontend: `app/`, using the App Router structure required by the framework.
- Production backend: `backend/vercel/`, reached through `app/api/[...path]`.
- Compatibility backend: `backend/app/`; retained for local integrations, not deployed to Vercel.
- Public assets: `public/images/{home,pages,shared,admin}` and managed uploads in `public/uploads` for local development.

## Code quality

- Deployed TypeScript, TSX, JavaScript, CSS, and build scripts must remain at or below 450 lines per file.
- Components have one clear responsibility; common display and data behavior is shared rather than copied.
- Database schema, seeds, migrations, and client creation remain separate modules.
- Environment secrets and local databases are never included in release archives.
- Every release must pass lint, line-count, asset, route, backend syntax, and production build checks.

## Data safety

- Deployments reuse existing Turso environment variables and never reset production data.
- Local database files are development artifacts and are excluded from deployment packages.
- Destructive administrative actions stay explicit and permission-bound.
