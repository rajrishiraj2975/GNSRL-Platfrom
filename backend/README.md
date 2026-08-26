# Backend boundary

- `vercel/` is the production API and database layer deployed with the website.
- `app/` is the retained Python compatibility service for local integrations and historical migrations. It is not part of the Vercel runtime.
- `data/` contains local development data only and is excluded from release archives and deployments.

Production database credentials are supplied only through environment variables. No credential or database file belongs in source control or a release archive.
