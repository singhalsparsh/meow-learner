import type { Verdict } from "./types";

/**
 * Fixed verdict precedence (B2): compile error → CE; timeout → TLE; non-zero
 * exit → RTE; mismatch → WA; else AC. Kept as a pure function so the order is
 * unit-testable and can never drift from the spec.
 */
export interface VerdictFacts {
  compileError: boolean;
  timedOut: boolean;
  nonZeroExit: boolean;
  mismatch: boolean;
}

export const VERDICT_ORDER: Verdict[] = ["CE", "TLE", "RTE", "WA", "AC"];

export function resolveVerdict(facts: VerdictFacts): Verdict {
  if (facts.compileError) return "CE";
  if (facts.timedOut) return "TLE";
  if (facts.nonZeroExit) return "RTE";
  if (facts.mismatch) return "WA";
  return "AC";
}
