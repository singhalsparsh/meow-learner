import { describe, expect, it } from "vitest";
import { compareOutput } from "../../src/lib/runtime/comparator";

describe("comparator", () => {
  describe("tokens (default)", () => {
    it("compares whitespace-separated tokens", () => {
      expect(compareOutput("0 1", "0 1")).toBe(true);
      expect(compareOutput("0 1", "0  1\n")).toBe(true);
      expect(compareOutput("0 1", "1 0")).toBe(false);
    });

    it("ignores a single trailing newline", () => {
      expect(compareOutput("0 1\n", "0 1")).toBe(true);
      expect(compareOutput("0 1\n\n", "0 1")).toBe(true);
    });

    it("ignores trailing whitespace-only lines", () => {
      expect(compareOutput("0 1\n   \n\t\n", "0 1")).toBe(true);
    });

    it("normalizes CRLF to LF", () => {
      expect(compareOutput("0 1\r\n2 3\r\n", "0 1\n2 3")).toBe(true);
    });
  });

  describe("exact", () => {
    it("compares byte-for-byte after normalization", () => {
      expect(compareOutput("0 1", "0 1", "exact")).toBe(true);
      expect(compareOutput("0 1", "0  1", "exact")).toBe(false);
      expect(compareOutput("0 1\r\n", "0 1", "exact")).toBe(true);
    });
  });

  describe("float", () => {
    it("compares numeric tokens within tolerance", () => {
      expect(compareOutput("1.0000004", "1.0", "float")).toBe(true);
      expect(compareOutput("1.001", "1.0", "float")).toBe(false);
      expect(compareOutput("-0.5 2", "-0.5 2", "float")).toBe(true);
    });

    it("respects the tolerance boundary", () => {
      // 1e-6 tolerance: exactly at boundary is a pass
      expect(compareOutput("1.000001", "1.0", "float")).toBe(true);
      expect(compareOutput("1.000002", "1.0", "float")).toBe(false);
    });

    it("NaN equals NaN, never a number (no false RTE/WA)", () => {
      expect(compareOutput("nan", "nan", "float")).toBe(true);
      expect(compareOutput("NaN", "nan", "float")).toBe(true);
      expect(compareOutput("nan", "1.0", "float")).toBe(false);
      expect(compareOutput("1.0", "nan", "float")).toBe(false);
    });

    it("±Infinity equals only the same-signed infinity", () => {
      expect(compareOutput("inf", "inf", "float")).toBe(true);
      expect(compareOutput("-inf", "-inf", "float")).toBe(true);
      expect(compareOutput("inf", "-inf", "float")).toBe(false);
    });

    it("-0 equals +0", () => {
      expect(compareOutput("-0", "0", "float")).toBe(true);
    });
  });
});
