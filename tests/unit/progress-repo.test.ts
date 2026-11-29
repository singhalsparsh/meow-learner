import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/lib/local/dexie";
import {
  ANON_USER_ID,
  getProgress,
  listProgress,
  markClean,
  pendingDeltas,
  upsertProgress,
} from "../../src/lib/local/progress.repo";

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("progress repo (Dexie)", () => {
  it("upserts with defaults and a dirty flag", async () => {
    await upsertProgress({ userId: ANON_USER_ID, questionId: "two-sum" });
    const row = await getProgress(ANON_USER_ID, "two-sum");
    expect(row).toMatchObject({
      userId: ANON_USER_ID,
      questionId: "two-sum",
      state: "not_started",
      bestVerdict: null,
      attemptsCount: 0,
      hintsUsed: 0,
      xp: 0,
      dirty: true,
    });
    expect(typeof row?.updatedAt).toBe("number");
  });

  it("preserves existing fields on partial upsert but always marks dirty", async () => {
    await upsertProgress({ userId: ANON_USER_ID, questionId: "two-sum", state: "learning" });
    await upsertProgress({ userId: ANON_USER_ID, questionId: "two-sum", attemptsCount: 2 });
    const row = await getProgress(ANON_USER_ID, "two-sum");
    expect(row?.state).toBe("learning");
    expect(row?.attemptsCount).toBe(2);
    expect(row?.dirty).toBe(true);
  });

  it("marks clean and reports only dirty deltas", async () => {
    await upsertProgress({ userId: ANON_USER_ID, questionId: "two-sum", attemptsCount: 3 });
    await upsertProgress({ userId: ANON_USER_ID, questionId: "max-subarray" });
    await markClean([[ANON_USER_ID, "two-sum"]]);

    const deltas = await pendingDeltas(ANON_USER_ID);
    expect(deltas.map((row) => row.questionId)).toEqual(["max-subarray"]);
  });

  it("keeps users isolated", async () => {
    await upsertProgress({ userId: "alice", questionId: "two-sum" });
    expect(await listProgress(ANON_USER_ID)).toHaveLength(0);
    expect(await listProgress("alice")).toHaveLength(1);
  });
});
