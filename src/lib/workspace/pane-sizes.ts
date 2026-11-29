/**
 * Pure layout math for the workspace shell (split out so it can be unit-tested
 * without a DOM). Everything here is about clamping/normalising pane
 * percentages — never touching React or the panels library.
 */
export interface PaneConstraint {
  min?: number;
  max?: number;
  collapsedSize?: number;
}

export const DEFAULT_PANE_SIZES = [26, 46, 28] as const;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Normalise a set of percentages to sum to 100 while honouring each pane's
 * min/max. Clamps first, then redistributes the surplus/deficit across the
 * panes that still have headroom, iterating until stable.
 */
export function normalizeSizes(
  requested: ReadonlyArray<number>,
  constraints: ReadonlyArray<PaneConstraint>,
): number[] {
  const count = Math.max(requested.length, constraints.length, 1);
  const sizes = Array.from({ length: count }, (_, i) => requested[i] ?? DEFAULT_PANE_SIZES[i] ?? 0);
  const minOf = (i: number) => constraints[i]?.min ?? 0;
  const maxOf = (i: number) => constraints[i]?.max ?? 100;

  for (let i = 0; i < count; i++) {
    sizes[i] = clamp(sizes[i]!, minOf(i), maxOf(i));
  }

  for (let pass = 0; pass < 20; pass++) {
    const sum = sizes.reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 100) < 1e-6) break;

    const diff = 100 - sum; // >0 needs more, <0 needs less
    const eligible: number[] = [];
    for (let i = 0; i < count; i++) {
      if (diff > 0 && sizes[i]! < maxOf(i)) eligible.push(i);
      else if (diff < 0 && sizes[i]! > minOf(i)) eligible.push(i);
    }
    if (eligible.length === 0) break;

    const headroom = eligible.map((i) =>
      diff > 0 ? maxOf(i) - sizes[i]! : sizes[i]! - minOf(i),
    );
    const totalHeadroom = headroom.reduce((a, b) => a + b, 0);
    if (totalHeadroom <= 0) break;

    for (let k = 0; k < eligible.length; k++) {
      const i = eligible[k]!;
      const share = (headroom[k]! / totalHeadroom) * diff;
      sizes[i] = clamp(sizes[i]! + share, minOf(i), maxOf(i));
    }
  }

  // Final safety: re-clamp and report exact percentages.
  for (let i = 0; i < count; i++) {
    sizes[i] = clamp(sizes[i]!, minOf(i), maxOf(i));
  }
  return sizes;
}

/**
 * Parse a persisted layout string into sane pane sizes. Anything corrupt
 * (wrong JSON, wrong length, non-finite) falls back to defaults.
 */
export function parseStoredSizes(
  raw: string | null,
  constraints: ReadonlyArray<PaneConstraint>,
): number[] {
  if (!raw) return [...DEFAULT_PANE_SIZES];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_PANE_SIZES];
    const numbers = parsed.filter((n): n is number => typeof n === "number" && Number.isFinite(n));
    if (numbers.length !== constraints.length) return [...DEFAULT_PANE_SIZES];
    return normalizeSizes(numbers, constraints);
  } catch {
    return [...DEFAULT_PANE_SIZES];
  }
}
