# GNSRL Website and Administration Platform

## Complete Project Handover Manual — Version 3.5.1

**Prepared for:** GNSRL project ownership, operations, content, administration, development, quality assurance and deployment teams  
**Prepared on:** 28 August 2026  
**Handover package:** `GNSRL-Website-V3.5.1-Deployable`  
**Production URL at handover:** <https://gnsrl-vercel-deployment-v01.vercel.app>  
**Document status:** Controlled handover record  

> This manual is the current handover authority for the v3.5.1 package. The file
> `PROCESS-SPECIFICATION-v3.5.0-DRAFT.md` remains useful as the historical design
> baseline, but its draft language must not be used to decide the current implementation
> status. Where the two documents differ, verify the code and this handover manual.

---

## 1. How to use this manual

This document is intended to let a new owner take responsibility for the system without
depending on the original implementation conversation. It records:

- what the GNSRL platform contains and what has been achieved;
- which functions are implemented, externally configured or still a future hardening item;
- how the public Website, Admin Panel, API, database and shared packages work together;
- how membership, access, content, E-mail, Audit and renewal workflows operate;
- how source code, folders, migrations, images and uploads are managed;
- which tests protect each area and what was verified for this handover;
- how to run, change, review, deploy, monitor and recover the application;
- which information and credentials must be transferred outside the repository.

### 1.1 Status language used throughout

| Status | Meaning |
|---|---|
| **Implemented and verified** | Present in the v3.5.1 code and covered by automated validation and/or an appropriate browser check. |
| **Implemented; external setup required** | Code is present, but production behavior depends on an external account, credential, sender, storage or schedule. |
| **Compatibility path** | Retained for migration or local compatibility; it is not the preferred production path. |
| **Architecture target** | Agreed direction that is partly scaffolded but not yet a complete physical separation. |
| **Operational decision required** | The code cannot safely decide this without an authorised owner, such as production sender identity or service credentials. |

### 1.2 Security rule for this document

No live plaintext password, token, database credential, Vercel project credential,
Resend key, Blob token or private member record belongs in this document or in Git.
The approved Primary-SA identity and a one-way initial credential hash are packaged
for a new empty database, with mandatory password change after the first successful
sign-in. The changed password is never reset during restart or redeployment.

---

## 2. Executive handover summary

GNSRL v3.5.1 is a combined public website and permission-controlled administration
application. The public Website and Admin Panel are separate user experiences but are
currently delivered from one Vinext/React application. They share a same-origin
TypeScript API, a single Turso database, shared contracts, stable permission codes,
design tokens and transaction rules.

The release has moved beyond a static website. The Admin Panel can manage membership
applications and the public application form, members and public member placement,
renewals and payments, Programs, Library records, Insights, news sources, contact
details, enquiries, E-mail workflows, roles, permissions, Super Admins, Audit records,
social links, legal pages and Website settings.

The package has been prepared for private GitHub source control and Vercel deployment.
Local secrets, dependencies, caches, database files, raw image masters and runtime
uploads are excluded. The deployed production application still identifies its release
baseline as v3.5.0 until the v3.5.1 package is explicitly promoted; the handover folder
itself is versioned v3.5.1 and is the package that should enter GitHub.

### 2.1 Headline achievements

| Workstream | Achieved state |
|---|---|
| Public Website | Responsive GNSRL pages, real detail URLs, managed content rendering, search experiences and consistent shared design standards. |
| Admin Panel | Real, bookmarkable Admin URLs with permission-gated left navigation and compact page layouts. |
| Membership | Configurable public form, full-section validation, application review, approval/rejection, member editing, public visibility, status control and renewal/payment workflow. |
| Access control | 66 stable permission codes, role validation, protected Primary and optional Second Super Admin, verified dual login E-mails and one active session per Admin. |
| Passwords | Forgot/reset flow, invitation setup flow, forced Primary SA change, reveal controls and the agreed password rule. |
| Programs, Library and Insights | Shared submit/approve/publish workflow, searchable records, real detail pages, placements and controlled ordering. |
| Managed content | Text-only paste route and DOCX-with-media route, sanitization at editor and save boundaries, responsive figures/tables and locked presentation. |
| Insights redesign | Two Featured records, searchable Explore section, four GNSRL news items and four Research & Market Watch items, with external-source disclosure. |
| E-mail | Six configurable flows, two mandatory Admin onboarding flows, protected system flows, transactional outbox, scheduled worker, retry and delivery history. |
| Audit | SA-only view, broad Admin mutation capture, local-timezone context, protected pre-delete archive, notification to every occupied SA slot and three-day clear lock. |
| Architecture | Shared packages, modular backend route files, module boundaries, immutable numbered migrations and automated checks preventing new cross-layer coupling. |
| Quality | Complete release gate passes: 228 application tests, 36 workspace-package tests, lint, types, architecture, line, asset, backend and production-build checks. |
| Deployment | Private GitHub workflow, environment isolation guidance, Vercel configuration, daily protected workers and health endpoint. |

### 2.2 Current boundary of the release

The following are not embedded in the package and must be owned operationally:

- production and Preview Turso databases and tokens;
- production and Preview Vercel Blob stores;
- Resend account, verified sending domain and API key;
- System Sender and Reply-to E-mail entered in the Admin Panel;
- Vercel project ownership, GitHub private repository and branch protection;
- production `TOKEN_SECRET`, `CRON_SECRET` and all other environment values;
- the authoritative Primary Super Admin identity in the live database;
- data backup, restoration, retention and privacy procedures.

---

## 3. Project purpose and product scope

### 3.1 Public Website

The Website presents GNSRL, its research domains, Programs, scholarly Library,
Insights, people, partnerships, membership and contact routes. It is designed as a
light/dark sectional experience with a fixed content working width, restrained motion
and consistent card, typography and image rules.

The public application consumes published records and managed settings through the
same-origin `/api/public/*` routes. It contains safe built-in fallback data so that a
page remains intelligible during local startup or a temporary data-source failure;
production authority remains the database.

### 3.2 Administration Panel

The Admin Panel is an authenticated operational workspace. It is not a second copy of
the public pages. It provides controlled business operations and exposes functions only
when the signed-in Admin is a Super Admin or holds the required stable permission.

The left pane is organised into Membership, Content, Contact, Access and Website. Real
URLs are used so that refresh, direct access and future module extraction do not depend
only on an in-memory panel switch.

### 3.3 Production backend

The production backend is the TypeScript API under `backend/vercel`, dispatched from
the catch-all same-origin route `app/api/[...path]/route.ts`. It provides authentication,
authorization, database preparation, transactions, Audit, the E-mail outbox, public
queries and Admin mutations.

### 3.4 Compatibility backend

`backend/app` contains a FastAPI/SQLite compatibility service. It is useful for local
API compatibility and Python validation, but it is not the Vercel production backend.
New production behavior must be added to the TypeScript API first and should not create
two competing business-rule authorities.

---

## 4. Release identity and package integrity

| Item | Value |
|---|---|
| Application name | `gnsrl-web-platform` |
| Handover version | `3.5.1` |
| Runtime requirement | Node.js 22.13 or newer |
| Optional Python compatibility runtime | Python 3.11 or newer |
| Framework | Vinext 0.0.50 with React 19.2.8 and TypeScript 5.9.3 |
| Database client | `@libsql/client` for Turso/libSQL |
| Production file storage | Vercel Blob |
| E-mail provider | Resend HTTP API |
| Test runner | Vitest 3.2.7 plus Node package tests |
| Build orchestration | npm workspaces and Turborepo |
| Production host | Vercel |

### 4.1 Clean-package rules

The v3.5.1 folder contains source, locked dependencies, documents and production image
derivatives. It intentionally excludes:

- `node_modules`, `.next`, `.vinext`, `.output`, `dist`, Turborepo caches and reports;
- `.env*` files other than templates;
- `.vercel` project binding;
- local SQLite/Turso files and journals;
- `public/uploads` and backend runtime uploads;
- Python virtual environments and caches;
- raw master images in `assets/images/masters`;
- live data, tokens, credentials and private exports.

Before the two handover outputs were added, the clean source package audit reported 887
files and approximately 73 MB. Production images account for approximately 69 MB.
Four empty per-package `.turbo` cache directories found during the handover audit were
removed from this clean copy.

### 4.2 Release metadata versus live deployment

The source package reports `3.5.1` in `package.json`, `VERSION`, health metadata and
release documents. The production URL was deployed from the code-equivalent v3.5.0
working baseline. Do not claim production is v3.5.1 until this folder has passed Preview
and has been promoted intentionally.

---

## 5. System architecture

### 5.1 Request and data flow

| Layer | Responsibility | Main location |
|---|---|---|
| Public presentation | Website pages, public cards, search, detail rendering | `app/*`, `app/components`, `app/styles` |
| Admin presentation | Login, navigation, managers, editors and workflow controls | `app/admin` |
| Shared browser client | Stable API request behavior and shared response contracts | `packages/api-client`, `packages/contracts` |
| Same-origin API | Public queries, Admin commands, auth and scheduled endpoints | `app/api`, `backend/vercel` |
| Business modules | Access, membership, renewal, placement, E-mail and Audit policies | `backend/vercel/modules`, `backend/modules` |
| Transaction services | Database scope, Audit and outbox event atomicity | `backend/vercel/database*`, `transactionalEvents.ts` |
| Persistence | One Turso/libSQL database | external service, configured by environment |
| Managed files | Static committed assets or runtime Blob uploads | `public/images` and Vercel Blob |
| Asynchronous delivery | Outbox materialization, Resend delivery and scheduled news ingestion | `/api/cron/email`, `/api/cron/insights-news` |

The normal production flow is:

1. A browser loads a public or Admin route from the Vinext application.
2. Client components call a same-origin `/api` route.
3. The catch-all API dispatcher selects a modular route handler.
4. Protected handlers validate the token, active session, member eligibility and
   stable permission.
5. A write request runs in a request-scoped database transaction.
6. The business mutation, its Audit event and any outgoing outbox event commit together
   when that workflow uses the audited transaction helper.
7. Public reads return only the approved/searchable records and settings required by
   the Website.
8. Scheduled workers claim outbox/delivery rows and call external services safely with
   idempotency and bounded retries.

### 5.2 Current modularity position

The code has the foundation for future separation but is not yet a physically separate
`apps/website`, `apps/admin` and `apps/backend` monorepo. Both frontends still live in the
root `app` tree and the production backend is called by a documented legacy API bridge.

The modular controls already in place are:

- four shared workspace packages with narrow responsibilities;
- backend route files divided by functional area;
- business modules under `backend/vercel/modules` and `backend/modules`;
- stable permission codes independent of sidebar labels;
- shared contracts and design tokens;
- automated architecture-boundary checks;
- a maximum source-file size of 450 lines;
- 11 documented legacy dependencies that may remain, while new equivalent coupling is
  blocked.

Future physical extraction should reduce those 11 legacy dependencies rather than add
new exceptions.

### 5.3 Shared packages

| Package | Ownership |
|---|---|
| `@gnsrl/access-control` | Login identity, dual E-mail rules, session policy, Super Admin policy and the 66-code permission catalogue. |
| `@gnsrl/api-client` | Safe API URL joining, access-token attachment and stable success/failure behavior. |
| `@gnsrl/contracts` | Shared API result guards and the managed rich-text/Q&A sanitizer. |
| `@gnsrl/design-tokens` | Approved typography, colours and Admin control dimensions exposed to code and CSS. |

---

## 6. Repository and folder map

```text
GNSRL-Website-V3.5.1-Deployable/
├── .github/workflows/validate.yml     GitHub release gate
├── app/                               Public Website, Admin UI and API entry routes
│   ├── admin/                         Admin routing, managers, forms, styles and API client
│   ├── api/                           Same-origin API and protected cron/download routes
│   ├── components/                    Shared/public React components
│   ├── config/                        Browser configuration
│   ├── data/                          Fallback and approved static definitions
│   ├── styles/                        Public and shared CSS modules/partials
│   └── <public route folders>/        Page and dynamic detail route entries
├── backend/
│   ├── vercel/                        Production TypeScript API and business services
│   ├── modules/                       Framework-neutral domain helpers
│   ├── app/                           FastAPI compatibility application
│   └── data/                          Local data location; database file excluded
├── packages/                          Shared access, API, contract and token workspaces
├── public/images/                     Referenced, browser-ready image derivatives
├── scripts/                           Checks, boundaries and image build pipelines
├── tests/                             Root unit, integration and architecture tests
├── docs/                              Standards, process baseline and handover material
├── .env.example                       Safe environment-variable template
├── package.json / package-lock.json   Locked JavaScript dependency graph
├── vercel.json                        Build, cron and static image cache rules
├── turbo.json                         Shared-package task orchestration
└── README / release / deployment docs
```

### 6.1 Audited source distribution

The clean package audit before adding this manual recorded:

- 247 files under `app`;
- 78 files under `backend`;
- 30 files under `packages`;
- 41 root test files;
- 21 build/check/image scripts;
- 434 files under `public/images`, of which 433 are actual image assets and one is a
  folder README;
- 117 TSX, 138 TypeScript, 89 CSS, 28 Python and 21 MJS files across the package.

Counts are informational. The release gate, not a frozen file count, is the authority
after a legitimate change.

### 6.2 Files that must remain read-only or external

Within the wider ChatGPT project mirror, the top-level `sources/` directory is reference
material and must not be edited, renamed, moved or deleted. Runtime secrets, user data,
production database exports and raw master images remain outside the deployable folder.

---

## 7. Coding approach and engineering rules

### 7.1 TypeScript and React

- TypeScript is the source of truth for the Vercel application and production API.
- React components are split by page, manager or reusable control.
- Admin routes are dynamically loaded from the dashboard to avoid loading every manager
  into the first screen.
- Public data contracts are typed, and rich text is normalized before it reaches a
  public renderer.
- Client components use API helpers rather than importing database code.

### 7.2 API composition

The catch-all API route composes handler groups for authentication, setup-password,
Super Admin, Audit, Admin workspace, public queries, users/roles, settings, content,
placements, Insight news, E-mail, membership and renewals. A handler returns `undefined`
when the path is not its responsibility, allowing the dispatcher to continue without a
single unmaintainable route file.

### 7.3 Business-change transaction rule

Important Admin mutations use one write transaction for:

1. the business change;
2. its Audit record; and
3. any outgoing E-mail/outbox event.

If the Audit or outbox insert fails, the business change rolls back. This rule is tested
for membership decisions, member deactivation, Membership Form settings and other
request-scoped mutations.

### 7.4 Permission rule

Authorization uses stable codes such as `membership.member.edit` and
`content.library.manage_placement`. Sidebar names and labels are presentation only.
Permissions include prerequisites, and protected Audit, sender and Super Admin powers
cannot be delegated through an ordinary role.

### 7.5 Presentation rule

GNSRL content presentation is controlled by shared tokens and page standards. Content
authors cannot change the approved font family, font size or colour through pasted HTML
or the Admin editor. Semantic structure may vary; brand presentation does not.

### 7.6 Change-size rule

Every deployed frontend, API, stylesheet and build script must remain at or below 450
lines. When a file approaches the limit, extract a responsibility into a named component,
service, policy or partial rather than suppressing the check.

---

## 8. Public Website route inventory

| Route | Purpose |
|---|---|
| `/` | Home page and primary GNSRL narrative. |
| `/about` | About GNSRL and public About member presentation. |
| `/team` | Public Team member presentation. |
| `/research` | Research overview. |
| `/domains` | Research Domain directory. |
| `/domains/[slug]` | Individual Domain page. |
| `/councils` | Compatibility redirect to `/domains`. |
| `/councils/[slug]` | Legacy compatibility route for prior links. |
| `/programs` | Program directory and searchable/featured program experience. |
| `/programs/[slug]` | Managed Program detail page. |
| `/publications` | Research Library, Current/Latest sections and complete search. |
| `/publications/[slug]` | Hosted scholarly record detail page. |
| `/insights` | Featured Insights, Explore, GNSRL Newsroom and Market Watch. |
| `/insights/[slug]` | Managed Insight, news or written Q&A detail page. |
| `/interviews` | Compatibility/curated interview entry route. |
| `/membership` | Membership overview and pathways. |
| `/membership/apply` | Database-driven public application form. |
| `/join` | Participation/join route. |
| `/partnerships` | Managed partnership display. |
| `/contact` | Contact details and enquiry form. |
| `/legal/[slug]` | Managed legal page such as privacy, terms or accessibility. |

Programs, Library records, Insights, GNSRL news and external Market Watch items use real
links. Card actions open a separate browser tab with `noopener noreferrer`, preserving
the directory/search page and isolating external publishers.

### 8.1 Public design standard

The approved public foundation is:

- display font: Manrope;
- body font: Inter;
- navy: `#00152d`;
- deepest navy: `#001226`;
- dark navy: `#001b39`;
- action blue: `#1268f3`;
- eyebrow/golden-orange: `#ffb24a`;
- ink: `#071731`;
- muted copy: `#536079`;
- working content width: 1180 px;
- tablet page gutter: 24 px;
- mobile page gutter: 16 px.

The eyebrow colour is always `#ffb24a`. Brown/orange alternatives such as `#b75e00`,
`#c76800` and `#ff9300` are deliberately excluded from the written Q&A standard.

Managed content uses 16 px Inter body copy at 1.65 line height, 24 px Manrope section or
question headings at 1.3, and 20 px Manrope subheadings at 1.35. Mobile sizes reduce in a
controlled token, not through author formatting.

### 8.2 Header, hero and section boundaries

The Insights hero is an explicitly locked contract and is separate from the body
redesign. Future body changes must not change its height, artwork width or background
without a separate approved design decision. Header, pre-footer and footer are shared
site responsibilities and should not be changed during a page-specific content update.

---

## 9. Admin Panel navigation and real URLs

| Group | Tab | URL | Basic authority |
|---|---|---|---|
| Membership | Applications | `/admin/membership/applications` | `membership.application.view` |
| Membership | Members | `/admin/membership/members` | `membership.member.edit` |
| Membership | Renewals | `/admin/membership/renewals` | `membership.renewal.view` |
| Membership | Form | `/admin/membership/form` | `membership.form.manage` |
| Membership | Member IDs | `/admin/membership/member-ids` | `membership.id.configure` |
| Membership | Approvals | `/admin/membership/approvals` | account-change or password-reset review |
| Content | Programs | `/admin/content/programs` | `content.program.view` |
| Content | Library | `/admin/content/library` | `content.library.view` |
| Content | Insights | `/admin/content/insights` | `content.insight.view` |
| Content | Partners | `/admin/content/partners` | `website.settings.edit` |
| Contact | Enquiries | `/admin/contact/enquiries` | `contact.enquiry.view` |
| Contact | Details | `/admin/contact/details` | `contact.details.edit` |
| Contact | E-mail | `/admin/notifications/email` | `notifications.email.view` |
| Access | Super Admins | `/admin/access/super-admins` | Super Admin only |
| Access | Users | `/admin/access/users` | Super Admin only/protected access |
| Access | Roles | `/admin/access/roles` | protected access |
| Access | Permissions | `/admin/access/permissions` | protected access |
| Access | Audit Log | `/admin/access/audit` | Super Admin only |
| Website | Social | `/admin/website/social` | `website.social.edit` |
| Website | Legal | `/admin/website/legal` | `website.legal.edit` |
| General | Settings | `/admin/settings` | `website.settings.edit` |
| User | Profile | `/admin/profile` | every active Admin |

The server repeats the permission check. Hiding a tab or action is never the sole
security control. If a non-SA has no permissible module, the profile route remains a
safe destination.

### 9.1 Admin interface standard

- approved typography is inherited from shared tokens;
- standard form controls are 42 px high;
- compact icon actions are 34 px square;
- standard radius is 7 px;
- grids use aligned labels, controls and helper text;
- whitespace is reduced without hiding meaning;
- tables and row actions must remain on one line at supported desktop widths and adapt
  deliberately on smaller screens;
- long pages may scroll only when the amount of real information requires it.

Tests check standard class usage, tab naming, label spelling, route ownership and several
high-risk layout contracts. They complement, but do not replace, browser inspection.

---

## 10. Membership application workflow

### 10.1 Public form source of truth

The Admin Form screen writes `membership_form_settings`. The public application fetches
`/api/public/membership-form` with `no-store`, refreshes when the tab regains focus and
listens for a same-browser Admin-change signal. If the API is unavailable before any
successful load, the approved default form is used as a safe fallback.

This means a saved Admin form is intended to update the Website form; the frontend does
not maintain a separate editable copy.

### 10.2 Default public sections

The compact tab labels are:

1. Basics
2. Qualifications
3. Background
4. Membership
5. Why GNSRL
6. Conduct
7. Expectations
8. Documents
9. Final

The full section titles and fields remain available inside the tab. Required locked
identity fields cannot be casually removed or have their type changed by the form
builder.

### 10.3 Final-submit validation

Users may use the top tabs, but final submission always checks every section in order.
If a required field was missed in an earlier tab, the form:

1. finds the first invalid section;
2. activates that tab;
3. focuses/reports the first invalid control; and
4. does not send the request until the whole form is valid.

Multiselect groups receive a custom “Select at least one option” validity check. Browser
native validation is coordinated through the application rather than allowing the
current tab alone to decide validity.

### 10.4 Language standard

Globally visible labels are normalized to `E-mail` and `GNSRL Designation`. The label
normalizer is applied without mutating the saved form object, so display corrections do
not corrupt stored configuration.

### 10.5 Submission and review

1. The public request sends all field answers to `/api/public/membership-requests`.
2. The API validates the form definition and stores the application plus stable field
   keys/labels in `membership_requests` and `membership_request_answers`.
3. Admin Applications can review sections, notes and supporting links.
4. An authorised reviewer can move an application through review and a decision.
5. Approval creates the member record and membership ID as one audited workflow.
6. Rejection records the decision and can queue the configured rejection message.
7. Concurrent or repeated decisions fail with a conflict instead of creating duplicate
   members.

### 10.6 Membership pathways

The approved public pathways are:

- Emerging Research Membership;
- Expert Contributor Membership;
- Institutional Research Membership;
- Not sure yet, as an application-only fallback.

---

## 11. Member management and public placement

### 11.1 Member lists

The compact operational tabs are Members, About, Team, Admins and Inactive. Inactive is
the combined operational view for deactivated, expired and deleted records, with the
exact status retained per row. This avoids three low-use tabs and leaves room for the
Admins list with assigned roles.

Membership ID and Member Since are sortable column headers rather than a separate large
sort form. Typography remains the shared table standard.

### 11.2 Edit Member

The edit view includes:

- profile image and upload;
- Registration E-mail;
- Profile image URL;
- GNSRL Designation;
- current professional role, organisation, region, mobile and pathway;
- LinkedIn URL and short bio;
- Research Domains;
- compact Public Page Visibility controls;
- Active Member status control;
- save and return actions.

Registration E-mail changes require the dedicated permission and update the linked Admin
login identity where applicable. Ordinary Admins cannot bypass the server policy by
editing the browser request.

### 11.3 Active/deactivated behavior

Deactivation is an audited transaction. It:

- marks the member inactive and records the reason/time;
- removes About and Team visibility and ordering;
- deactivates the linked Admin account;
- ends any open Admin sessions;
- queues the deactivation mail flow when configured.

Reactivation is explicit. Deleted members must be restored and deactivated members must
be reactivated before renewal.

### 11.4 Deleted-member recovery

A Super Admin can use **Recover** on a Deleted row in the Inactive tab. The operation
restores the existing soft-deleted row, not a replacement, and therefore preserves the
same internal member record, Membership ID and `request_id`. The linked membership
application and every stored answer remain available when that application data was not
independently deleted earlier. Missing or separately deleted application data is never
manufactured or overwritten by recovery.

Recovery is intentionally conservative: the member remains inactive (or Expired when
the saved end date has passed), is hidden from About and Team, and receives no former
Admin roles or login access. The Super Admin must separately review and reactivate a
valid membership or complete a renewal for an expired membership. The recovery itself
is written to the Audit Log with the retained Membership ID.

### 11.5 About and Team ordering

About and Team lists support ordered placement and drag behavior. About membership has
the first positions on Team according to the approved public-display rule. Visibility
publishes immediately and ordering changes are audited.

---

## 12. Membership renewal and payment workflow

### 12.1 Renewal states

| State | Meaning |
|---|---|
| `due_soon` | A renewal case exists but has not been started. |
| `awaiting_payment` | Term has been proposed and payment/waiver is required. |
| `ready` | A valid paid or waived record allows completion. |
| `completed` | New term was committed and the member dates were updated. |
| `cancelled` | The case was cancelled; a later renewal becomes a new version linked to the previous case. |

Only one open case per member is allowed. Each case has a version, source term, proposed
dates and optimistic concurrency controls. Concurrent payment, completion and
cancellation requests cannot all commit.

### 12.2 Payment states and information

Payment status is pending, paid or waived. A paid record requires:

- positive amount stored in integer minor units;
- three-letter ISO currency;
- payment method and calendar date;
- unique transaction reference;
- receipt number;
- optional notes and proof document URL.

A waiver requires a reason. Corrections, refunds and reversals are appended to
`membership_payment_adjustments`; the original record is not silently rewritten.

### 12.3 Renewal period rules

- duration must be 1 to 120 months;
- completing before or on expiry starts the new term the day after the existing end;
- an expired membership cannot be renewed backwards into the expired gap;
- an expired renewal cannot start after the completion date;
- month-end calculations clamp safely for shorter months;
- deactivated or deleted members must be restored to an eligible state first.

### 12.4 Completion transaction

Renewal completion updates the case, the member start/end/renewal dates, Audit and the
renewal-completed E-mail outbox event together. A failure in the event boundary prevents
partial completion.

---

## 13. Admin authentication, password and session policy

### 13.1 Password rule

Every created or reset Admin password must have:

- a minimum total length of 8 characters;
- at least 1 uppercase character;
- at least 1 special character;
- at least 4 digits.

Passwords are hashed with PBKDF2-SHA256, a random 16-byte salt, 600,000 iterations and
a 32-byte digest. Plain passwords are never stored.

### 13.2 Forgot/reset password

1. The Admin selects Forgot Password from login.
2. The registered login E-mail is entered.
3. The system creates an expiring token and queues a reset link.
4. The link opens the password reset page.
5. New password and confirmation must satisfy the common rule.
6. The reset request is completed or, where configured, enters the protected review
   workflow.

Local development may return the reset link in the API response. Production requires
the public URL, sender and provider configuration.

### 13.3 Invitation setup

When approved Admin roles are assigned to an eligible member:

1. any older pending invitation for that user is revoked;
2. one current expiring invitation is created;
3. the mandatory Admin Access Invitation is queued;
4. the recipient follows the secure setup link and creates a compliant password;
5. after setup, the mandatory Role & Access Confirmation is queued with role,
   permission and login guidance.

An ordinary Admin without active roles is disabled rather than left with a login but no
authority.

### 13.4 One-session policy

- idle limit: 60 minutes;
- absolute limit: 12 hours;
- maximum open session per Admin: one database-enforced row;
- a second valid login receives “User already logged in”;
- only after “Terminate existing session” confirmation are old rows ended and the new
  session created;
- the terminated browser receives a clear session-terminated message on its next API
  call;
- invalid credentials never expose or terminate an existing session.

For non-SA Admins, active Admin access also requires an active, non-deleted and
non-expired linked membership. Loss of membership eligibility ends open sessions.

### 13.5 Token policy

Tokens are HMAC-SHA256 signed with `TOKEN_SECRET` and contain the internal user ID,
session ID and expiry. Production refuses the placeholder or missing secret. Tokens do
not replace the database session check; every protected request confirms the session is
still open and within both limits.

---

## 14. Super Admin and login E-mail model

### 14.1 Super Admin ceiling

The system has exactly one protected Primary SA slot and at most one Second SA slot.
Database uniqueness and triggers prevent a third Super Admin. The Primary SA cannot be
demoted, deactivated or deleted.

Only the protected Primary SA, after recent password confirmation, may appoint, replace
or revoke the Second SA. A candidate must be an approved active member with a verified
Primary E-mail. Relevant sessions are ended when the slot changes.

### 14.2 Primary owner binding

For an existing database, `GNSRL_PRIMARY_SUPER_ADMIN_EMAIL` binds the existing Admin
identity to the permanent Primary slot during the migration. The migration fails closed
when the configured E-mail does not match an existing Admin identity and a Primary is
already expected. After binding, the environment variable cannot replace the owner;
changes use protected Admin workflows.

### 14.3 Two verified login addresses

Each Admin identity can have:

- one required verified Primary E-mail; and
- one optional verified Secondary E-mail.

Either can be used for login. Only one is the Primary communication address. Addresses
must be globally unique across both columns and cannot duplicate each other. Changing
the Primary ends sessions; adding/removing a Secondary does not. The Super Admin screen
uses exclusive selection so only one address is marked Primary and the other is visually
secondary.

### 14.4 Primary SA forced change

The protected Primary SA can be flagged to change the bootstrap/legacy password before
normal Admin use. The change-password panel operates on the signed-in SA identity, not
on an E-mail-specific password: both verified E-mails resolve to one account and one
password. Password fields use the same reveal behavior as login.

---

## 15. Roles and permissions

Roles are reusable bundles of delegable permissions. A permission is the security
authority; a role name is an operational label. Role validation rejects unknown,
duplicate, non-delegable or prerequisite-incomplete assignments.

Examples:

- `content.library.manage_placement` requires Library view and publish;
- `membership.member.change_email` requires member edit;
- `notifications.delivery.retry` requires delivery view;
- protected sender, Audit and Super Admin controls are non-delegable.

The full 66-code catalogue appears in Appendix A. Any new business function must receive
a stable `domain.resource.action` code and tests before the UI is exposed.

---

## 16. Programs workflow

Programs use the common managed-content lifecycle:

1. Add/Edit creates a draft or edited record.
2. Submit moves it to Pending Approval.
3. An authorised approver approves/publishes or returns it with a comment.
4. Published records enter the Search List.
5. Up to eight may be selected for OnScreen presentation.
6. OnScreen records can move earlier/later; the remaining published records stay
   searchable.
7. Unpublish removes the record from the public Website without destroying it.
8. Delete moves the record to the deleted workflow state rather than bypassing history.

Program records require at least one approved research Domain. Hosted content opens at
`/programs/[slug]`; an approved external URL can be used when appropriate. Public card
actions open in a new tab.

---

## 17. Research Library workflow

### 17.1 Content modes

A Library record is either:

- **Hosted:** approved DOCX/full content, metadata and a GNSRL detail page; or
- **External:** DOI/original source URL with a record that sends the reader to the
  publisher.

Hosted scholarly fields include category, authors, date, DOI, journal, volume, issue,
pages, licence, affiliations, keywords, citation, data availability, ethics, author
contributions, funding, conflict, acknowledgements and references where applicable.

### 17.2 Public sections and search

| Section | Backend capacity | Public first view |
|---|---:|---:|
| Current Research | 4 documents | 4 cards |
| Latest Research | 4 documents | 4 cards |
| Search List | Unlimited approved/searchable records | First 8 unplaced records |

An Admin can move a published record between Current Research, Latest Research and Search
List, use up/down buttons, drag by the order handle or use keyboard reordering. When the
target section already has four documents, the Admin must explicitly choose which record
returns to Search List; no record is silently displaced. The placement transaction writes
the complete board atomically with unique, contiguous positions.

Search List has no Admin-side capacity. The public Library page initially displays its
newest eight unplaced records. Entering a search or choosing a Library filter searches the
complete approved catalogue, including Current and Latest records. Numbered migration
`0015` returns any legacy fifth-or-later Current/Latest assignments to Search List while
preserving their publication and search eligibility.

### 17.3 Library appearance

Alternating light/dark page sections do not change the foreground rules inside Library
cards. Card surfaces remain readable, with standard ink/muted/blue colours, approved
type tokens and no accidental inherited low-contrast text.

---

## 18. Insights and news workflow

### 18.1 Supported types

Insights support Interview, News, Perspective and Update. An Interview is either Video
or Written Q&A. Video requires a valid external URL. Market news requires source name
and original external URL.

### 18.2 Public page model

The Insights hero remains unchanged. The body is divided into:

- **Featured Insights:** exactly two visible cards in a centred 2 × 1 layout;
- **Explore Insights:** all approved/searchable records, initially showing four with
  keyword, type and topic controls and an explicit expand button;
- **GNSRL Newsroom:** up to four recent GNSRL news/update items;
- **Research & Market Watch:** up to four selected external market/research items.

The News Desk uses compact lists rather than another wall of cards. Market items identify
their source and open the original publisher in a new tab. GNSRL items open their own
detail page in a new tab.

### 18.3 Admin categorisation

Published Insights are grouped so the row has room for status, display selection and
actions. The Featured placement has capacity two. Selecting a third record requires an
explicit replacement. Featured ordering supports up/down, drag/drop and keyboard order.
All other published Insights remain in the Search List and automatically participate in
Explore.

The database migration retires the obsolete `insights.explore` placement. Explore is a
search result, not a second placement that an editor must maintain.

### 18.4 News-source ingestion

Supervised Insight news sources can be created, enabled/disabled, assigned a category
and given a nominal fetch interval. The protected news cron imports candidates for
review; it does not silently convert every external feed item into approved public
content. Production source reliability, licensing and editorial review remain an
operational responsibility.

On the Vercel Hobby configuration supplied with this package, the news worker runs daily
at 02:00 UTC even though a source can store a 240-minute preferred interval. A higher
frequency requires an appropriate Vercel plan or an external protected scheduler.

---

## 19. Managed content intake and rendering

### 19.1 The two approved authoring routes

**Case 1 — Text only:** paste into the Admin rich-text editor.  
**Case 2 — Images or tables:** upload a DOCX file.

This separation makes author behavior predictable and prevents arbitrary Word formatting
from becoming Website CSS.

### 19.2 Admin editor capabilities

The shared editor provides semantic tools:

- Paragraph, Question/Section, Subheading, Minor heading and Quote styles as relevant;
- bold, italic, underline, strike, superscript and subscript;
- alignment in standard-content mode;
- bullets, numbering, indent and outdent;
- links, unlink and divider;
- copy, paste-as-text, clear formatting, undo and redo;
- a `+ Q&A` helper that inserts one correct question/answer pair.

There is deliberately no author-selectable font family, font size, text colour or
highlight colour. “Match formatting” means normalize to GNSRL, not copy a source design.

### 19.3 Paste normalization

On paste and again on blur/save, the shared sanitizer:

- removes scripts, styles, iframes, objects, embeds, SVG/XML and event handlers;
- removes source fonts, sizes, colours and backgrounds;
- retains safe headings, paragraphs, emphasis, lists, quotes, links, figures, captions,
  images and tables;
- permits only HTTPS, HTTP, anchor or safe site-relative links;
- adds `target="_blank"` and `rel="noopener noreferrer"` to safe links;
- retains only safe text alignment from inline style;
- converts numbered heading depth into a consistent hierarchy;
- strips unsupported tags while preserving meaningful inner content.

The server repeats normalization immediately before database storage. Client-side
cleaning alone is not trusted.

### 19.4 DOCX upload

- accepted format: `.docx` only;
- maximum size: 20 MB;
- route is authorised by the relevant Program, Library or Insight create/edit
  permission;
- the original document is retained in the module-specific Blob/local folder;
- Mammoth converts semantic Word styles to managed HTML;
- Heading 1/2/3 map to controlled content heading levels;
- embedded images are extracted, retained separately and referenced in place;
- captions are grouped with images as figures;
- tables and safe links retain their content order;
- conversion messages, image count, table count and link count return to the Admin UI;
- the editor/preview must be reviewed before submission.

Local development may retain files under `public/uploads`. Vercel must use Blob because
the deployed filesystem is not persistent. Vercel upload attempts fail clearly when Blob
is not connected.

### 19.5 Written Q&A lock

The approved Innocent-style written interview establishes the standard hierarchy:

- title in the page header;
- each question as a managed `h2` with golden-orange left rule;
- optional subheading as `h3`;
- every answer as standard Inter body copy;
- light-theme reading surface;
- no author-specific font, size, brown/orange or spacing override.

Word questions numbered `1.` or `1)` are recognized and separated from answer paragraphs.
Public Q&A rendering uses the same sanitizer again, so legacy or direct database content
cannot bypass the standard.

### 19.6 Tables and images in detail pages

Managed images use `max-width: 100%` and automatic height. Figures and captions remain
together. Wide tables receive a responsive overflow wrapper/behavior rather than
breaking the working width. Links open safely. These rules apply to Program, Library and
Insight detail renderers.

---

## 20. E-mail and notification workflows

### 20.1 Standard flow catalogue

Six flows are configurable by the SA:

1. General Enquiry;
2. Membership Approved;
3. Membership Rejected;
4. Renewal Reminder;
5. Membership Deactivated;
6. Renewal Completed.

Two Admin onboarding flows are mandatory and automatic:

7. Admin Access Invitation;
8. Admin Role & Access Confirmation.

Two mandatory security flows cover Admin Password Reset and Admin Password Changed.
The protected Audit archive notification remains an internal workflow outside the ten
fixed Admin message templates. None are optional marketing flows.

### 20.2 System Sender and support E-mail

Go to **Contact → E-mail → Sender** (`/admin/notifications/email`) and configure:

- Sender name;
- Sender E-mail Address;
- Reply-to E-mail Address.

The Sender address/domain must also be authorised by the active delivery provider. For Admin onboarding,
`support_email` resolves to Reply-to first, then Sender E-mail, then the relevant Admin
login E-mail as a final fallback. Therefore the proper place to enter a customer-facing
support address is Reply-to E-mail. Leaving Reply-to blank intentionally directs replies
to the System Sender.

### 20.3 Outbox lifecycle

1. A business transaction inserts an idempotent `outbox_events` row.
2. The worker claims due rows with a lease and increments an attempt count.
3. A registered template is selected and required variables are validated.
4. A delivery log is materialized with sender, recipient, content, schedule,
   attachments and idempotency key.
5. The delivery worker submits through the verified active Resend or SMTP provider.
6. Provider acceptance records `accepted`, `accepted_at` and the provider message ID when
   available. The legacy `sent_at` column is retained only for migrated historical rows;
   new acceptance does not populate it, and neither API nor UI claims final delivery.
7. A stale processing lease can be reclaimed; five failed attempts stop automatic
   processing until an authorised retry/operational decision.

Resend API submissions reuse the durable internal key, with Resend provider-side
deduplication limited to 24 hours; retries outside that window are at-least-once. Generic
SMTP uses a stable Message-ID but has no universal idempotency protocol, so an ambiguous
network timeout or worker interruption followed by a retry can rarely duplicate a message.
Provider delivery/bounce webhook ingestion is not implemented in this release;
therefore `Delivered` remains distinct from `Provider Accepted` and must be confirmed by
provider events outside this application or recipient receipt.

The supplied Hobby-compatible Vercel cron calls the E-mail worker daily at 01:00 UTC.
It is protected by the `CRON_SECRET` Bearer token. Ordinary unauthenticated requests must
be rejected.

### 20.4 Template safeguards

Required variables must exist in a template before it can safely run. Mandatory Admin
flows are forced active/automatic even if an attempted request says otherwise. Ordinary
flows may be enabled, disabled, delayed or scheduled within their allowed policy.

### 20.5 External prerequisites

Production E-mail is not complete until all of these are true:

- a candidate provider is saved, verified and promoted under **E-mail → Delivery**;
- `EMAIL_CREDENTIAL_ENCRYPTION_KEY` is a dedicated high-entropy secret of at least 32 characters;
- the sender domain/address is authorised by the active provider;
- System Sender is saved in Admin;
- `PUBLIC_SITE_URL` is the correct environment URL;
- templates contain required variables;
- production flows are deliberately activated;
- Preview uses a non-production sender and recipient policy.

---

## 21. Audit Log and protected deletion

### 21.1 Audit coverage

Successful Admin POST, PUT, PATCH and DELETE mutations are audited centrally unless the
route writes its own transaction-bound Audit record. Coverage includes Membership,
Content, Contact, E-mail, Access, Website settings, legal, social, placements, renewals,
roles and Super Admin operations. Attributable failed Admin mutations are also logged.

Each record stores actor ID/name/E-mail, action, area, summary, method, path, target,
status code, UTC creation time and the browser-provided IANA timezone. Invalid timezone
headers fall back to UTC.

### 21.2 Visibility

Only a Super Admin can open the Audit Log. The main view returns the latest 500 records
and a total count. Ordinary Admin roles cannot be granted Audit view/export/delete.

### 21.3 Delete-one protection

Before one Audit row is deleted, the system:

1. confirms deletion is not locked;
2. creates a ZIP containing JSON, CSV and a README;
3. stores a protected 30-day archive;
4. prepares a notification for every occupied verified SA slot;
5. attaches the ZIP if below the configured limit, otherwise supplies the protected
   link;
6. deletes the target row; and
7. creates a new Audit row naming the SA who deleted it.

All database steps are executed together. If every occupied SA does not have a verified
communication E-mail, deletion fails closed.

### 21.4 Delete-all protection

Delete All performs the same preservation steps for all rows, writes the named SA event
and sets a three-day database lock. No further Audit deletion is allowed until the lock
expires. The archive E-mail cannot be overridden by a template toggle.

The attachment threshold defaults to 5 MB through
`AUDIT_EMAIL_ATTACHMENT_LIMIT_MB`. Larger archives use the protected link so E-mail
attachment limits do not cause silent loss.

---

## 22. Contact, Website and legal settings

### 22.1 Contact

The public contact form stores enquiries. Admins with the relevant permissions can view,
reply and change status. Contact details, response note, interests and public visibility
are database-driven. Contact-detail and enquiry mutations are included in Audit coverage.

### 22.2 Social

LinkedIn, X, YouTube and Instagram links are seeded as known platforms and can be edited
and shown/hidden. The public site reads them from the public settings endpoint.

### 22.3 Legal

Privacy, Terms and Accessibility pages have managed current content and history. Updates
create a history row rather than replacing every trace of the previous legal copy.

### 22.4 Partnership and Website settings

Partnership visibility, partner data and categories are database-driven. General Website
settings and Admin UI settings use permission-gated routes and Audit.

---

## 23. Database design, ownership and migrations

### 23.1 One database

One Turso/libSQL database stores Website configuration, content, accounts, memberships,
enquiries, E-mail state, Audit state and workflows. Keeping one database at this stage
allows a single transaction to protect a business change across modules.

Table and migration ownership is still assigned by domain. A future service split must
respect those owners and introduce an explicit integration contract rather than direct
cross-database writes.

### 23.2 Numbered migrations

The schema has eleven ordered migrations:

| ID | Name | Purpose |
|---|---|---|
| `0001` | legacy-operational-compatibility | Adopts/extends the earlier operational schema. |
| `0002` | v3.5-workflows-and-module-ownership | Adds renewals, payments, placements, sender, outbox, invitations, Audit archives, SA slots and supporting constraints. |
| `0003` | stable-permission-code-backfill | Converts legacy role arrays/scopes to stable permission codes. |
| `0004` | admin-invitation-only-access-enforcement | Enforces one pending invitation and disables ordinary users without active roles. |
| `0005` | protected-super-admin-identity | Binds and protects the Primary SA and login E-mail uniqueness. |
| `0006` | permission-page-authority-backfill | Adds permission prerequisites required for page/action authority. |
| `0007` | retire-insight-explore-placement | Removes obsolete Explore placements. |
| `0008` | insight-news-origins-and-source-review | Adds GNSRL/market origin and source-review storage. |
| `0009` | encrypted-email-delivery-provider-settings | Adds the encrypted singleton delivery-provider candidate. |
| `0010` | verified-active-email-delivery-provider | Separates candidate from active provider and promotes only an exactly verified snapshot. |
| `0011` | provider-accepted-email-delivery-evidence | Migrates legacy `sent` rows to `accepted` and adds acceptance time/provider-message evidence. |

Every applied migration stores ID, name, checksum and time in `schema_migrations`. If an
applied migration is later edited, startup fails rather than silently accepting drift.
Never modify an applied migration; add the next numbered migration.

### 23.3 Current preparation caveat

The production code still calls database preparation from application startup/request
paths. It creates base tables/defaults when missing and then applies numbered migrations
once per server instance. This supports new installations and v3.4 adoption, but it is
not the final architecture target of completely separate deployment-time migration
execution. A future hardening release should extract all schema/default preparation to a
controlled migration job while preserving fresh-database and restart tests.

### 23.4 Table ownership summary

The current schema contains 35 named tables:

- **Access:** `roles`, `admin_users`, `admin_sessions`, `user_change_requests`,
  `user_roles`, `admin_invitations`, `password_reset_requests`, `admin_ui_settings`;
- **Content:** `publication_categories`, `content_entries`, `content_placements`,
  `insight_news_sources`, `partnership_settings`;
- **Membership:** `membership_id_settings`, `membership_requests`,
  `membership_request_answers`, `members`, `membership_renewals`,
  `membership_payments`, `membership_payment_adjustments`;
- **E-mail:** `email_message_templates`, `email_message_purposes`,
  `email_delivery_logs`, `system_email_settings`, `outbox_events`;
- **Audit:** `admin_audit_logs`, `admin_audit_settings`, `audit_archives`;
- **Website/contact:** `contact_enquiries`, `contact_settings`, `social_links`,
  `legal_pages`, `legal_page_history`, `membership_form_settings`;
- **Migration control:** `schema_migrations`.

### 23.5 Backup and restore ownership

The repository does not contain a production backup. The database owner must document
and test Turso backup/restore, retention, access and incident procedures. Before a risky
migration:

1. confirm a restorable snapshot/backup;
2. run the migration in a separate Preview database;
3. run `npm run check` and workflow smoke tests;
4. deploy during an approved window;
5. verify health and critical reads/writes;
6. retain rollback code and the pre-change data recovery point.

---

## 24. Image, asset and upload management

### 24.1 Static production images

Only browser-ready assets belong under `public/images`. Raw masters are external to the
deployable path. The audit recorded:

| Folder | Files | Approximate purpose |
|---|---:|---|
| `home` | 79 | Home hero and sectional imagery. |
| `pages` | 340 | Page-specific hero, section and card derivatives. |
| `admin` | 12 | Demonstration/Admin-facing profile assets. |
| `shared` | 2 | Shared visual assets. |
| root README | 1 | Image-folder rules. |

File formats are 224 WebP, 207 AVIF and 2 PNG images, plus the README. The asset check
recognizes 433 real images.

Page subfolders include Research (42), Insights (8), Domains (54), Join (19),
Publications (66), About (12), Programs (78), Partnerships (30) and Membership (31).

### 24.2 Static optimization pipeline

Each image group has a manifest and a named optimizer script. `npm run images:all` runs
all page pipelines. The shared Sharp helper:

- auto-rotates source orientation;
- optionally extracts or trims transparent artwork;
- resizes inside the declared width without enlargement;
- writes AVIF at quality 55/effort 4/4:4:4;
- writes WebP at quality 78/effort 4 with alpha quality 90;
- reports generated file count and size.

Do not hand-edit generated derivatives. Change the external master/manifest, run the
appropriate optimizer and then run `npm run check:assets`.

### 24.3 Asset validation

The asset check scans Website source references and fails for:

- a referenced image that does not exist;
- an image in `public/images` that is not referenced;
- an individual public image larger than 1.5 MB.

Meaningful images require concise alternative text. Decorative images use empty alt
text. Images must declare intrinsic dimensions or a stable aspect ratio. Use `contain`
when the whole composition matters and `cover` only for deliberate photographic crops.

### 24.4 Admin-uploaded images

| Context | Guidance | Processing |
|---|---|---|
| General content | 1600 × 900 recommended | Original accepted after validation. |
| Insight card | 1200 × 1200 standard | Automatically centre-cropped to square, biased upward for faces, output as WebP quality 0.9. |
| Member profile | 1200 × 1200 recommended | Square portrait guidance. |
| Partner | 1200 × 600 recommended | Wide logo/partner guidance. |

Accepted formats are JPG, PNG and WebP, with a maximum of 4 MB. Insight crop output is
no larger than 1200 × 1200. The crop takes the shortest image side, centres horizontally
and uses a 20% vertical bias in the unused height so faces are less likely to be cut.
Public Insight cards reserve at least half the card height for media and use an approved
`center 30%` focal position.

### 24.5 Runtime storage

Production Admin image and DOCX uploads go to Vercel Blob with random suffixes. Local
DOCX extraction may write to `public/uploads`. That folder is runtime data, excluded from
Git and Vercel source. Never copy user uploads into `public/images` merely to make them
persistent.

---

## 25. API surface overview

All paths below are relative to `/api/`.

### 25.1 Public routes

- `GET public/team-members`
- `GET public/partnerships`
- `GET public/publication-categories`
- `GET public/membership-form`
- `GET public/settings`
- `POST public/contact-enquiries`
- `GET public/legal/:slug`
- `GET public/content-showcase?kind=publication|insight`
- `GET public/content`
- `GET public/content/:slug`
- `POST public/membership-requests`

### 25.2 Authentication and account routes

- `POST auth/login`, `POST auth/logout`, `GET admin/me`
- `GET auth/settings`
- `POST auth/forgot-password`, `POST auth/reset-password`
- invitation/setup-password routes
- `GET/PUT admin/profile`, `POST admin/profile/change-request`
- account-approval and password-reset review routes

### 25.3 Membership routes

- Membership Form and Member ID configuration;
- list/review/approve/reject/delete application;
- member list, edit, profile, activation, Registration E-mail and visibility;
- About/Team list order;
- renewal list/start, payment, completion, cancellation and adjustment.

### 25.4 Content routes

- categories;
- content list/create/update/approve/return/placement;
- image upload and DOCX upload;
- showcase list/place/remove/reorder/move;
- Insight news-source list/create/update/delete.

### 25.5 Contact, Website and E-mail routes

- partnerships, contact settings, enquiries, social links and legal/history;
- E-mail purposes, templates and System Sender;
- delivery/outbox operations through protected worker and Admin views.

### 25.6 Access and Audit routes

- users, roles and role assignment;
- Super Admin list, Second SA appointment/revocation, E-mail and password changes;
- Audit list, delete one and clear all;
- protected Audit archive download by expiring token.

---

## 26. Environment variables and external configuration

| Variable | Requirement | Purpose and handling |
|---|---|---|
| `TURSO_DATABASE_URL` | Required production | Turso/libSQL database URL. Separate for Preview and Production. |
| `TURSO_AUTH_TOKEN` | Required production | Turso credential. Secret; never commit. |
| `TOKEN_SECRET` | Required production | Long random HMAC secret for Admin tokens. Unique per environment. |
| `EMAIL_CREDENTIAL_ENCRYPTION_KEY` | Required when saving provider credentials | Dedicated high-entropy key (minimum 32 characters) for AES-256-GCM credential envelopes and separately derived verification fingerprints. |
| `EMAIL_CREDENTIAL_ENCRYPTION_PREVIOUS_KEYS` | Temporary during rotation | Comma-separated retired keys used only to decrypt old envelopes until successful verification rewraps them. A move from TOKEN_SECRET fallback must list that old value explicitly; it is never added silently. Remove after rewrap. |
| `PUBLIC_SITE_URL` | Required production | Base URL used in reset, invite and Audit archive links. |
| `CRON_SECRET` | Required production | Long random Bearer secret for both scheduled routes. |
| `TOKEN_HOURS` | Optional | Token maximum, default 12; session absolute policy is also 12 hours. |
| `GNSRL_LOCAL_DATABASE_URL` | Development only | Local file database. Never set in Vercel. |
| `GNSRL_PRIMARY_SUPER_ADMIN_EMAIL` | Existing DB migration | One-time protected Primary owner binding. |
| `BLOB_READ_WRITE_TOKEN` | Required for production uploads | Vercel Blob credential; may be supplied by Vercel integration. |
| `MAX_UPLOAD_BYTES` | Optional | Admin image cap, never above the coded 4 MB maximum. |
| `RESEND_API_KEY` | Legacy fallback | Used only when no verified active DB delivery provider exists. New deployments should save and verify the credential in Admin. |
| `RESET_EMAIL_FROM` | Optional/legacy fallback | Reset sender fallback; System Sender is the operational identity. |
| `ADMIN_INVITATION_HOURS` | Optional | Invitation expiry, default 24 hours. |
| `AUDIT_EMAIL_ATTACHMENT_LIMIT_MB` | Optional | ZIP attachment threshold, default 5 MB. |

Environment values must be configured separately for Development, Preview and Production.
Preview must never point to production database, Blob or sender resources.

---

## 27. Local development runbook

### 27.1 Prerequisites

- Node.js 22.13 or newer;
- npm matching the lockfile environment;
- Python 3.11 or newer only if using the compatibility backend;
- a local `.env.local` created from `.env.example`;
- no production credentials in local shell history or committed files.

### 27.2 First setup

```bash
npm ci
cp .env.example .env.local
```

For the optional Python compatibility service:

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements-dev.txt
cp backend/.env.example backend/.env
```

### 27.3 Start the application

```bash
npm run dev
```

The default Vinext address is normally `http://localhost:3000`; a different available
port may be selected by the local process. The Admin Panel is `/admin`. The previously
used review setup ran locally on port 3001, but the code does not depend on 3001.

Optional compatibility service:

```bash
backend/.venv/bin/uvicorn backend.app.main:app --host 127.0.0.1 --port 8010 --reload
```

### 27.4 Local smoke checklist

1. Open Home, Programs, Library, Insights, Membership Apply and Contact.
2. Confirm there is no horizontal overflow at desktop and mobile review widths.
3. Sign in with a local bootstrapped Admin.
4. Open a real Admin URL directly and refresh it.
5. Save a harmless Membership Form copy change and confirm the public form refreshes.
6. Add a text-only managed draft and verify formatting is normalized.
7. Upload a DOCX with a table/image and review the extracted preview.
8. Confirm external/open actions create a new tab.
9. Do not test production E-mail with real recipients from a local or Preview database.

---

## 28. Testing and quality strategy

### 28.1 Release command

```bash
npm run check
```

This runs:

1. ESLint;
2. strict root TypeScript check;
3. root Vitest tests;
4. all shared-package type checks and tests through Turborepo;
5. architecture boundaries;
6. 450-line limit;
7. asset existence/reference/size checks;
8. Python backend compilation;
9. production Vinext build.

### 28.2 Verified handover result

On 28 August 2026, the code-equivalent release working tree passed:

- 41 root test files;
- 228 root tests;
- 36 shared-package tests: 24 access-control, 5 contracts, 4 API client and 3 design
  tokens;
- 264 automated tests in total;
- architecture review of 211 source files;
- 11 documented legacy dependencies with all new equivalent coupling blocked;
- maximum-line check for deployed source/styles/scripts;
- 433 referenced public images with no missing, unused or oversized asset;
- Python compatibility backend compilation;
- complete Vinext production build and route generation.

The clean v3.5.1 handover folder intentionally has no `node_modules`. Its application
code is code-equivalent to the validated working tree except for v3.5.1 release metadata
and handover documentation. The receiving team must run `npm ci` and `npm run check`
inside the clean folder before its first Git push or deployment.

### 28.3 Test layers

| Layer | What it protects |
|---|---|
| Unit | Policies, validation, UI contracts, serializers, navigation, media, placement and route behavior. |
| Integration | Real database transactions, numbered migrations, renewal concurrency and membership Audit/outbox atomicity. |
| Workspace package | Access, contracts, API client and design-token boundaries independent of the app. |
| Architecture | Forbidden imports and documented legacy boundaries. |
| Static checks | Type, lint, file size, assets, routes and backend syntax. |
| Build | Actual production module and route compilation. |
| Browser smoke | Visual layout, navigation, new-tab behavior, public data visibility and runtime console health. |

### 28.4 Important testing limitation

Current “layout” tests are code/contract assertions, not a complete Playwright screenshot
suite. Browser checks were performed manually during implementation and deployment, but
the repository does not yet contain a full automated cross-browser E2E visual baseline.
The next quality investment should add non-destructive Playwright journeys for public
pages and a dedicated test database for authenticated Admin journeys.

### 28.5 Production verification caveat

The final production smoke review intentionally did not re-run destructive or
session-replacing SA operations, because the one-session rule could terminate the active
owner session and Audit deletion has irreversible operational effects. Those rules are
covered by automated tests. Perform them only in Preview with a disposable database and
test recipients.

---

## 29. Root test inventory

| Test file | Primary coverage |
|---|---|
| `architecture/architecture-boundaries.test.ts` | Frontend/backend/package import rules. |
| `integration/databaseMigrations.test.ts` | Fresh and restarted database migration behavior. |
| `integration/databaseTransactions.test.ts` | Audit rollback and request-scoped transaction reuse. |
| `integration/libraryPlacementMovement.test.ts` | Four-document Library limits, explicit replacement, two-way movement, Search List and public projection. |
| `integration/membershipLifecycleAtomicity.test.ts` | Approval/rejection/deactivation plus Audit/outbox atomicity. |
| `integration/memberRecovery.test.ts` | Same-record recovery, Membership ID and application-answer retention, access safety and Audit. |
| `integration/renewalConcurrency.test.ts` | Competing renewal transitions. |
| `unit/adminAlignmentStandards.test.ts` | Admin grid/control alignment contracts. |
| `unit/adminAuditRoutes.test.ts` | SA-only Audit deletion archive, notification and lock. |
| `unit/adminEmailWorkflowIdentity.test.ts` | Mandatory Admin mail flow identity. |
| `unit/adminInvitationEnforcement.test.ts` | One pending invite and invitation-only access. |
| `unit/adminLoginEligibility.test.ts` | Active-member requirement for ordinary Admin login. |
| `unit/adminMedia.test.ts` | Upload types, limits and safe Insight crop. |
| `unit/adminNavigation.test.ts` | Real Admin paths and permission-gated sections. |
| `unit/adminNotificationPermissions.test.ts` | E-mail page/action permission enforcement. |
| `unit/adminOnboardingPolicy.test.ts` | Invite and access-confirmation policy. |
| `unit/adminOnboardingService.test.ts` | Transactional role onboarding. |
| `unit/adminPasswordResetRoutes.test.ts` | Reset routes and review behavior. |
| `unit/adminPermissionRoutes.test.ts` | Stable permission codes and protected role mutations. |
| `unit/adminProfileEmailPolicy.test.ts` | Admin profile E-mail change restrictions. |
| `unit/adminSetupPasswordRoutes.test.ts` | Invitation token setup and confirmation. |
| `unit/adminSuperAdminPanel.test.ts` | SA UI selection/reveal contracts. |
| `unit/adminSuperAdminRoutes.test.ts` | Slot, E-mail, password and protection endpoints. |
| `unit/adminWorkspaceAccessPolicy.test.ts` | Page/action authority and hidden-section policy. |
| `unit/auditLog.test.ts` | Audit descriptions and coverage. |
| `unit/authRoutesAtomicity.test.ts` | Login session conflict/termination atomicity. |
| `unit/contentImportAndSanitization.test.ts` | Paste/DOCX security, Q&A lock, tables, figures and save boundary. |
| `unit/contentPlacement.test.ts` | Showcase domain ordering, capacity and moves. |
| `unit/contentPlacementActions.test.ts` | Program/search/publication action mapping. |
| `unit/contentTaxonomy.test.ts` | Approved types, labels and Domains. |
| `unit/emailOutbox.test.ts` | Queue, leases, retries, protected templates and delivery. |
| `unit/insightNavigation.test.ts` | Insight/new-tab navigation behavior. |
| `unit/insightNewsIngestion.test.ts` | GNSRL/market origin and source review. |
| `unit/mailFlowCatalog.test.ts` | Eight flow definitions, variables and controls. |
| `unit/managedContentWorkflow.test.ts` | Shared Program/Library/Insight intake and locked editor. |
| `unit/memberPositions.test.ts` | About/Team visibility and ordering. |
| `unit/membershipForm.test.ts` | Labels, tabs, stable IDs, pathways and final validation ownership. |
| `unit/publicShowcaseLayout.test.ts` | Library 4+4, Insight 2/4/4/4, image ratio, hero and Q&A standards. |
| `unit/renewalDomain.test.ts` | State transitions, date, payment and adjustment rules. |
| `unit/security.test.ts` | Password hashing/policy, tokens and session controls. |
| `unit/serializers.test.ts` | Safe API/public record serialization. |
| `unit/showcasePlacementActions.test.ts` | Drag, replacement and inline ordering behavior. |
| `unit/vercelDeploymentConfig.test.ts` | Hobby-compatible daily cron schedule. |

### 29.1 Test rule for future changes

Every behavior change must add or update the nearest unit/domain test. A database or
transaction change needs an integration test. A public layout contract needs a component
or CSS contract test and browser review. A permission change needs catalogue,
prerequisite, route and navigation tests. Do not weaken a test merely to make an
unreviewed behavior pass.

---

## 30. Git and GitHub handover

### 30.1 Repository creation

1. Create a new **private** GitHub repository without auto-generating files.
2. Put the contents of `GNSRL-Website-V3.5.1-Deployable` at repository root.
3. Confirm `.env`, `.vercel`, local databases, uploads, masters, caches and dependencies
   are absent.
4. Commit the clean release as the initial v3.5.1 baseline.
5. Protect `main` and require the **Validate** workflow before merge.

### 30.2 Branch and review model

- `main` is releasable and protected;
- every change uses a short-lived branch and pull request;
- the PR explains business behavior, data/migration impact, permission impact and test
  evidence;
- no force-push to protected release history;
- no direct secret or data upload through GitHub;
- use tags/releases for promoted versions;
- database migration review is mandatory for any schema change.

### 30.3 Included CI

`.github/workflows/validate.yml` runs on every pull request and every push to `main`. It
uses the repository `.node-version`, installs with `npm ci`, and runs `npm run check`.
Concurrency cancels an older validation for the same ref. GitHub permissions are read
only.

---

## 31. Vercel deployment runbook

### 31.1 Project import

1. Import the private GitHub repository into Vercel.
2. Keep the repository root as the Vercel root.
3. Do not commit or upload a local `.vercel` binding.
4. Configure Preview and Production environment variables independently.
5. Connect separate Preview and Production Turso/Blob resources.
6. Verify the production sending domain separately from Preview.

### 31.2 Build configuration

The included `vercel.json` uses:

```text
NITRO_PRESET=vercel npm run build
```

The framework is intentionally `null` because Vinext produces the Vercel-compatible
output. Static `/images/*` responses receive a one-day cache with seven-day
stale-while-revalidate.

### 31.3 Scheduled routes

| Route | Supplied schedule | Function |
|---|---|---|
| `/api/cron/email` | 01:00 UTC daily | Outbox materialization, delivery and renewal reminders. |
| `/api/cron/insights-news` | 02:00 UTC daily | Supervised external Insight news ingestion. |

The daily cadence is deliberate for Vercel Hobby compatibility. If operational needs
require a shorter interval, upgrade scheduling or use an external service that sends the
same `CRON_SECRET` Bearer token.

### 31.4 Preview acceptance

1. GitHub Validate passes.
2. `/api/health` identifies v3.5.1 and a configured, connected, initialized database.
3. Home and every directory/detail route loads without console errors.
4. Public Library shows 4 Current and 4 Latest maximum.
5. Insights shows 2 Featured, first 4 Explore, 4 GNSRL news and 4 Market Watch maximum.
6. Membership Form reflects Admin settings and finds the first missing required field.
7. Admin login, second-session conflict and direct URLs work using test users.
8. Permissions hide and reject unauthorised pages/actions.
9. A text paste and a DOCX upload render correctly on their public detail pages.
10. System Sender is configured with a test sender.
11. Test E-mail and scheduled route behavior use test recipients only.
12. Audit archive/delete is exercised only in the disposable Preview database.

### 31.5 Production promotion

Production promotion is a separate explicit decision after Preview evidence is signed
off. Before promotion:

- confirm database backup and migration plan;
- verify exact environment scope for every variable;
- confirm Primary SA identity binding;
- verify Resend domain and System Sender;
- confirm Blob connection;
- record Git commit/tag and previous deployment URL;
- agree a rollback owner and observation window.

### 31.6 Post-deploy check

- open `/api/health`;
- test representative public pages and detail links;
- confirm no horizontal overflow;
- sign in with one authorised test/owner account without terminating an active session;
- perform one non-destructive Admin save;
- confirm the public view changes where expected;
- inspect Vercel runtime logs and first cron executions;
- monitor failed outbox/delivery rows;
- record the deployed commit and completion time.

---

## 32. Operations runbooks

### 32.1 Content publication

1. Confirm the user has module create/edit and, if necessary, submit authority.
2. Choose text paste or DOCX upload based on whether the source contains media/tables.
3. Complete metadata and safe links.
4. Review public preview/detail layout.
5. Submit for approval.
6. Approver checks content, permissions, copyright/source, links, image crop and mobile
   presentation.
7. Publish to Search List.
8. Assign OnScreen/Featured/Current/Latest only if needed and within capacity.
9. Check the real public URL in a new tab.

### 32.2 Member approval

1. Confirm application completeness and identity.
2. Add review notes/section decisions.
3. Approve or reject once; resolve any 409 conflict by refreshing.
4. Verify generated Member ID and dates for an approval.
5. Edit public profile data and visibility separately.
6. Assign Admin roles only after membership is approved and active.

### 32.3 Renewal

1. Open/start the due case.
2. Confirm new term and effective date.
3. Record paid, waived or pending status with mandatory evidence.
4. Resolve duplicate transaction reference rather than changing the source silently.
5. Complete only when Ready.
6. Confirm new dates and receipt/mailer.
7. Use adjustments for corrections, refunds or reversals.

### 32.4 Failed E-mail

1. Confirm System Sender, active provider, encrypted credential and sender-domain authorisation.
2. Inspect delivery status/error and outbox attempt count.
3. Correct configuration or template variable issue.
4. Use the authorised retry action; do not insert duplicate delivery rows manually.
5. Confirm provider acceptance and the recorded provider message ID where available; use
   provider events or recipient receipt for final delivery. Treat a generic SMTP retry
   after an ambiguous timeout as a possible duplicate.

### 32.5 Audit archive incident

1. Do not delete Audit records to solve a display/performance issue.
2. Export/review first.
3. Confirm every occupied SA E-mail is verified.
4. Confirm archive link base URL and attachment threshold.
5. Delete only with documented reason and owner approval.
6. Verify every SA received the preservation message.
7. Store the archive according to the organisation’s retention policy.
8. Respect the three-day lock after Clear All.

### 32.6 Lost Admin access

1. Determine whether the cause is password, session, role, invitation, member expiry or
   deactivation.
2. Use Forgot Password for password loss.
3. Use the second-session termination prompt only after recognising the existing session.
4. Check member active/end date for an ordinary Admin.
5. Check role assignment and invitation status.
6. Do not edit the database directly unless the documented recovery owner approves and
   the change is recorded.

---

## 33. Known limitations and future-proofing backlog

### 33.1 Architecture targets not yet fully completed

- Website and Admin are logical frontends but not separate physical apps/deployments.
- The same-origin API bridge is a documented legacy dependency.
- Some backend seeds still import approved fallback data from the application tree.
- Runtime database preparation still creates/checks base schema and seeds defaults.
- The FastAPI compatibility backend duplicates some shapes and should not become an
  independent production rules engine.

### 33.2 Testing targets

- add Playwright browser journeys with a disposable Turso database;
- add automated screenshots at desktop/tablet/mobile for high-value public/Admin pages;
- add accessibility scanning and keyboard journeys;
- add a mail-provider sandbox contract test;
- add scheduled-worker observation/alert tests;
- add backup/restore rehearsal automation.

### 33.3 Operational targets

- decide whether Hobby daily cron frequency is sufficient;
- formalize data retention, privacy request and backup recovery procedures;
- add production alerting for failed cron, outbox backlog, mail failure and DB connection;
- establish editorial source/licensing rules for Market Watch ingestion;
- establish release owners and emergency rollback authority.

### 33.4 Content/data note

The approved Innocent-style Q&A presentation is locked in code and tests. A locally
reviewed sample record is not automatically a production data migration. If a specific
sample/interview is required in production, import it through the normal content workflow
and verify source rights, metadata and placement.

---

## 34. Handover responsibility matrix

| Area | Receiving owner must possess | First action |
|---|---|---|
| Product | Approved scope, tab names, page standards and workflow decisions | Sign off this manual and known limitations. |
| Development | Private Git repo, Node toolchain and architecture standards | Run clean install and full release check. |
| QA | Test plan, disposable Preview data and browser matrix | Convert acceptance list into repeatable release evidence. |
| Vercel | Project access, environment ownership and rollback rights | Import Git repo and create isolated Preview. |
| Database | Turso project access, backup/restore and migration authority | Test a restore and review all 8 migrations. |
| E-mail | Resend project/domain, templates and sender policy | Verify domain and configure System Sender/Reply-to. |
| Content | Editorial standards, source rights and approval roles | Run one Program, Library and Insight through Preview. |
| Membership | Application, member, renewal and payment operating procedure | Run one synthetic end-to-end member lifecycle. |
| Security | SA identity, session, permissions and incident ownership | Verify Primary SA and appoint/test Second SA only in Preview first. |
| Audit/compliance | Retention, archive recipient and deletion approval policy | Test protected archive with non-production data. |

---

## 35. Receiving-team first-day checklist

- [ ] Receive this Markdown manual and the rendered Word copy.
- [ ] Confirm the v3.5.1 folder is the package entering GitHub.
- [ ] Confirm no secret, database, upload or `node_modules` folder is present.
- [ ] Create the private repository and protect `main`.
- [ ] Run `npm ci` and `npm run check` successfully.
- [ ] Record the clean commit SHA and tag candidate.
- [ ] Inventory Vercel, Turso, Blob, Resend and domain ownership.
- [ ] Confirm Production and Preview resources are separated.
- [ ] Confirm the live Primary SA identity without sharing its password.
- [ ] Review all environment-variable scopes.
- [ ] Verify database backup/restore.
- [ ] Deploy Preview and complete the acceptance list.
- [ ] Record gaps as issues with owner, risk and due date.

## 36. Production-release checklist

- [ ] Approved pull request and passing Validate check.
- [ ] New migrations reviewed, immutable and tested on a copy/Preview database.
- [ ] Public, Admin, API, permission, Audit and E-mail impacts documented.
- [ ] System Sender and service integrations verified.
- [ ] Browser and responsive checks completed.
- [ ] Content copy/paste/DOCX regression completed.
- [ ] Rollback deployment and data recovery point recorded.
- [ ] Release owner authorises production promotion.
- [ ] Health, logs, cron and critical workflow checks pass after deployment.
- [ ] Version, commit, time and evidence added to release notes.

---

## Appendix A — Complete stable permission catalogue

### Library

- `content.library.view`
- `content.library.create_edit`
- `content.library.submit`
- `content.library.approve`
- `content.library.publish`
- `content.library.manage_placement`
- `content.library.unpublish`
- `content.library.delete_restore`

### Insights

- `content.insight.view`
- `content.insight.create_edit`
- `content.insight.submit`
- `content.insight.approve`
- `content.insight.publish`
- `content.insight.manage_placement`
- `content.insight.manage_sources`
- `content.insight.unpublish`
- `content.insight.delete_restore`

### Programs

- `content.program.view`
- `content.program.create_edit`
- `content.program.submit`
- `content.program.approve`
- `content.program.publish`
- `content.program.manage_placement`
- `content.program.unpublish`
- `content.program.delete_restore`

### Membership applications, members and profiles

- `membership.application.view`
- `membership.application.review`
- `membership.application.decide`
- `membership.form.manage`
- `membership.id.configure`
- `membership.member.edit`
- `membership.member.change_email`
- `membership.member.change_status`
- `membership.profile.manage_visibility`
- `membership.profile.approve`

### Renewals

- `membership.renewal.view`
- `membership.renewal.start`
- `membership.renewal.record_payment`
- `membership.renewal.complete`
- `membership.renewal.correct_payment`
- `membership.renewal.cancel`

### E-mail and notifications

- `notifications.email.view`
- `notifications.template.edit`
- `notifications.email.test_send`
- `notifications.flow.control`
- `notifications.delivery.view`
- `notifications.delivery.retry`
- `notifications.sender.configure` — non-delegable

### Contact

- `contact.enquiry.view`
- `contact.enquiry.reply`
- `contact.enquiry.change_status`
- `contact.details.edit`

### Website

- `website.social.edit`
- `website.legal.edit`
- `website.settings.edit`

### Audit — non-delegable

- `audit.record.view`
- `audit.record.export`
- `audit.record.delete`

### Access

- `access.account_change.review`
- `access.password_reset.review`
- `access.role.manage` — non-delegable
- `access.role.assign` — non-delegable
- `access.invitation.send` — non-delegable
- `access.super_admin.appoint` — non-delegable
- `access.super_admin.revoke` — non-delegable
- `access.primary_admin.manage_identity` — non-delegable

---

## Appendix B — Content lifecycle terminology

| Internal state | Admin meaning | Public effect |
|---|---|---|
| `draft` | Work in progress | Hidden |
| `pending_approval` | Submitted to authorised reviewer | Hidden |
| `returned` | Returned with review comment | Hidden |
| `upcoming` | Scheduled/pre-publication state | Hidden until workflow publishes it |
| `live` | Published and, for Programs, eligible OnScreen | Public/searchable |
| `record` | Published Search List/archive record | Public/searchable |
| `non_searchable` | Unpublished | Hidden |
| `deleted` | Soft-deleted workflow state | Hidden |

Library/Insight showcase placement is stored separately from published/searchable state.
A record can be public/searchable with no showcase placement.

---

## Appendix C — Key source entry points

| Concern | Primary files |
|---|---|
| API dispatcher | `app/api/[...path]/route.ts` |
| Database preparation/transaction | `backend/vercel/database.ts`, `databaseTransactionScope.ts` |
| Base schema/migrations | `databaseSchema.ts`, `siteDatabase.ts`, `databaseMigrations.ts` |
| Security | `backend/vercel/security.ts`, `packages/access-control/src/*` |
| Audit | `adminAuditRoutes.ts`, `auditLog.ts`, `transactionalEvents.ts` |
| E-mail | `adminEmailRoutes.ts`, `emailOutbox.ts`, `mailFlowCatalog.ts` |
| Membership | `adminMembershipRoutes.ts`, `membershipLifecycleService.ts` |
| Renewals | `adminRenewalRoutes.ts`, `renewalDomain.ts` |
| Content | `adminContentRoutes.ts`, `adminContentRouteSupport.ts` |
| Placement | `adminContentPlacementRoutes.ts`, `contentPlacementStore.ts` |
| DOCX | `adminContentUploadRoutes.ts`, `docxManagedContentExtraction.ts`, `docxScholarlyExtraction.ts` |
| Managed sanitizer | `packages/contracts/src/rich-text.ts` |
| Admin navigation | `app/admin/navigation.ts`, `AdminSidebar.tsx` |
| Public Library | `LibraryShowcases.tsx`, `publications-page.css` |
| Public Insights | `InsightsDirectory.tsx`, `InsightDetailPage.tsx`, `insights-page.css` |
| Membership Form | `app/data/membershipForm.ts`, `MembershipApplicationForm.tsx` |
| Media | `app/admin/media.ts`, `AdminMediaGuidance.tsx` |
| Design tokens | `packages/design-tokens`, `app/styles/release-standards.css` |
| Release gate | `package.json`, `.github/workflows/validate.yml`, `scripts/check-*.mjs` |

---

## Appendix D — Document control and change record

| Date | Version | Change |
|---|---|---|
| 27 August 2026 | 3.5.1 package | Clean GitHub/Vercel handover folder created from the current code baseline; release metadata updated. |
| 28 August 2026 | 3.5.1 handover | Full code, workflow, asset, migration, permission and test audit completed; cache-only package folders removed; this complete handover manual issued. |

Future edits to this manual must state the release version, code commit, author/owner,
date and evidence used. Do not silently rewrite historical verification results.
