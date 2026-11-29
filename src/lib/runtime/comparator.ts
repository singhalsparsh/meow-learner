/**
 * Output comparator (B2). Modes:
 * - exact: byte-for-byte after normalization
 * - tokens: split on whitespace, compare token sequences
 * - float: whitespace-separated numeric tokens, tolerance-based
 *
 * Normalization: CRLF → LF, and trailing whitespace-only lines are dropped
 * (both sides), so a single trailing newline difference never fails a test.
 */
export type ComparatorMode = "exact" | "tokens" | "float";

export const DEFAULT_COMPARATOR_MODE: ComparatorMode = "tokens";

const FLOAT_TOLERANCE = 1e-6;

function normalizeTrailing(s: string): string {
  const lines = (s ?? "").replace(/\r\n/g, "\n").split("\n");
  while (lines.length > 0 && lines[lines.length - 1]!.trim() === "") {
    lines.pop();
  }
  return lines.join("\n");
}

function tokens(s: string): string[] {
  return normalizeTrailing(s)
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

const NON_FINITE_TOKENS: Record<string, number> = {
  nan: NaN,
  inf: Infinity,
  "-inf": -Infinity,
  infinity: Infinity,
  "-infinity": -Infinity,
};

function toNumber(t: string): number {
  const lower = t.toLowerCase();
  if (lower in NON_FINITE_TOKENS) return NON_FINITE_TOKENS[lower]!;
  const n = Number(t);
  return Number.isNaN(n) ? NaN : n;
}

function floats(s: string): number[] {
  return tokens(s).map((t) => toNumber(t));
}

function compareFloatSets(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((x, i) => {
    const y = b[i]!;
    // NaN compares equal only to NaN; ±Infinity only to the same-signed
    // infinity; -0 equals +0; otherwise tolerance.
    if (Number.isNaN(x) || Number.isNaN(y)) return Number.isNaN(x) && Number.isNaN(y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return x === y;
    return Math.abs(x - y) <= FLOAT_TOLERANCE;
  });
}

export function compareOutput(actual: string, expected: string, mode: ComparatorMode = DEFAULT_COMPARATOR_MODE): boolean {
  switch (mode) {
    case "exact":
      return normalizeTrailing(actual) === normalizeTrailing(expected);
    case "float":
      return compareFloatSets(floats(actual), floats(expected));
    case "tokens":
    default: {
      const a = tokens(actual);
      const b = tokens(expected);
      return a.length === b.length && a.every((t, i) => t === b[i]);
    }
  }
}
