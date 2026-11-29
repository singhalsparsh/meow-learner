import { Webhook } from "svix";

/**
 * Fail-closed Clerk webhook verification. Extracted from the route so the
 * unit test can exercise it without a Next.js runtime. There is deliberately
 * NO `if (!secret) return ok` escape hatch: a missing/placeholder secret still
 * runs the svix verifier, which rejects the request against 400/401.
 */
export interface SvixHeaders {
  "svix-id"?: string | null;
  "svix-timestamp"?: string | null;
  "svix-signature"?: string | null;
}

export type WebhookVerifyResult =
  | { ok: true; event: unknown }
  | { ok: false; status: 400 | 401; reason: string };

export function verifyClerkWebhook(
  secret: string,
  payload: string,
  headers: SvixHeaders,
): WebhookVerifyResult {
  const svixId = headers["svix-id"];
  const svixTimestamp = headers["svix-timestamp"];
  const svixSignature = headers["svix-signature"];

  if (!svixId || !svixTimestamp || !svixSignature) {
    return { ok: false, status: 400, reason: "missing_svix_headers" };
  }

  let wh: Webhook;
  try {
    wh = new Webhook(secret);
  } catch (error) {
    console.error(
      "[webhook] svix init failed:",
      error instanceof Error ? error.message : String(error),
    );
    return { ok: false, status: 401, reason: "invalid_secret" };
  }

  try {
    const event = wh.verify(payload, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });
    return { ok: true, event };
  } catch (error) {
    console.error(
      "[webhook] signature verification failed:",
      error instanceof Error ? error.message : String(error),
    );
    return { ok: false, status: 401, reason: "invalid_signature" };
  }
}
