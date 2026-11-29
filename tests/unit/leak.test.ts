import { describe, expect, it } from "vitest";
import { blockCodeFence, canonicalLeak, guardReply } from "../../src/lib/tutor/leak-guard";

describe("tutor guardrails", () => {
  it("blocks long fenced code blocks", () => {
    const bad = "```cpp\nint a=1;\nint b=2;\nint c=3;\nint d=4;\n```";
    expect(blockCodeFence(bad).blocked).toBe(true);
    expect(blockCodeFence("```cpp\nint a=1;\n```").blocked).toBe(false);
  });

  it("detects canonical-solution tokens", () => {
    const r = canonicalLeak("you could use seen[ target - x ] here", ["seen[target - x]"]);
    expect(r.blocked).toBe(true);
    expect(r.reason).toContain("leak");
  });

  it("allows the reveal when confirmed", () => {
    const reply = "```cpp\nint main() { return 0; }\n```";
    expect(guardReply(reply, [], true).blocked).toBe(false);
    expect(guardReply("seen[target - x]", ["seen[target - x]"], false).blocked).toBe(true);
  });
});
