import type { SVGProps } from "react";

export type MochiVariant = "curl" | "peek" | "happy";

interface MochiProps extends SVGProps<SVGSVGElement> {
  variant?: MochiVariant;
  size?: number;
}

/**
 * Mochi — minimal line-art cat. Inline SVG only (no image files), stroke uses
 * currentColor so the cat inherits the text color around it. Under 3 KB.
 */
export function Mochi({ variant = "happy", size = 64, ...props }: MochiProps) {
  const common: SVGProps<SVGSVGElement> = {
    width: size,
    height: size,
    viewBox: "0 0 64 64",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 3,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    ...props,
  };

  if (variant === "curl") {
    return (
      <svg {...common}>
        {/* curled body */}
        <path d="M14 46c0-14 8-24 20-24s20 10 20 24" />
        <path d="M14 46c-6 0-8-4-5-7" />
        <path d="M54 46c6 0 8-4 5-7" />
        {/* tail wrapping around */}
        <path d="M12 48c-6 8 2 12 8 9" />
        {/* closed eye */}
        <path d="M30 30c3 4 9 4 12 0" />
        {/* ear lines */}
        <path d="M24 12l-4 12" />
        <path d="M40 12l4 12" />
      </svg>
    );
  }

  if (variant === "peek") {
    return (
      <svg {...common}>
        {/* head peeking over a ledge */}
        <path d="M12 56V40h40v16" />
        <path d="M16 40c0-14 6-22 16-22s16 8 16 22" />
        {/* ears */}
        <path d="M22 22l-2-10 10 6" />
        <path d="M42 22l2-10-10 6" />
        {/* big oval eyes */}
        <ellipse cx="26" cy="36" rx="3.5" ry="5" fill="currentColor" stroke="none" />
        <ellipse cx="38" cy="36" rx="3.5" ry="5" fill="currentColor" stroke="none" />
        {/* nose + whiskers */}
        <path d="M32 42v3" />
        <path d="M24 45c-4 1-6 3-8 5" />
        <path d="M40 45c4 1 6 3 8 5" />
        {/* paws */}
        <path d="M22 56v-6" />
        <path d="M42 56v-6" />
      </svg>
    );
  }

  // happy
  return (
    <svg {...common}>
      {/* face */}
      <path d="M14 34c0-14 7-22 18-22s18 8 18 22" />
      {/* ears */}
      <path d="M22 22l-4-12 12 4" />
      <path d="M42 22l4-12-12 4" />
      {/* happy closed eyes */}
      <path d="M24 32c3 4 9 4 12 0" />
      <path d="M24 40c3 4 9 4 12 0" />
      {/* nose + smile */}
      <path d="M32 40v4" />
      <path d="M26 47c4 5 8 5 12 0" />
      {/* whiskers */}
      <path d="M10 38l8 1" />
      <path d="M10 46l8-1" />
      <path d="M54 38l-8 1" />
      <path d="M54 46l-8-1" />
    </svg>
  );
}
