/**
 * Copies the browser-runtime assets from node_modules into public/ so the
 * workers can fetch them same-origin (offline-capable via Cache API in the
 * runtime loader). Run after install: `pnpm assets:copy`.
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

function copyDir(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
  console.log(`copied ${from} -> ${to}`);
}

const clangAssets = resolve(root, "node_modules/@live-codes/clang-wasm/assets");
if (existsSync(clangAssets)) {
  copyDir(clangAssets, resolve(root, "public/clang"));
  // Defect 2: self-host the toolchain under a pinned, versioned path —
  // no CDN at runtime, one code path in dev and prod.
  copyDir(clangAssets, resolve(root, "public/wasm/clang-v0.3.0"));
} else {
  console.error("missing @live-codes/clang-wasm/assets — run pnpm install first");
  process.exit(1);
}

// Static classic workers (no Turbopack bundling): clang toolchain IIFE plus
// the worker scripts themselves under public/workers/.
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

const pyodidePkg = resolve(root, "node_modules/pyodide");
const pyTarget = resolve(root, "public/pyodide");
mkdirSync(pyTarget, { recursive: true });
for (const file of ["pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json", "pyodide.asm.mjs", "pyodide.mjs", "pyodide.js"]) {
  const src = resolve(pyodidePkg, file);
  if (existsSync(src)) {
    cpSync(src, resolve(pyTarget, file));
    console.log(`copied ${file} -> public/pyodide/`);
  }
}
