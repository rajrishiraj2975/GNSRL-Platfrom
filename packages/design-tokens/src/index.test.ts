import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { fontFamily, layout, typography } from "./index.ts";

test("approved public typography remains unchanged", () => {
  assert.equal(fontFamily.display, '"Manrope Variable", Manrope, Inter, sans-serif');
  assert.equal(fontFamily.body, '"Inter Variable", Inter, "Segoe UI", sans-serif');
  assert.equal(typography.heroHeadline.desktopSize, "48px");
  assert.equal(typography.heroHeadline.mobileSize, "36px");
  assert.equal(typography.body.desktopSize, "16px");
  assert.equal(typography.body.mobileSize, "15px");
  assert.equal(typography.contentHeading.desktopSize, "24px");
  assert.equal(typography.contentHeading.mobileSize, "20px");
  assert.equal(typography.contentSubheading.desktopSize, "20px");
  assert.equal(typography.contentSubheading.mobileSize, "18px");
});

test("approved Admin control dimensions remain unchanged", () => {
  assert.deepEqual(
    [layout.adminControlHeight, layout.adminCompactActionSize, layout.adminControlRadius],
    ["42px", "34px", "7px"],
  );
});

test("CSS exports stay aligned with the typed tokens", async () => {
  const css = await readFile(new URL("./tokens.css", import.meta.url), "utf8");

  assert.match(css, /--gnsrl-font-size-body-desktop: 16px;/);
  assert.match(css, /--gnsrl-font-size-content-heading-desktop: 24px;/);
  assert.match(css, /--gnsrl-font-size-content-subheading-desktop: 20px;/);
  assert.match(css, /--gnsrl-font-size-hero-desktop: 48px;/);
  assert.match(css, /--gnsrl-admin-control-height: 42px;/);
  assert.match(css, /--gnsrl-admin-control-radius: 7px;/);
});
