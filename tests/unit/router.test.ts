import { describe, expect, it } from "vitest";
import { route } from "../../src/lib/tutor/router";
import { questionFixture } from "./tutor-fixtures";

describe("tutor router", () => {
  const q = questionFixture();
  const base = {
    question: q,
    userText: "",
    hintLevel: 0,
    stuckMs: 0,
    verdict: null,
    isFirstTurn: true,
  };

  it("routes every intent deterministically", () => {
    expect(route(base).intent).toBe("start_lesson");
    expect(route({ ...base, isFirstTurn: false, userText: "give me the code" }).intent).toBe("user_requests_solution");
    expect(route({ ...base, isFirstTurn: false, userText: "i need a hint" }).intent).toBe("user_asks_hint");
    expect(route({ ...base, isFirstTurn: false, userText: "why did this fail" }).intent).toBe("user_asks_why");
    expect(route({ ...base, isFirstTurn: false, userText: "what is a hash map" }).intent).toBe("user_asks_concept");
    expect(route({ ...base, isFirstTurn: false, userText: "end lesson" }).intent).toBe("end_lesson");
    expect(route({ ...base, isFirstTurn: false, userText: "hi" }).intent).toBe("chit_chat");
  });

  it("verdict arrival is detected when no text follows", () => {
    const r = route({ ...base, isFirstTurn: false, verdict: { verdict: "WA" } });
    expect(r.intent).toBe("verdict_arrived");
  });

  it("stuck timer (45s silence) is an intent", () => {
    const r = route({ ...base, isFirstTurn: false, stuckMs: 50_000 });
    expect(r.intent).toBe("user_is_stuck");
  });
});
