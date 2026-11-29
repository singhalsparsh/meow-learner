import type { Question } from "@/lib/content/schema";
import { compareOutput } from "./comparator";
import type { Lang, TestOutcome } from "./types";
import { resolveVerdict } from "./verdict";
import { runInWorker, type PreparedRun, type RawRun } from "./worker-runtime";

/**
 * Judge orchestration (B2/B4). Runs tests sequentially; stops after the first
 * failure unless `all` is set; caps run wall time at 20 s (compile is charged
 * separately, see Defect 1); reports each test via `onProgress`. Hidden tests
 * only ever carry pass/fail + verdict — inputs, expected, actual stdout/stderr
 * and diagnostics are stripped here, never in the view.
 *
 * The compile step is a `prepared` artifact from prepareInWorker: compile time
 * is never charged to the per-test run limit, and a compile failure (diagnostics
 * or budget timeout) is CE — never TLE.
 *
 * ioMode 'function' questions need the function harness, which is Phase 5 —
 * we refuse loudly rather than crash.
 */
export interface RunTestsOptions {
  all?: boolean;
  /** Run only the visible (non-hidden) tests — used by "Run". */
  visibleOnly?: boolean;
  /** The compile-once artifact (prepareInWorker result). */
  prepared?: PreparedRun;
  onProgress?: (outcome: TestOutcome) => void;
  /** Injectable runner (used by tests; defaults to the real worker runtime). */
  runner?: (lang: Lang, compiledId: string, stdin: string, timeMs: number) => Promise<RawRun>;
}

const TOTAL_RUN_WALL_TIME_MS = 20_000;

function compileErrorOutcome(testId: string, hidden: boolean, prepared: PreparedRun): TestOutcome {
  const result = {
    verdict: "CE" as const,
    stdout: "",
    stderr: "",
    exitCode: null as number | null,
    compileMs: prepared.compileMs,
    runMs: 0,
    timedOut: false,
    diagnostics: prepared.error ?? prepared.diagnostics ?? "Compilation failed",
  };
  const outcome: TestOutcome = { testId, hidden, result, passed: false };
  if (!hidden) {
    outcome.expected = "";
    outcome.actual = "";
  }
  return outcome;
}

export async function runTests(
  question: Question,
  lang: Lang,
  source: string,
  options: RunTestsOptions = {},
): Promise<TestOutcome[]> {
  if (question.ioMode === "function") {
    throw new Error("This question needs the function harness, coming in Phase 5.");
  }

  const compiledId = options.prepared?.compiledId ?? "";
  const compileFailed = Boolean(options.prepared?.error || options.prepared?.diagnostics);

  const outcomes: TestOutcome[] = [];
  const wallStart = Date.now();
  const perTestMs = question.limits?.timeMs ?? 5000;
  const runner: NonNullable<RunTestsOptions["runner"]> =
    options.runner ??
    (async (lang2, compiledId2, stdin, timeMs) =>
      runInWorker(lang2, compiledId2, stdin, timeMs));

  for (const test of question.tests) {
    if (Date.now() - wallStart > TOTAL_RUN_WALL_TIME_MS) {
      break;
    }
    if (options.visibleOnly && test.hidden) {
      continue;
    }

    if (compileFailed) {
      const outcome = compileErrorOutcome(test.id, test.hidden, options.prepared!);
      outcomes.push(outcome);
      options.onProgress?.(outcome);
      if (!options.all) break;
      continue;
    }

    const raw = await runner(lang, compiledId, test.input, perTestMs);

    const actualOutput = raw.stdout ?? "";
    const expectedOutput = test.expected ?? "";
    const mismatch = !compareOutput(actualOutput, expectedOutput, test.comparator);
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
      outcome.expected = expectedOutput;
      outcome.actual = actualOutput;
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
