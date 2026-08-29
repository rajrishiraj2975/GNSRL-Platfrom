# GNSRL Website and Admin Panel Process Specification

**Document status:** Draft for owner review and approval<br>
**Proposed implementation release:** v3.5.0<br>
**Production baseline:** v3.4.0<br>
**Prepared:** 26 August 2026<br>
**Implementation status:** No application, database or production changes are authorised until this document is approved.

## 1. Purpose

This document consolidates the process, interface, security, membership,
content, e-mail, permission, Audit Log, modular architecture and GitHub change
management adaptations agreed during the full review of the GNSRL Website and
Admin Panel.

The approved document will become the implementation and acceptance baseline.
The deployed v3.4.0 release will remain unchanged until the v3.5.0 changes have
passed Preview testing and owner acceptance.

## 2. Governing rules

1. Existing public and Admin typography remains standard. Individual screens
   must not introduce different typefaces, font sizes or weights.
2. Admin labels, field names and tab names use short, consistent terminology.
3. Desktop screens use available width efficiently and avoid unnecessary page
   scrolling when the amount of information fits the viewport.
4. Every data or configuration mutation is recorded in the Audit Log. No
   mutation can complete if its Audit record cannot be saved.
5. Permissions are built as a fixed catalogue before any new roles are created.
   This project does not create or automatically assign new roles.
6. Only approved, active GNSRL members can be granted Admin access.
7. The system supports a maximum of two Super Admin positions.
8. Every Admin account, including both Super Admins, can have only one active
   session.
9. One verified system sender is used for automated GNSRL communications,
   including Admin invitations and Audit deletion notifications.
10. Security-critical mail flows cannot be bypassed or disabled.
11. Every v3.5.0 change is implemented within the approved modular architecture.
    A feature is not accepted merely because it works if it bypasses the module,
    contract, migration, transaction, Audit or automated-test controls in this
    specification.

## 3. Admin navigation and interface standards

### 3.1 Left-pane navigation

The short, final navigation labels are:

| Group | Items |
|---|---|
| Membership | Applications, Members, Form, Member IDs, Approvals |
| Content | Programs, Library, Insights, Partners |
| Contact | Enquiries, Details, E-mail |
| Access | Users, Roles, Permissions, Audit Log |
| Website | Social, Legal |

`Audit Log` remains visible only to Super Admins. Access items are displayed
only when the authenticated account is entitled to use them.

### 3.2 Main-pane consistency

- Tabs remain on one compact row where desktop width permits.
- Controls use the existing shared font, size, height, radius and colour rules.
- Labels, fields, table headings and actions align to a shared baseline.
- Empty space is reduced by using balanced two- or three-column layouts.
- Cards and form boxes use the minimum height and width required by their
  content.
- A desktop page must not receive artificial minimum heights that create blank
  scrolling space.
- At 1440 x 900 and larger, a normal Edit Member record should fit without an
  outer-page scrollbar; an inner region may scroll only when the record itself
  genuinely exceeds the available height.
- Natural scrolling remains permitted on smaller screens and genuinely long
  records.
- Existing standards in `APPLICATION-STANDARDS.md` and `UI-STANDARDS.md` remain
  authoritative.

### 3.3 Required wording

The following wording and capitalisation applies everywhere, including the
public Membership Entry Form:

- `Registration E-mail`
- `GNSRL Designation`
- `Membership ID`
- `Member Since`
- `Public Page Visibility`

### 3.4 Member list sorting

The separate Sort By, Order and Apply Sort controls are removed from the Member
list. Sort icons appear in the relevant column headings:

- `Membership ID`
- `Member Since`

Selecting a heading cycles through ascending and descending order. The active
heading and direction are visually and accessibly indicated without changing
the standard table font.

## 4. Membership lifecycle

### 4.1 Membership application

1. A visitor submits the public Membership Entry Form.
2. The system validates all required fields and saves the application.
3. The submission is recorded as a public-system Audit event.
4. An authorised reviewer examines each form section.
5. The reviewer may return, approve or reject the application.
6. Approval creates the member record and Membership ID.
7. Approval alone does not grant Admin Panel access.
8. The applicable approval or rejection e-mail flow is queued after the
   business transaction commits.

### 4.2 Members workspace

The final compact tabs are:

`Members | Renewals | About | Team | Admins | Inactive`

- `Members` lists current members.
- `Renewals` manages due, payment-pending and completed renewals.
- `About` manages public About-page placement.
- `Team` manages public Team-page placement.
- `Admins` is Super Admin-only and lists members with Admin access, assigned
  roles, access state and membership status.
- `Inactive` combines deactivated, expired and deleted members. The exact
  status is shown on every row.

### 4.3 Edit Member layout

The standard desktop member editor must fit the normal record into the
available workspace without unnecessary page scrolling.

- Profile image, image upload and image URL are aligned in one compact identity
  area.
- The image preview uses a fixed, proportionate size and does not force tall
  blank space.
- Standard member fields use a balanced multi-column grid.
- `Registration E-mail` is displayed in the identity section.
- `Public Page Visibility` is a compact panel rather than a full-width tall
  block.
- Research domains and actions use available horizontal space.
- The existing font system is retained without local overrides.

### 4.4 Registration E-mail changes

- A member's Registration E-mail can be changed only at Super Admin level.
- The server verifies uniqueness across primary and secondary Admin login
  e-mails.
- Where the member has a linked Admin account, the linked login identity is
  updated in the same controlled transaction.
- The old and new values, actor, reason and result are audited.
- Security notifications are sent to the previous and new addresses.

### 4.5 Activation, deactivation and deletion

- Edit Member contains an Active/Inactive switch for Super Admins.
- Deactivation requires confirmation and a reason.
- Deactivation immediately disables membership access, Admin privileges and
  login, and ends every active session.
- Assigned roles remain in history but provide no access while the member is
  inactive or expired.
- Deleted members cannot log in and cannot be renewed until formally restored.
- The protected Primary Super Admin cannot be deactivated, deleted or demoted
  through the Admin Panel.

### 4.6 Public visibility

- Visibility values are `About`, `Team` or `Not Displayed`.
- About members appear first on the Team page where that inherited behaviour is
  configured.
- Position limits and replacement rules are validated by the server.
- Deactivation, expiry or deletion removes the member from public display.
- Renewal completion does not silently override a deliberate manual visibility
  decision.

## 5. Membership renewal

### 5.1 Renewal tabs and states

The `Renewals` workspace contains:

`Due Soon | Awaiting Payment | Ready | Completed`

Each member and membership term can have only one open renewal case.

| State | Entry condition | Required authority |
|---|---|---|
| Due Soon | System notice window is reached, or an authorised user identifies the upcoming term | View Renewals |
| Awaiting Payment | Renewal is started and duration/effective-date proposal is saved | Start/Reopen Renewal |
| Ready | Payment is `Paid`, or is `Waived` with a required waiver reason, and all term fields pass validation | Record Payment |
| Completed | An authorised user confirms the Ready case and the renewal transaction commits | Complete Renewal |
| Cancelled | An open case is cancelled with a required reason | Cancel Renewal |

Cancelled cases remain in the Completed workspace under a clear `Cancelled`
filter. An authorised Start/Reopen action creates a new case version without
overwriting the cancelled evidence. A Completed renewal cannot be reopened;
later payment corrections use append-only adjustment records.

### 5.2 Renewal process

1. A renewal case is created when an active membership enters the configured
   notice period, or when an authorised user starts it manually.
2. The Renewal Reminder flow begins according to its notice and repeat rules.
3. An authorised user selects the renewal duration and proposed effective date.
4. Payment details are recorded.
5. The system calculates and displays the resulting membership period.
6. An authorised user completes the renewal.
7. Payment, renewal history, member dates and access status update in one
   transaction.
8. Renewal reminders stop immediately.
9. The Renewal Completed e-mail is queued once.
10. The complete action and its before/after state are audited.

### 5.3 Renewal date policy

- Renewal completed before expiry starts on the day after the existing end
  date.
- Renewal completed after expiry starts on the payment/effective date. The
  expired gap is not backdated.
- The original membership start date and every historical term remain visible.

### 5.4 Payment record

Required fields for a paid renewal are:

- Amount
- ISO currency
- Payment status
- Payment method
- Payment date
- Transaction/reference number
- Receipt number
- Notes, where required
- Optional payment-proof document

Payment states include `Pending`, `Paid` and `Waived`. Refunds, reversals or
corrections create adjustment records; they never overwrite the original
transaction.

No card number, bank credential or other sensitive financial authentication
data is stored. Transaction references cannot be reused for a second completed
payment.

### 5.5 Access after renewal

- An expired member may be renewed.
- A manually deactivated member must first be formally reactivated.
- A deleted member must first be restored.
- Expiry suspends Admin login while preserving role history.
- Successful renewal restores Admin login only when the account remains
  otherwise eligible and has active Admin roles.

## 6. Permission and role model

### 6.1 Permission-first approach

A fixed permission catalogue is implemented now. No new roles are created and
no new permission is automatically assigned to an existing role.

Super Admins will later use the catalogue to create or update roles.

### 6.2 Permission groups

| Area | Atomic permissions |
|---|---|
| Library | View, Create/Edit, Submit, Approve, Publish, Manage Placement, Unpublish, Delete/Restore |
| Insights | View, Create/Edit, Submit, Approve, Publish, Manage Placement, Unpublish, Delete/Restore |
| Programs | View, Create/Edit, Submit, Approve, Publish, Manage Placement, Unpublish, Delete/Restore |
| Membership | View Applications, Review, Approve/Reject, Edit Members, Change E-mail, Change Status |
| Renewals | View, Start, Record Payment, Complete, Correct Payment, Cancel |
| E-mail | View, Edit Templates, Test Send, Control Optional Flows, View Deliveries, Retry Failed |
| Contact | View Enquiries, Reply, Change Status, Edit Contact Details |
| Website | Edit Social, Edit Legal, Edit Approved Website Settings |

Audit deletion, Super Admin appointment and Primary Super Admin protection are
not delegable permissions.

For v3.5.0, only a Super Admin may assign or remove ordinary Admin roles and
send or resend an Admin invitation. Only the Primary SA may appoint, revoke or
replace the Second SA. These authorities are not granted through a custom role.

### 6.3 Enforcement

- Permissions are enforced by the production API, not only by hiding controls.
- Publishing and placement require the applicable approval authority.
- `Manage Placement` cannot be granted without view and publication access.
- Renewal completion and payment correction remain distinct permissions.
- Every permission and role change records the names added and removed.

## 7. Admin account onboarding

### 7.1 Eligibility

Only an approved, active, non-expired GNSRL member with a verified Registration
E-mail can receive Admin access.

Membership approval by itself does not create a usable Admin password or login.

### 7.2 Assignment and invitation process

The access states are:

`Role Assignment Draft > Approved > Invitation Pending > Invitation Sent > Password Created > Admin Active`

1. A Super Admin selects the member. Ordinary Admin-role assignment and
   invitation remain SA-only in v3.5.0.
2. One or more existing roles are assigned.
3. The system creates or updates the Admin identity in `Pending Setup` state.
4. The role change and invitation event are audited atomically.
5. The mandatory `Admin Access Invitation` mail is sent to the verified primary
   e-mail.
6. The message contains a single-use password setup link.
7. The link expires after 24 hours and contains no password or exposed user
   data.
8. Resending an invitation invalidates every older unused setup link.
9. Until password setup succeeds, the account cannot log in and its assigned
   roles provide no active access.

Changing roles while activation is pending invalidates the old setup link and
creates a revised invitation. Revoking access, membership expiry, deactivation
or deletion also invalidates every unused invitation immediately.

If invitation delivery fails, the account remains `Pending Setup`. The Admin
workspace displays `Invite Failed` and permits an audited retry.

### 7.3 Password setup

The member opens the link and enters:

- New password
- Confirm new password

The password must contain:

- At least eight characters
- At least one capital letter
- At least one special character
- At least four digits

After successful setup:

1. The one-time token is invalidated.
2. Any pre-existing Admin sessions are ended.
3. The account becomes `Active` if membership and roles are still valid.
4. The mandatory `Admin Role & Access Confirmation` mail is queued.
5. The user is directed to the Admin login page and is not silently logged in.

### 7.4 Role and access confirmation

The confirmation message contains human-readable:

- Assigned Admin level
- Role names
- Functional access
- Approval authorities
- Admin login link
- One-session rule
- Security and support guidance

The access description is generated from the account's effective permissions
and approval scopes; it is not manually typed. This prevents the message from
describing access that differs from the server's actual grant.

The same controlled message is sent when an active Admin's roles or permissions
later change. It clearly identifies access as activated, updated, suspended or
removed.

Failure of the confirmation message does not reverse a successfully completed
password setup or valid access change. The message remains queued for retry,
and the unresolved submission stays visible until provider acceptance or formal
investigation. Final delivery evidence is outside the current application.

## 8. Primary and Second Super Admin governance

### 8.1 Two protected positions

| Position | Holder | Authority |
|---|---|---|
| Primary SA | Saksham Arora | Permanent owner and only person who can control the Second SA position |
| Second SA | Saksham-appointed eligible member | Complete operational SA access, excluding SA governance |

Saksham's existing account is migrated to the Primary position. Primary status
is bound to its immutable internal user ID, not to an editable name or e-mail.

A database-enforced two-slot registry makes a third Super Admin impossible,
including during concurrent requests.

Migration must verify that the existing Primary account is Saksham's account.
If unexpected additional Super Admin records are found, migration stops for
owner review and does not silently demote or replace anyone.

The migration identifies the existing account through a case-insensitive match
to the owner-confirmed registered Primary e-mail supplied through protected
deployment configuration, confirms the Saksham Arora identity, and presents the
resolved user ID in the migration report before it is bound to the Primary slot.

### 8.2 Primary SA protections

Saksham cannot be demoted, deactivated or deleted through the Admin Panel. The
Primary position cannot be transferred through a role, permission, seed or
deployment-variable change.

After initial migration, bootstrap settings cannot promote another account or
populate the Second SA position.

### 8.3 Appointing the Second SA

Add `Access > Users > Super Admins`.

1. Only Saksham sees `Appoint Second SA`.
2. The candidate must be an approved, active member with a verified primary
   e-mail.
3. Saksham reconfirms his password or a sufficiently recent authenticated
   session.
4. The server confirms Primary ownership, candidate eligibility and a vacant
   Second SA position.
5. Appointment commits in one transaction.
6. Existing candidate sessions end.
7. The Admin invitation and password setup process runs if the candidate has
   not yet activated Admin access.
8. Saksham and the appointee receive security notifications.
9. Successful and rejected attempts are audited.

The Second SA cannot appoint, remove or replace a Super Admin; modify Saksham's
protected identity; transfer the Primary position; or increase the SA limit.

### 8.4 Revocation and replacement

Only Saksham can revoke or replace the Second SA.

- Revocation ends all Second SA sessions immediately.
- Ordinary membership and non-SA roles remain unless separately changed.
- Revocation frees the position for a replacement.
- Expiry or deactivation suspends the Second SA's login but keeps the position
  reserved until Saksham renews, revokes or replaces the holder.
- Appointment, suspension, revocation and replacement are audited and generate
  security notifications.

## 9. Primary and secondary login e-mails

### 9.1 Saksham's e-mail identities

The Primary SA may maintain a maximum of two verified login addresses:

| Address | Use |
|---|---|
| Primary E-mail | Login, all normal communications, password reset and security delivery |
| Secondary E-mail | Additional login identity and recovery alias |

Both e-mails resolve to the same user ID, permissions and one-session limit.

### 9.2 Add secondary e-mail

1. Saksham opens `My Profile > Login & Security`.
2. Selects `Add Secondary E-mail` and reconfirms his current password.
3. The system validates global e-mail uniqueness.
4. A verification link is sent to the proposed address.
5. The address becomes a login alias only after verification.
6. Addition or removal is audited and security-notified.

### 9.3 Change primary e-mail

1. Saksham proposes and verifies the new address.
2. The previous address remains Primary until verification succeeds.
3. After verification, the new address becomes the login, communication,
   password-reset and Audit-notification destination.
4. Saksham may retain the previous Primary as Secondary or remove it, subject to
   the two-address limit.
5. Notifications go to both previous and new addresses.
6. Existing sessions end and Saksham signs in again.

Forgot Password accepts either verified address but sends the reset message to
the current Primary communication address.

## 10. Password processes

### 10.1 Removal of legacy credential

The disclosed bootstrap credential must be retired during migration and removed
from source code, seed data and deployment settings. It must not merely remain
active behind a reminder.

Saksham receives a secure, single-use setup link and must create a compliant
password before Admin Panel access is available.

### 10.2 Change Password

Saksham may use `My Profile > Login & Security > Change Password` at any time.
He enters the current password, new password and confirmation. A valid Primary
SA password change is immediate and does not require another administrator's
approval.

The same password policy is checked by both browser and server. Successful
change ends existing sessions and requires a new login.

### 10.3 Forgot Password

1. User opens `Forgot Password` on the login page.
2. Enters either verified login e-mail.
3. The system always returns a neutral response that does not reveal whether an
   account exists.
4. A single-use reset link is sent to the account's Primary E-mail.
5. User enters and confirms the new compliant password.
6. The token and every active session are invalidated.
7. Request, success, expiry and failure are audited without storing the token or
   password.

## 11. One active Admin session

The one-session rule applies to the Primary SA, Second SA and every Admin user,
regardless of which verified e-mail is used.

1. Valid credentials are checked.
2. If there is no active session, login succeeds.
3. If a session exists, no second session is created. The screen displays:

   **User already logged in**

   `This account has an active Admin Panel session.`

4. Actions are `Terminate Existing Session and Log In` and `Cancel`.
5. Confirmation atomically ends the previous session and creates the new one.
6. The old browser is rejected on its next request and displays:

   **Session terminated**

   `This session was terminated because the account logged in from another location.`

7. Blocked login, confirmation, old-session termination and successful new
   login are separate Audit events.

A database-level control prevents racing login requests from creating two live
sessions.

Credentials must be successfully validated before the active-session message
or termination option is shown. An active session is an unended session that
has not exceeded either a 60-minute idle limit or a 12-hour absolute lifetime.
Logout, password/e-mail change, access suspension and expiry end the session.
Expired or stale sessions are closed before conflict checking and therefore do
not block a new login.

## 12. Content workflow shared by Programs, Library and Insights

The standard lifecycle is:

`Draft > Pending > Returned > Published/Searchable > Unpublished > Deleted`

- Contributors create, edit and submit.
- Publishing authority approves, returns, publishes, unpublishes and restores.
- Placement is independent of search eligibility.
- Every published record remains in the appropriate complete-search archive.
- Drag/drop and up/down controls are keyboard-accessible and server-validated.
- Unpublishing or deleting removes every public placement atomically.
- Every state and order change is audited.

## 13. Research Library placement

### 13.1 Public sections

| Section | Public display | Admin category capacity |
|---|---:|---:|
| Current Research | Four cards in one row | Unlimited ranked records |
| Latest Research | Four cards in one row | Unlimited ranked records |
| Search the Complete Library | Eight initial results | Every published searchable record |

The first four ranked records in Current and Latest appear on the public page.
Records ranked five onward remain part of their category and are accessible
through complete search.

When a category contains more than four records, its public section displays:

- `View all Current Research`
- `View all Latest Research`

The button opens complete search with that category filter already applied.

### 13.2 Admin placement board

The Library placement workspace contains:

`Search List | Current Research | Latest Research`

- All published Library records remain searchable.
- Dragging from Search assigns a showcase category.
- Dragging between Current and Latest changes the category.
- Up/down and drag/drop change rank.
- `No Showcase` removes the category without removing search eligibility.
- A record occupies only one Library showcase category at a time, preventing
  duplicate cards.
- Moving, reordering, removing, unpublishing or deleting is audited.

## 14. Insights placement and search

### 14.1 Public positions

| Section | Visible limit | Selection |
|---|---:|---|
| Featured | 4 | Admin curated |
| Latest | 4 | Admin curated |
| In Conversation | 4 | Admin curated; interview content only |
| News & Updates | 4 | Admin curated; news/update content only |
| Explore All | 8 initially | Every published Insight and News record |

Each Insight occupies one primary showcase section to prevent repetition on the
same public page. Every published record remains in Explore All.

### 14.2 Placement validation

- In Conversation accepts only video interview or written Q&A records.
- News & Updates accepts only News or Update records.
- Featured and Latest each enforce four visible positions.
- All curated Insight sections have a hard four-position capacity. Dropping a
  fifth item opens `Section full: select an item to replace or cancel`. A
  confirmed replacement moves the displaced item to No Showcase and normalises
  the four positions in one audited transaction. Nothing is silently displaced.
- Drag/drop and up/down controls work in the same manner as Programs.
- Unpublished, returned or deleted records cannot occupy a public position.

### 14.3 Explore All

Explore All initially displays eight records and searches the complete database,
not only the initial eight. Server-side search and pagination cover:

- Title and description
- Author or guest
- Keywords and topic
- Content type
- Interview format
- Publication date/year
- Newest/oldest order

In Conversation and News filters return all matching published records.

## 15. Upload process

- Profile and content images accept JPG, PNG or WebP up to 4 MB.
- Research Library manuscripts accept DOCX up to 20 MB.
- File type, declared type and actual content are validated server-side.
- Uploaded files receive unique storage keys; replacement never overwrites an
  unrelated record.
- Original Library manuscripts remain associated with the permanent record.
- Upload, processing, replacement, failure and removal are audited.

## 16. Central e-mail sender and provider

### 16.1 Sender configuration

`E-mail > Sender` owns only the message identity:

- Sender display name
- Sender e-mail address
- Reply-to address

`E-mail > Delivery` separately owns provider selection, encrypted credentials,
candidate verification and active-provider status. `E-mail > Messages` owns the
single persistent searchable Member selector and each Message-row test action.

The configured Sender E-mail is the authoritative From address for membership,
Admin invitation, role/access, password and Audit-security messages. Individual
templates show `Uses System Sender` and cannot silently substitute another sender.
The application does not verify the Sender domain itself; the operator must authorise
that address/domain with the selected provider before production use.

An authorised Super Admin may change the System Sender, and the before/after
configuration is audited. There is no separate pending-Sender or domain-verification
state in this release.

Automatic workflow controls are independent of provider configuration. Actual
submission requires a verified active provider, a configured Sender, and provider-side
authorisation of that Sender address/domain.

### 16.2 Delivery architecture

- Business transactions write a durable e-mail outbox event.
- A protected scheduled worker processes due messages and retries transient
  failures with backoff.
- Resend API submissions carry deterministic keys, with provider-side deduplication
  limited to 24 hours; later retries are at-least-once. Generic SMTP uses a stable
  Message-ID but is also at-least-once after an ambiguous timeout or worker interruption,
  so a later retry can rarely duplicate a message.
- Delivery logs show template, recipient, trigger, Provider Accepted status, provider
  message ID when available, attempts and safe error text without exposing credentials.
- Provider delivery/bounce/complaint webhook ingestion is deferred in this release.
  `Delivered` must not be inferred from SMTP/API acceptance.
- Manual retry reuses the same business event; operators must consider the generic
  SMTP ambiguity above before retrying an unknown outcome.

Persisted current-release delivery states include `Queued`, `Processing`, `Failed` and
`Provider Accepted`. `Delivered`, `Bounced`, `Complained` and `Suppressed` are reserved
future provider-event states and are not inferred or populated in this release.

## 17. Eight standard e-mail workflows

| No. | Workflow | Trigger | Control |
|---:|---|---|---|
| 1 | General Enquiry | Public enquiry is saved | SA-configurable Active/Automatic |
| 2 | Membership Approved | Approval transaction commits | SA-configurable Active/Automatic |
| 3 | Membership Rejected | Rejection transaction commits | SA-configurable Active/Automatic |
| 4 | Renewal Reminder | Scheduled from membership end date | SA-configurable timing and Active/Automatic |
| 5 | Membership Deactivated | Deactivation and session suspension commit | SA-configurable Active/Automatic |
| 6 | Renewal Completed | Renewal and payment transaction commit | SA-configurable Active/Automatic |
| 7 | Admin Access Invitation | Eligible member receives Admin roles | Mandatory automatic |
| 8 | Admin Role & Access Confirmation | Password setup completes or access later changes | Mandatory automatic |

Each workflow has a standard name, subject, content, supported variables,
preview, test send and Delivery Log. Fixed workflow identities cannot be
created, renamed or deleted from the interface.

The two Admin onboarding workflows must remain Active and Automatic before new
Admin access can be approved. Their standard wording may be edited, but required
security variables cannot be removed. A Test Send uses a non-working example
link.

Security-critical Password Reset, E-mail Verification, Super Admin security
alerts and Audit Archive notices use protected system templates. They are not
optional business-flow switches.

### 17.1 Admin Access Invitation default message

Supported variables include `{full_name}`, `{registration_email}`,
`{membership_id}`, `{role_names}`, `{assigned_by_name}`,
`{password_setup_url}`, `{setup_link_expiry}`, `{password_rules}` and
`{support_email}`.

**Subject:** `Set up your GNSRL Admin access`

Dear `{full_name}`,

GNSRL has assigned Admin access to your approved membership account.

Assigned role(s): `{role_names}`<br>
Membership ID: `{membership_id}`

Use the secure link below to create your Admin password:

`{password_setup_url}`

The link expires on `{setup_link_expiry}` and can be used only once. Your
password must contain at least eight characters, one capital letter, one
special character and four digits.

If you were not expecting this access, contact `{support_email}` without using
the link.

GNSRL Administration

### 17.2 Admin Role & Access Confirmation default message

Supported variables include `{full_name}`, `{admin_level}`, `{role_names}`,
`{permission_list}`, `{approval_scope_list}`, `{access_status}`,
`{access_effective_at}`, `{access_change_summary}`, `{admin_login_url}` and
`{support_email}`.

**Subject:** `Your GNSRL Admin role and access`

Dear `{full_name}`,

`{access_intro}`

Admin level: `{admin_level}`<br>
Assigned role(s): `{role_names}`<br>
Functional access: `{permission_list}`<br>
Approval authority: `{approval_scope_list}`

`{login_email_guidance}`

Sign in at `{admin_login_url}`. Only one Admin session can be active at a time.
A new confirmed login will terminate the previous session.

Access change summary: `{access_change_summary}`

If any information is unexpected, contact `{support_email}`.

GNSRL Administration

For initial activation, `access_intro` confirms successful password creation.
For a later role update, suspension, restoration or removal, it describes only
that access change and does not claim that a password was newly created.
`login_email_guidance` says `either verified login e-mail` only for accounts
that actually have two verified aliases; otherwise it identifies the verified
Primary login e-mail.

## 18. Audit Log coverage

### 18.1 Mandatory rule

No successful mutation can complete without its Audit event, whether the actor
is an Admin, public user or system process. The business change and Audit
insertion commit in the same transaction, or through an equivalent durable
outbox where an external side effect is involved. If Audit persistence fails,
the mutation is rejected.

### 18.2 Recorded areas

Audit coverage includes:

- Applications, members, visibility, activation, renewals and payments
- Programs, Library, Insights, Partners and all placement/order changes
- Uploads, replacements, downloads and removals
- Contact Details, public enquiries, replies and statuses
- All eight e-mail workflows and protected security mail events
- Website Social, Legal and approved settings
- Users, roles, permissions and assignments
- Primary and Second SA operations
- Login, logout, failed login, session termination and blocked access
- Forgot Password, password setup/change/reset and e-mail verification
- Public membership and contact submissions
- Audit viewing, export, deletion and failed deletion
- System migrations, seeds and scheduled processes

Sensitive reads are recorded for Audit data, contact enquiries, member personal
data, users/roles/permissions, payments and protected downloads. Routine public
page views and searches remain in analytics rather than the Audit Log.

### 18.3 Audit event data

Each event records:

- Actor type: Admin, public or system
- Actor identity and role/permission snapshot
- Stable action code and readable description
- Area, target type, target ID and target name
- Changed fields with previous and new values
- Success, failure or blocked outcome and reason
- UTC timestamp and PC-local display timezone
- IP, browser/device, session ID, request ID and correlation ID
- Related e-mail, payment or child-event references

Passwords, password hashes, reset/setup tokens, API keys, session tokens and
sensitive payment credentials are never recorded.

## 19. Audit deletion, preservation and notification

Audit Log is Super Admin-only. Both Super Admins may view and use the authorised
deletion process, but neither can bypass preservation and notification.

### 19.1 Protected deletion process

1. SA requests deletion of one record or all current records.
2. The request and any blocked/failed attempt are audited.
3. The complete deletion scope is exported before removal.
4. A ZIP is produced containing human-readable CSV, complete JSON and a manifest
   with record count and checksum.
5. The ZIP is placed in private, non-public storage and entered in an immutable
   archive ledger.
6. An individual security notice is sent from the configured System Sender to
   the current Primary E-mail of every Super Admin.
7. The message contains actor, scope, record count, checksum and a time-limited
   secure download link rather than a potentially oversized attachment.
8. The archive and one idempotent notification outbox event per Super Admin are
   committed before source deletion; failure to persist either rolls back deletion.
9. The current release does not wait for provider delivery confirmation. A future
   webhook-backed policy gate must require `Delivered` before source deletion when
   that stronger operational policy is enabled.
10. The deletion result is recorded in both the live Audit Log and immutable
    archive ledger.

If archive creation or required outbox persistence fails, deletion is rolled back.
A later provider rejection remains visible for bounded retry/investigation but does
not restore already-deleted source rows. Bounce/suppression webhooks and a
Delivered-before-deletion gate are deferred.

### 19.2 Retention and links

- Archive packages have no Admin-side delete control.
- Archives and their immutable ledger are retained permanently unless a later
  written legal-retention policy is separately approved and implemented outside
  the normal Admin deletion interface.
- Archives remain preserved after a download link expires.
- A Super Admin may generate a fresh authenticated link, which is itself
  audited.
- The recipient must authenticate as the intended Super Admin before an archive
  can be downloaded.
- Each Super Admin receives a separate message; recipient addresses are not
  exposed to each other.

### 19.3 Three-day lock

`Clear All` activates a three-day deletion lock. During the lock:

- New Audit events continue normally.
- No individual or bulk Audit deletion is permitted.
- The lock cannot be shortened or bypassed.
- The local interface shows the unlock date/time in the PC's timezone.

## 20. Standard Admin operational workflows

The implemented v3.5.0 Admin Manual must document, with screens and permissions:

1. Login, active-session termination and logout
2. Forgot Password, first password setup and Change Password
3. Primary/secondary e-mail management
4. Membership application review and approval/rejection
5. Member editing, public visibility, deactivation and restoration
6. Membership renewal and payment recording
7. Admin invitation, role assignment and access confirmation
8. Permission selection and later role definition
9. Membership Form management and required/locked fields
10. Membership ID format, sequence and issuance controls
11. Account and Password Approvals
12. About and Team visibility and ordering
13. Programs, Library and Insights creation, approval and placement
14. Partners management
15. Content and document upload
16. E-mail sender, templates, test delivery and Delivery Log
17. Contact enquiry processing and Contact Details
18. Website, Social and Legal changes
19. Admin profile, interface settings and notifications
20. Audit search, export, deletion, archive delivery and lock behaviour
21. Second SA appointment, suspension, revocation and replacement

The Manual is produced after implementation so its steps and screenshots match
the verified interface. This process specification remains the governing design
document.

## 21. Modular architecture and GitHub change management

The following controls are mandatory parts of the v3.5.0 implementation. They
are not deferred technical improvements. Their purpose is to keep future
changes local to the relevant function and to make every change traceable,
testable and safely reversible.

### 21.1 Application and routing boundaries

- The platform is maintained in one GitHub monorepo with three application
  boundaries: `Website`, `Admin Panel` and `API`.
- Website and Admin Panel are separate frontend applications. They may be
  deployed independently while sharing approved packages.
- The API remains one modular backend deployment at this stage. Separate
  microservices are not introduced unless scale, security or independent-team
  ownership later provides a demonstrated need.
- Every Admin function has a stable, bookmarkable URL, including examples such
  as `/membership/members`, `/membership/renewals`, `/content/library` and
  `/access/permissions`.
- Left-pane items navigate to routes; they do not act only as an in-memory panel
  switch. Browser history, direct links, refresh, module loading, permissions
  and page-level error handling must work for each route.
- A changed left-pane label must not change the backend module, permission code
  or stored data identity.

### 21.2 Backend module ownership

- Backend boundaries follow business capabilities rather than copying the
  visual left-pane hierarchy.
- The initial modules are `identity-access`, `membership`, `content`,
  `partnerships`, `enquiries`, `site-settings`, `notifications`, `media` and
  `audit`.
- Membership contains submodules for applications, members, profiles,
  visibility, form definition, Member ID policy, renewals and payments.
- Content contains shared workflow plus Programs, Library, Insights, placement
  and complete-search submodules.
- Each module owns its routes, application services, business rules,
  permissions, validation, repositories, response mapping, tables, migrations
  and automated tests.
- A module may use another module only through its published interface or an
  approved domain event. It must not query another module's tables or import
  another module's HTTP controller.
- Backend code must never import Website or Admin Panel implementation files.
  Frontends must never import database, repository or backend-internal files.

### 21.3 Stable permission codes

- Permissions use stable capability codes instead of sidebar identifiers,
  labels or component names.
- Codes use the pattern `domain.resource.action`, for example:

| Capability | Stable permission code |
|---|---|
| Edit member | `membership.member.edit` |
| Change Registration E-mail | `membership.member.change_email` |
| Complete renewal | `membership.renewal.complete` |
| Manage Library placement | `content.library.manage_placement` |
| Publish Insight | `content.insight.publish` |
| Configure System Sender | `notifications.sender.configure` |
| Delete Audit records | `audit.record.delete` |

- Permission codes are immutable once released. Labels and descriptions may be
  improved without changing stored assignments.
- Every server endpoint enforces the relevant capability. Hiding a left-pane
  item or button is not permission enforcement.
- The Admin navigation is generated from route metadata and permission codes,
  but navigation identifiers are never stored as granted permissions.

### 21.4 Database, migrations and atomic transactions

- One Turso database remains the initial production data store so multi-module
  business operations can commit atomically.
- Every table has one documented owning module. Other modules use the owner's
  published interface rather than direct SQL access.
- Schema changes use numbered, immutable and checksum-tracked migrations. Each
  migration is applied once and recorded in a schema migration table.
- Application requests and health checks must not create, alter, migrate or
  seed production tables during normal processing.
- Migrations are run through a controlled release step with backup validation,
  concurrency protection, a verification report and an approved recovery plan.
- A successful state-changing operation writes the business change, its Audit
  event and any required outgoing e-mail outbox event in one database
  transaction.
- If the Audit event or required outbox event cannot be saved, the business
  operation fails and no partial state is committed.

### 21.5 Scheduled workers and delivery processing

- E-mail delivery, renewal reminders, retry processing and other scheduled work
  do not run as side effects of ordinary Website or Admin API requests.
- A protected scheduled worker selects due work from the durable outbox using
  an atomic claim, idempotency key and retry policy.
- Future provider webhooks should update delivery/bounce evidence without replaying
  the original business transaction; webhook ingestion is not in this release.
- Worker runs, claims, retries, failures, suppression and completion are
  observable and audited according to their sensitivity.
- Preview uses a sandbox sender and cannot deliver production communications.

### 21.6 Shared API contracts and architecture enforcement

- Request, response, event and error contracts are defined once in a shared
  `contracts` package and versioned with the platform.
- Website and Admin Panel use a shared API-client package generated from or
  validated against those contracts. They do not maintain conflicting copies
  of backend data structures.
- Shared contracts expose API data only; database rows and internal domain
  objects are not frontend contracts.
- Automated architecture checks reject imports across forbidden boundaries,
  including frontend-to-backend internals, shared-package-to-application code
  and direct cross-module repository access.
- Pull-request checks build and test every changed module and all packages or
  applications that depend on it.

### 21.7 Shared design tokens and typography protection

- Existing approved typography, colours, spacing, field dimensions and common
  interaction states are held in a shared `design-tokens` package.
- Website and Admin Panel may have different composed components, but both use
  the approved tokens wherever a standard is shared.
- A feature module must not introduce a local font family, font-size scale or
  conflicting global style override.
- Typography and responsive-interface checks form part of automated and visual
  acceptance testing.

### 21.8 GitHub and Vercel controls

- Only the clean v3.4.0 source becomes the initial GitHub repository. Historical
  source copies, local databases, dependencies, generated output, `.env` files
  and release ZIPs are not committed.
- The unchanged production baseline is tagged `v3.4.0`. Future versions are
  Git tags and GitHub Releases rather than parallel version-named source
  folders.
- `main` is protected. Changes use short-lived feature, fix or maintenance
  branches and enter `main` through reviewed pull requests.
- Required pull-request checks include secrets scanning, dependency review,
  module-boundary checks, lint, type checks, unit and integration tests,
  migration tests, Website/Admin/API builds and Preview end-to-end tests.
- Website, Admin Panel and API are configured as separate Vercel projects from
  the same repository when the application split is completed.
- Preview deployments use separate Turso, Blob and sandbox e-mail resources.
  Preview must never initialize, migrate or mutate production data.
- Production promotion requires successful Preview acceptance, an approved
  migration report where applicable and explicit owner approval.

## 22. Validation and acceptance gates

### 22.1 Server and data validation

- No permission is enforced only in the browser.
- No third Super Admin can be inserted through the UI, API, seed or deployment
  settings.
- No account can have two live sessions.
- No unverified or duplicate e-mail can become a login identity.
- No Admin invite can activate access without valid membership, roles and
  password setup.
- No content section exceeds its public position limit.
- No unpublished/deleted content remains public.
- Search covers all eligible records, not only initial display records.
- No renewal can complete twice or overwrite a payment record.
- No automatic e-mail sends twice for one business event.
- No scheduled e-mail, renewal reminder or retry is triggered by an ordinary
  public or Admin request.
- No Audit deletion occurs without archive preservation and required SA
  notification.
- No state-changing mutation succeeds without an Audit event.
- No state-changing mutation commits its business data without its required
  Audit and e-mail outbox records in the same transaction.
- No production schema change is performed from an application request or
  health check.
- Every database change is represented by a numbered, checksum-tracked
  migration owned by one module.
- No frontend imports a database, repository or backend-internal file.
- No backend module accesses another module's repository or tables outside its
  published interface.
- No sidebar identifier or display label is stored as a permission assignment.

### 22.2 Interface validation

- Standard fonts and sizes are unchanged.
- Exact labels and capitalisation are present across Admin and public forms.
- Edit Member alignment, image area and compact visibility block are verified.
- Desktop screens do not create avoidable blank scrolling.
- Sorting, drag/drop, up/down and toggle controls are keyboard-accessible.
- Mobile and tablet layouts remain usable with natural scrolling.
- Every left-pane destination has a stable URL that survives refresh and can be
  opened directly by an authorised user.
- Website and Admin typography resolve from the approved shared design tokens;
  feature-level font overrides are rejected.

### 22.3 Architecture, contract and release validation

- Shared API contract tests pass for Website, Admin Panel and API.
- A deliberate forbidden import is rejected by the architecture-boundary
  check.
- A module-only change builds and tests that module plus its actual dependants.
- Migration tests cover a clean database and an upgrade from the v3.4.0
  baseline using representative data.
- A forced Audit or outbox failure proves that the corresponding business
  change rolls back completely.
- Scheduled-worker tests prove durable claims, Resend key reuse and a stable SMTP
  Message-ID. Resend deduplication ends after 24 hours and generic SMTP remains
  at-least-once after an ambiguous outcome, so no test may promise indefinite/exact
  duplicate prevention.
- Website, Admin Panel and API Preview deployments use only isolated Preview
  data, storage and e-mail resources.

### 22.4 End-to-end scenarios

Preview testing must cover:

- Application to approved member
- Admin role assignment to invitation, password setup, activation and
  confirmation mail
- Primary and secondary e-mail login
- One-session conflict and confirmed old-session termination for both SAs and a
  normal Admin
- Forgot Password and voluntary password change
- Second SA appointment and attempted third-SA rejection
- Member deactivation and Admin login suspension
- Active and expired membership renewal with payment
- Membership Form, Member ID configuration, About/Team ordering and Account
  Approval changes
- Library and Insights placement, reorder, overflow filters and complete search
- Partners, Contact Details, Admin profile/settings and notification changes
- All ten Admin mail flows, failure/retry, Provider Accepted evidence and the
  disclosed generic-SMTP ambiguous-retry behavior; webhook statuses are future work
- Website, Contact and Access mutations appearing with before/after Audit data
- Single and Clear All Audit deletion, secure archive notification and
  three-day lock
- Direct navigation, refresh and browser-history operation for each Admin
  module route
- Contract compatibility and permission enforcement after a module-only change

## 23. Implementation and release sequence

1. Owner approves this document.
2. Create a clean GitHub repository from the unchanged v3.4.0 source, protect
   `main` and tag the verified baseline as `v3.4.0`.
3. Establish the monorepo application/package structure, shared configuration,
   module-boundary rules and validation-only GitHub checks without changing
   production behaviour.
4. Add characterisation and API contract tests for the current behaviour.
5. Put shared API contracts, API clients and approved design tokens behind
   explicit package boundaries.
6. Establish real Admin module routes while preserving existing public URLs.
7. Make the TypeScript API the single backend authority and introduce the
   modular-monolith composition root, module interfaces and table ownership.
8. Replace runtime schema mutation with numbered migrations; run the baseline
   and proposed migrations locally and prepare the production-data backup,
   recovery plan and verification report.
9. Implement security foundations: transactional Audit, durable e-mail outbox,
   scheduled worker, verified sender, e-mail identities, one-session
   enforcement and protected SA slots.
10. Implement stable permission catalogue codes, Admin onboarding and password
    setup.
11. Implement membership renewal and payment history inside the Membership
    module.
12. Implement Library and Insights placement/search inside the Content module.
13. Apply Admin layout, wording and Member editor adjustments using shared
    design tokens.
14. Implement Audit archive/export/e-mail protection.
15. Complete the Website and Admin application split and configure isolated
    Vercel Preview projects and resources.
16. Run architecture, contract, migration, automated, security, responsive and
    end-to-end tests.
17. Deploy v3.5.0 to Vercel Preview against controlled Preview data.
18. Complete owner acceptance review.
19. Prepare a clean v3.5.0 GitHub Release and Admin Manual.
20. Promote to production only after explicit owner approval.

## 24. Owner approval checklist

Please confirm or amend the following decisions:

- [ ] Implement the approved changes as v3.5.0 while keeping v3.4.0 live until acceptance.
- [ ] Keep existing typography and compact Admin layout standards.
- [ ] Use one primary showcase category per Library/Insight record while keeping it searchable.
- [ ] Make Latest Research and Latest Insights Admin-curated.
- [ ] Use the stated pre-expiry and post-expiry renewal date policy.
- [ ] Build permissions now without creating or automatically assigning new roles.
- [ ] Use one verified System Sender for all automated and protected security mail.
- [ ] Maintain eight standard workflows, with both Admin onboarding mails mandatory.
- [ ] Bind Saksham Arora's existing account to protected Primary SA position.
- [ ] Permit a maximum of one Saksham-controlled Second SA position.
- [ ] Permit Saksham two verified login e-mails with Primary used for communications.
- [ ] Enforce one active session for every Admin account without SA exemption.
- [ ] Use a 60-minute idle and 12-hour absolute Admin session lifetime.
- [ ] Require complete, fail-closed Audit coverage across Membership, Content, Contact, Access and Website.
- [ ] Future: add webhook-backed Delivered confirmation for every SA before Audit
  deletion. The current release atomically preserves the archive and notification
  outbox before deletion but records only later provider acceptance.
- [ ] Include the modular monorepo architecture, stable permission codes, real Admin URLs, module-owned tables, numbered migrations, transactional Audit/outbox, scheduled workers, shared API contracts, boundary checks and shared design tokens in v3.5.0 rather than deferring them.
- [ ] Use separate Preview database, Blob and sandbox e-mail resources; Preview must never use production data or delivery settings.

Approval of this document authorises implementation only. Production deployment
will still require the separate Preview acceptance gate described above.
