/**
 * Phase 3 §3 — guardrails enforced in code, not in the prompt.
 */

export interface GuardResult {
  blocked: boolean;
  reason?: string;
  safeCard?: string;
}

export const SAFE_CARD =
  "I can’t paste code here, but let me point you at the next step.";

export function blockCodeFence(reply: string): GuardResult {
  const fences = reply.split("```").length - 1;
  if (fences < 2) return { blocked: false };
  const fenceIndex = reply.indexOf("```");
  const next = reply.indexOf("```", fenceIndex + 3);
  const inner = next === -1 ? "" : reply.slice(fenceIndex + 3, next);
  const codeLines = inner.split("\n").filter((l) => l.trim().length > 0).length;
  if (codeLines > 3) {
    return { blocked: true, reason: "code-block:too-long", safeCard: SAFE_CARD };
  }
  return { blocked: false };
}

/**
 * Leak detector: compare reply against distinctive tokens of the canonical
 * solution (identifiers, key expression fragments). A match is blocked.
 */
export function canonicalLeak(reply: string, distinctiveTokens: readonly string[]): GuardResult {
  const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, "");
  const haystack = normalize(reply);
  for (const token of distinctiveTokens) {
    const normalized = normalize(token);
    if (normalized.length >= 3 && haystack.includes(normalized)) {
      return { blocked: true, reason: `leak:${token}`, safeCard: SAFE_CARD };
    }
  }
  return { blocked: false };
}

export function guardReply(
  reply: string,
  distinctiveTokens: readonly string[],
  revealConfirmed: boolean,
): GuardResult {
  if (revealConfirmed) return { blocked: false };
  const fence = blockCodeFence(reply);
  if (fence.blocked) return fence;
  return canonicalLeak(reply, distinctiveTokens);
}
