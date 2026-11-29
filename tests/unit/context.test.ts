import { describe, expect, it } from "vitest";
import { assembleContext, CONTEXT_TOKEN_BUDGET } from "../../src/lib/tutor/context";
import { questionFixture } from "./tutor-fixtures";

function tokens(text: string): number {
  return Math.ceil(text.length / 4);
}

describe("tutor context assembler", () => {
  const q = questionFixture();

  it("stays within the token budget and truncates deterministically", () => {
    const first = assembleContext({
      question: q,
      hintLevel: 2,
      lastTurns: [
        { role: "user", content: "why" },
        { role: "assistant", content: "check the output" },
      ],
      codeExcerpt: `int main() {\n  int n;\n  return 0;\n}\n`.repeat(200),
      verdict: { verdict: "WA" },
    });
    const second = assembleContext({
      question: q,
      hintLevel: 2,
      lastTurns: [
        { role: "user", content: "why" },
        { role: "assistant", content: "check the output" },
      ],
      codeExcerpt: `int main() {\n  int n;\n  return 0;\n}\n`.repeat(200),
      verdict: { verdict: "WA" },
    });
    expect(first).toBe(second);
    expect(tokens(first)).toBeLessThanOrEqual(CONTEXT_TOKEN_BUDGET);
  });

  it("never includes hidden test data in the context", () => {
    const ctx = assembleContext({
      question: q,
      hintLevel: 0,
      lastTurns: [],
      codeExcerpt: "",
    });
    expect(ctx).not.toContain("SECRET");
    expect(ctx).not.toContain("t2");
  });
});
