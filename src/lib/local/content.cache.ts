import { db } from "./dexie";
import type { Question } from "@/lib/content/schema";

/**
 * Content cache keyed by slug with the question's own `version` stored
 * alongside, so bumping a question's version invalidates the cached copy.
 */
export async function cacheQuestions(list: ReadonlyArray<Question>): Promise<void> {
  await db.transaction("rw", db.content, async () => {
    for (const question of list) {
      await db.content.put({ slug: question.slug, version: question.version, data: question });
    }
  });
}

export async function getCachedQuestion(slug: string): Promise<Question | undefined> {
  const row = await db.content.get(slug);
  return row?.data;
}

export async function getCachedQuestions(): Promise<Question[]> {
  const rows = await db.content.toArray();
  return rows.map((row) => row.data);
}

export async function clearCachedQuestions(): Promise<void> {
  await db.content.clear();
}
