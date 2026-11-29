"use client";

import { useState } from "react";
import { Mochi } from "@/components/mascot/Mochi";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Question } from "@/lib/content/schema";
import { hintCard, MAX_HINT_LEVEL, nextHintLevel } from "@/lib/tutor/hints";

const STEPS = ["Read", "Think", "Code"] as const;

/**
 * Tutor pane — Phase 3 static mode. When the LLM engine is unavailable (no
 * WebGPU / model not downloaded / declined), the pane renders the hint ladder
 * verbatim from the question JSON, one card at a time, with a text-only
 * notice. It never shows a dead pane.
 */
export function TutorPane({ question }: { question: Question }) {
  const [level, setLevel] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [ended, setEnded] = useState(false);

  const nextHint = () => setLevel((l) => nextHintLevel(l));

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
              Patient · asks before telling
            </p>
          </div>
          <span className="ml-auto flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] text-muted-foreground">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-muted" />
            {revealed ? "solution shown" : ended ? "ended" : `hint ${level} of ${MAX_HINT_LEVEL}`}
          </span>
        </header>

        <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-2">
          {STEPS.map((step, i) => (
            <div
              key={step}
              className={
                "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] " +
                (i === 0 ? "bg-surface-2 text-foreground" : "text-muted-foreground")
              }
            >
              <span
                className={
                  "flex size-4 items-center justify-center rounded-full text-[10px] " +
                  (i === 0 ? "bg-accent text-primary-foreground" : "bg-surface-2")
                }
              >
                {i + 1}
              </span>
              {step}
            </div>
          ))}
        </div>

        <div className="meow-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <div className="mb-3 rounded-lg bg-surface-2 px-3 py-2 text-[11px] text-muted-foreground">
            Mochi is in text-only mode — the hint ladder works fully offline.
          </div>

          <div className="rounded-xl border border-border bg-surface-2/50 p-4">
            <div className="flex items-center gap-2">
              <Mochi variant="peek" size={20} className="text-muted-foreground" />
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                {ended ? "lesson ended" : level === 0 ? "welcome" : `hint ${level}`}
              </span>
            </div>

            <p data-tutor-card className="mt-3 text-[13px] leading-relaxed text-foreground/90">
              {ended
                ? "Great session. You can restart it any time."
                : revealed
                  ? question.solution.code.cpp.split("\n").slice(0, 12).join("\n") + "…"
                  : currentHint ??
                    "Ready when you are. What’s your first thought for this problem?"}
            </p>
          </div>
        </div>

        <div className="shrink-0 border-t border-border px-3 py-3">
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
