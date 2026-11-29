import { describe, expect, it } from "vitest";
import { resolveAuthPageRedirect } from "../../src/lib/auth-pass-through";

describe("auth pass-through (proxy decision)", () => {
  it("redirects authenticated users away from /sign-in", () => {
    expect(resolveAuthPageRedirect("/sign-in", "user_123")).toBe("/learn");
  });

  it("redirects authenticated users away from /sign-in catch-all sub-paths", () => {
    expect(resolveAuthPageRedirect("/sign-in/choose-method", "user_123")).toBe("/learn");
  });

  it("redirects authenticated users away from /sign-up", () => {
    expect(resolveAuthPageRedirect("/sign-up", "user_123")).toBe("/learn");
  });

  it("allows signed-out users to see /sign-in", () => {
    expect(resolveAuthPageRedirect("/sign-in", null)).toBeNull();
    expect(resolveAuthPageRedirect("/sign-in", undefined)).toBeNull();
  });

  it("does not touch non-auth paths", () => {
    expect(resolveAuthPageRedirect("/learn", "user_123")).toBeNull();
    expect(resolveAuthPageRedirect("/", "user_123")).toBeNull();
    expect(resolveAuthPageRedirect("/api/sync/push", "user_123")).toBeNull();
  });
});
