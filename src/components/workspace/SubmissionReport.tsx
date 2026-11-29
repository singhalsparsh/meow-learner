"use client";

import Link from "next/link";
import type { Question } from "@/lib/content/schema";
import { useJudgeStore } from "@/stores/judge";

const VERDICT_LABEL: Record<string, string> = {
  AC: "Accepted",
  WA: "Wrong Answer",
  TLE: "Time Limit Exceeded",
  MLE: "Memory Limit Exceeded",
  RTE: "Runtime Error",
  CE: "Compile Error",
};

export function SubmissionReport({ question }: { question: Question }) {
  const outcomes = useJudgeStore((s) => s.outcomes);
  const mode = useJudgeStore((s) => s.mode);
  const totalMs = useJudgeStore((s) => s.totalMs);
  const totalCompileMs = useJudgeStore((s) => s.totalCompileMs);
  const totalRunMs = useJudgeStore((s) => s.totalRunMs);
  const snapshot = useJudgeStore((s) => s.snapshot);

  if (outcomes.length === 0) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-xl font-semibold text-foreground">No submission yet</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Run or submit a solution for {question.title} first, then open this report.
        </p>
        <Link href={`/learn/${question.slug}`} className="mt-4 inline-block rounded-lg bg-accent px-4 py-2 text-sm font-medium text-primary-foreground">
          Back to problem
        </Link>
      </main>
    );
  }

  const total = outcomes.length;
  const passed = outcomes.filter((o) => o.passed).length;
  const score = Math.round((100 * passed) / total);
  const failed = outcomes.filter((o) => !o.passed);
  const weakCounts = failed.reduce<Record<string, number>>((acc, o) => {
    const verdict = o.result.verdict;
    acc[verdict] = (acc[verdict] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Submission report</p>
          <h1 className="text-xl font-semibold text-foreground">{question.title}</h1>
        </div>
        <Link href={`/learn/${question.slug}`} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground transition-colors hover:bg-surface-2">
          Back to problem
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Score</p>
          <p className="mt-1 text-2xl font-bold text-foreground">{score}<span className="text-sm font-normal text-muted-foreground">/100</span></p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Passed</p>
          <p className="mt-1 text-2xl font-bold text-success">{passed}<span className="text-sm font-normal text-muted-foreground">/{total}</span></p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Mode</p>
          <p className="mt-1 text-2xl font-bold text-foreground">{mode === "submit" ? "Submit" : "Run"}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Total</p>
          <p className="mt-1 text-lg font-semibold text-foreground">{(totalMs / 1000).toFixed(2)}s</p>
        </div>
      </div>

      <section className="mt-6 rounded-xl border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold text-foreground">Strengths</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-foreground/85">
          {passed > 0 ? (
            <li>You pass {passed} of {total} tests — the core logic is working.</li>
          ) : (
            <li>No test passed yet — start with the visible cases.</li>
          )}
          <li>Compile: {totalCompileMs} ms · run: {totalRunMs} ms in total.</li>
        </ul>
      </section>

      <section className="mt-6 rounded-xl border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold text-foreground">Areas to improve</h2>
        {Object.keys(weakCounts).length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">None — everything passed. Nice work!</p>
        ) : (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-foreground/85">
            {Object.entries(weakCounts).map(([verdict, count]) => (
              <li key={verdict}>
                {VERDICT_LABEL[verdict] ?? verdict} × {count}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6 overflow-hidden rounded-xl border border-border bg-surface">
        <div className="border-b border-border px-4 py-2 text-sm font-semibold text-foreground">Test results</div>
        <div className="divide-y divide-border">
          {outcomes.map((outcome) => {
            const verdict = outcome.result.verdict;
            const label = VERDICT_LABEL[verdict] ?? verdict;
            const badge =
              verdict === "AC"
                ? "bg-success/15 text-success"
                : "bg-accent/15 text-accent";
            return (
              <div key={outcome.testId} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className={"rounded-full px-2 py-0.5 text-[11px] font-medium " + badge}>{label}</span>
                <span className="text-muted-foreground">test {outcome.testId}</span>
                <span className="ml-auto font-mono text-xs text-muted-foreground">{outcome.result.timeMs ?? 0} ms</span>
              </div>
            );
          })}
        </div>
      </section>

      <p className="mt-6 text-[11px] text-muted-foreground">
        Language: {snapshot.lang === "cpp" ? "C++" : "C"} · starter: {snapshot.mode === "leetcode" ? "LeetCode" : "Raw"}
      </p>
    </main>
  );
}
