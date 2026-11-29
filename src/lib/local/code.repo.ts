import { db, type CodeRow } from "./dexie";
import type { Lang } from "@/lib/runtime/types";

/**
 * Editor content store (Dexie v2 `code` table). Works with `userId === 'anon'`
 * like the rest of the local store; the TODO(phase-6) anon-migration marker
 * in progress.repo.ts applies here unchanged.
 */
export async function getCode(
  userId: string,
  questionId: string,
  lang: Lang,
): Promise<string | null> {
  const row = await db.code.get([userId, questionId, lang]);
  return row?.source ?? null;
}

export async function setCode(
  userId: string,
  questionId: string,
  lang: Lang,
  source: string,
): Promise<void> {
  const row: CodeRow = {
    userId,
    questionId,
    lang,
    source,
    updatedAt: Date.now(),
  };
  await db.code.put(row);
}
