"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const TIMER_KEY = "mow.learn.session";

/**
 * Session chip — a purely local per-problem timer. Counts time while visible,
 * pauses on visibilitychange (tab hidden), and keeps a best-effort snapshot in
 * localStorage so a refresh doesn't silently lose the elapsed time. No server,
 * no sync.
 */
export function SessionChip() {
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(true);
  const lastTick = useRef<number>(0);

  // Hydrate the saved elapsed time without synchronously setting state in the
  // effect body (deferred via a timer to keep the render pure).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(TIMER_KEY);
        const saved = raw ? Number(raw) : 0;
        setSeconds(Number.isFinite(saved) && saved >= 0 ? saved : 0);
      } catch {
        // storage unavailable — start at zero
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Re-baseline each time the timer (re)starts so a paused gap never counts.
  useEffect(() => {
    if (running) lastTick.current = Date.now();
  }, [running]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!running) return;
      const now = Date.now();
      if (lastTick.current === 0) {
        lastTick.current = now;
        return;
      }
      const delta = Math.floor((now - lastTick.current) / 1000);
      if (delta >= 1) {
        lastTick.current = now;
        setSeconds((s) => s + delta);
      }
    }, 500);
    return () => clearInterval(interval);
  }, [running]);

  // Pause when the tab is hidden, resume when it becomes visible again.
  useEffect(() => {
    const onVis = () => {
      setRunning(document.visibilityState !== "hidden");
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(TIMER_KEY, String(seconds));
    } catch {
      // ignore
    }
  }, [seconds]);

  const reset = useCallback(() => {
    setSeconds(0);
    lastTick.current = Date.now();
  }, []);

  const fmt = (total: number) => {
    const h = String(Math.floor(total / 3600)).padStart(2, "0");
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  };

  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-2.5 py-1">
      <span className="font-mono text-xs tabular-nums text-foreground">{fmt(seconds)}</span>
      <button
        type="button"
        onClick={() => setRunning((r) => !r)}
        aria-label={running ? "Pause timer" : "Resume timer"}
        className="text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        {running ? "❚❚" : "▶"}
      </button>
      <button
        type="button"
        onClick={reset}
        aria-label="Reset timer"
        className="text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        ↺
      </button>
    </div>
  );
}
