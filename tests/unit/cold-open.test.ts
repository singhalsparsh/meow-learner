import { describe, expect, it } from "vitest";
import { buildColdOpen, COLD_OPEN_ORDER, resumeIndex, sentenceCount } from "../../src/lib/tutor/cold-open";
import { questionFixture } from "./tutor-fixtures";

describe("cold open", () => {
  const beats = buildColdOpen(questionFixture());

  it("follows the fixed beat order", () => {
    expect(beats.map((b) => b.id)).toEqual([...COLD_OPEN_ORDER]);
  });

  it("each beat is spoken text of ≤2 sentences", () => {
    for (const beat of beats) {
      expect(beat.text.length).toBeGreaterThan(0);
      expect(sentenceCount(beat.text)).toBeLessThanOrEqual(2);
    }
  });

  it("resume respects the delivered point and a requested index", () => {
    expect(resumeIndex(3, 0)).toBe(3);
    expect(resumeIndex(2, 5)).toBe(5);
    expect(resumeIndex(0, 0)).toBe(0);
  });
});
