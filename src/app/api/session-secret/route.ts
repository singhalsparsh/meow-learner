import { NextResponse } from "next/server";

const SESSION_COOKIE = "mow_session";
const SECRET_TTL_MS = 30 * 60 * 1000;

/** Per-session HMAC signing secrets, held in-memory (dev/local app). */
const secrets = new Map<string, { secret: string; expiresAt: number }>();

function resolveSessionId(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return rest.join("=");
  }
  return null;
}

function pruneExpired(now: number): void {
  if (secrets.size < 200) return;
  for (const [id, entry] of secrets) {
    if (entry.expiresAt < now) secrets.delete(id);
  }
}

/**
 * GET /api/session-secret
 * Issues a short-lived HMAC secret for the current browser session. The
 * editor's internal clipboard tokens are signed with this secret so paste is
 * only honoured for payloads that were copied inside the app during the same
 * session. The secret rotates after 30 minutes and is never persisted.
 */
export function GET(request: Request): Response {
  const now = Date.now();
  const sessionId = resolveSessionId(request.headers.get("cookie"));
  if (sessionId) {
    const existing = secrets.get(sessionId);
    if (existing && existing.expiresAt > now) {
      return NextResponse.json({ secret: existing.secret });
    }
  }

  const nextSessionId = sessionId ?? crypto.randomUUID();
  const secret =
    crypto.randomUUID() + crypto.randomUUID() + crypto.randomUUID();
  secrets.set(nextSessionId, { secret, expiresAt: now + SECRET_TTL_MS });
  pruneExpired(now);

  const response = NextResponse.json({ secret });
  response.cookies.set(SESSION_COOKIE, nextSessionId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 1800,
  });
  return response;
}
