# GNSRL Application Standards

These standards are the mandatory baseline for every public page, internal
page, administration view, API change, asset, responsive layout and future
release. Read this document and the three linked detailed standards before
changing V3.4.0.

## 1. Brand colour system

| Use | Colour |
|---|---|
| Primary deep navy | `#00152d` |
| Deepest navy | `#001226` |
| Dark section band | `#001b39` |
| Primary electric blue | `#1268f3` |
| Golden-orange eyebrow and highlight | `#ffb24a` |
| Primary ink | `#071731` |
| White surface | `#ffffff` |
| Soft light surface | `#f3f7fd` |
| Pale blue surface | `#eaf2ff` |
| Dark-section body text | `#d9e5f4` |
| Light-section body text | `#536079` |
| Neutral divider | `#e6eaf0` |

- Every eyebrow uses `#ffb24a`. Do not introduce another gold or brown.
- Dark sections use the shared navy system. Light sections use white or the
  shared soft surface; do not bake section backgrounds into artwork.
- Blue is used for primary links, buttons and structural accents. Golden
  orange is an eyebrow, progress and editorial accent, not reading text on
  light surfaces. Light-theme headings and body copy remain ink or muted grey.
- Text and controls must retain WCAG-readable contrast on their surface.

## 2. Typography

| Content | Typeface and weight | Desktop | Mobile | Line height |
|---|---|---:|---:|---:|
| Hero headline | Manrope 600–700 | 48px | 36px | 1.08 |
| Section heading | Manrope 550–650 | 36px | 32px | 1.15 |
| Navigation | Manrope 600 | 16px | 15px | 1.2 |
| Buttons | Manrope 600 | 16px | 15px | 1.2 |
| Body content | Inter 400 | 16px | 15px | 1.65 |
| Managed-content heading / Q&A question | Manrope 600 | 24px | 20px | 1.3 |
| Managed-content subheading | Manrope 600 | 20px | 18px | 1.35 |
| Card title | Manrope 600 | 20px | 18px | 1.3 |
| Card description | Inter 400–500 | 15px | 15px | 1.6 |
| Eyebrow | Inter 700 | 14px | 13px | 1.2 |
| Research data | Inter 400–600 | 16px | 15px | 1.5 |
| Table heading | Inter 600 | 14px | 13px | 1.4 |
| Table content | Inter 400 | 14px | 13px | 1.5 |
| Link and action | Manrope 600 | 14px | 14px | 1.3 |

- The hierarchy is consistent across the site and admin. Individual pages do
  not invent font sizes or weights.
- Scholarly headings preserve a decreasing hierarchy: a main section such as
  `3` is visibly larger than `3.1`, `3.2` or `3.3`.
- Imported DOCX nested bullets, numbered lists, tables, figures, captions and
  references retain their hierarchy and position.
- Written Q&A content accepts paragraph body copy, `h2` questions and `h3`
  subheadings. Imported font family, size and colour styling is removed so the
  public renderer always applies the standard hierarchy above.
- All managed Program, Library and Insight content follows the same rule.
  Semantic structure is retained, but imported font, size, text colour and
  highlight instructions never enter the stored public presentation.

## 3. Page frame and responsive layout

- The shared desktop working width is 1180px. Use 24px side gutters on tablet
  and 16px side gutters on mobile.
- Full-width colour backgrounds may reach the viewport edge; copy, artwork,
  cards, tables and controls stay inside the working shell.
- The Home hero is the only bespoke full-scene hero. Every non-Home hero uses
  the same contained artwork size and position, never overlaps navigation or
  copy, and never creates horizontal overflow.
- Public pages alternate dark and light sections and finish with a light
  section before the shared pre-footer. Header, pre-footer and footer are
  single shared components.
- Standard content artwork fills the working width, not the screen width. Text
  anchors align with the visual anchors in the artwork.
- Section height is content-led but follows shared minimum/maximum spacing.
  Avoid unused vertical space; never reduce height by clipping artwork.
- Mobile and tablet must be deliberately composed, not scaled desktop pages.
  No clipped headings, cropped portraits, overlapping hero art, hidden actions,
  or off-canvas content is acceptable.
- Browser transitions between pages must preserve header height, hero start,
  hero artwork frame and working-shell alignment.

## 4. Sections, cards and hover behaviour

- Three-card, four-card and five-card grids have one standard width per grid
  count. Standard cards share one height; content-specific cards for Programs,
  Library, Insights, news, interviews and people may use their documented
  content height.
- Image-led cards place media at the top and copy below it with a stable ratio.
  Reserve two title lines and four description lines so rows remain aligned.
- Transparent illustration uses `contain`. Photographic cards use `cover` only
  when the crop is intentional and verified at desktop, tablet and mobile.
- The golden-orange hover border, top accent and action colour use one shared
  thickness, radius, transition speed and offset everywhere.
- Links and buttons retain predictable focus, hover and keyboard states.
- Program, Library and Insight cards open their detail route in a new browser
  page/tab when the interface explicitly presents an external-style detail
  action.

## 5. Image and media standards

- Retain a 4K source master for generated artwork. Production uses optimized
  WebP or AVIF derivatives sized for the rendered frame.
- Artwork specified as transparent must contain a real alpha channel. A navy,
  black or white rectangle is not transparency.
- Store production media under `public/images/{home,pages,shared,admin}` with
  descriptive, stable, lowercase names.
- Declare intrinsic width and height or a stable aspect ratio to prevent layout
  movement. Meaningful images require concise alt text; decorative art has an
  empty alt value.
- Eagerly load only the critical visible hero asset. Lazy-load content below
  the fold. Do not ship unreferenced large raster files.
- About and Team portraits share the same aspect ratio and show the complete
  intended head-and-shoulders framing on all breakpoints.
- Uploaded interview guest imagery is record-specific. Never fall back to an
  unrelated topic or decorative image when a guest image is expected.

## 6. Public content and naming

- Public wording uses `Domain`, never `Council`. A legacy route alias may be
  retained only for backward compatibility and must not appear in UI copy.
- Programs support one or multiple of the six fixed domains and public search
  by domain, title and title keywords.
- Library records support administered categories and search by type,
  category/domain, title, author, keyword, DOI and publication month/date.
- Library DOCX upload is the authoritative scholarly import path. It extracts
  title, authors, abstract, keywords, manuscript sections and references while
  preserving embedded figures, captions, tables and nested lists.
- Programs, Library and Insights use two content-intake routes: paste text-only
  material into the managed editor; upload DOCX whenever figures or tables must
  be retained. Both routes apply the same locked public typography.
- Safe imported links retain their original destination and always receive
  new-tab isolation (`target="_blank"` with `noopener noreferrer`). Unsafe
  protocols, scripts, event handlers and source-document presentation styles
  are discarded.
- Insights support text Q&A and video interviews. Video records have an
  external viewing URL. Every interview includes guest details, guest image,
  interviewer name and the GNSRL-styled detail page.
- About and Team display membership-managed people. About-visible members form
  the first eight Team entries; Team-only members follow in administered order.

## 7. Administration interface

- Standard controls are 42px high with a 7px radius. Compact icon actions are
  34px squares and all row actions remain on one line.
- Active tabs use golden-orange text and a bottom underline, never a solid blue
  filled tab. Tab labels begin with a capital letter and may include record
  counts.
- Labels, fields, row values, table headings and actions align to shared grid
  baselines. Title, workflow and category controls use the same component size.
- A mandatory field displays a red `*` directly beside its label text through
  the shared required-label component.
- View and edit panels open in-place or in a dedicated main-pane view, never at
  the end of a long list.
- Navigation groups auto-collapse when another group is opened. Scrolling may
  remain functional without visible sidebar scrollbars.
- Role and permission visibility is permission-bound. Super Admin-only areas
  must not be rendered for other roles.
- The shared intake panel must be used by Program, Library and Insight editors.
  Each DOCX upload is authorised against its own module permission, retained
  with the record and previewed or presented in the editor before submission.

## 8. Content workflow and permissions

- Programs, Library and Insights use the shared controlled workflow:
  `Pending Approval` → approved `Published` search record → optionally one of
  the eight `OnScreen` positions → `Unpublished` → `Deleted`.
- New approved records enter Published/Search by default. Moving into the top
  eight OnScreen positions is an explicit administrative ordering action.
- Upload and approval/publishing are separate permissions. Approval requests
  appear in the central approval area, create a bell notification and may send
  configured email to eligible approvers.
- Destructive actions require the relevant permission, a clear confirmation
  and, where implemented, a retained deletion reason/history.
- Publication categories cannot be deleted while they contain a record.
- Member public visibility and About/Team order changes publish immediately for
  authorized administrators and do not require a second approval.

## 9. Engineering and repository structure

- Public and admin frontend code lives in `app/`. Production API code lives in
  `backend/vercel/` and is exposed through `app/api/[...path]`. The Python
  `backend/app/` service is a local compatibility API.
- Deployed TypeScript, TSX, JavaScript, CSS and build scripts are limited to 450
  lines per file. Split by responsibility before crossing that threshold.
- Shared behaviour belongs in shared components, hooks, services or helpers;
  do not copy large page-specific implementations.
- Keep schema, migrations, seeds and database client construction separate.
- Use one Turso database for deployed content and operational records. A
  redeploy must never reset or replace production data.
- Never place secrets, tokens, credentials, local database files, user uploads,
  dependency directories, caches or build output in a deployable package.
- Every release passes lint, line-count, asset-reference, route, Python syntax,
  production-build and representative browser checks before handoff.

## 10. Performance, accessibility and release discipline

- Optimize critical rendering and media for a fast perceived first load. A
  fixed 200ms total load cannot be guaranteed across networks, so measure and
  improve LCP, CLS and interaction responsiveness instead of weakening image
  quality or correctness.
- Use semantic headings, visible keyboard focus, labels, alternative text,
  usable touch targets and sufficient colour contrast.
- Validate desktop, tablet and representative mobile widths for public and
  admin routes after each cross-cutting style change.
- A versioned release contains the exact validated source, its release notes,
  all standards, environment templates and runtime assets. Historical release
  notes may remain for traceability but do not override this document.

## Detailed references

- `UI-STANDARDS.md`
- `ASSET-STANDARDS.md`
- `ENGINEERING-STANDARDS.md`
- `RELEASE-v3.4.0.md`
