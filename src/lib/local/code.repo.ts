import { db, type CodeRow, type StarterMode } from "./dexie";
import type { Lang } from "@/lib/runtime/types";

/**
 * Editor content store (Dexie v2/v3 `code` table). Same shape as the progress
 * repo — no component touches Dexie directly. Works with `userId === 'anon'`;
 * the TODO(phase-6) anon-migration marker in progress.repo.ts applies here
 * unchanged. Each (lang, starterMode) pair keeps its own draft.
 */
export async function getCode(
  userId: string,
  questionId: string,
  lang: Lang,
  mode: StarterMode,
): Promise<string | null> {
  const row = await db.code.get([userId, questionId, lang, mode]);
  return row?.code ?? null;
}

export async function saveCode(
  userId: string,
  questionId: string,
  lang: Lang,
  mode: StarterMode,
  code: string,
): Promise<void> {
  const row: CodeRow = {
    userId,
    questionId,
    lang,
    mode,
    code,
    updatedAt: Date.now(),
  };
  await db.code.put(row);
}

/** Remove one language/mode's saved code (the caller then re-seeds the starter). */
export async function resetCode(
  userId: string,
  questionId: string,
  lang: Lang,
  mode: StarterMode,
): Promise<void> {
  await db.code.delete([userId, questionId, lang, mode]);
}

/** List all saved languages for one question/user. */
export async function listCodes(userId: string, questionId: string): Promise<CodeRow[]> {
  const rows = await db.code.toArray();
  return rows.filter((row) => row.userId === userId && row.questionId === questionId);
}
