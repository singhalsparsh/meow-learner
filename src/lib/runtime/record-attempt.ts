import { addAttempt } from "@/lib/local/progress.repo";
import type { Lang, TestOutcome } from "./types";

/**
 * Short deterministic content hash of a source buffer (FNV-1a, 32-bit hex).
 * Used for the attempts table's codeHash column — a coarse "is this the same
 * code" marker, not a security primitive.
 */
export function codeHash(source: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < source.length; i++) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * Overall verdict for a run: the first non-AC outcome wins; all-AC → AC.
 */
export function overallVerdict(outcomes: readonly TestOutcome[]): string {
  for (const outcome of outcomes) {
    if (!outcome.passed) return outcome.result.verdict;
  }
  return "AC";
}

/**
 * Record one completed run locally (B5). Always dirty so the sync outbox can
 * replay it later; nothing syncs in Phase 2.
 */
export async function recordRunAttempt(attempt: {
  userId: string;
  questionId: string;
  lang: Lang;
  source: string;
  outcomes: readonly TestOutcome[];
  durationMs: number;
}): Promise<void> {
  await addAttempt({
    userId: attempt.userId,
    questionId: attempt.questionId,
    lang: attempt.lang,
    verdict: overallVerdict(attempt.outcomes),
    codeHash: codeHash(attempt.source),
    durationMs: attempt.durationMs,
    createdAt: Date.now(),
  });
}
