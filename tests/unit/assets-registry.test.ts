import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ASSET_REGISTRY,
  fetchAsset,
  readCachedAsset,
} from "../../src/lib/assets/registry";
import type { Asset } from "../../src/lib/assets/registry";

const encoder = new TextEncoder();

function bytesOf(text: string): Uint8Array {
  return encoder.encode(text);
}

function asset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: "test-asset",
    version: "1.0.0",
    urls: ["https://a.example/x.bin", "https://b.example/x.bin"],
    cacheKey: "test.cache.1.0.0",
    ...overrides,
  };
}

describe("assets registry", () => {
  const cacheStore = new Map<string, Response>();
  const requests: string[] = [];

  beforeEach(() => {
    cacheStore.clear();
    requests.length = 0;
    const fakeCaches = {
      open: async () => ({
        match: async (key: string) => cacheStore.get(key) ?? null,
        put: async (key: string, response: Response) => {
          cacheStore.set(key, response);
        },
        delete: async (key: string) => cacheStore.delete(key),
      }),
    };
    Object.defineProperty(globalThis, "caches", { value: fakeCaches, configurable: true });
    const fakeFetch = async (url: string) => {
      requests.push(url);
      if (url.includes("a.example")) {
        return new Response("boom", { status: 500 });
      }
      return new Response("hello bytes", {
        status: 200,
        headers: { "content-length": "11" },
      });
    };
    Object.defineProperty(globalThis, "fetch", { value: fakeFetch, configurable: true });
  });

  afterEach(() => {
    delete (globalThis as { caches?: unknown }).caches;
    delete (globalThis as { fetch?: unknown }).fetch;
  });

  it("tries fallbacks in order (next only on network/5xx)", async () => {
    const bytes = await fetchAsset(asset({ bytes: 11 }));
    expect(bytesOf("hello bytes")).toEqual(bytes);
    expect(requests).toHaveLength(2);
    expect(requests[0]).toContain("a.example");
    expect(requests[1]).toContain("b.example");
  });

  it("caches under our key and reads back offline", async () => {
    const a = asset({ bytes: 11 });
    await fetchAsset(a);
    Object.defineProperty(globalThis, "fetch", {
      value: async () => {
        throw new Error("offline");
      },
      configurable: true,
    });
    const cached = await readCachedAsset(a);
    expect(cached).toEqual(bytesOf("hello bytes"));
  });

  it("hash mismatch hard-fails and never falls through", async () => {
    Object.defineProperty(globalThis, "fetch", {
      value: async (url: string) => {
        requests.push(url);
        return new Response("hello bytes", { status: 200, headers: { "content-length": "11" } });
      },
      configurable: true,
    });
    const a = asset({ bytes: 11, sha256: "f".repeat(64) });
    await expect(fetchAsset(a)).rejects.toMatchObject({ code: "hash-mismatch" });
    expect(requests).toHaveLength(1);
    expect(cacheStore.has(a.cacheKey)).toBe(false);
  });

  it("size mismatch is a hard fail", async () => {
    const a = asset({ bytes: 999 });
    await expect(fetchAsset(a)).rejects.toMatchObject({ code: "hash-mismatch" });
  });

  it("reports progress with host and byte counts", async () => {
    const events: Array<{ loaded: number; total: number; host: string }> = [];
    await fetchAsset(asset({ bytes: 11 }), {
      onProgress: (p) => events.push({ loaded: p.loadedBytes, total: p.totalBytes, host: p.host }),
    });
    expect(events.length).toBeGreaterThan(0);
    expect(events[events.length - 1]).toMatchObject({ loaded: 11, total: 11, host: "b.example" });
  });

  it("registry entries are immutable-lined and version-pinned", () => {
    for (const entry of ASSET_REGISTRY) {
      expect(entry.version).not.toBe("latest");
      expect(entry.urls.length).toBeGreaterThan(0);
      for (const url of entry.urls) {
        expect(url).not.toMatch(/\/latest\/|\/main\/|@latest/);
      }
    }
  });
});
