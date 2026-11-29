import { describe, expect, it } from "vitest";
import { clearAllDelivered, hasDelivered, markDelivered, replayIntro } from "../../src/lib/tutor/session-resume";

describe("session resume", () => {
  it("does not re-deliver a taught question", () => {
    clearAllDelivered();
    expect(hasDelivered("two-sum")).toBe(false);
    markDelivered("two-sum");
    expect(hasDelivered("two-sum")).toBe(true);
  });

  it("Replay the intro clears the delivered marker", () => {
    markDelivered("two-sum");
    replayIntro("two-sum");
    expect(hasDelivered("two-sum")).toBe(false);
  });
});
