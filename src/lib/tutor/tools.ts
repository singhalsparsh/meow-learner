import type { Question } from "@/lib/content/schema";
import { hintCard, nextHintLevel } from "./hints";
import type { TutorIntent } from "./router";

/**
 * Phase 3 §3 — tool execution. Deterministic; no free-form side effects.
 * Session mutations are returned, never performed here.
 */

export interface TutorSession {
  hintLevel: number;
  revealConfirmed: boolean;
  notes: string[];
}

export function createSession(): TutorSession {
  return { hintLevel: 0, revealConfirmed: false, notes: [] };
}

export type ToolCard =
  | "hint"
  | "verdict"
  | "confirm-solution"
  | "solution"
  | "note"
  | "end"
  | "welcome"
  | "peer";

export interface ToolResult {
  card: ToolCard;
  reply: string;
  level?: number;
  session: TutorSession;
  blockedReason?: string;
}

export interface ToolContext {
  question: Question;
  session: TutorSession;
  verdict?: { verdict: string; testId?: string; stderr?: string } | null;
  userText: string;
  lang: "c" | "cpp";
}

function verdictReply(verdict: string): string {
  switch (verdict) {
    case "AC":
      return "That passed. Nice — want to talk about why the approach works?";
    case "WA":
      return "It ran, but the output didn’t match. Compare what you printed with the expected output.";
    case "TLE":
      return "It timed out — the real limit caught it. Where might the work be growing too fast?";
    case "RTE":
      return "It crashed at runtime. Look at the exit code and stderr, then check your edge cases.";
    case "CE":
      return "The compiler refused it — read the first diagnostic line carefully.";
    default:
      return "Let’s look at that result together.";
  }
}

function hintReply(question: Question, nextLevel: number): ToolResult {
  const text = hintCard(question, nextLevel);
  if (!text) {
    return {
      card: "hint",
      reply: "That’s all the hints I have — try the next step on your own.",
      session: { hintLevel: nextLevel, revealConfirmed: false, notes: [] },
    };
  }
  return {
    card: "hint",
    reply: text,
    level: nextLevel,
    session: { hintLevel: nextLevel, revealConfirmed: false, notes: [] },
  };
}

export function executeIntent(
  intent: TutorIntent,
  ctx: ToolContext,
): ToolResult {
  const base: TutorSession = { ...ctx.session };

  switch (intent) {
    case "start_lesson": {
      return {
        card: "welcome",
        reply: `Ready when you are. What’s your first thought for ${ctx.question.title}?`,
        session: base,
      };
    }
    case "user_asks_hint":
    case "user_is_stuck": {
      const next = nextHintLevel(base.hintLevel);
      const result = hintReply(ctx.question, next);
      return { ...result, session: { ...base, ...result.session } };
    }
    case "verdict_arrived": {
      const v = ctx.verdict?.verdict ?? "WA";
      return {
        card: "verdict",
        reply: verdictReply(v),
        session: base,
      };
    }
    case "user_asks_why": {
      const v = ctx.verdict?.verdict ?? "WA";
      const next = nextHintLevel(base.hintLevel);
      return {
        card: "verdict",
        reply: `${verdictReply(v)} ${hintCard(ctx.question, base.hintLevel) ?? "Try re-reading the constraints."}`,
        session: { ...base, hintLevel: next },
      };
    }
    case "user_requests_solution": {
      if (!base.revealConfirmed) {
        return {
          card: "confirm-solution",
          reply: "Are you sure you want the full solution? It will spoil the exercise.",
          session: base,
        };
      }
      const code = ctx.question.solution.code[ctx.lang] ?? "";
      const head = code.split("\n").slice(0, 12).join("\n");
      return {
        card: "solution",
        reply: `Here’s the shape of a solution:\n${head}…`,
        session: { ...base, revealConfirmed: true },
      };
    }
    case "user_asks_concept": {
      const next = nextHintLevel(base.hintLevel);
      const text = hintCard(ctx.question, next);
      return {
        card: "hint",
        reply: text ? `Think about it like this: ${text}` : "Tell me the part that’s confusing.",
        level: next,
        session: { ...base, hintLevel: next },
      };
    }
    case "end_lesson": {
      return {
        card: "end",
        reply: "Great session — you can always come back to this one.",
        session: { ...base, notes: [...base.notes, "ended"] },
      };
    }
    case "user_requests_solution":
    default: {
      return {
        card: "peer",
        reply: "I’m with you — what’s the step you’re least sure about?",
        session: base,
      };
    }
  }
}

export function recordNote(session: TutorSession, note: string): TutorSession {
  return { ...session, notes: [...session.notes, note] };
}
