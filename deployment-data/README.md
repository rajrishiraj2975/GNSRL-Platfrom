# V3.5.2 local data to Turso transfer

This private folder preserves the complete local V3.5.1 operational data used to
prepare V3.5.2. It is part of the handover folder, but `.gitignore` and
`.vercelignore` prevent the database and source uploads from entering Git or the
Vercel application bundle.

## Included private artifacts

- `exact-local/gnsrl-v3.5.2-local-exact.db` — logically exact SQLite backup of the
  local database at release cut-off.
- `turso-import/gnsrl-v3.5.2-turso-import.db` — import-ready Turso database with
  page size 4096, WAL journal mode, UTF-8 encoding, auto-vacuum disabled and a
  successful SQLite integrity check.
- `source-uploads/` — all seven local managed-content source files: two Word source
  documents and five extracted figures.

The two Word source locations are deliberately removed from the Turso import copy so
the deployed website cannot expose Word downloads. Their fully rendered content
remains in the database and downloads continue through the branded PDF endpoint.
The five extracted figures are copied to `public/images/managed-content`; the Turso
copy points the rendered content to those deployable image paths.

## Data evidence at release cut-off

- SQLite logical dump digest for both the live local database and exact backup:
  `fe896851ab2a15af3aeb08b7551232eafda2db60ce47692b580c06e639d300f3`
- Exact backup SHA-256:
  `1205d381edc26ae53241a6ca89f0d0b133d85d5bc710e2421d3d83d1b7e40f4a`
- Import-ready backup SHA-256:
  `392aca275bee5b8df8706d3acbe66853f7cae239e1e2667da15cce2f6672a7c5`
- 38 database tables
- 31 managed content entries
- 12 members
- 15 membership requests
- 16 Admin users
- 151 Audit records
- 11 E-mail message templates
- 7 source-upload files

## One-time Turso import

Create a new Turso database from the prepared file. A new database is intentional: it
preserves the previous Turso database as rollback protection and avoids unsafe merging
or overwriting.

```bash
turso db create gnsrl-v352 \
  --from-file deployment-data/turso-import/gnsrl-v3.5.2-turso-import.db \
  --wait
```

Retrieve its Vercel connection values without placing either value in source control:

```bash
turso db show gnsrl-v352 --url
turso db tokens create gnsrl-v352
```

Set the first result as `TURSO_DATABASE_URL` and the second as
`TURSO_AUTH_TOKEN` in both the intended Vercel Preview/Production environment. Use a
separate Preview database when the Preview environment must not mutate production
data.

## Required verification before production promotion

1. Import into the new Turso database and retain the old database unchanged.
2. Query the imported counts and compare them with the evidence above.
3. Configure all required Vercel environment variables.
4. Deploy Preview and confirm `/api/health` reports `3.5.2` with the database
   configured, connected and initialized.
5. Validate Admin login, Membership, Library, Insights, E-mail and PDF downloads.
6. Promote that exact validated Preview deployment to Production.

Never upload the `exact-local`, `turso-import` or `source-uploads` folders to a public
repository, attach them to an E-mail, or add them to a Vercel source bundle. They may
contain personal, administrative and operational records.
