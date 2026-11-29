import type { Question } from "@/lib/content/schema";
import { compareOutput } from "./comparator";
import type { Lang, TestOutcome } from "./types";
import { resolveVerdict } from "./verdict";
import { runInWorker, type RawRun } from "./worker-runtime";

/**
 * Judge orchestration (B2/B4). Runs tests sequentially; stops after the first
 * failure unless `all` is set; caps total wall time at 20 s; reports each test
 * via `onProgress`. Hidden tests only ever carry pass/fail + verdict — inputs,
 * expected, actual stdout/stderr and diagnostics are stripped here, never in
 * the view (B2: "Only passed and the verdict escape").
 *
 * ioMode 'function' questions need the function harness, which is Phase 5 —
 * we refuse loudly rather than crash.
 */
export interface RunTestsOptions {
  all?: boolean;
  /** Run only the visible (non-hidden) tests — used by "Run". */
  visibleOnly?: boolean;
  onProgress?: (outcome: TestOutcome) => void;
  /** Injectable runner (used by tests; defaults to the real worker runtime). */
  runner?: (lang: Lang, source: string, stdin: string, timeMs: number) => Promise<RawRun>;
}

const TOTAL_WALL_TIME_MS = 20_000;

export async function runTests(
  question: Question,
  lang: Lang,
  source: string,
  options: RunTestsOptions = {},
): Promise<TestOutcome[]> {
  if (question.ioMode === "function") {
    throw new Error("This question needs the function harness, coming in Phase 5.");
  }

  const outcomes: TestOutcome[] = [];
  const wallStart = Date.now();
  const perTestMs = question.limits?.timeMs ?? 5000;
  const runner: NonNullable<RunTestsOptions["runner"]> =
    options.runner ??
    (async (lang2, source2, stdin, timeMs) =>
      runInWorker(lang2, { lang: lang2, source: source2, stdin }, timeMs));

  for (const test of question.tests) {
    if (Date.now() - wallStart > TOTAL_WALL_TIME_MS) {
      break;
    }
    if (options.visibleOnly && test.hidden) {
      continue;
    }

    const raw = await runner(lang, source, test.input, perTestMs);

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
    } else {
      outcome.result = {
        verdict,
        stdout: "",
        stderr: "",
        exitCode: raw.exitCode,
        compileMs: raw.compileMs,
        runMs: raw.runMs,
        timedOut: raw.timedOut,
        diagnostics: undefined,
      };
    }

    outcomes.push(outcome);
    options.onProgress?.(outcome);

    if (!passed && !options.all) {
      break;
    }
  }

  return outcomes;
}
