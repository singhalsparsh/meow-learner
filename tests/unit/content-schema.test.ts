import { describe, expect, it } from "vitest";
import { QuestionSchema } from "../../src/lib/content/schema";
import twoSum from "../../content/questions/two-sum.json";

describe("QuestionSchema (content contract)", () => {
  it("accepts the two-sum reference fixture", () => {
    const parsed = QuestionSchema.safeParse(twoSum);
    expect(parsed.success).toBe(true);
  });

  it("rejects a question with too few tests or hints", () => {
    const broken = {
      ...twoSum,
      tests: twoSum.tests.slice(0, 2),
      hints: twoSum.hints.slice(0, 2),
    };
    expect(QuestionSchema.safeParse(broken).success).toBe(false);
  });

  it("rejects an unknown difficulty enum value", () => {
    const broken = { ...twoSum, difficulty: "impossible" };
    expect(QuestionSchema.safeParse(broken).success).toBe(false);
  });

  it("rejects extra properties (additionalProperties=false)", () => {
    const broken = { ...twoSum, surprise: true };
    expect(QuestionSchema.safeParse(broken).success).toBe(false);
  });

  it("rejects when id and slug differ", () => {
    const broken = { ...twoSum, slug: "different-slug" };
    expect(QuestionSchema.safeParse(broken).success).toBe(false);
  });
});
