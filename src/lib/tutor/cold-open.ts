import type { Question } from "@/lib/content/schema";

/**
 * Phase 4 — the cold open. Fixed beat order, content from the question JSON
 * (never improvised by the model). If the LLM is unavailable, these beats are
 * spoken verbatim — the flow never depends on inference.
 */
export type ColdOpenBeatId = "greet" | "frame" | "terms" | "example" | "tests" | "handover";

export interface ColdOpenBeat {
  id: ColdOpenBeatId;
  text: string;
}

export const COLD_OPEN_ORDER: readonly ColdOpenBeatId[] = [
  "greet",
  "frame",
  "terms",
  "example",
  "tests",
  "handover",
];

export function sentenceCount(text: string): number {
  return (text.match(/[.!?]+(\s|$)/g) ?? []).length;
}

export function buildColdOpen(question: Question): ColdOpenBeat[] {
  const co = question.tutorScript.coldOpen;
  const terms = (question.glossary ?? [])
    .map((entry) => `${entry.term} — ${entry.plain}`)
    .join(" ");
  const firstExample = question.statement.examples[0];

  return [
    { id: "greet", text: co?.greet ?? question.tutorScript.intro },
    { id: "frame", text: co?.frame ?? question.statement.markdown.split("\n")[0] ?? "" },
    { id: "terms", text: terms || "No special terms for this one." },
    { id: "example", text: co?.example ?? firstExample?.output ?? "" },
    { id: "tests", text: co?.tests ?? "" },
    { id: "handover", text: co?.handover ?? question.tutorScript.stallPrompt ?? "" },
  ];
}

/**
 * Skip/resume: an interrupted beat can be resumed later. `done` is the count of
 * beats already delivered; `index` is where the student wants to continue from.
 */
export function resumeIndex(done: number, fromBeat: number): number {
  return Math.max(fromBeat, done);
}
