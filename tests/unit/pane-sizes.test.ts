import { describe, expect, it } from "vitest";
import {
  DEFAULT_PANE_SIZES,
  clamp,
  normalizeSizes,
  parseStoredSizes,
} from "../../src/lib/workspace/pane-sizes";

const CONSTRAINTS = [
  { min: 18, max: 42 },
  { min: 30 },
  { min: 20, max: 40 },
] as const;

describe("pane-sizes", () => {
  it("clamps a single value", () => {
    expect(clamp(5, 10, 20)).toBe(10);
    expect(clamp(50, 10, 20)).toBe(20);
    expect(clamp(15, 10, 20)).toBe(15);
  });

  it("keeps valid sizes as-is and sums to 100", () => {
    const sizes = normalizeSizes([26, 46, 28], CONSTRAINTS);
    expect(sizes).toEqual([26, 46, 28]);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
  });

  it("never goes below min or above max", () => {
    const sizes = normalizeSizes([5, 80, 40], CONSTRAINTS);
    expect(sizes[0]!).toBeGreaterThanOrEqual(18);
    expect(sizes[1]!).toBeGreaterThanOrEqual(30);
    expect(sizes[2]!).toBeLessThanOrEqual(40);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
  });

  it("handles empty / degenerate input", () => {
    const sizes = normalizeSizes([], []);
    expect(sizes).toHaveLength(1);
    expect(sizes[0]).toBe(100);
  });

  it("normalises collapsed panes correctly", () => {
    const sizes = normalizeSizes([0, 60, 40], CONSTRAINTS);
    expect(sizes[0]).toBe(18); // below min gets pushed to min
    expect(sizes.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
  });

  it("parses a good stored payload", () => {
    const sizes = parseStoredSizes(JSON.stringify([24, 50, 26]), CONSTRAINTS);
    expect(sizes).toEqual([24, 50, 26]);
  });

  it("falls back to defaults on corrupt payloads", () => {
    expect(parseStoredSizes("not json", CONSTRAINTS)).toEqual([...DEFAULT_PANE_SIZES]);
    expect(parseStoredSizes(null, CONSTRAINTS)).toEqual([...DEFAULT_PANE_SIZES]);
    expect(parseStoredSizes(JSON.stringify([10, 20]), CONSTRAINTS)).toEqual([...DEFAULT_PANE_SIZES]);
    expect(parseStoredSizes(JSON.stringify({ a: 1 }), CONSTRAINTS)).toEqual([...DEFAULT_PANE_SIZES]);
    expect(parseStoredSizes(JSON.stringify([10, "x", 30]), CONSTRAINTS)).toEqual([
      ...DEFAULT_PANE_SIZES,
    ]);
  });
});
