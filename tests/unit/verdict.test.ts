import { describe, expect, it } from "vitest";
import { resolveVerdict, VERDICT_ORDER } from "../../src/lib/runtime/verdict";

describe("verdict order", () => {
  it("is fixed: CE, TLE, RTE, WA, AC", () => {
    expect(VERDICT_ORDER).toEqual(["CE", "TLE", "RTE", "WA", "AC"]);
  });

  it("returns AC when nothing is wrong", () => {
    expect(
      resolveVerdict({ compileError: false, timedOut: false, nonZeroExit: false, mismatch: false }),
    ).toBe("AC");
  });

  it("CE takes precedence over everything", () => {
    expect(
      resolveVerdict({ compileError: true, timedOut: true, nonZeroExit: true, mismatch: true }),
    ).toBe("CE");
  });

  it("TLE beats RTE/WA", () => {
    expect(
      resolveVerdict({ compileError: false, timedOut: true, nonZeroExit: true, mismatch: true }),
    ).toBe("TLE");
  });

  it("RTE beats WA", () => {
    expect(
      resolveVerdict({ compileError: false, timedOut: false, nonZeroExit: true, mismatch: true }),
    ).toBe("RTE");
  });

  it("WA beats AC", () => {
    expect(
      resolveVerdict({ compileError: false, timedOut: false, nonZeroExit: false, mismatch: true }),
    ).toBe("WA");
  });

  it("immediate TLE is recognized even with a non-zero exit reported by the harness", () => {
    expect(
      resolveVerdict({ compileError: false, timedOut: true, nonZeroExit: true, mismatch: false }),
    ).toBe("TLE");
  });
});
