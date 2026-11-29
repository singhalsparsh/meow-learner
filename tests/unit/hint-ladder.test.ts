import { describe, expect, it } from "vitest";
import { hintCard, MAX_HINT_LEVEL, nextHintLevel, resetHintLevel } from "../../src/lib/tutor/hints";
import { questionFixture } from "./tutor-fixtures";

describe("hint ladder", () => {
  const q = questionFixture();

  it("moves one level at a time and never skips", () => {
    expect(resetHintLevel()).toBe(0);
    expect(nextHintLevel(1)).toBe(2);
    expect(nextHintLevel(3)).toBe(3);
    expect(hintCard(q, 2)).toContain("partner");
  });

  it("caps at the max hint level", () => {
    expect(nextHintLevel(MAX_HINT_LEVEL)).toBe(MAX_HINT_LEVEL);
    expect(hintCard(q, 4)).toBeNull();
  });
});
