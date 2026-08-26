# GNSRL Website v3.2.0

This release consolidates the production frontend and API boundaries, splits oversized modules and stylesheets, removes unused large image assets, and applies the final shared public/admin interface standards.

Release validation requires:

1. `npm run check`
2. Desktop and mobile browser verification of primary public routes and the admin shell
3. Preview deployment verification before production promotion
4. A clean archive excluding secrets, local databases, caches, dependencies, and generated build output

The deployment must reuse the existing Turso database configuration and must not migrate, clear, or replace production data.
