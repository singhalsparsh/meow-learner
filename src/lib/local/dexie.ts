import Dexie, { type Table } from "dexie";
import type { Question } from "@/lib/content/schema";

/**
 * Local store — the source of truth during a session. Layout matches the
 * brief's §5.4 schema exactly. The `progress` table is keyed by the compound
 * key [userId+questionId] so 'anon' and signed-in rows coexist.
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

export class MeowDB extends Dexie {
  progress!: Table<ProgressRow, [string, string]>;
  attempts!: Table<AttemptRow, number>;
  content!: Table<ContentRow, string>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super("meow-learners");
    this.version(1).stores({
      progress: "[userId+questionId], userId, questionId, dirty, updatedAt",
      attempts: "++localId, [userId+questionId], userId, dirty, createdAt",
      content: "slug, version",
      meta: "key",
    });
  }
}

export const db = new MeowDB();
