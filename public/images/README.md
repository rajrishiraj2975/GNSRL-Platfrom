# Production images

Only browser-ready assets belong here. Original 4K files live in
`assets/images/masters/`.

Each page follows `pages/<page>/{hero,sections,cards}/optimized`. Home uses
category folders under `home/`, each with its own `optimized` output folder.
All production files follow `docs/IMAGE_DELIVERY_STANDARD.md`.

Every public image must be explicitly referenced, must be no larger than 1.5 MB
and should normally be delivered as responsive AVIF and WebP variants. Run
`npm run check:assets` after changing any image manifest.
