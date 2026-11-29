/**
 * Phase 3 Task 0 — asset registry.
 *
 * The single place any heavy asset (compiler binaries, sysroots, model
 * weights, python wheels) is described and fetched. Our origin never serves
 * these bytes: URLs are immutable + version-pinned upstream hosts, downloads
 * are verified (sha256 when pinned, always byte-counted), cached in the Cache
 * API under our own key, and re-useable fully offline.
 *
 * Hard rules:
 * - Never a floating `latest` / branch name / `main`.
 * - Ordered fallbacks; move to the next only on network/5xx failure.
 * - A hash mismatch is a HARD fail (tampering / bad pin) — no fallback, the
 *   cache entry is deleted.
 * - Download once, verify, then cache. Re-fetch is per-file granularity.
 * - One code path in dev and prod (no import.meta.url-derived magic, nothing
 *   under public/, nothing through /api/* or the Next asset pipeline).
 */

export interface Asset {
  id: string; // 'clang' | 'clang-sysroot' | 'model.mochi-lite' | …
  version: string; // exact, immutable
  urls: readonly string[]; // ordered fallbacks, all immutable + version-pinned
  bytes?: number; // expected size (progress + sanity)
  sha256?: string; // hex digest; verified after download when present
  cacheKey: string; // our own Cache API key namespace
}

export interface AssetProgress {
  kind: "download";
  loadedBytes: number;
  totalBytes: number;
  host: string;
}

export class AssetError extends Error {
  constructor(message: string, readonly code: "hash-mismatch" | "network" | "cache" | "canceled") {
    super(message);
    this.name = "AssetError";
  }
}

function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as unknown as ArrayBuffer);
  return hex(digest);
}

/** Resolve the Cache API (browser; injectable for tests). */
export function getCacheStorage(): CacheStorage | null {
  return typeof caches !== "undefined" ? caches : null;
}

/** Read a previously cached asset (offline path). Returns null when absent. */
export async function readCachedAsset(asset: Asset): Promise<Uint8Array | null> {
  const storage = getCacheStorage();
  if (!storage) return null;
  try {
    const cache = await storage.open(asset.cacheKey);
    const response = await cache.match(asset.cacheKey);
    if (!response) return null;
    const buffer = await response.arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

export async function hasCachedAsset(asset: Asset): Promise<boolean> {
  return (await readCachedAsset(asset)) !== null;
}

async function cachePut(asset: Asset, bytes: Uint8Array): Promise<void> {
  const storage = getCacheStorage();
  if (!storage) return;
  const cache = await storage.open(asset.cacheKey);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  await cache.put(asset.cacheKey, new Response(new Blob([copy])));
}

async function cacheDelete(asset: Asset): Promise<void> {
  const storage = getCacheStorage();
  if (!storage) return;
  try {
    const cache = await storage.open(asset.cacheKey);
    await cache.delete(asset.cacheKey);
  } catch {
    // ignore
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "unknown";
  }
}

async function downloadUrl(
  asset: Asset,
  url: string,
  onProgress?: (p: AssetProgress) => void,
): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new AssetError(`GET ${url} -> ${response.status}`, "network");
  }

  const totalBytes = (asset.bytes ?? Number(response.headers.get("content-length"))) || 0;
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  if (response.body) {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      if (totalBytes > 0) {
        onProgress?.({ kind: "download", loadedBytes: loaded, totalBytes, host: hostOf(url) });
      }
    }
  } else {
    const buffer = new Uint8Array(await response.arrayBuffer());
    chunks.push(buffer);
    loaded = buffer.byteLength;
  }

  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  if (asset.bytes !== undefined && bytes.byteLength !== asset.bytes) {
    throw new AssetError(
      `size mismatch for ${asset.id}@${asset.version}: expected ${asset.bytes}, got ${bytes.byteLength}`,
      "hash-mismatch",
    );
  }

  if (asset.sha256) {
    const digest = await sha256Hex(bytes);
    if (digest !== asset.sha256.toLowerCase()) {
      // Hard fail — never fall through to the next host.
      await cacheDelete(asset);
      throw new AssetError(
        `sha256 mismatch for ${asset.id}@${asset.version}: expected ${asset.sha256}, got ${digest}`,
        "hash-mismatch",
      );
    }
  }

  return bytes;
}

/**
 * Fetch an asset: try each pinned URL in order (next only on network/5xx),
 * verify, cache under our key. Returns the verified bytes.
 */
export async function fetchAsset(
  asset: Asset,
  options?: { onProgress?: (p: AssetProgress) => void; cache?: boolean },
): Promise<Uint8Array> {
  const cacheLookup = options?.cache !== false;
  if (cacheLookup) {
    const cached = await readCachedAsset(asset);
    if (cached) return cached;
  }

  let lastError: unknown = null;
  for (const url of asset.urls) {
    try {
      const bytes = await downloadUrl(asset, url, options?.onProgress);
      if (cacheLookup) {
        await cachePut(asset, bytes);
      }
      return bytes;
    } catch (error) {
      if (error instanceof AssetError && error.code === "hash-mismatch") {
        throw error;
      }
      lastError = error;
    }
  }

  throw new AssetError(
    `all fallbacks failed for ${asset.id}@${asset.version}: ${String(lastError)}`,
    "network",
  );
}

/** Delete a cached copy (used for retry after corruption). */
export function evictAsset(asset: Asset): Promise<void> {
  return cacheDelete(asset);
}

/**
 * The registry. Entries are immutable pins; `bytes`/`sha256` are filled when
 * the upstream artifact is measured (see docs/model-tiers.md for the model).
 */
export const ASSET_REGISTRY: readonly Asset[] = [
  // Clang/WASI toolchain (C/C++ judge) — @live-codes/clang-wasm 0.3.0,
  // served by the upstream npm CDN (jsDelivr → unpkg).
  {
    id: "clang",
    version: "0.3.0",
    urls: [
      "https://cdn.jsdelivr.net/npm/@live-codes/clang-wasm@0.3.0/assets/bin/clang.wasm.gz",
      "https://unpkg.com/@live-codes/clang-wasm@0.3.0/assets/bin/clang.wasm.gz",
    ],
    bytes: 15_721_977,
    cacheKey: "ml.asset.clang.v0.3.0.wasm",
  },
  {
    id: "clang-lld",
    version: "0.3.0",
    urls: [
      "https://cdn.jsdelivr.net/npm/@live-codes/clang-wasm@0.3.0/assets/bin/lld.wasm.gz",
      "https://unpkg.com/@live-codes/clang-wasm@0.3.0/assets/bin/lld.wasm.gz",
    ],
    bytes: 7_837_837,
    cacheKey: "ml.asset.clang.v0.3.0.lld",
  },
  {
    id: "clang-memfs",
    version: "0.3.0",
    urls: [
      "https://cdn.jsdelivr.net/npm/@live-codes/clang-wasm@0.3.0/assets/bin/memfs.wasm.gz",
      "https://unpkg.com/@live-codes/clang-wasm@0.3.0/assets/bin/memfs.wasm.gz",
    ],
    bytes: 38_702,
    cacheKey: "ml.asset.clang.v0.3.0.memfs",
  },
  {
    id: "wasm-sysroot",
    version: "0.3.0",
    urls: [
      "https://cdn.jsdelivr.net/npm/@live-codes/clang-wasm@0.3.0/assets/bin/sysroot.tar.gz",
      "https://unpkg.com/@live-codes/clang-wasm@0.3.0/assets/bin/sysroot.tar.gz",
    ],
    bytes: 5_401_380,
    cacheKey: "ml.asset.clang.v0.3.0.sysroot",
  },
  {
    id: "clang-manifest",
    version: "0.3.0",
    urls: [
      "https://cdn.jsdelivr.net/npm/@live-codes/clang-wasm@0.3.0/assets/runtime-manifest.v1.json",
      "https://unpkg.com/@live-codes/clang-wasm@0.3.0/assets/runtime-manifest.v1.json",
    ],
    bytes: 676,
    cacheKey: "ml.asset.clang.v0.3.0.manifest",
  },
  // Model (Phase 3 §1) — Hugging Face MLC prebuilt artifacts. The commit SHA
  // is pinned during tier measurement (docs/model-tiers.md); the entry shape is
  // final.
  {
    id: "model.mochi-lite",
    version: "qwen2.5-0.5b-instruct-q4f16_1-mlc-<commit-sha>",
    urls: [
      "https://huggingface.co/mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC/resolve/<commit-sha>/ndarray-cache.json",
    ],
    bytes: undefined,
    sha256: undefined,
    cacheKey: "ml.asset.model.mochi-lite",
  },
];
