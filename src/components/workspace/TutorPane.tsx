"use client";

import { useRef, useState } from "react";
import { Mochi } from "@/components/mascot/Mochi";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Question } from "@/lib/content/schema";
import { hintCard, MAX_HINT_LEVEL, nextHintLevel } from "@/lib/tutor/hints";
import { route } from "@/lib/tutor/router";
import { createSession, executeIntent, type TutorSession } from "@/lib/tutor/tools";
import { guardReply, SAFE_CARD } from "@/lib/tutor/leak-guard";
import { SYSTEM_PROMPT, OUTPUT_LIMITS } from "@/lib/tutor/prompts";
import { ensureEngine, EngineUnavailable, type EngineProgress, type LLMChatMessage } from "@/lib/llm/engine";
import { detectDeviceProfile, persistMode, requestPersistentStorage, resolveDeviceTier, type TutorMode } from "@/lib/llm/deviceTier";

const MODEL_INTENTS = new Set([
  "chit_chat",
  "user_asks_concept",
  "user_asks_why",
  "verdict_arrived",
  "user_is_stuck",
]);

export function TutorPane({ question }: { question: Question }) {
  const [mode, setMode] = useState<TutorMode>(() => resolveDeviceTier().mode);
  const engineRef = useRef<Awaited<ReturnType<typeof ensureEngine>> | null>(null);

  const [level, setLevel] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [ended, setEnded] = useState(false);
  const [turns, setTurns] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [engineError, setEngineError] = useState<string | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [gpuAvailable] = useState(() => detectDeviceProfile().gpu);

  const [loadState, setLoadState] = useState<{
    phase: "idle" | "loading";
    progress: number;
    loadedBytes: number;
    totalBytes: number;
    speedBps: number;
  }>({ phase: "idle", progress: 0, loadedBytes: 0, totalBytes: 0, speedBps: 0 });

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
      persistMode("llm");
      setMode("llm");
    } catch (error) {
      setEngineError(error instanceof EngineUnavailable ? error.message : String(error));
    } finally {
      setBusy(false);
      setLoadState((w) => ({ ...w, phase: "idle" }));
    }
  };

  const fallbackStatic = () => {
    persistMode("static");
    setMode("static");
  };

  const pushAssistant = (content: string) => {
    setTurns((t) => [...t, { role: "assistant", content }]);
  };

  const handleIntent = async (text: string, session: TutorSession) => {
    const decision = route({
      question,
      userText: text,
      hintLevel: session.hintLevel,
      stuckMs: 0,
      verdict: null,
      isFirstTurn: turns.length === 0 && session.hintLevel === 0,
    });

    if (MODEL_INTENTS.has(decision.intent) && mode === "llm") {
      try {
        if (!engineRef.current) engineRef.current = await ensureEngine();
        // Fast path: chat/concept turns don't need the full problem context —
        // a short persona + last two turns keeps prefill small (much faster
        // first token).
        const recent = turns
          .slice(-2)
          .map((t) => `${t.role === "user" ? "Student" : "Mochi"}: ${t.content}`)
          .join("\n");
        const prompt = `${SYSTEM_PROMPT}\n\n${recent}\nStudent: ${text}\nMochi:`;
        setLiveText("");
        const reply = await engineRef.current.generate(
          [{ role: "user", content: prompt }] as LLMChatMessage[],
          { ...OUTPUT_LIMITS, stop: [...OUTPUT_LIMITS.stop] },
          (delta) => setLiveText((t) => t + delta),
        );
        const guarded = guardReply(reply, [], revealed);
        pushAssistant(guarded.blocked ? (guarded.safeCard ?? SAFE_CARD) : reply.trim());
        setLiveText("");
        return;
      } catch (error) {
        setLiveText("");
        if (error instanceof EngineUnavailable) fallbackStatic();
        // fall through to deterministic tool
      }
    }

    const result = executeIntent(decision.intent, {
      question,
      session,
      verdict: null,
      userText: text,
      lang: "cpp",
    });
    setLevel(result.session.hintLevel);
    pushAssistant(result.reply);
    if (result.card === "confirm-solution") setConfirming(true);
    if (result.card === "solution") setRevealed(true);
    if (result.card === "end") setEnded(true);
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || busy || ended) return;
    setDraft("");
    setTurns((t) => [...t, { role: "user", content: text }]);
    setBusy(true);
    try {
      await handleIntent(text, { ...createSession(), hintLevel: level, revealConfirmed: revealed });
    } finally {
      setBusy(false);
    }
  };

  const nextHint = async () => {
    const next = nextHintLevel(level);
    await handleIntent("i need a hint", { ...createSession(), hintLevel: level, revealConfirmed: revealed });
    setLevel((l) => Math.max(l, next));
  };

  const askReveal = () => {
    if (confirming) {
      setRevealed(true);
      setConfirming(false);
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
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-4">
          <Mochi variant="curl" size={28} className="shrink-0 text-accent" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Mochi</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {engineReady ? "model ready" : mode === "llm" ? "loading model…" : "text-only mode"}
            </p>
          </div>
          <span className="ml-auto flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] text-muted-foreground">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-muted" />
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
              {engineError && (
                <p className="mt-2 text-xs text-accent">{engineError}</p>
              )}
            </div>
          )}

          {mode === "static" && (
            <div className="mb-3 rounded-lg bg-surface-2 px-3 py-2 text-[11px] text-muted-foreground">
              Mochi is in text-only mode — the hint ladder works fully offline.
            </div>
          )}

          {busy && mode === "llm" && (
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

          <div className="rounded-xl border border-border bg-surface-2/50 p-4">
            <div className="flex items-center gap-2">
              <Mochi variant="peek" size={20} className="text-muted-foreground" />
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                {ended ? "lesson ended" : level === 0 ? "welcome" : `hint ${level}`}
              </span>
            </div>
            {ended ? (
              <p data-tutor-card className="mt-3 text-[13px] leading-relaxed text-foreground/90">
                Great session. You can restart it any time.
              </p>
            ) : revealed ? (
              <RevealedSolution code={question.solution.code.cpp} />
            ) : turns.length === 0 ? (
              <p data-tutor-card className="mt-3 text-[13px] leading-relaxed text-foreground/90">
                {currentHint ?? "Ready when you are. What’s your first thought for this problem?"}
              </p>
            ) : null}
          </div>
        </div>

        <div className="shrink-0 border-t border-border px-3 py-3">
          {mode === "llm" && engineReady && !gpuAvailable && (
            <div className="mb-2 rounded-lg bg-surface-2 px-3 py-2 text-[11px] text-muted-foreground">
              WebGPU not detected — running on CPU (slow). Enable WebGPU in your browser for fast replies.
            </div>
          )}

          {mode === "llm" && engineReady && (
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
              onClick={() => void nextHint()}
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

const SOLUTION_MAX_LINES = 14;

function RevealedSolution({ code }: { code: string }) {
  const lines = code.replace(/\n$/, "").split("\n");
  const truncated = lines.length > SOLUTION_MAX_LINES;
  const visible = truncated ? lines.slice(0, SOLUTION_MAX_LINES) : lines;

  return (
    <div data-tutor-card data-tutor-solution className="mt-3 overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
          solution
        </span>
        <span className="text-[11px] text-muted-foreground">C++ · reference implementation</span>
      </div>
      <div className="max-h-80 overflow-auto">
        <pre className="p-3 font-mono text-xs leading-relaxed text-foreground/90">
          {visible.map((line, i) => (
            <div key={i} className="flex">
              <span className="w-6 shrink-0 select-none text-right text-muted/60">{i + 1}</span>
              <span className="whitespace-pre pl-3">{line || " "}</span>
            </div>
          ))}
        </pre>
      </div>
      {truncated && (
        <div className="border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground">
          … solution truncated — switch to the editor to keep working on it.
        </div>
      )}
    </div>
  );
}
