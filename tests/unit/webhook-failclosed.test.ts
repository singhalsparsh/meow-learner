import { describe, expect, it } from "vitest";
import { verifyClerkWebhook } from "../../src/lib/webhooks/clerk-verify";

describe("clerk webhook — fail closed with placeholder secret", () => {
  const PLACEHOLDER_SECRET = "whsec_placeholder";

  it("app boots with the placeholder secret (verifier import does not throw)", () => {
    expect(() => verifyClerkWebhook).not.toThrow();
  });

  it("rejects an unsigned request with 400", () => {
    const result = verifyClerkWebhook(PLACEHOLDER_SECRET, "{}", {});
    expect(result).toEqual({
      ok: false,
      status: 400,
      reason: "missing_svix_headers",
    });
  });

  it("rejects a tampered signature with 401", () => {
    const result = verifyClerkWebhook(PLACEHOLDER_SECRET, "{}", {
      "svix-id": "msg_1",
      "svix-timestamp": String(Math.floor(Date.now() / 1000)),
      "svix-signature": "v1,fake",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(401);
    }
  });
});
