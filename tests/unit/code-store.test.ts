import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../src/lib/local/dexie";
import { getCode, setCode } from "../../src/lib/local/code.repo";
import { ANON_USER_ID } from "../../src/lib/local/progress.repo";

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("dexie v2 code store", () => {
  it("round-trips per-user, per-question, per-language code", async () => {
    await setCode(ANON_USER_ID, "two-sum", "python", "print('hi')");
    await setCode(ANON_USER_ID, "two-sum", "cpp", "#include <iostream>");

    expect(await getCode(ANON_USER_ID, "two-sum", "python")).toBe("print('hi')");
    expect(await getCode(ANON_USER_ID, "two-sum", "cpp")).toBe("#include <iostream>");
    expect(await getCode(ANON_USER_ID, "two-sum", "c")).toBeNull();
  });

  it("keeps users and questions isolated", async () => {
    await setCode(ANON_USER_ID, "two-sum", "python", "a");
    await setCode("alice", "two-sum", "python", "b");
    await setCode(ANON_USER_ID, "reverse-string", "python", "c");

    expect(await getCode(ANON_USER_ID, "two-sum", "python")).toBe("a");
    expect(await getCode("alice", "two-sum", "python")).toBe("b");
    expect(await getCode(ANON_USER_ID, "reverse-string", "python")).toBe("c");
  });

  it("updates the source and timestamp on rewrite", async () => {
    await setCode(ANON_USER_ID, "two-sum", "python", "v1");
    await new Promise((resolve) => setTimeout(resolve, 5));
    await setCode(ANON_USER_ID, "two-sum", "python", "v2");

    const row = await db.code.get([ANON_USER_ID, "two-sum", "python"]);
    expect(row?.source).toBe("v2");
    expect(typeof row?.updatedAt).toBe("number");
  });
});
