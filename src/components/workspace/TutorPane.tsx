"use client";

import { Mochi } from "@/components/mascot/Mochi";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const STEPS = ["Read", "Think", "Code"] as const;

/**
 * Dormant tutor pane (Phase 2A shell). The frame is final; every interactive
 * element is disabled + aria-disabled with a tooltip — nothing looks
 * clickable-but-broken. Phase 3–4 mount the real transcript/composer here.
 */
export function TutorPane({ persona = "mochi" }: { persona?: string }) {
  return (
    <TooltipProvider>
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-4">
          <Mochi variant="curl" size={28} className="shrink-0 text-accent" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold capitalize">{persona}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              Patient · asks before telling
            </p>
          </div>
          <span className="ml-auto flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] text-muted-foreground">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-muted" />
            Offline
          </span>
        </header>

        <div
          className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-2"
          aria-describedby="tutor-steps-note"
        >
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
          <span id="tutor-steps-note" className="sr-only">
            Session steps — currently on Read.
          </span>
        </div>

        <div className="meow-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <div className="rounded-xl border border-dashed border-border bg-surface-2/50 p-4">
            <div className="flex items-center gap-2">
              <Mochi variant="peek" size={20} className="text-muted-foreground" />
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                preview
              </span>
              <span className="text-[11px] text-muted-foreground">Mochi joins you in the next update</span>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
              “Two of six passed, and the failing one is the empty array. What does your loop do when
              there’s nothing to loop over?”
            </p>
            <p className="mt-2 text-[11px] text-muted-foreground/60">
              A tutor turn will read like this — built from your hints and the live verdict.
            </p>
          </div>
        </div>

        <div className="shrink-0 border-t border-border px-3 py-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              disabled
              aria-disabled="true"
              placeholder="Ask Mochi anything…"
              className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-muted-foreground placeholder:text-muted-foreground/60"
            />
            <DisabledWithTooltip label="Microphone">
              <button
                type="button"
                disabled
                aria-disabled="true"
                aria-label="Talk to Mochi"
                className="flex size-9 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground"
              >
                🎙
              </button>
            </DisabledWithTooltip>
            <DisabledWithTooltip label="Send">
              <button
                type="button"
                disabled
                aria-disabled="true"
                aria-label="Send message"
                className="flex size-9 items-center justify-center rounded-lg bg-surface-2 text-muted-foreground"
              >
                ➤
              </button>
            </DisabledWithTooltip>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <MicMeter />
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="rounded-lg border border-danger/40 px-3 py-1.5 text-xs text-danger/70"
            >
              End session
            </button>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}

function DisabledWithTooltip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="top">
        {label} — the tutor arrives in the next update.
      </TooltipContent>
    </Tooltip>
  );
}

function MicMeter() {
  const bars = [5, 9, 6, 12, 8, 14, 10, 7];
  return (
    <div className="flex items-end gap-0.5" aria-hidden="true" title="microphone level (inactive)">
      {bars.map((height, i) => (
        <span
          key={i}
          className="w-1 rounded-sm bg-muted/60"
          style={{ height: `${height}px` }}
        />
      ))}
    </div>
  );
}
