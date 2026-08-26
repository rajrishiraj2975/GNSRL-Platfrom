## Summary

Describe the business change, affected module, and any user-visible behaviour.

## Validation

- [ ] Tests were added or updated for changed behaviour, or the reason they are not needed is documented below.
- [ ] `npm run check` passes locally.
- [ ] Existing website and Admin Panel flows affected by this change were regression-tested.

## Change controls

Mark each item complete or write **N/A** with a short explanation.

- [ ] Database changes use a numbered, immutable migration with module ownership and rollback notes.
- [ ] Permission changes use stable permission codes and include allow/deny tests.
- [ ] Business mutations create the required audit event in the same transaction.
- [ ] E-mail work is recorded through the outbox/worker flow, with success and failure tests.
- [ ] UI changes preserve shared typography/design tokens and include before/after screenshots.
- [ ] API contract changes update shared contracts and all affected consumers.
- [ ] No secrets, production credentials, local databases, or uploaded member files are included.

## Evidence and notes

Add test output, screenshots, migration details, rollout risks, and any N/A explanations here.
