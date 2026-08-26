# GNSRL Modular Architecture

## Current implementation state

The verified v3.4.0 application remains the running system while v3.5.0 is
extracted incrementally. The public Website, Admin Panel and TypeScript API are
still composed in the root application. No production behavior is changed by
the initial workspace foundation.

The repository now contains independent foundations for:

- `packages/contracts`: stable, framework-independent API contracts.
- `packages/api-client`: the only planned frontend entry point to backend APIs.
- `packages/design-tokens`: approved typography and layout values, currently
  exposed without applying or changing them.

The target applications are `apps/website`, `apps/admin` and `apps/api`. They
will be created by moving one tested route or module at a time, not by copying
the current application into three drifting implementations.

## Dependency direction

| Source | May depend on | Must not depend on |
|---|---|---|
| Website / Admin | contracts, API client, design tokens, approved UI packages | database clients, repositories, backend internals |
| API composition root | backend modules, contracts, infrastructure adapters | Website or Admin implementation files |
| Backend module | its own domain/application/infrastructure code, contracts, published module interfaces | another module's tables/controllers, frontend files |
| Shared package | other explicitly declared shared packages | application or backend internals |

`npm run check:architecture` enforces these rules. Twelve existing
backend-to-frontend data imports are explicitly recorded as migration debt;
the check permits those exact dependencies and blocks new ones. The current
catch-all API route is the sole temporary frontend-to-backend bridge.

## Backend module ownership

The TypeScript API becomes a modular monolith with these initial owners:

- Identity and Access
- Membership and Renewals
- Content (Programs, Library, Insights and Conversations)
- Partnerships
- Enquiries and Contact
- Website Settings
- Notifications and E-mail
- Media
- Audit

Each module owns its business rules, tables, numbered migrations, permission
requirements, Audit events and published interfaces. Left-pane labels and
route labels are presentation metadata; they never define backend boundaries or
stored permissions.

## Change rules

1. Preserve current behavior with a regression or contract test before moving
   code.
2. Use a stable API contract and framework-neutral client for every frontend
   call.
3. Use stable `domain.resource.action` permission codes; never store a sidebar
   identifier as a permission.
4. Make database changes only through numbered, immutable, module-owned
   migrations.
5. Commit a business mutation, Audit event and outgoing e-mail/outbox event in
   one transaction.
6. Run e-mail delivery and scheduled reminders through workers, never ordinary
   API requests.
7. Keep Website and Admin components independent while consuming the same
   approved typography tokens.

## Deployment model

One repository and one database are retained initially. Website, Admin and API
may become separate Vercel projects only after contracts, authentication and
Preview isolation are verified. Preview resources must never point to
production data, storage or e-mail senders.
