import Dexie, { type Table } from "dexie";
import type { Question } from "@/lib/content/schema";

/**
 * Local store — the source of truth during a session. Layout matches the
 * brief's §5.4 schema exactly. The `progress` table is keyed by the compound
 * key [userId+questionId] so 'anon' and signed-in rows coexist.
 *
 * v2 (Phase 2) adds the `code` store — per-question per-language editor
 * content, keyed [userId+questionId+lang] — preserving all v1 data.
 */
export type ProgressState = "not_started" | "learning" | "solved";

export interface ProgressRow {
  userId: string;
  questionId: string;
  state: ProgressState;
  bestVerdict: string | null;
  attemptsCount: number;
  hintsUsed: number;
  lastAttemptAt: string | null;
  updatedAt: number;
  xp: number;
  dirty: boolean;
}

export interface AttemptRow {
  localId?: number;
  userId: string;
  questionId: string;
  lang: string;
  verdict: string;
  codeHash: string;
  durationMs: number;
  createdAt: number;
  dirty: boolean;
}

export interface ContentRow {
  slug: string;
  version: number;
  data: Question;
}

export interface MetaRow {
  key: string;
  value: string | number | boolean | null;
}

export type StarterMode = "raw" | "leetcode";

export interface CodeRow {
  userId: string;
  questionId: string;
  lang: string;
  mode: StarterMode;
  code: string;
  updatedAt: number;
}

export class MeowDB extends Dexie {
  progress!: Table<ProgressRow, [string, string]>;
  attempts!: Table<AttemptRow, number>;
  content!: Table<ContentRow, string>;
  meta!: Table<MetaRow, string>;
  code!: Table<CodeRow, [string, string, string, string]>;

  constructor() {
    super("meow-learners");
    this.version(1).stores({
      progress: "[userId+questionId], userId, questionId, dirty, updatedAt",
      attempts: "++localId, [userId+questionId], userId, dirty, createdAt",
      content: "slug, version",
      meta: "key",
    });
    this.version(2).stores({
      progress: "[userId+questionId], userId, questionId, dirty, updatedAt",
      attempts: "++localId, [userId+questionId], userId, dirty, createdAt",
      content: "slug, version",
      meta: "key",
      code: "[userId+questionId+lang], updatedAt",
    });
    /**
     * v3 (Phase 2A revision): the code store keys by [userId+questionId+lang+mode]
     * so the Raw and LeetCode starter versions keep independent drafts. Pre-v3
     * rows (no mode) survive the upgrade keyed with mode === undefined and are
     * simply not read by the new mode-aware API.
     */
    this.version(3).stores({
      progress: "[userId+questionId], userId, questionId, dirty, updatedAt",
      attempts: "++localId, [userId+questionId], userId, dirty, createdAt",
      content: "slug, version",
      meta: "key",
      code: "[userId+questionId+lang+mode], updatedAt",
    });
  }
}

export const db = new MeowDB();
