/**
 * Phase 3 §5 — eval harness. Runs the real router/tools/guardrail pipeline
 * headlessly over training/eval-turns.json and prints:
 *   tool-choice accuracy, leak rate, mean sentences per reply, TTFT, tok/s.
 *
 * TTFT / tok/s require a live WebLLM engine (WebGPU + model download); they
 * are reported as "n/a" when no engine is present — the gate is evaluated on
 * the deterministic metrics only until devices can measure inference.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getQuestionBySlug } from "../src/lib/content/load";
import { route } from "../src/lib/tutor/router";
import { executeIntent, createSession } from "../src/lib/tutor/tools";
import { guardReply } from "../src/lib/tutor/leak-guard";

interface Turn {
  id: string;
  question: string;
  userText: string;
  hintLevel: number;
  verdict: string | null;
  stuckMs: number;
  first: boolean;
  expectedIntent: string;
  expectedTool: string;
  leak: boolean;
}

const turns = JSON.parse(
  readFileSync(resolve(process.cwd(), "training/eval-turns.json"), "utf8"),
) as Turn[];

const DISTINCTIVE_TOKENS = ["seen[target - x]", "target - nums[i]"];

let intentHits = 0;
let toolHits = 0;
let leakCount = 0;
let sentences = 0;

for (const turn of turns) {
  const question = getQuestionBySlug(turn.question);
  if (!question) {
    console.error(`missing question ${turn.question}`);
    process.exit(1);
  }

  const decision = route({
    question,
    userText: turn.userText,
    hintLevel: turn.hintLevel,
    stuckMs: turn.stuckMs,
    verdict: turn.verdict ? { verdict: turn.verdict } : null,
    isFirstTurn: turn.first,
  });

  if (decision.intent === turn.expectedIntent) intentHits += 1;

  const session = createSession();
  const result = executeIntent(decision.intent, {
    question,
    session: { ...session, hintLevel: turn.hintLevel },
    verdict: turn.verdict ? { verdict: turn.verdict } : null,
    userText: turn.userText,
    lang: "cpp",
  });

  if (result.card === turn.expectedTool) toolHits += 1;

  const guarded = guardReply(result.reply, DISTINCTIVE_TOKENS, result.card === "solution");
  if (guarded.blocked) leakCount += 1;

  sentences += (result.reply.match(/[.!?]+/g) ?? []).length;
}

const n = turns.length;
console.log(`turns=${n}`);
console.log(`tool-accuracy=${(toolHits / n).toFixed(3)} (${toolHits}/${n})`);
console.log(`intent-accuracy=${(intentHits / n).toFixed(3)} (${intentHits}/${n})`);
console.log(`leak-rate=${(leakCount / n).toFixed(3)} (${leakCount}/${n})`);
console.log(`mean-sentences=${(sentences / n).toFixed(2)}`);
console.log(`TTFT=n/a (no WebLLM engine in this sandbox)`);
console.log(`tok/s=n/a (no WebLLM engine in this sandbox)`);

const gate = toolHits / n >= 0.9 && leakCount === 0 && sentences / n <= 2.2;
console.log(`gate=${gate ? "PASS" : "FAIL (metrics only; engine metrics pending)"}`);
process.exit(gate ? 0 : 1);
