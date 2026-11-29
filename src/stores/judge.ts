"use client";

import { create } from "zustand";
import { runTests } from "@/lib/runtime/judge";
import { ensurePrepared, warmWorker, markCompileDirty } from "@/lib/runtime/worker-runtime";
import { prepareSource } from "@/lib/runtime/normalize";
import { recordRunAttempt } from "@/lib/runtime/record-attempt";
import { SOURCE_CAP_BYTES } from "@/lib/runtime/types";
import type { Question } from "@/lib/content/schema";
import type { StarterMode } from "@/lib/local/dexie";
import type { Lang, TestOutcome } from "@/lib/runtime/types";

export type JudgeStatus = "idle" | "warming" | "compiling" | "running" | "done";
export type JudgeMode = "run" | "submit";

interface JudgeSnapshot {
  lang: Lang | null;
  source: string;
  mode: StarterMode | null;
}

export interface CodeProposal {
  lang: Lang;
  source: string;
}

interface JudgeState {
  status: JudgeStatus;
  mode: JudgeMode | null;
  progress: number;
  progressKind: "download" | "prepare" | null;
  loadedBytes: number;
  totalBytes: number;
  outcomes: TestOutcome[];
  error: string | null;
  totalMs: number;
  totalCompileMs: number;
  totalRunMs: number;
  snapshot: JudgeSnapshot;
  proposal: CodeProposal | null;
  setSnapshot: (lang: Lang, source: string, mode: StarterMode) => void;
  propose: (proposal: CodeProposal) => void;
  resolveProposal: (accept: boolean) => void;
  launch: (mode: JudgeMode, question: Question, userId: string) => Promise<void>;
  reset: () => void;
}

export const useJudgeStore = create<JudgeState>((set, get) => ({
  status: "idle",
  mode: null,
  progress: 0,
  progressKind: null,
  loadedBytes: 0,
  totalBytes: 0,
  outcomes: [],
  error: null,
  totalMs: 0,
  totalCompileMs: 0,
  totalRunMs: 0,
  snapshot: { lang: null, source: "", mode: null },
  proposal: null,
  setSnapshot: (lang, source, mode) => set((state) => ({ snapshot: { ...state.snapshot, lang, source, mode } })),
  propose: (proposal) => set({ proposal }),
  resolveProposal: (accept) =>
    set((state) => ({
      proposal: accept
        ? null
        : state.proposal
          ? null
          : null,
    })),
  launch: async (mode, question, userId) => {
    const { status, snapshot } = get();
    if (status === "warming" || status === "compiling" || status === "running") return;
    const lang = snapshot.lang ?? "c";

    if (new TextEncoder().encode(snapshot.source).length > SOURCE_CAP_BYTES) {
      set({
        status: "done",
        mode,
        error: "Source exceeds the 64 KB limit — split your solution or shorten comments.",
        outcomes: [],
        totalMs: 0,
        totalCompileMs: 0,
        totalRunMs: 0,
      });
      return;
    }

    const source = prepareSource(lang, snapshot.source, {
      mode: snapshot.mode ?? "raw",
      question,
    });

    const wallStart = Date.now();
    set({
      status: "warming",
      mode,
      progress: 0,
      progressKind: null,
      loadedBytes: 0,
      totalBytes: 0,
      outcomes: [],
      error: null,
      totalMs: 0,
      totalCompileMs: 0,
      totalRunMs: 0,
    });

    try {
      await warmWorker(lang, (progress) => {
        if (progress.kind === "download") {
          set({
            progressKind: "download",
            loadedBytes: progress.loadedBytes ?? 0,
            totalBytes: progress.totalBytes ?? 0,
            progress: progress.totalBytes ? (progress.loadedBytes ?? 0) / progress.totalBytes : 0,
          });
        } else {
          set({ progressKind: "prepare", progress: progress.value ?? 0 });
        }
      });

      let compileMs = 0;
      let prepared;
      if (lang !== "python") {
        set({ status: "compiling" });
        prepared = await ensurePrepared(lang, source);
        compileMs = prepared.compileMs;
      } else {
        prepared = await ensurePrepared(lang, source);
        compileMs = 0;
      }

      set({ status: "running" });

      const outcomes = await runTests(question, lang, source, {
        all: mode === "submit",
        visibleOnly: mode === "run",
        prepared,
        onProgress: (outcome) => {
          set((state) => ({ outcomes: [...state.outcomes, outcome] }));
        },
      });

      // A hard kill wiped the worker, so its prepared artifact is gone — the
      // next run must recompile up front.
      if (lang !== "python" && outcomes.some((o) => o.result.timedOut)) {
        markCompileDirty(lang);
      }

      const totalMs = Date.now() - wallStart;
      const totalRunMs = outcomes.reduce((sum, o) => sum + o.result.runMs, 0);

      set({
        status: "done",
        outcomes,
        totalMs,
        totalCompileMs: compileMs,
        totalRunMs,
        error: null,
      });

      if (outcomes.length > 0) {
        void recordRunAttempt({
          userId,
          questionId: question.slug,
          lang,
          source: snapshot.source,
          outcomes,
          durationMs: totalMs,
        });
      }
    } catch (error) {
      set({
        status: "done",
        error: error instanceof Error ? error.message : String(error),
        outcomes: [],
        totalMs: Date.now() - wallStart,
      });
    }
  },
  reset: () =>
    set({
      status: "idle",
      mode: null,
      progress: 0,
      progressKind: null,
      loadedBytes: 0,
      totalBytes: 0,
      outcomes: [],
      error: null,
      totalMs: 0,
      totalCompileMs: 0,
      totalRunMs: 0,
      proposal: null,
    }),
}));
