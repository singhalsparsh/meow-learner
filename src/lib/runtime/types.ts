/**
 * Judge contracts (B2 of the Phase 2 brief). Shared by the judge runtime, the
 * workers, and the UI — no other shapes cross those boundaries.
 */
export type Lang = "python" | "c" | "cpp";
export type Verdict = "AC" | "WA" | "TLE" | "RTE" | "CE" | "MLE";

export interface RunRequest {
  lang: Lang;
  source: string; // user code, already combined with harness if ioMode === 'function'
  stdin: string;
  timeMs: number; // hard kill after this
}

export interface RunResult {
  verdict: Verdict;
  stdout: string; // truncated at 64 KB with a visible marker
  stderr: string;
  exitCode: number | null;
  compileMs: number;
  runMs: number;
  timedOut: boolean;
  diagnostics?: string; // raw clang/compiler stderr for CE
}

export interface TestOutcome {
  testId: string;
  hidden: boolean;
  result: RunResult;
  expected?: string; // never populated for hidden tests
  actual?: string; // never populated for hidden tests
  passed: boolean;
}

export const SOURCE_CAP_BYTES = 64 * 1024;
export const STDOUT_CAP_BYTES = 64 * 1024;
export const STDOUT_TRUNCATE_MARKER = "\n… [output truncated at 64 KB]";
export const STDERR_CAP_BYTES = 32 * 1024;
export const STDERR_TRUNCATE_MARKER = "\n… [stderr truncated at 32 KB]";
