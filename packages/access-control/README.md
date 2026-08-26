# `@gnsrl/access-control`

Framework-independent access-control rules for the GNSRL Admin Panel. The
package owns stable permission codes, ordinary-role validation, the protected
two-slot Super Admin policy, verified login-address rules, and the single
active-session decision model.

The package deliberately contains no database or UI imports. HTTP handlers and
repositories enforce these decisions and commit their state changes, Audit
events, and outgoing notifications atomically.
