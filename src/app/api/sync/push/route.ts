import { auth } from "@clerk/nextjs/server";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { attempts, progress, users } from "@/lib/db/schema";
import { pushBodySchema, type AttemptDelta, type ProgressDelta } from "@/lib/sync/payload";

/**
 * Lazy user upsert (amendment trade-off): with no reachable webhook in local
 * dev, the first push from a signed-in user creates their `users` row — on
 * conflict, do nothing (idempotent; the webhook remains the production writer).
 */
async function ensureUser(clerkId: string): Promise<void> {
  await db.insert(users).values({ clerkId }).onConflictDoNothing();
}

/**
 * Replay local deltas into Aiven. Last-write-wins on `updatedAt`; attempts
 * counts take the max of local and stored values so replayed outboxes never
 * double-count progress (AC6: double-push must not duplicate).
 */
export async function POST(request: Request): Promise<Response> {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ ok: false, reason: "unauthorized" }, { status: 401 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ ok: false, reason: "invalid_body" }, { status: 400 });
  }

  const parsed = pushBodySchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ ok: false, reason: "invalid_body" }, { status: 400 });
  }

  try {
    await ensureUser(userId);

    await db.transaction(async (tx) => {
      for (const delta of parsed.data.progress) {
        await tx
          .insert(progress)
          .values(toProgressRow(userId, delta))
          .onConflictDoUpdate({
            target: [progress.userId, progress.questionId],
            set: {
              state: sql`excluded.state`,
              bestVerdict: sql`excluded.best_verdict`,
              attemptsCount: sql`greatest(${progress.attemptsCount}, excluded.attempts_count)`,
              hintsUsed: sql`excluded.hints_used`,
              lastAttemptAt: sql`excluded.last_attempt_at`,
              updatedAt: sql`excluded.updated_at`,
              xp: sql`excluded.xp`,
            },
          });
      }

      const attemptDeltas = parsed.data.attempts ?? [];
      if (attemptDeltas.length > 0) {
        await tx.insert(attempts).values(
          attemptDeltas.map((delta) => toAttemptRow(userId, delta)),
        );
      }
    });

    return Response.json(
      { ok: true, serverTime: new Date().toISOString() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(
      "[sync/push] db failure:",
      error instanceof Error ? error.message : String(error),
    );
    return Response.json({ ok: false, reason: "db_unavailable" }, { status: 503 });
  }
}

function toProgressRow(userId: string, delta: ProgressDelta) {
  return {
    userId,
    questionId: delta.questionId,
    state: delta.state,
    bestVerdict: delta.bestVerdict,
    attemptsCount: delta.attemptsCount,
    hintsUsed: delta.hintsUsed,
    lastAttemptAt: delta.lastAttemptAt ? new Date(delta.lastAttemptAt) : null,
    updatedAt: new Date(delta.updatedAt),
    xp: delta.xp,
  };
}

function toAttemptRow(userId: string, delta: AttemptDelta) {
  return {
    userId,
    questionId: delta.questionId,
    lang: delta.lang,
    verdict: delta.verdict,
    codeHash: delta.codeHash,
    durationMs: delta.durationMs,
    createdAt: new Date(delta.createdAt),
  };
}
