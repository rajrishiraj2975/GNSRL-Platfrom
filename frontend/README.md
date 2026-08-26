# Frontend boundary

The production frontend lives in `../app` because the Next-compatible App Router requires that directory name at the project root. Public pages, admin pages, components, types, styles, and browser-side utilities are separated within it.

Keeping this boundary file avoids a framework-breaking relocation while making the frontend/backend division explicit for maintainers and deployment packaging.
