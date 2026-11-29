/**
 * Phase 3 Task 0 — no heavy assets are vendored anymore. The only runtime
 * asset copied from node_modules is the Clang toolchain's worker IIFE (JS
 * glue, ~300 KB — not a compiler binary / sysroot). The actual compiler
 * binaries, sysroots and model weights ship from upstream hosts via
 * src/lib/assets/registry.ts and are cached on-device.
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

const workersDir = resolve(root, "public/workers");
mkdirSync(workersDir, { recursive: true });

const toolchainIife = resolve(root, "node_modules/@live-codes/clang-wasm/dist/clang-wasm-toolchain.global.js");
if (existsSync(toolchainIife)) {
  cpSync(toolchainIife, resolve(workersDir, "clang-toolchain.global.js"));
  console.log("copied clang-wasm-toolchain.global.js -> public/workers/");
} else {
  console.error("missing @live-codes/clang-wasm/dist/clang-wasm-toolchain.global.js");
  process.exit(1);
}
