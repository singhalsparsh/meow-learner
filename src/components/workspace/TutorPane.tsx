"use client";

import { useEffect, useRef, useState } from "react";
import { Mochi } from "@/components/mascot/Mochi";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Question } from "@/lib/content/schema";
import { hintCard, MAX_HINT_LEVEL, nextHintLevel } from "@/lib/tutor/hints";
import { assembleContext } from "@/lib/tutor/context";
import { guardReply, SAFE_CARD } from "@/lib/tutor/leak-guard";
import { SYSTEM_PROMPT, OUTPUT_LIMITS } from "@/lib/tutor/prompts";
import { ensureEngine, EngineUnavailable, type EngineProgress, type LLMChatMessage } from "@/lib/llm/engine";
import type { Lang } from "@/lib/runtime/types";
import { detectDeviceProfile, persistMode, requestPersistentStorage, resolveDeviceTier, type TutorMode } from "@/lib/llm/deviceTier";
import { useJudgeStore } from "@/stores/judge";
import { useSessionStore } from "@/stores/session";

const TUTOR_REV = "r11";

export function TutorPane({ question }: { question: Question }) {
  const [mode, setMode] = useState<TutorMode>(() => resolveDeviceTier().mode);
  const engineRef = useRef<Awaited<ReturnType<typeof ensureEngine>> | null>(null);
  const [gpuAvailable] = useState(() => detectDeviceProfile().gpu);

  const [level, setLevel] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [revealedSource, setRevealedSource] = useState("");
  const [ended, setEnded] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [turns, setTurns] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [tokPerSec, setTokPerSec] = useState<number | null>(null);
  const [modelName, setModelName] = useState<string | null>(null);
  const liveRef = useRef("");
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleFlush = () => {
    if (flushTimer.current) return;
    flushTimer.current = setTimeout(() => {
      setLiveText(liveRef.current);
      flushTimer.current = null;
    }, 60);
  };

  const [loadState, setLoadState] = useState<{
    phase: "idle" | "loading";
    progress: number;
    loadedBytes: number;
    totalBytes: number;
    speedBps: number;
  }>({ phase: "idle", progress: 0, loadedBytes: 0, totalBytes: 0, speedBps: 0 });

  const snapshot = useJudgeStore((s) => s.snapshot);
  const outcomes = useJudgeStore((s) => s.outcomes);
  const propose = useJudgeStore((s) => s.propose);

  const editorPrefs = (() => {
    try {
      const lang = window.localStorage.getItem(`mow.learn.lang.${question.slug}`);
      const mode = window.localStorage.getItem(`mow.learn.starterMode.${question.slug}`);
      return {
        lang: lang === "c" || lang === "cpp" ? lang : null,
        mode: mode === "raw" || mode === "leetcode" ? mode : null,
      };
    } catch {
      return { lang: null, mode: null };
    }
  })();

  const revealSolution = () => {
    const prefsLang = editorPrefs.lang;
    const targetLang: Lang = snapshot.lang ?? (prefsLang === "c" ? "c" : "cpp");
    const useLeet = (snapshot.mode ?? editorPrefs.mode) === "leetcode";
    const src = useLeet
      ? (question.solutionLeet?.[targetLang] ?? question.solution.code[targetLang] ?? "")
      : (question.solution.code[targetLang] ?? "");
    setRevealedSource(src);
    propose({ lang: targetLang, source: src });
  };
  const tutorSelection = useSessionStore((s) => s.tutorSelection);
  const clearTutorSelection = useSessionStore((s) => s.clearTutorSelection);
  const lastOutcome = outcomes.length > 0 ? outcomes[outcomes.length - 1]! : null;

  const pushAssistant = (content: string) => {
    setTurns((t) => [...t, { role: "assistant", content }]);
  };

  const wake = async () => {
    setBusy(true);
    setEngineError(null);
    setLoadState((w) => ({ ...w, phase: "loading", progress: 0 }));
    try {
      await requestPersistentStorage();
      engineRef.current = await ensureEngine({
        onProgress: (p: EngineProgress) =>
          setLoadState((w) => ({
            ...w,
            progress: p.progress,
            loadedBytes: p.loadedBytes,
            totalBytes: p.totalBytes,
            speedBps: p.speedBps,
          })),
      });
      setEngineReady(true);
      setModelName(engineRef.current.modelId);
      persistMode("llm");
      setMode("llm");
    } catch (error) {
      setEngineError(error instanceof EngineUnavailable ? error.message : String(error));
    } finally {
      setBusy(false);
      setLoadState((w) => ({ ...w, phase: "idle" }));
    }
  };

  const codeExcerpt = snapshot.source.split("\n").slice(0, 40).join("\n");

  const respondWithModel = async (text: string) => {
    if (simpleRef.current) {
      pushAssistant(
        "Simple mode is on — Mochi runs without AI or voice. Use the hint, reveal, and judge controls.",
      );
      return;
    }
    const codeAsk =
      /(?:write|give|show|need|want|ask|can you|please).{0,18}(?:solution|code)|^solution(?: please)?$|^code(?: please)?$|implement|^code$/i.test(
        text,
      );
    if (codeAsk) {
      setRevealed(true);
      setConfirming(false);
      revealSolution();
      pushAssistant("Reference implementation sent to your editor.");
      return;
    }

    if (!engineRef.current) {
      try {
        engineRef.current = await ensureEngine();
      } catch (error) {
        setEngineError(error instanceof EngineUnavailable ? error.message : String(error));
        pushAssistant(`Model not loaded — tap "Wake Mochi" to enable AI replies.`);
        return;
      }
    }

    const context = assembleContext({
      question,
      hintLevel: level,
      lastTurns: turns.slice(-2),
      codeExcerpt,
      verdict: lastOutcome
        ? { verdict: lastOutcome.result.verdict, testId: lastOutcome.testId }
        : null,
    });
    const directive = classifyPrompt(text);
    const solLang = snapshot.lang ?? editorPrefs.lang ?? "cpp";
    const langNote = `The student is coding in ${solLang === "cpp" ? "C++" : "C"} — answer in that language.`;
    const prompt = `${SYSTEM_PROMPT}\n\n${directive}\n${langNote}\n\nUse the exact problem, tests, and code below — answer regarding THIS problem.\n\n${context}\n\nStudent: ${text}\nMochi:`;

    setLiveText("");
    liveRef.current = "";
    const started = performance.now();
    let chars = 0;
    try {
      const reply = await engineRef.current.generate(
        [{ role: "user", content: prompt }] as LLMChatMessage[],
        { ...OUTPUT_LIMITS, stop: [...OUTPUT_LIMITS.stop] },
        (delta) => {
          chars += delta.length;
          liveRef.current += delta;
          scheduleFlush();
        },
      );
      const elapsed = (performance.now() - started) / 1000;
      const replyTrimmed = reply.trim();
      const tokenCount = Math.max(1, Math.ceil((chars || replyTrimmed.length) / 4));
      if (elapsed > 0.05) {
        setTokPerSec(tokenCount / elapsed);
      }
      // Guard against the small model echoing the student verbatim or the
      // persona intro boilerplate.
      const cleaned = cleanReply(replyTrimmed);
      if (text.trim().length > 3 && cleaned.toLowerCase() === text.trim().toLowerCase()) {
        pushAssistant("I’m here — tell me what exactly you’re stuck on.");
        setLiveText("");
        liveRef.current = "";
        return;
      }
      const guarded = guardReply(cleaned, [], revealed);
      pushAssistant(guarded.blocked ? (guarded.safeCard ?? SAFE_CARD) : cleaned);
      setLiveText("");
      liveRef.current = "";
    } catch (error) {
      setLiveText("");
      if (error instanceof EngineUnavailable) {
        setEngineError(error.message);
        pushAssistant(`Model not loaded — tap "Wake Mochi" to enable AI replies.`);
      } else {
        pushAssistant(`Something went wrong: ${String(error)}`);
      }
    }
  };

  const simpleRef = useRef(false);
  const [simple] = useState(() => {
    try {
      return window.localStorage.getItem("mow.mode") === "simple";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    simpleRef.current = simple;
  }, [simple]);

  const prevSlugRef = useRef(question.slug);
  useEffect(() => {
    if (prevSlugRef.current === question.slug) return;
    prevSlugRef.current = question.slug;
    window.setTimeout(() => {
      setLevel(0);
      setConfirming(false);
      setRevealed(false);
      setRevealedSource("");
      setEnded(false);
      setTurns([]);
      setLiveText("");
      liveRef.current = "";
    }, 0);
  }, [question.slug]);

  const handledSelectionRef = useRef<string | null>(null);
  useEffect(() => {
    if (!tutorSelection || handledSelectionRef.current === tutorSelection) return;
    handledSelectionRef.current = tutorSelection;
    const ask = `About this selected code — explain it or point out problems:\n${tutorSelection.slice(0, 800)}`;
    window.setTimeout(() => {
      setTurns((t) => [...t, { role: "user", content: ask }]);
      setBusy(true);
      void respondWithModel(ask).finally(() => setBusy(false));
    }, 0);
    clearTutorSelection();
  }, [tutorSelection, clearTutorSelection]);

  const send = async () => {
    const text = draft.trim();
    if (!text || busy || ended || !engineReady) return;
    setDraft("");
    setTurns((t) => [...t, { role: "user", content: text }]);
    setBusy(true);
    try {
      await respondWithModel(text);
    } finally {
      setBusy(false);
    }
  };

  const nextHint = () => {
    if (ended) return;
    const next = nextHintLevel(level);
    setLevel(next);
    const text = hintCard(question, next);
    pushAssistant(text ?? "That’s all the hints I have — try the next step on your own.");
  };

  const askReveal = () => {
    if (confirming) {
      setRevealed(true);
      setConfirming(false);
      revealSolution();
    } else {
      setConfirming(true);
    }
  };

  const endLesson = () => {
    setEnded(true);
    setLevel(0);
    setConfirming(false);
    setRevealed(false);
    setTurns([]);
  };

  const currentHint = level > 0 ? hintCard(question, level) : null;

  return (
    <TooltipProvider>
      <div data-tutor className="flex h-full min-h-0 flex-col">
        <header className="liquid-glass flex h-14 shrink-0 items-center gap-3 border-b border-border px-4">
          <Mochi variant="curl" size={28} className="shrink-0 text-accent" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Mochi</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {engineReady
                ? `model: ${shortModelName(modelName ?? "mochi-v1")} · ${
                    tokPerSec !== null ? `${Math.round(tokPerSec)} tok/s` : ""
                  }`.trim()
                : mode === "llm"
                  ? `loading model… · ${TUTOR_REV}`
                  : `text-only mode · ${TUTOR_REV}`}
            </p>
          </div>
          <span className="ml-auto flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] text-muted-foreground">
            <span
              aria-hidden="true"
              className={
                "size-1.5 rounded-full " +
                (engineReady ? "bg-success" : mode === "llm" ? "bg-accent" : "bg-muted")
              }
            />
            {revealed ? "solution shown" : ended ? "ended" : `hint ${level} of ${MAX_HINT_LEVEL}`}
          </span>
        </header>

        <div className="meow-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {!engineReady && (
            <div className="mb-3 rounded-xl border border-border bg-surface p-4" data-tutor-wake-card>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-medium text-foreground">Local AI model not loaded</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    Wake Mochi · ~380 MB · once · runs fully on this device
                  </div>
                </div>
                <button
                  type="button"
                  data-tutor-wake
                  disabled={busy}
                  onClick={() => void wake()}
                  className="relative shrink-0 overflow-hidden rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
                  style={
                    loadState.phase === "loading"
                      ? {
                          background: `linear-gradient(90deg, color-mix(in srgb, var(--accent) 70%, transparent) ${Math.round(loadState.progress * 100)}%, var(--accent) ${Math.round(loadState.progress * 100)}%)`,
                        }
                      : undefined
                  }
                >
                  <span className="relative z-10">
                    {loadState.phase === "loading"
                      ? `${Math.round(loadState.progress * 100)}%`
                      : busy
                        ? "Loading…"
                        : "Wake Mochi"}
                  </span>
                </button>
              </div>
              {loadState.phase === "loading" && (
                <div className="mt-1.5 text-[11px] text-muted-foreground">
                  {loadState.speedBps > 0 && `${(loadState.speedBps / 1048576).toFixed(1)} MB/s · `}
                  {(loadState.loadedBytes / 1048576).toFixed(1)} MB
                  {loadState.totalBytes > 0 ? ` of ${(loadState.totalBytes / 1048576).toFixed(1)} MB` : ""}
                </div>
              )}
              {engineError && <p className="mt-2 text-xs text-accent">{engineError}</p>}
            </div>
          )}

          {engineReady && !gpuAvailable && (
            <div className="mb-3 rounded-lg border border-accent/40 bg-surface-2 px-3 py-2 text-[11px] text-muted-foreground">
              ⚠ WebGPU is OFF — the model is running on CPU (~1–2 tok/s). To use your RTX 3050: open{" "}
              <code className="rounded bg-surface px-1">chrome://flags/#enable-unsafe-webgpu</code>, enable it, and relaunch.
            </div>
          )}

          {busy && (
            <div className="mb-2 flex items-start gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-[13px] text-muted-foreground">
              <span className="mt-1 size-2 shrink-0 animate-pulse rounded-full bg-accent" />
              <span className="whitespace-pre-wrap">{liveText || "Mochi is thinking…"}</span>
            </div>
          )}

          {turns.map((turn, i) => (
            <div
              key={i}
              className={
                "mb-2 rounded-xl px-3 py-2 text-[13px] leading-relaxed " +
                (turn.role === "user"
                  ? "ml-8 bg-surface-2 text-foreground"
                  : "mr-8 border border-border bg-surface text-foreground/90")
              }
            >
              {turn.content}
            </div>
          ))}

          {ended ? (
            <p data-tutor-card className="mt-3 text-[13px] leading-relaxed text-foreground/90">
              Great session. You can restart it any time.
            </p>
          ) : revealed ? (
            <RevealedSolution code={revealedSource || question.solution.code.cpp} />
          ) : turns.length === 0 ? (
            <p data-tutor-card className="mt-3 text-[13px] leading-relaxed text-foreground/90">
              {currentHint ?? "Ready when you are. What’s your first thought for this problem?"}
            </p>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-border px-3 py-3">
          {engineReady && (
            <div className="mb-3 flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void send();
                }}
                placeholder="Ask Mochi anything…"
                data-tutor-input
                className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              />
              <button
                type="button"
                onClick={() => void send()}
                disabled={busy || ended}
                data-tutor-send
                className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                ➤
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-tutor-next-hint
              onClick={nextHint}
              disabled={ended || level >= MAX_HINT_LEVEL}
              className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {level === 0 ? "Start / next hint" : `Next hint (${Math.min(level + 1, MAX_HINT_LEVEL)})`}
            </button>
            {!revealed && (
              <button
                type="button"
                data-tutor-reveal
                onClick={askReveal}
                disabled={ended}
                className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground transition-colors hover:bg-surface-2 disabled:opacity-40"
              >
                {confirming ? "Confirm reveal" : "Reveal solution"}
              </button>
            )}
            <button
              type="button"
              data-tutor-end
              onClick={endLesson}
              className="ml-auto rounded-lg border border-border/60 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              End lesson
            </button>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}

function shortModelName(id: string): string {
  if (id.includes("Qwen3.5-2B")) return "Mochi v1 2B";
  return "Mochi v1";
}

function classifyPrompt(text: string): string {
  const t = text.toLowerCase();
  if (/brute|naive|simple approach/.test(t)) {
    return "Focus on explaining the brute-force / naive approach first, then the better one.";
  }
  if (/edge case|empty input|null input|negative numbers|large input/.test(t)) {
    return "Cover the relevant edge cases explicitly.";
  }
  if (/test case|generate.*test|provide a test|test karo/.test(t)) {
    return "Provide concrete test cases (with expected outputs) the student can run.";
  }
  if (/complexity|time complexity|space complexity|big o|o\(/.test(t)) {
    return "Answer with a clear time/space complexity analysis.";
  }
  if (/debug|fix|error|bug|tle|wrong answer|off-by-one|line \d+|crash/.test(t)) {
    return "Treat this as a debugging request: inspect the student's code, find the bug, and explain it.";
  }
  if (/explain|what is|difference|how does|kadane|dp|dynamic programming|recursion|two pointer|bfs|dfs|heap|stack|queue/.test(t)) {
    return "Explain the concept clearly with a short concrete example.";
  }
  return "Answer directly and specifically for this exact problem and code.";
}

function cleanReply(reply: string): string {
  const withoutThink = reply.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const lines = withoutThink.split("\n").filter(Boolean);
  const kept = lines.filter((line, i) => {
    if (i > 2) return true;
    const l = line.toLowerCase();
    if (l.includes("mochi") && (l.includes("tutor") || l.includes("here to help"))) return false;
    return true;
  });
  const out = kept.join(" ").replace(/\s+/g, " ").trim();
  if (out) return out;
  return "I’m here — what specifically are you stuck on?";
}

function RevealedSolution({ code }: { code: string }) {
  const lines = code.replace(/\n$/, "").split("\n");

  return (
    <div data-tutor-card data-tutor-solution className="mt-3 overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
          solution
        </span>
        <span className="text-[11px] text-muted-foreground">reference implementation · full</span>
      </div>
      <div className="max-h-96 overflow-auto">
        <pre className="p-3 font-mono text-xs leading-relaxed text-foreground/90">
          {lines.map((line, i) => (
            <div key={i} className="flex">
              <span className="w-6 shrink-0 select-none text-right text-muted/60">{i + 1}</span>
              <span className="whitespace-pre pl-3">{line || " "}</span>
            </div>
          ))}
        </pre>
      </div>
    </div>
  );
}
