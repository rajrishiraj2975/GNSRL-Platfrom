# GNSRL Image and Asset Standards

- Source artwork is retained outside the deployed asset path; production pages use optimized WebP or AVIF derivatives.
- Transparent artwork must retain a real alpha channel and must not carry a baked-in navy or white rectangle.
- Hero artwork, section artwork, card media, portraits, and icons have separate folders and display rules.
- Decorative images have empty alternative text; meaningful images have concise descriptive alternative text.
- Images declare intrinsic dimensions or a stable aspect ratio to prevent layout movement.
- Responsive artwork uses `object-fit: contain` when the full composition must remain visible and `cover` only for photographic cards designed to crop.
- Non-Home hero artwork must remain inside the shared working shell even when it visually blends into a full-width section background; viewport-width offsets are not permitted.
- At tablet and mobile sizes, hero artwork follows the page gutters and uses the full available working width rather than `100vw`.
- No unreferenced large raster file is kept in `public/images`.
