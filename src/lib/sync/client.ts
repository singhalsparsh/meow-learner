"use client";

import { toast } from "sonner";
import { useSessionStore } from "@/stores/session";
import type { ProgressRow } from "@/lib/local/dexie";

/**
 * UI-facing sync client. Safe to call offline: network failures resolve as
 * `{ ok: false }`, and a 503 (db_unavailable) flips the session to
 * `localOnly` with a single quiet toast — never a modal.
 */
export type ProgressDelta = Pick<
  ProgressRow,
  | "userId"
  | "questionId"
  | "state"
  | "bestVerdict"
  | "attemptsCount"
  | "hintsUsed"
  | "lastAttemptAt"
  | "updatedAt"
  | "xp"
>;

export interface AttemptDelta {
  userId: string;
  questionId: string;
  lang: string;
  verdict: string;
  codeHash: string;
  durationMs: number;
  createdAt: number;
}

export interface SyncResult {
  ok: boolean;
  reason?: "offline" | "db_unavailable" | "unauthorized" | "invalid" | "server";
  status?: number;
  serverTime?: string;
  progress?: ProgressRow[];
  attempts?: AttemptDelta[];
}

let localOnlyToastShown = false;

function enterLocalOnly(): void {
  useSessionStore.getState().setLocalOnly(true);
  if (!localOnlyToastShown) {
    localOnlyToastShown = true;
    toast("Local-only mode", {
      description: "Sync is unavailable right now. Your work stays on this device.",
    });
  }
}

export async function pushSync(
  progress: ProgressDelta[],
  attempts?: AttemptDelta[],
): Promise<SyncResult> {
  try {
    const res = await fetch("/api/sync/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ progress, attempts }),
    });
    if (res.status === 503) {
      enterLocalOnly();
      return { ok: false, reason: "db_unavailable", status: 503 };
    }
    if (res.status === 401) {
      return { ok: false, reason: "unauthorized", status: 401 };
    }
    if (!res.ok) {
      return { ok: false, reason: "invalid", status: res.status };
    }
    const body = (await res.json()) as { serverTime: string };
    return { ok: true, serverTime: body.serverTime };
  } catch {
    return { ok: false, reason: "offline" };
  }
}

export async function pullSync(): Promise<SyncResult> {
  try {
    const res = await fetch("/api/sync/pull", { cache: "no-store" });
    if (res.status === 503) {
      enterLocalOnly();
      return { ok: false, reason: "db_unavailable", status: 503 };
    }
    if (!res.ok) {
      return { ok: false, reason: "server", status: res.status };
    }
    const body = (await res.json()) as {
      progress: ProgressRow[];
      attempts: AttemptDelta[];
      serverTime: string;
    };
    return {
      ok: true,
      progress: body.progress,
      attempts: body.attempts,
      serverTime: body.serverTime,
    };
  } catch {
    return { ok: false, reason: "offline" };
  }
}
