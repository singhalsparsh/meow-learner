/**
 * Phase 4 — per-session teaching resumption. A question that has already been
 * taught (cold open delivered) must not re-lecture on reopen; Replay the intro
 * clears it.
 */
const delivered = new Map<string, number>();

export function markDelivered(slug: string): void {
  delivered.set(slug, Date.now());
}

export function hasDelivered(slug: string): boolean {
  return delivered.has(slug);
}

export function replayIntro(slug: string): void {
  delivered.delete(slug);
}

export function clearAllDelivered(): void {
  delivered.clear();
}
