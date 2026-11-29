import type { Question } from "@/lib/content/schema";

/** Phase 3 §3 — hint ladder: one level at a time, never skips, resets per session. */

export const MAX_HINT_LEVEL = 3;

export function hintCard(question: Question, level: number): string | null {
  if (level < 1 || level > MAX_HINT_LEVEL) return null;
  const hint = question.hints.find((h) => h.level === level);
  return hint?.text ?? null;
}

export function nextHintLevel(current: number): number {
  return Math.min(current + 1, MAX_HINT_LEVEL);
}

export function resetHintLevel(): number {
  return 0;
}

export function requireConfirm(level: number): boolean {
  return level >= MAX_HINT_LEVEL;
}
