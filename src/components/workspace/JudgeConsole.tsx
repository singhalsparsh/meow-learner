"use client";

import { useEffect, useMemo, useState } from "react";
import { useJudgeStore } from "@/stores/judge";
import type { TestOutcome } from "@/lib/runtime/types";
import { TestTabs, type ConsoleTab } from "./TestTabs";

interface JudgeConsoleProps {
  totalTests: number;
  visibleCount: number;
}

function formatMs(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(2)}s`;
}

function renderWhitespace(text: string): string {
  return (text ?? "").replace(/ /g, "·").replace(/\n/g, "¶\n");
}

function VerdictChip({ verdict }: { verdict: string }) {
  const styles: Record<string, string> = {
    AC: "text-success",
    WA: "text-accent",
    TLE: "text-muted-foreground",
    RTE: "text-accent",
    CE: "text-accent",
    MLE: "text-accent",
  };
  const icons: Record<string, string> = {
    AC: "✓",
    WA: "✗",
    TLE: "⏱",
    RTE: "⚠",
    CE: "✱",
    MLE: "⚠",
  };
  return (
    <span className={`inline-flex items-center gap-1 font-mono text-xs font-medium ${styles[verdict] ?? "text-foreground"}`}>
      <span aria-hidden="true">{icons[verdict] ?? ""}</span>
      {verdict}
    </span>
  );
}

function OutputBlock({ label, text, whitespace }: { label: string; text: string; whitespace: boolean }) {
  const safeText = text ?? "";
  if (safeText.length === 0) {
    return (
      <div className="min-w-0 flex-1">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
        <div className="font-mono text-xs text-muted-foreground/70">(empty)</div>
      </div>
    );
  }
  return (
    <div className="min-w-0 flex-1">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <pre className="whitespace-pre-wrap break-words rounded-md bg-surface-2 p-2 font-mono text-xs leading-relaxed text-foreground/90">
        {whitespace ? renderWhitespace(safeText) : safeText}
      </pre>
    </div>
  );
}

function TestResultRow({
  outcome,
  hiddenIndex,
  selected,
  onSelect,
}: {
  outcome: TestOutcome;
  hiddenIndex: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const [whitespace, setWhitespace] = useState(false);
  const { verdict, compileMs, runMs, timedOut } = outcome.result;

  const label = outcome.hidden ? `Hidden ${hiddenIndex}` : outcome.testId;

  return (
    <div className="border-b border-border/60">
      <button
        type="button"
        onClick={onSelect}
        className={`flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] transition-colors hover:bg-surface-2 ${selected ? "bg-surface-2" : ""}`}
      >
        <span className="w-16 shrink-0 font-mono text-xs text-muted-foreground">{label}</span>
        <VerdictChip verdict={verdict} />
        <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
          {timedOut ? "timed out" : formatMs(runMs)}
        </span>
      </button>

      {selected && (
        <div className="px-3 pb-3">
          {verdict === "WA" && outcome.expected !== undefined && outcome.actual !== undefined && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={whitespace}
                  onClick={() => setWhitespace((v) => !v)}
                  className="rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {whitespace ? "hide whitespace" : "show whitespace"}
                </button>
              </div>
              <div className="flex gap-3">
                <OutputBlock label="expected" text={outcome.expected} whitespace={whitespace} />
                <OutputBlock label="actual" text={outcome.actual} whitespace={whitespace} />
              </div>
            </div>
          )}

          {verdict === "CE" && outcome.result.diagnostics && (
            <div>
              <div className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">compiler</div>
              <pre className="whitespace-pre-wrap break-words rounded-md bg-surface-2 p-2 font-mono text-xs leading-relaxed">
                {outcome.result.diagnostics.split("\n").map((line, i) => (
                  <div key={i} className={i === 0 ? "font-medium text-accent" : "text-foreground/80"}>
                    {line}
                  </div>
                ))}
              </pre>
            </div>
          )}

          {verdict === "TLE" && (
            <div className="text-xs text-muted-foreground">
              <div>Stopped after {formatMs(runMs)} (hard time limit).</div>
              <div className="italic">a loop that never ends?</div>
            </div>
          )}

          {verdict === "RTE" && outcome.result.stderr && (
            <details className="text-xs">
              <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                exit code {outcome.result.exitCode ?? "?"} — show stderr
              </summary>
              <pre className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-surface-2 p-2 font-mono text-xs leading-relaxed text-foreground/80">
                {outcome.result.stderr.split("\n").slice(0, 8).join("\n")}
                {outcome.result.stderr.split("\n").length > 8 ? "\n… (collapsed)" : ""}
              </pre>
            </details>
          )}

          {(verdict === "AC" || outcome.hidden) && (
            <div className="font-mono text-xs text-muted-foreground">
              compile {formatMs(compileMs)} · run {formatMs(runMs)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function JudgeConsole({ totalTests, visibleCount }: JudgeConsoleProps) {
  const status = useJudgeStore((s) => s.status);
  const mode = useJudgeStore((s) => s.mode);
  const progressKind = useJudgeStore((s) => s.progressKind);
  const loadedBytes = useJudgeStore((s) => s.loadedBytes);
  const totalBytes = useJudgeStore((s) => s.totalBytes);
  const outcomes = useJudgeStore((s) => s.outcomes);
  const error = useJudgeStore((s) => s.error);
  const totalCompileMs = useJudgeStore((s) => s.totalCompileMs);
  const totalRunMs = useJudgeStore((s) => s.totalRunMs);
  const snapshot = useJudgeStore((s) => s.snapshot);

  const [tab, setTab] = useState<ConsoleTab>("testcases");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const safeSelectedIndex = outcomes.length === 0 ? 0 : Math.min(selectedIndex, outcomes.length - 1);

  // Indeterminate "Preparing compiler…" ticker while we have no real byte
  // progress (download progress is determinate and does not need a ticker).
  useEffect(() => {
    if ((status !== "warming" && status !== "compiling") || progressKind === "download") {
      return;
    }
    const timer = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [status, progressKind]);

  const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;

  const passedCount = useMemo(() => outcomes.filter((o) => o.passed).length, [outcomes]);

  const showSetup = (status === "warming" || status === "compiling") && snapshot.lang !== "python";
  const running = status === "running" || status === "compiling";

  const hiddenSeen = (() => {
    let n = 0;
    return (hidden: boolean) => (hidden ? ++n : n);
  })();

  const selectedOutcome = outcomes[safeSelectedIndex] ?? null;

  const copyOutput = async () => {
    if (!selectedOutcome) return;
    const text = [selectedOutcome.result.stdout, selectedOutcome.result.stderr]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // non-fatal
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {showSetup && (
        <div className="border-b border-border bg-surface px-4 py-3" data-setup-card>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium text-foreground">
                {status === "compiling"
                  ? "Compiling your code"
                  : progressKind === "download"
                    ? "Downloading compiler"
                    : "Preparing compiler"}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {status === "compiling"
                  ? "compiled once · cached · runs fully on this device"
                  : progressKind === "download" && totalBytes > 0
                    ? `${mb(loadedBytes)} of ${mb(totalBytes)} · once · cached for offline`
                    : `indeterminate · ${elapsedSec}s · cached for offline`}
              </div>
            </div>
            {progressKind === "download" && totalBytes > 0 && (
              <span className="shrink-0 font-mono text-xs text-muted-foreground">
                {Math.round((loadedBytes / totalBytes) * 100)}%
              </span>
            )}
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"
            role="progressbar"
            aria-valuenow={progressKind === "download" ? Math.round((loadedBytes / totalBytes) * 100) : undefined}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={
                progressKind === "download"
                  ? "h-full rounded-full bg-accent transition-[width] duration-150"
                  : "h-full w-full animate-pulse rounded-full bg-accent/50"
              }
              style={progressKind === "download" ? { width: `${((loadedBytes / Math.max(totalBytes, 1)) * 100).toFixed(1)}%` } : undefined}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="border-b border-border bg-surface px-4 py-2.5 text-[13px] text-accent">
          {error}
        </div>
      )}

      <TestTabs active={tab} onChange={setTab} />

      {tab === "testcases" && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {outcomes.length === 0 && !running && !showSetup && (
            <div className="px-4 py-3 text-[13px] text-muted-foreground">
              {mode === null
                ? `Run the visible tests, or Submit all ${totalTests} tests.`
                : "No tests produced a result."}
            </div>
          )}

          {outcomes.map((outcome, i) => (
            <TestResultRow
              key={i}
              outcome={outcome}
              hiddenIndex={hiddenSeen(outcome.hidden)}
              selected={safeSelectedIndex === i}
              onSelect={() => setSelectedIndex(i)}
            />
          ))}

          {running && (
            <div className="px-4 py-3 text-[13px] text-muted-foreground">
              <span className="mr-2 inline-block size-2 animate-pulse rounded-full bg-accent" />
              {status === "compiling" ? "Compiling…" : "Running…"}
            </div>
          )}

          {status === "done" && outcomes.length > 0 && (
            <div className="px-4 py-3 text-[13px]">
              <span className="font-medium text-success">
                {passedCount}/{mode === "submit" ? totalTests : visibleCount} passed
              </span>
              <span className="ml-2 text-muted-foreground">— {mode} finished</span>
            </div>
          )}

          {status === "done" && outcomes.length > 0 && (
            <div className="px-4 pb-3 font-mono text-xs text-muted-foreground">
              compile {formatMs(totalCompileMs)} · run {formatMs(totalRunMs)} · total{" "}
              {formatMs(totalCompileMs + totalRunMs)}
            </div>
          )}
        </div>
      )}

      {tab === "output" && (
        <div className="flex min-h-0 flex-1 flex-col">
          {selectedOutcome ? (
            <>
              <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                <span className="font-mono text-xs text-muted-foreground">
                  {selectedOutcome.hidden ? "Hidden" : selectedOutcome.testId}
                </span>
                <span className="ml-auto">
                  <VerdictChip verdict={selectedOutcome.result.verdict} />
                </span>
                <button
                  type="button"
                  onClick={() => void copyOutput()}
                  className="rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  copy
                </button>
              </div>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                <OutputBlock label="stdout" text={selectedOutcome.result.stdout} whitespace={false} />
                {selectedOutcome.result.stderr && (
                  <OutputBlock label="stderr" text={selectedOutcome.result.stderr} whitespace={false} />
                )}
                {selectedOutcome.hidden && (
                  <div className="text-xs text-muted-foreground">
                    Hidden test — output is not shown.
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="px-4 py-3 text-[13px] text-muted-foreground">
              Program output will appear here once a run is finished.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
