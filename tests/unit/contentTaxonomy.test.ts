import { describe, expect, test } from "vitest";

import {
  defaultProgramDomainsBySlug,
  defaultPublicationCategories,
  defaultPublicationCategoryBySlug,
  programDomainOptions,
} from "../../app/data/contentTaxonomy";
import {
  insightTypeLabel,
  interviewFormatLabel,
} from "../../app/data/insightContent";

describe("content taxonomy", () => {
  test("keeps six unique research domains", () => {
    expect(programDomainOptions).toEqual([
      "Neurodata Governance",
      "AI + Biosensing",
      "Digital Psychology",
      "Multiomics + Cognitive Health",
      "Neuro Rights",
      "Robotics + Embodiment",
    ]);
    expect(new Set(programDomainOptions).size).toBe(programDomainOptions.length);
  });

  test("maps every default program only to supported domains", () => {
    const supported = new Set<string>(programDomainOptions);

    for (const domains of Object.values(defaultProgramDomainsBySlug)) {
      expect(domains.length).toBeGreaterThan(0);
      expect(domains.every((domain) => supported.has(domain))).toBe(true);
    }
  });

  test("maps every default publication only to a supported category", () => {
    const supported = new Set<string>(defaultPublicationCategories);

    expect(new Set(defaultPublicationCategories).size).toBe(defaultPublicationCategories.length);
    expect(Object.values(defaultPublicationCategoryBySlug).every((category) => (
      supported.has(category)
    ))).toBe(true);
  });

  test("keeps public insight and interview labels stable", () => {
    expect(insightTypeLabel("interview")).toBe("Interview");
    expect(insightTypeLabel("news")).toBe("News");
    expect(insightTypeLabel("perspective")).toBe("Perspective");
    expect(insightTypeLabel("update")).toBe("Update");
    expect(interviewFormatLabel("")).toBe("");
    expect(interviewFormatLabel("video")).toBe("Video Interview");
    expect(interviewFormatLabel("q-and-a")).toBe("Written Q&A");
  });
});
