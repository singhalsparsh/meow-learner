"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "mow.theme";

export function ThemeToggle() {
  const [light, setLight] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      let stored = false;
      try {
        stored = window.localStorage.getItem(STORAGE_KEY) === "light";
      } catch { /* ignore */ }
      setLight(stored);
      window.document.documentElement.classList.toggle("light", stored);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const toggle = () => {
    const next = !light;
    setLight(next);
    window.document.documentElement.classList.toggle("light", next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "light" : "dark");
    } catch { /* ignore */ }
  };

  return (
    <button
      onClick={toggle}
      className="fixed right-4 top-4 z-[60] flex size-9 items-center justify-center rounded-full border border-border bg-surface text-foreground shadow-lg transition-colors hover:bg-surface-2"
      aria-label={light ? "Switch to dark mode" : "Switch to light mode"}
      title={light ? "Dark mode" : "Light mode"}
    >
      {light ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      )}
    </button>
  );
}
