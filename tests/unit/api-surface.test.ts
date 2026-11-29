import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * API-surface regression guard: every route under src/app/api/** (except the
 * svix-verified webhook) must gate unauthenticated access — i.e. return 401 or
 * 404. A new unprotected route must fail this test.
 */

const API_ROOT = resolve(process.cwd(), "src/app/api");
const EXEMPT_ROUTES = new Set(["webhooks/clerk"]);

function relRoute(abs: string): string {
  return relative(API_ROOT, abs).split(sep).join("/").replace(/\.ts$/, "").replace(/\/route$/, "");
}

function walkRoutes(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walkRoutes(full));
    else if (entry.isFile() && entry.name === "route.ts") found.push(full);
  }
  return found;
}

/** Source-level gate detector (unit-testable). */
export function isGated(source: string): boolean {
  return /auth\(|requireAuth|clerkClient|unauthorized|getToken\(|signIn\(/.test(source);
}

describe("api surface", () => {
  const routes = walkRoutes(API_ROOT);
  const exempt = EXEMPT_ROUTES;

  it("discovers routes and reports the current surface", () => {
    expect(routes.length).toBeGreaterThan(0);
    const rels = routes.map(relRoute).sort();
    // The unauthenticated session-secret route must never exist again.
    expect(rels).not.toContain("session-secret");
    expect(rels).toContain("sync/push");
    expect(rels).toContain("sync/pull");
  });

  it("every non-exempt route is gated (401/404 on unauthenticated)", () => {
    const failures: string[] = [];
    for (const route of routes) {
      const rel = relRoute(route);
      if (exempt.has(rel)) continue;
      const source = readFileSync(route, "utf8");
      if (!isGated(source)) failures.push(rel);
    }
    expect(failures).toEqual([]);
  });

  it("the exempt webhook is the only exception", () => {
    for (const route of routes) {
      const rel = relRoute(route);
      expect(exempt.has(rel)).toBe(rel === "webhooks/clerk");
    }
  });

  it("detector would reject a new unprotected route", () => {
    const unprotected = 'import { NextResponse } from "next/server";\nexport function GET() { return NextResponse.json({ ok: true }); }';
    const protectedRoute = 'export async function POST() { const { userId } = await auth(); if (!userId) return NextResponse.json({ ok:false, reason:"unauthorized" }, { status: 401 }); }';
    expect(isGated(unprotected)).toBe(false);
    expect(isGated(protectedRoute)).toBe(true);
  });

  it("session-secret route file no longer exists on disk", () => {
    expect(existsSync(join(API_ROOT, "session-secret", "route.ts"))).toBe(false);
  });
});
