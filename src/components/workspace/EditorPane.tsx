"use client";

import { useCallback, useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { toast } from "sonner";
import { ANON_USER_ID } from "@/lib/local/progress.repo";
import { getCode, saveCode } from "@/lib/local/code.repo";
import type { StarterMode } from "@/lib/local/dexie";
import type { Question } from "@/lib/content/schema";
import type { Lang } from "@/lib/runtime/types";
import { CodeEditor } from "@/components/editor/CodeEditor";
import { useJudgeStore } from "@/stores/judge";
import { useSessionStore } from "@/stores/session";
import { JudgeConsole } from "./JudgeConsole";

// Python runtime is disabled in this build (unverified in the prod bundle);
// C and C++ are the supported judge languages for Phase 2B.
const LANGS: ReadonlyArray<{ id: "c" | "cpp"; label: string; filename: string; ext: string }> = [
  { id: "c", label: "C", filename: "main.c", ext: "c" },
  { id: "cpp", label: "C++", filename: "main.cpp", ext: "cpp" },
];

const STARTER_MODES: ReadonlyArray<{ id: StarterMode; label: string }> = [
  { id: "raw", label: "Raw" },
  { id: "leetcode", label: "LeetCode" },
];

const LANG_STORAGE_KEY = "mow.learn.lang";
const STARTER_MODE_KEY = "mow.learn.starterMode";
const FONT_SIZE_KEY = "mow.learn.fontSize";
const MIN_FONT = 12;
const MAX_FONT = 18;

type SaveState = "saving" | "saved";

interface EditorPaneProps {
  question: Question;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function EditorPane({ question, fullscreen, onToggleFullscreen }: EditorPaneProps) {
  const { user } = useUser();
  const userId = user?.id ?? ANON_USER_ID;

  const [lang, setLang] = useState<Lang>(() => readInitialPreferences(question.slug).lang);
  const [starterMode, setStarterMode] = useState<StarterMode>(
    () => readInitialPreferences(question.slug).mode,
  );
  const [fontSize, setFontSize] = useState<number>(() => {
    const saved = Number(window.localStorage.getItem(FONT_SIZE_KEY));
    return Number.isFinite(saved) ? clampFontSize(saved) : 13.5;
  });
  // Seed from the starter synchronously so the editor never flashes blank and
  // the LeetCode starter is visible even before Dexie hydrates a saved draft.
  const [source, setSource] = useState(() =>
    starterFor(readInitialPreferences(question.slug).mode, question.starterCode[lang]),
  );
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [consoleOpen, setConsoleOpen] = useState(true);
  const setSnapshot = useJudgeStore((state) => state.setSnapshot);
  const resetJudge = useJudgeStore((state) => state.reset);
  const proposal = useJudgeStore((state) => state.proposal);
  const resolveProposal = useJudgeStore((state) => state.resolveProposal);
  const requestTutorSelection = useSessionStore((state) => state.requestTutorSelection);
  const [guidedLocked] = useState(() => {
    try {
      return window.localStorage.getItem(`mow.guided.locked.${question.slug}`) === "1";
    } catch {
      return false;
    }
  });

  // Publish the current language+source+starter mode to the judge store
  // (Run/Submit buttons live in the title row; Mochi reads mode for solutions).
  useEffect(() => {
    setSnapshot(lang, source, starterMode);
  }, [lang, source, starterMode, setSnapshot]);

  // Fresh judge state per question.
  useEffect(() => {
    resetJudge();
  }, [question.slug, resetJudge]);

  // Mochi's proposed solution lands directly in the editor (current language).
  useEffect(() => {
    if (!proposal) return;
    const timer = window.setTimeout(() => {
      setLang(proposal.lang);
      setSource(proposal.source);
      setSaveState("saving");
      resolveProposal(true);
      toast("Solution loaded into the editor", {
        description: `${proposal.lang === "cpp" ? "C++" : "C"} · ${
          starterMode === "leetcode" ? "LeetCode" : "Raw"
        }`,
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [proposal, resolveProposal, starterMode]);

  useEffect(() => {
    window.localStorage.setItem(FONT_SIZE_KEY, String(fontSize));
  }, [fontSize]);

  useEffect(() => {
    window.localStorage.setItem(`${LANG_STORAGE_KEY}.${question.slug}`, lang);
  }, [lang, question.slug]);

  useEffect(() => {
    window.localStorage.setItem(`${STARTER_MODE_KEY}.${question.slug}`, starterMode);
  }, [starterMode, question.slug]);

  useEffect(() => {
    let cancelled = false;
    const fallback = starterFor(starterMode, question.starterCode[lang]);
    void (async () => {
      let next = fallback;
      try {
        const saved = await getCode(userId, question.slug, lang, starterMode);
        if (saved && saved.trim().length > 0) next = saved;
      } catch {
        // Storage unavailable — keep the starter.
      }
      if (!cancelled) {
        setSource(next);
        setSaveState("saved");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, question.slug, lang, starterMode, question.starterCode]);

  const flushSave = useCallback(() => {
    // Never persist an empty LeetCode draft — an empty buffer should fall back
    // to the starter on the next visit, not mask it.
    if (starterMode === "leetcode" && source.trim() === "") {
      setSaveState("saved");
      return;
    }
    void (async () => {
      try {
        await saveCode(userId, question.slug, lang, starterMode, source);
      } finally {
        setSaveState("saved");
      }
    })();
  }, [userId, question.slug, lang, starterMode, source]);

  useEffect(() => {
    const timer = setTimeout(flushSave, 600);
    return () => clearTimeout(timer);
  }, [source, flushSave]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "hidden") flushSave();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      flushSave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSourceChange = useCallback((value: string) => {
    setSource(value);
    setSaveState("saving");
  }, []);

  const reset = useCallback(() => {
    flushSave();
    setSource(starterFor(starterMode, question.starterCode[lang]));
    setSaveState("saving");
  }, [lang, starterMode, question.starterCode, flushSave]);

  const copySource = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(source);
      toast("Copied", { description: "Editor content copied." });
    } catch {
      // ignore
    }
  }, [source]);

  const totalCount = question.tests.length;
  const visibleCount = question.tests.filter((test) => !test.hidden).length;
  const activeLang = LANGS.find((entry) => entry.id === lang)!;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Editor toolbar */}
      <div className="liquid-glass flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
        {guidedLocked ? (
          <span className="rounded-md bg-surface-2 px-2.5 py-1 text-xs font-medium text-foreground">
            {activeLang.label}
          </span>
        ) : (
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-surface-2 p-0.5"
          >
            {LANGS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={lang === entry.id}
                onClick={() => {
                  flushSave();
                  setLang(entry.id);
                }}
                className={
                  "rounded-md px-2.5 py-1 text-xs transition-colors " +
                  (lang === entry.id
                    ? "bg-accent/15 text-foreground"
                    : "text-muted-foreground hover:text-foreground")
                }
              >
                {entry.label}
              </button>
            ))}
          </div>
        )}
        <span className="font-mono text-xs text-muted-foreground" title={`${starterMode === "raw" ? "Raw (from scratch)" : "LeetCode-style"} draft`}>
          {starterMode === "raw" ? `scratch.${activeLang.ext}` : activeLang.filename}
        </span>

        {guidedLocked ? (
          <span className="ml-2 rounded-md bg-surface-2 px-2.5 py-1 text-xs font-medium text-foreground">
            {starterMode === "raw" ? "Raw" : "LeetCode"}
          </span>
        ) : (
          <div
            className="ml-2 flex items-center gap-0.5 rounded-lg border border-border bg-surface-2 p-0.5"
            role="group"
            aria-label="Starter version"
          >
            {STARTER_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                aria-pressed={starterMode === mode.id}
                onClick={() => {
                  flushSave();
                  setStarterMode(mode.id);
                }}
                className={
                  "rounded-md px-2.5 py-1 text-xs transition-colors " +
                  (starterMode === mode.id
                    ? "bg-accent/15 text-foreground"
                    : "text-muted-foreground hover:text-foreground")
                }
              >
                {mode.label}
              </button>
            ))}
          </div>
        )}

        <div className="ml-auto flex items-center gap-1">
          <span className="mr-1 flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
            <span className={saveState === "saving" ? "size-1.5 rounded-full bg-accent" : "size-1.5 rounded-full bg-success"} />
            {saveState === "saving" ? "Saving…" : "Saved"}
          </span>
          <button
            type="button"
            aria-label="Decrease font size"
            onClick={() => setFontSize((f) => clampFontSize(f - 1))}
            className="flex h-7 w-7 items-center justify-center rounded-md text-xs text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            A−
          </button>
          <button
            type="button"
            aria-label="Increase font size"
            onClick={() => setFontSize((f) => clampFontSize(f + 1))}
            className="flex h-7 w-7 items-center justify-center rounded-md text-xs text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            A+
          </button>
          <button
            type="button"
            aria-label="Copy code"
            onClick={() => void copySource()}
            className="flex h-7 w-7 items-center justify-center rounded-md text-xs text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            ⧉
          </button>
          <button
            type="button"
            aria-label="Reset code"
            onClick={reset}
            className="flex h-7 w-7 items-center justify-center rounded-md text-xs text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            ↺
          </button>
          <button
            type="button"
            aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            aria-pressed={fullscreen}
            onClick={onToggleFullscreen}
            className="flex h-7 w-7 items-center justify-center rounded-md text-xs text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            {fullscreen ? "⤢" : "⛶"}
          </button>
        </div>
      </div>

      {/* Editor fills the remaining space */}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="h-full min-h-[420px]">
          <CodeEditor
            language={lang}
            value={source}
            onChange={handleSourceChange}
            onSave={flushSave}
            onAskSelection={requestTutorSelection}
            fontSize={fontSize}
          />
        </div>
      </div>

      {/* Console dock */}
      <div className="h-60 shrink-0 border-t border-border bg-surface">
        <button
          type="button"
          aria-expanded={consoleOpen}
          onClick={() => setConsoleOpen((open) => !open)}
          className="flex w-full items-center gap-2 px-3 py-2 text-left"
        >
          <span aria-hidden="true" className={consoleOpen ? "rotate-90 text-xs transition-transform text-muted-foreground" : "text-xs text-muted-foreground"}>
            ▸
          </span>
          <span className="text-[13px] text-muted-foreground">Console</span>
        </button>
        {consoleOpen && (
          <div className="flex h-[calc(100%-2.25rem)] min-h-0 flex-col">
            <JudgeConsole totalTests={totalCount} visibleCount={visibleCount} />
          </div>
        )}
      </div>
    </div>
  );
}

function clampFontSize(value: number): number {
  return Math.min(Math.max(value, MIN_FONT), MAX_FONT);
}

function starterFor(mode: StarterMode, leetcodeStarter: string): string {
  return mode === "leetcode" ? leetcodeStarter : "";
}

function readInitialPreferences(slug: string): { lang: Lang; mode: StarterMode } {
  let lang: Lang = "c";
  let mode: StarterMode = "leetcode";
  try {
    const savedLang = window.localStorage.getItem(`${LANG_STORAGE_KEY}.${slug}`);
    if (savedLang === "c" || savedLang === "cpp") lang = savedLang;
    const savedMode = window.localStorage.getItem(`${STARTER_MODE_KEY}.${slug}`);
    if (savedMode === "raw" || savedMode === "leetcode") mode = savedMode;
  } catch {
    // storage unavailable — defaults
  }
  return { lang, mode };
}
