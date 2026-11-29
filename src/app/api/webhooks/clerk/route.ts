import { headers } from "next/headers";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { attempts, progress, users } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { verifyClerkWebhook } from "@/lib/webhooks/clerk-verify";

/**
 * Clerk webhook endpoint. Verification is fail-closed: with a missing or
 * placeholder `CLERK_WEBHOOK_SECRET`, svix verification rejects at request
 * time (400 missing headers / 401 bad signature) — never at module load, and
 * never via an `if (!secret) skip` path.
 */
export async function POST(request: Request): Promise<Response> {
  const payload = await request.text();
  const headerPayload = await headers();

  const result = verifyClerkWebhook(env.CLERK_WEBHOOK_SECRET ?? "", payload, {
    "svix-id": headerPayload.get("svix-id"),
    "svix-timestamp": headerPayload.get("svix-timestamp"),
    "svix-signature": headerPayload.get("svix-signature"),
  });

  if (!result.ok) {
    return Response.json(
      { ok: false, reason: result.reason },
      { status: result.status },
    );
  }

  const event = result.event as {
    type?: unknown;
    data?: { id?: unknown; email_addresses?: unknown; first_name?: unknown; last_name?: unknown };
  };

  try {
    switch (event.type) {
      case "user.created":
      case "user.updated":
        await upsertUser(event.data);
        break;
      case "user.deleted":
        await deleteUser(event.data);
        break;
      default:
        // Ignore known/unknown events we don't act on (sessions, orgs…).
        break;
    }
  } catch (error) {
    console.error(
      "[webhook] handler failed:",
      error instanceof Error ? error.message : String(error),
    );
    return Response.json({ ok: false, reason: "db_unavailable" }, { status: 503 });
  }

  return Response.json({ ok: true }, { status: 200 });
}

interface ClerkUserData {
  id?: unknown;
  email_addresses?: unknown;
  first_name?: unknown;
  last_name?: unknown;
}

async function upsertUser(data: ClerkUserData | undefined): Promise<void> {
  const clerkId = data?.id;
  if (typeof clerkId !== "string" || clerkId.length === 0) {
    return;
  }
  const email = firstEmail(data?.email_addresses);
  const name = fullName(data?.first_name, data?.last_name);

  await db
    .insert(users)
    .values({ clerkId, email, name })
    .onConflictDoUpdate({
      target: users.clerkId,
      set: {
        email,
        name,
        updatedAt: sql`now()`,
      },
    });
}

async function deleteUser(data: ClerkUserData | undefined): Promise<void> {
  const clerkId = data?.id;
  if (typeof clerkId !== "string" || clerkId.length === 0) {
    return;
  }
  await db.delete(attempts).where(eq(attempts.userId, clerkId));
  await db.delete(progress).where(eq(progress.userId, clerkId));
  await db.delete(users).where(eq(users.clerkId, clerkId));
}

function firstEmail(emailAddresses: unknown): string | null {
  if (!Array.isArray(emailAddresses)) return null;
  const first = emailAddresses[0];
  if (
    typeof first === "object" &&
    first !== null &&
    "email_address" in first &&
    typeof (first as { email_address: unknown }).email_address === "string"
  ) {
    return (first as { email_address: string }).email_address;
  }
  return null;
}

function fullName(first: unknown, last: unknown): string | null {
  const parts = [first, last].filter((part): part is string => typeof part === "string" && part.length > 0);
  return parts.length > 0 ? parts.join(" ") : null;
}
