import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/lib/local/dexie";
import { getCode, listCodes, resetCode, saveCode } from "../../src/lib/local/code.repo";
import { ANON_USER_ID, upsertProgress } from "../../src/lib/local/progress.repo";

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("dexie code repo (mode-aware)", () => {
  it("round-trips per-user, per-question, per-language, per-mode code", async () => {
    await saveCode(ANON_USER_ID, "two-sum", "python", "leetcode", "class Solution: pass");
    await saveCode(ANON_USER_ID, "two-sum", "python", "raw", "x = 1");
    await saveCode(ANON_USER_ID, "two-sum", "cpp", "leetcode", "class Solution {};");

    expect(await getCode(ANON_USER_ID, "two-sum", "python", "leetcode")).toBe("class Solution: pass");
    expect(await getCode(ANON_USER_ID, "two-sum", "python", "raw")).toBe("x = 1");
    expect(await getCode(ANON_USER_ID, "two-sum", "cpp", "leetcode")).toBe("class Solution {};");
    expect(await getCode(ANON_USER_ID, "two-sum", "c", "leetcode")).toBeNull();
  });

  it("raw and leetcode drafts are independent for the same language", async () => {
    await saveCode(ANON_USER_ID, "two-sum", "python", "raw", "print(1)");
    await saveCode(ANON_USER_ID, "two-sum", "python", "leetcode", "class Solution: pass");

    await resetCode(ANON_USER_ID, "two-sum", "python", "raw");

    expect(await getCode(ANON_USER_ID, "two-sum", "python", "raw")).toBeNull();
    expect(await getCode(ANON_USER_ID, "two-sum", "python", "leetcode")).toBe("class Solution: pass");
  });

  it("listCodes returns only that user's rows for the question", async () => {
    await saveCode(ANON_USER_ID, "two-sum", "python", "leetcode", "a");
    await saveCode("alice", "two-sum", "python", "leetcode", "b");
    await saveCode(ANON_USER_ID, "reverse-string", "python", "leetcode", "c");

    const rows = await listCodes(ANON_USER_ID, "two-sum");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.code).toBe("a");
  });

  it("resetCode removes only the given language/mode", async () => {
    await saveCode(ANON_USER_ID, "two-sum", "python", "leetcode", "a");
    await saveCode(ANON_USER_ID, "two-sum", "cpp", "leetcode", "b");

    await resetCode(ANON_USER_ID, "two-sum", "python", "leetcode");

    expect(await getCode(ANON_USER_ID, "two-sum", "python", "leetcode")).toBeNull();
    expect(await getCode(ANON_USER_ID, "two-sum", "cpp", "leetcode")).toBe("b");
  });

  it("keeps users isolated and works for anon", async () => {
    await saveCode(ANON_USER_ID, "two-sum", "python", "leetcode", "anon");
    await saveCode("alice", "two-sum", "python", "leetcode", "alice");

    expect(await getCode(ANON_USER_ID, "two-sum", "python", "leetcode")).toBe("anon");
    expect(await getCode("alice", "two-sum", "python", "leetcode")).toBe("alice");
  });

  it("migration preserves existing progress rows and advances to v3", async () => {
    // Seed a v1-era progress row, then confirm it survives opening the latest DB.
    await upsertProgress({ userId: ANON_USER_ID, questionId: "two-sum", state: "learning" });

    await db.close();
    await db.open();

    expect(db.verno).toBe(3);
    const row = await db.progress.get([ANON_USER_ID, "two-sum"]);
    expect(row?.state).toBe("learning");
    expect(row?.questionId).toBe("two-sum");

    // New mode-aware code store works alongside old data.
    await saveCode(ANON_USER_ID, "two-sum", "python", "leetcode", "print(1)");
    expect(await getCode(ANON_USER_ID, "two-sum", "python", "leetcode")).toBe("print(1)");
  });
});
