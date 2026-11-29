import type { Question } from "@/lib/content/schema";

/**
 * Phase 3 §3 — deterministic intent routing. No model call is needed for most
 * turns; the router decides what tool runs and what context slice to send.
 */

export type TutorIntent =
  | "start_lesson"
  | "user_asks_concept"
  | "user_asks_hint"
  | "user_is_stuck"
  | "verdict_arrived"
  | "user_asks_why"
  | "user_requests_solution"
  | "chit_chat"
  | "end_lesson";

export interface RouterInput {
  question: Question;
  userText: string;
  hintLevel: number;
  stuckMs: number; // ms since last activity
  verdict?: { verdict: string; testId?: string } | null;
  isFirstTurn: boolean;
}

export interface RouteResult {
  intent: TutorIntent;
}

const SOLUTION_RE = /give me|codes|solution|answer|reveal|show me/i;
const HINT_RE = /hint|help|stuck|clue|stuck on/i;
const WHY_RE = /why|explain|what went wrong|verdict|fail|error/i;
const CONCEPT_RE = /what is|meaning|concept|how does|understand/i;
const END_RE = /^end|goodbye|stop|exit|finish lesson|wrap up/i;

export function route(input: RouterInput): RouteResult {
  const text = input.userText.trim();

  if (input.stuckMs >= 45_000 && text.length === 0) {
    return { intent: "user_is_stuck" };
  }

  if (input.verdict && text.length === 0) {
    return { intent: "verdict_arrived" };
  }

  if (input.isFirstTurn && text.length === 0) {
    return { intent: "start_lesson" };
  }

  if (END_RE.test(text)) return { intent: "end_lesson" };
  if (SOLUTION_RE.test(text) && input.hintLevel < 3) return { intent: "user_requests_solution" };
  if (HINT_RE.test(text)) return { intent: "user_asks_hint" };
  if (WHY_RE.test(text)) return { intent: "user_asks_why" };
  if (CONCEPT_RE.test(text)) return { intent: "user_asks_concept" };
  return { intent: "chit_chat" };
}
