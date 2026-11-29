import type { Question } from "@/lib/content/schema";

/**
 * Phase 3 §3 — context assembler with a hard ~900-token budget. Truncation is
 * deterministic and never includes hidden test data (only public problem data).
 */

export const CONTEXT_TOKEN_BUDGET = 900;

export interface TutorContextInput {
  question: Question;
  hintLevel: number;
  lastTurns: Array<{ role: "user" | "assistant"; content: string }>;
  codeExcerpt: string;
  verdict?: { verdict: string; testId?: string } | null;
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function truncate(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars).trimEnd()}…`;
}

function oneLine(markdown: string): string {
  const first = markdown.split("\n").map((l) => l.trim()).find((l) => l.length > 0) ?? "";
  return first.replace(/[*#`>]/g, "").slice(0, 160);
}

export function assembleContext(input: TutorContextInput): string {
  const q = input.question;
  const parts: string[] = [];

  parts.push(`Problem: ${q.title} — ${oneLine(q.statement.markdown)}`);
  parts.push(`Constraints: ${q.constraints.join("; ").slice(0, 300)}`);

  // Visible test cases only — hidden tests never enter the context.
  const visibleTests = q.tests
    .filter((t) => !t.hidden)
    .slice(0, 2)
    .map((t) => `input: ${t.input.slice(0, 120)} → expected: ${t.expected.slice(0, 80)}`);
  if (visibleTests.length > 0) {
    parts.push(`Visible tests:\n${visibleTests.join("\n")}`);
  }

  if (input.hintLevel > 0) {
    const hint = q.hints.find((h) => h.level === input.hintLevel);
    if (hint) parts.push(`Hint card (${input.hintLevel}/3): ${hint.text}`);
  }
  if (input.verdict) {
    parts.push(`Latest verdict: ${input.verdict.verdict}${input.verdict.testId ? ` on ${input.verdict.testId}` : ""}`);
  }

  const turns = input.lastTurns.slice(-2);
  for (const turn of turns) {
    parts.push(`${turn.role === "user" ? "Student" : "Mochi"}: ${truncate(turn.content, 220)}`);
  }

  const code = input.codeExcerpt.split("\n").slice(0, 40).join("\n");
  if (code.trim()) {
    parts.push(`Code excerpt:\n${truncate(code, 700)}`);
  }

  const joined = parts.filter(Boolean).join("\n");

  // Deterministic budget enforcement.
  const maxChars = CONTEXT_TOKEN_BUDGET * 4;
  if (estimateTokens(joined) <= CONTEXT_TOKEN_BUDGET) return joined;
  const lines = joined.split("\n");
  const kept: string[] = [];
  let chars = 0;
  for (const line of lines) {
    if (chars + line.length + 1 > maxChars) break;
    kept.push(line);
    chars += line.length + 1;
  }
  return kept.join("\n");
}
