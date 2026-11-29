"use client";

import { useEffect, useState } from "react";

export type AppMode = "guided" | "text" | "simple";
const STORAGE_KEY = "mow.mode";

const OPTIONS: Array<{ id: AppMode; label: string }> = [
  { id: "guided", label: "Guided" },
  { id: "text", label: "AI text" },
  { id: "simple", label: "Simple" },
];

export function ModeToggle() {
  const [mode, setMode] = useState<AppMode>("guided");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored === "guided" || stored === "text" || stored === "simple") setMode(stored);
      } catch { /* ignore */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const select = (next: AppMode) => {
    setMode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch { /* ignore */ }
    window.dispatchEvent(new Event("mow-mode-change"));
  };

  return (
    <div className="liquid-glass flex items-center gap-0.5 rounded-full p-0.5">
      {OPTIONS.map((option) => (
        <button
          key={option.id}
          onClick={() => select(option.id)}
          className={
            "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors " +
            (mode === option.id
              ? "bg-accent/20 text-foreground"
              : "text-muted-foreground hover:text-foreground")
          }
          aria-pressed={mode === option.id}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
