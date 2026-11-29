import { db, type AttemptRow, type ProgressRow } from "./dexie";

/**
 * The only way the app touches the progress table. Every write sets
 * `dirty: true` and `updatedAt` so the sync outbox can later replay it —
 * including for `userId === 'anon'`, which Phase 6 migrates on login.
 */
export const ANON_USER_ID = "anon";

export type ProgressPatch = Partial<
  Omit<ProgressRow, "userId" | "questionId" | "dirty" | "updatedAt">
> &
  Pick<ProgressRow, "userId" | "questionId">;

export async function getProgress(
  userId: string,
  questionId: string,
): Promise<ProgressRow | null> {
  return (await db.progress.get([userId, questionId])) ?? null;
}

export async function listProgress(userId: string): Promise<ProgressRow[]> {
  return db.progress.where("userId").equals(userId).toArray();
}

export async function upsertProgress(patch: ProgressPatch): Promise<void> {
  const existing = await getProgress(patch.userId, patch.questionId);
  const now = Date.now();
  const row: ProgressRow = {
    userId: patch.userId,
    questionId: patch.questionId,
    state: patch.state ?? existing?.state ?? "not_started",
    bestVerdict:
      patch.bestVerdict !== undefined
        ? patch.bestVerdict
        : (existing?.bestVerdict ?? null),
    attemptsCount: patch.attemptsCount ?? existing?.attemptsCount ?? 0,
    hintsUsed: patch.hintsUsed ?? existing?.hintsUsed ?? 0,
    lastAttemptAt: patch.lastAttemptAt ?? existing?.lastAttemptAt ?? null,
    xp: patch.xp ?? existing?.xp ?? 0,
    dirty: true,
    updatedAt: now,
  };
  await db.progress.put(row);
}

export async function markClean(
  keys: ReadonlyArray<readonly [string, string]>,
): Promise<void> {
  for (const [userId, questionId] of keys) {
    await db.progress.update([userId, questionId], { dirty: false });
  }
}

export async function pendingDeltas(userId: string): Promise<ProgressRow[]> {
  return db.progress
    .where("userId")
    .equals(userId)
    .and((row) => row.dirty)
    .toArray();
}

/**
 * Record one completed judge run locally (B4). Always dirty so the outbox can
 * replay it later; never pushed in Phase 2.
 */
export async function addAttempt(attempt: Omit<AttemptRow, "localId" | "dirty">): Promise<void> {
  await db.attempts.add({ ...attempt, dirty: true });
}

// TODO(phase-6): migrate 'anon' rows to the signed-in userId on login.
