import { auth } from "@clerk/nextjs/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { attempts, progress } from "@/lib/db/schema";

/**
 * Pull the user's server state: all progress rows plus the 50 most recent
 * attempts, with a server clock for last-sync bookkeeping.
 */
export async function GET(): Promise<Response> {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ ok: false, reason: "unauthorized" }, { status: 401 });
  }

  try {
    const [progressRows, attemptRows] = await Promise.all([
      db
        .select()
        .from(progress)
        .where(eq(progress.userId, userId))
        .orderBy(desc(progress.updatedAt)),
      db
        .select()
        .from(attempts)
        .where(eq(attempts.userId, userId))
        .orderBy(desc(attempts.createdAt))
        .limit(50),
    ]);

    return Response.json(
      {
        ok: true,
        progress: progressRows,
        attempts: attemptRows,
        serverTime: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(
      "[sync/pull] db failure:",
      error instanceof Error ? error.message : String(error),
    );
    return Response.json({ ok: false, reason: "db_unavailable" }, { status: 503 });
  }
}
