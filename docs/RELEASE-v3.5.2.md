# GNSRL Website v3.5.2 release record

Release date: 29 August 2026

V3.5.2 promotes the fully validated V3.5.1 application and adds the local-development
repair required by the new PDF/image stack. `pdfkit` and `sharp` are now explicit
server-only packages, preventing the Vinext/Vite development runtime from transforming
Sharp's internal CommonJS dependencies.

The release also contains a controlled local-to-Turso data handover:

- the current local database was backed up and verified without changing its logical
  contents;
- a separate WAL-mode, Turso-importable copy was prepared;
- all local source uploads were archived privately;
- the five currently rendered document figures were promoted to deployable static
  assets and recorded in a release manifest so asset validation covers dynamic
  database references;
- Word source URLs were removed only from the cloud-import copy so deployed downloads
  remain branded PDFs;
- private transfer data is excluded from Git and Vercel packaging.

The source version, health endpoint, Python compatibility endpoint, package lock,
release files and deployment documentation identify version `3.5.2`.
