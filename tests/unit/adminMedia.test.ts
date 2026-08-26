import { describe, expect, test } from "vitest";
import { insightCardImageCrop } from "../../app/admin/media";

describe("Admin media preparation", () => {
  test("centres landscape Insight images into a square card crop", () => {
    expect(insightCardImageCrop(1600, 900)).toEqual({
      sourceX: 350,
      sourceY: 0,
      sourceSize: 900,
      outputSize: 900,
    });
  });

  test("keeps portrait faces in the upper safe area and limits output size", () => {
    expect(insightCardImageCrop(1600, 2400)).toEqual({
      sourceX: 0,
      sourceY: 160,
      sourceSize: 1600,
      outputSize: 1200,
    });
  });

  test("rejects unreadable image dimensions", () => {
    expect(() => insightCardImageCrop(0, 900)).toThrow("dimensions could not be read");
  });
});
