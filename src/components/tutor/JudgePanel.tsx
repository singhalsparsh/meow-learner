"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { ANON_USER_ID, addAttempt } from "@/lib/local/progress.repo";
import { getCode, setCode } from "@/lib/local/code.repo";
import type { Question } from "@/lib/content/schema";
import { CodeEditor } from "@/components/editor/CodeEditor";
import { Mochi } from "@/components/mascot/Mochi";
import { runTests, type RunTestsOptions } from "@/lib/runtime/judge";
import { warmWorker } from "@/lib/runtime/worker-runtime";
import type { Lang, TestOutcome, Verdict } from "@/lib/runtime/types";

const LANGS: ReadonlyArray<{ id: Lang; label: string }> = [
  { id: "python", label: "Python" },
  { id: "c", label: "C" },
  { id: "cpp", label: "C++" },
];

const LANG_STORAGE_KEY = "mow.learn.lang";

type SaveState = "idle" | "saving" | "saved";
type RunState = "idle" | "running" | "done";
type ToolchainState = "idle" | "preparing" | "ready" | "error";

interface JudgePanelProps {
  question: Question;
}

/**
 * Phase 2 judge panel: CodeMirror editor + toolbar + console. Runs tests on
 * device via the worker runtimes; records one local attempt per completed run.
 */
export function JudgePanel({ question }: JudgePanelProps) {
  const { user } = useUser();
  const userId = user?.id ?? ANON_USER_ID;

  const [lang, setLang] = useState<Lang>(() => {
    const saved = window.localStorage.getItem(`${LANG_STORAGE_KEY}.${question.slug}`);
    return saved === "python" || saved === "c" || saved === "cpp" ? saved : "python";
  });
  const [source, setSource] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [runState, setRunState] = useState<RunState>("idle");
  const [toolchain, setToolchain] = useState<Record<Lang, ToolchainState>>({
    python: "ready",
    c: "idle",
    cpp: "idle",
  });
  const [toolchainProgress, setToolchainProgress] = useState(0);
  const [outcomes, setOutcomes] = useState<TestOutcome[]>([]);
  const [activeTab, setActiveTab] = useState(0);
  const [showWhitespace, setShowWhitespace] = useState(false);
  const [overallVerdict, setOverallVerdict] = useState<Verdict | null>(null);

  // Persist per-question language choice (B3).
  useEffect(() => {
    window.localStorage.setItem(`${LANG_STORAGE_KEY}.${question.slug}`, lang);
  }, [lang, question.slug]);

  // Restore saved code for the current language; seed from starter when absent.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const saved = await getCode(userId, question.slug, lang);
      if (!cancelled) {
        setSource(saved ?? question.starterCode[lang]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, question.slug, lang, question.starterCode]);

  // Autosave (debounced ~600ms).
  useEffect(() => {
    if (runState === "running") return;
    const timer = setTimeout(() => {
      void (async () => {
        await setCode(userId, question.slug, lang, source);
        setSaveState("saved");
      })();
    }, 600);
    return () => clearTimeout(timer);
  }, [source, runState, userId, question.slug, lang]);

  const handleSourceChange = useCallback((value: string) => {
    setSource(value);
    setSaveState("saving");
  }, []);

  const ensureToolchain = useCallback(
    async (target: Lang): Promise<boolean> => {
      if (target === "python") return true;
      if (toolchain[target] === "ready") return true;
      setToolchain((prev) => ({ ...prev, [target]: "preparing" }));
      setToolchainProgress(0);
      try {
        await warmWorker(target, (value) => setToolchainProgress(value));
        setToolchain((prev) => ({ ...prev, [target]: "ready" }));
        return true;
      } catch {
        setToolchain((prev) => ({ ...prev, [target]: "error" }));
        return false;
      }
    },
    [toolchain],
  );

  const run = useCallback(
    async (all: boolean, runLang: Lang, runSource: string) => {
      if (!runSource.trim()) return;

      const ok = await ensureToolchain(runLang);
      if (!ok) return;

      setRunState("running");
      setOutcomes([]);
      setOverallVerdict(null);
      setActiveTab(0);

      const opts: RunTestsOptions = {
        all,
        onProgress: () => {
          // Not used for streaming UI in this phase; outcome list updates below.
        },
      };
      const started = performance.now();
      const results = await runTests(question, runLang, runSource, opts);
      const durationMs = Math.round(performance.now() - started);

      setOutcomes(results);
      setRunState("done");

      const verdict = aggregateVerdict(results);
      setOverallVerdict(verdict);

      await addAttempt({
        userId,
        questionId: question.slug,
        lang: runLang,
        verdict: verdict ?? "AC",
        codeHash: shortHash(runSource),
        durationMs,
        createdAt: Date.now(),
      });
    },
    [ensureToolchain, question, userId],
  );

  const reset = useCallback(() => {
    setSource(question.starterCode[lang]);
    setSaveState("saving");
  }, [lang, question.starterCode]);

  const totalCount = question.tests.length;
  const passedCount = useMemo(() => outcomes.filter((o) => o.passed).length, [outcomes]);

  const toolchainCard = toolchain[lang] === "preparing" || toolchain[lang] === "error";

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-3 py-2">
          <div role="tablist" aria-label="Language" className="flex gap-1">
            {LANGS.map((entry) => {
              const active = entry.id === lang;
              return (
                <button
                  key={entry.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setLang(entry.id)}
                  className={
                    "rounded-lg px-3 py-1 text-sm transition-colors " +
                    (active
                      ? "bg-accent text-primary-foreground"
                      : "text-muted-foreground hover:bg-surface-2 hover:text-foreground")
                  }
                >
                  {entry.label}
                </button>
              );
            })}
          </div>

          <span aria-hidden="true" className="text-border">
            |
          </span>

          <button
            type="button"
            onClick={() => void run(false, lang, source)}
            disabled={runState === "running"}
            className="rounded-lg bg-accent px-3 py-1 text-sm font-medium text-primary-foreground transition-opacity disabled:opacity-50"
          >
            Run
          </button>
          <button
            type="button"
            onClick={() => void run(true, lang, source)}
            disabled={runState === "running"}
            className="rounded-lg border border-border px-3 py-1 text-sm transition-colors hover:bg-surface-2 disabled:opacity-50"
          >
            Submit
          </button>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg px-3 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            Reset
          </button>

          <span
            className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground"
            role="status"
          >
            <span
              className={
                "size-1.5 rounded-full " +
                (saveState === "saving" ? "bg-accent" : "bg-success")
              }
            />
            {saveState === "saving" ? "saving" : "saved"}
          </span>
        </div>

        {/* Toolchain setup card */}
        {toolchainCard && (
          <div className="flex items-center gap-3 border-b border-border bg-surface-2 px-4 py-3 text-sm">
            {toolchain[lang] === "preparing" ? (
              <>
                <span className="size-3 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                <span>
                  Preparing the {lang === "cpp" ? "C++" : "C"} compiler ·{" "}
                  {toolchainProgress > 0
                    ? `${Math.round(toolchainProgress * 100)}%`
                    : "once"}{" "}
                  · first run only
                </span>
              </>
            ) : (
              <>
                <span className="text-danger">Compiler setup failed.</span>
                <button
                  type="button"
                  onClick={() => void ensureToolchain(lang)}
                  className="ml-auto rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface"
                >
                  Retry
                </button>
              </>
            )}
          </div>
        )}

        {/* Editor */}
        <div className="h-[340px] lg:h-[420px]">
          <CodeEditor
            lang={lang}
            value={source}
            onChange={handleSourceChange}
            onRun={() => void run(false, lang, source)}
          />
        </div>
      </div>

      {/* Console */}
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
          <span className="text-sm font-medium">Console</span>
          {runState === "done" && (
            <span className="ml-auto flex items-center gap-2 text-xs">
              <span className="text-success">{passedCount}/{totalCount} passed</span>
              {overallVerdict && <VerdictChip verdict={overallVerdict} />}
            </span>
          )}
          {runState === "running" && <span className="ml-auto text-xs text-muted-foreground">running…</span>}
        </div>

        {runState === "idle" && (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            Run the visible tests, or Submit all {totalCount} tests.
          </p>
        )}

        {runState !== "idle" && outcomes.length === 0 && runState === "running" && (
          <p className="px-4 py-6 text-sm text-muted-foreground">Preparing…</p>
        )}

        {runState === "done" && outcomes.length > 0 && (
          <>
            <div role="tablist" aria-label="Tests" className="flex flex-wrap gap-1 px-3 py-2">
              {outcomes.map((outcome, index) => (
                <button
                  key={outcome.testId}
                  role="tab"
                  aria-selected={index === activeTab}
                  onClick={() => setActiveTab(index)}
                  className={
                    "rounded-lg px-2.5 py-1 text-xs transition-colors " +
                    (index === activeTab
                      ? "bg-surface-2 text-foreground"
                      : "text-muted-foreground hover:text-foreground")
                  }
                >
                  {outcome.hidden ? `Hidden ${hiddenIndex(outcomes, index) + 1}` : `Testcase ${index + 1}`}
                </button>
              ))}
            </div>
            <TestDetail outcome={outcomes[activeTab]!} showWhitespace={showWhitespace} />
            <div className="flex items-center justify-between border-t border-border px-4 py-2 text-xs text-muted-foreground">
              <span>
                compile {outcomes[activeTab]!.result.compileMs}ms · run {outcomes[activeTab]!.result.runMs}ms
              </span>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showWhitespace}
                  onChange={(e) => setShowWhitespace(e.target.checked)}
                  className="accent-[--accent]"
                />
                show whitespace
              </label>
            </div>
          </>
        )}
      </div>

      {/* Mochi disabled strip */}
      <div className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4">
        <Mochi variant="curl" size={40} className="mt-1 shrink-0 text-accent" />
        <div>
          <p className="text-sm font-semibold">Mochi joins you in the next update</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Mentor feedback, voice and hints arrive later — the editor and judge work now.
          </p>
        </div>
      </div>
    </div>
  );
}

function VerdictChip({ verdict }: { verdict: Verdict }) {
  const styles: Record<Verdict, string> = {
    AC: "bg-success/15 text-success",
    WA: "bg-accent-2/15 text-accent-2",
    TLE: "bg-muted text-muted-foreground",
    RTE: "bg-muted text-muted-foreground",
    CE: "bg-danger/15 text-danger",
    MLE: "bg-danger/15 text-danger",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${styles[verdict]}`}>
      {verdict}
    </span>
  );
}

function hiddenIndex(outcomes: TestOutcome[], index: number): number {
  let hidden = 0;
  for (let i = 0; i < index; i++) {
    if (outcomes[i]!.hidden) hidden++;
  }
  return hidden;
}

function TestDetail({ outcome, showWhitespace }: { outcome: TestOutcome; showWhitespace: boolean }) {
  const { result } = outcome;
  const visible = !outcome.hidden;
  const show = (s: string) => (showWhitespace ? s.replace(/ /g, "·").replace(/\n/g, "␊\n") : s);

  return (
    <div className="max-h-[220px] space-y-2 overflow-auto px-4 py-3 text-sm">
      <div className="flex items-center gap-2">
        <VerdictChip verdict={result.verdict} />
        {result.timedOut && (
          <span className="text-xs text-muted-foreground">
            stopped after {(result.runMs / 1000).toFixed(1)}s
          </span>
        )}
      </div>

      {result.verdict === "CE" && result.diagnostics && (
        <pre className="rounded-lg bg-surface-2 p-3 font-mono text-xs leading-relaxed">
          {result.diagnostics}
        </pre>
      )}

      {result.verdict === "WA" && visible && outcome.expected !== undefined && outcome.actual !== undefined && (
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-muted-foreground">expected</p>
            <pre className="mt-1 rounded-lg bg-surface-2 p-2 font-mono text-xs">{show(outcome.expected)}</pre>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">actual</p>
            <pre className="mt-1 rounded-lg bg-surface-2 p-2 font-mono text-xs">{show(outcome.actual)}</pre>
          </div>
        </div>
      )}

      {result.verdict === "RTE" && result.stderr && (
        <pre className="rounded-lg bg-surface-2 p-3 font-mono text-xs leading-relaxed text-danger">
          {result.stderr}
        </pre>
      )}

      {outcome.hidden && (
        <p className="text-xs text-muted-foreground">Hidden test — result only.</p>
      )}
    </div>
  );
}

function aggregateVerdict(outcomes: TestOutcome[]): Verdict | null {
  if (outcomes.length === 0) return null;
  if (outcomes.every((o) => o.passed)) return "AC";
  const firstFail = outcomes.find((o) => !o.passed);
  return firstFail?.result.verdict ?? "WA";
}

function shortHash(source: string): string {
  let h = 2166136261;
  for (let i = 0; i < source.length; i++) {
    h ^= source.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}
