# GNSRL Automated Testing Strategy

## Release rule

Every behavior change must include the most focused automated test that can
fail when that behavior is disturbed. High-risk workflows also require tests
at the API, database and browser levels. A change is not ready for Preview when
`npm run check` fails.

## Required test layers

| Change | Minimum automated evidence |
|---|---|
| Pure validation, formatting or ordering rule | Unit tests for valid, invalid and boundary cases |
| API request or response | Shared contract test plus success, validation, authentication and permission-denial cases |
| Permission or role behavior | Server-side allow/deny tests; hiding a UI control is not sufficient |
| Database mutation | Integration test proving business data, Audit event and outbox event commit or roll back together |
| Numbered migration | Empty-database, v3.4.0-upgrade, repeat-run rejection and data-preservation tests |
| E-mail or reminder | Template tests plus worker success, retry, idempotency and permanent-failure tests |
| Admin or Website workflow | Browser test covering the complete user journey and visible error handling |
| Layout or typography | Responsive browser screenshots at agreed desktop/tablet/mobile sizes |
| Destructive SA action | Authorisation, confirmation, lockout, immutable Audit and notification/archive tests |

Tests use local or dedicated Preview resources only. They must never connect to
the production database, Blob store or live sender.

## Current baseline coverage

The initial suite protects:

- Admin password policy, hashing and verification.
- Membership form labels, pathways and stable identifiers.
- Public member visibility, eight-member limit, replacement and ordering.
- Member/content serializers, status precedence and Admin-login gating.
- Content taxonomy and public display labels.
- Rich-text sanitisation and scholarly DOCX extraction.
- Shared contracts, API-client behavior and approved typography tokens.
- Architecture import boundaries and the documented legacy exception list.

## Required integration backlog

Before the related v3.5.0 feature can be released, add integration and browser
tests for:

- Password-reset token lifecycle and one-session replacement.
- Primary/Second Super Admin limits, e-mail identities and protected actions.
- Admin invitation, password creation and access-summary e-mails.
- Transactional fail-closed Audit logging and deletion archive notifications.
- Durable outbox, scheduled delivery, retries and renewal reminders.
- Membership approval, renewal, payment correction and status restoration.
- Library and Insights placement, four-item limits, ordering and search.
- Real Admin routes, refresh/direct-link behavior and responsive member editing.

## Local commands

```bash
npm test
npm run check:workspaces
npm run check:architecture
npm run check
```

GitHub validation runs `npm run check` on every pull request and push to `main`.
