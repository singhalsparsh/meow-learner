import type { Question } from "@/lib/content/schema";
import { compareOutput } from "./comparator";
import type { Lang, TestOutcome } from "./types";
import { resolveVerdict } from "./verdict";
import { runInWorker } from "./worker-runtime";

/**
 * Judge orchestration (B2/B4). Runs tests sequentially; stops after the first
 * failure unless `all` is set; caps total wall time at 20 s; reports each test
 * via `onProgress`. Hidden tests only ever carry pass/fail — inputs, expected
 * and stdout are stripped here, never in the view.
 */
export interface RunTestsOptions {
  all?: boolean;
  onProgress?: (outcome: TestOutcome) => void;
}

const TOTAL_WALL_TIME_MS = 20_000;

export async function runTests(
  question: Question,
  lang: Lang,
  source: string,
  options: RunTestsOptions = {},
): Promise<TestOutcome[]> {
  const outcomes: TestOutcome[] = [];
  const wallStart = Date.now();
  const perTestMs = question.limits?.timeMs ?? 5000;

  for (const test of question.tests) {
    if (Date.now() - wallStart > TOTAL_WALL_TIME_MS) {
      break;
    }

    const raw = await runInWorker(
      lang,
      { lang, source, stdin: test.input },
      perTestMs,
    );

    const mismatch = !compareOutput(raw.stdout, test.expected, test.comparator);
    const verdict = resolveVerdict({
      compileError: lang !== "python" && Boolean(raw.diagnostics),
      timedOut: raw.timedOut,
      nonZeroExit: raw.exitCode !== null && raw.exitCode !== 0,
      mismatch: mismatch && !raw.timedOut && raw.exitCode === 0 && !raw.diagnostics,
    });
    const passed = verdict === "AC";

    const outcome: TestOutcome = {
      testId: test.id,
      hidden: test.hidden,
      result: { ...raw, verdict },
      passed,
    };

    if (!test.hidden) {
      outcome.expected = test.expected;
      outcome.actual = raw.stdout;
    }

    outcomes.push(outcome);
    options.onProgress?.(outcome);

    if (!passed && !options.all) {
      break;
    }
  }

  return outcomes;
}
