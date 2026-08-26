import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("public showcase layout contracts", () => {
  test("Current and Latest Research both use one four-card desktop grid", () => {
    const component = source("../../app/components/LibraryShowcases.tsx");
    const styles = source("../../app/styles/publications-page.css");

    expect(component.match(/className="libraryRecordGrid/g)).toHaveLength(2);
    expect(component).toContain("showcases.current_research.items.slice(0, 4)");
    expect(component).toContain("showcases.latest_research.items.slice(0, 4)");
    expect(styles).toMatch(/\.libraryRecordGrid\{[^}]*grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  });

  test("Featured uses two cards while Explore initially shows four searchable records", () => {
    const component = source("../../app/components/InsightsDirectory.tsx");
    const publicRoutes = source("../../backend/vercel/publicRoutes.ts");
    const styles = source("../../app/styles/insights-page.css");

    expect(component).toMatch(/featuredItems = .*\.slice\(0, 2\)/);
    expect(component).toContain("filtered.slice(0, 4)");
    expect(component).toContain('className="insightGrid insightFeaturedGrid"');
    expect(styles).toMatch(/\.insightFeaturedGrid\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
    expect(styles).toMatch(/\.insightFeaturedGrid\s*\{[^}]*width:\s*calc\(50% - 12px\)/);
    expect(styles).toMatch(/\.insightFeaturedGrid\s*\{[^}]*margin-inline:\s*auto/);
    expect(component).toContain("GNSRL Newsroom");
    expect(component).toContain("Research & Market Watch");
    expect(component).toMatch(/gnsrlNews = .*\.slice\(0, 4\)/);
    expect(component).toMatch(/marketNews = .*\.slice\(0, 4\)/);
    expect(publicRoutes).toMatch(/gnsrl_news: .*\.slice\(0, 4\)/);
    expect(publicRoutes).toMatch(/market_news: .*\.slice\(0, 4\)/);
    expect(component).not.toContain("LATEST INSIGHTS");
  });

  test("every Insight card reserves at least half of its height for imagery", () => {
    const styles = source("../../app/styles/insights-page.css");

    expect(styles).toMatch(/\.insightGrid\s*\{[^}]*--pla-card-height:\s*520px/);
    expect(styles).toMatch(/\.insightGrid\s*\{[^}]*--pla-card-image-height:\s*270px/);
    expect(styles).toMatch(/\.insightCardImage img\s*\{[^}]*object-position:\s*center 30%/);
  });

  test("the approved Insights hero contract remains locked outside the body redesign", () => {
    const styles = source("../../app/styles/insights-page.css");
    const heroRules = styles.slice(0, styles.indexOf("/* Body redesign only."));
    expect(heroRules).toContain(".insightsPage > .innerPageHero");
    expect(heroRules).toContain("height: 710px");
    expect(heroRules).toContain("width: min(57vw, 1095px)");
    expect(heroRules).toContain("background: linear-gradient(90deg, #001226 0%");
  });

  test("Library cards keep standard foreground colours on alternating sections", () => {
    const globalStyles = source("../../app/globals.css");
    const styles = source("../../app/styles/publications-standard.css");

    expect(globalStyles.indexOf('release-standards.css')).toBeLessThan(
      globalStyles.indexOf('publications-standard.css'),
    );
    expect(styles).toContain(".libraryRecordCard .plaCardTitle");
    expect(styles).toContain(".libraryBrowseCard .plaCardTitle");
    expect(styles).toContain("background: var(--surface)");
    expect(styles).toContain("color: var(--ink)");
    expect(styles).toContain("color: var(--muted)");
    expect(styles).toContain("color: var(--blue)");
    expect(styles).not.toMatch(/\bfont(?:-family|-size|-weight)?\s*:/);
  });
});
