/**
 * Phase-boundary checker.
 *
 * Phase 2 allowlist: `codemirror`, `pyodide`, `clang` are legal ONLY under
 * `src/components/editor/**` and `src/lib/runtime/**`. `web-llm`,
 * `speechSynthesis`, `SpeechRecognition`, and `monaco` stay forbidden
 * everywhere (they belong to later phases and must not sneak in early).
 *
 * This is a script, not a unit test — the vitest suite stays green forever.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ALLOWED_DIRS = [
  path.join("src", "components", "editor"),
  path.join("src", "lib", "runtime"),
  path.join("src", "lib", "assets"),
  path.join("src", "lib", "llm"),
  path.join("src", "types"), // ambient declaration for the clang-wasm module
];

const ALLOWED_TOKENS = ["codemirror", "pyodide", "clang"];

const FORBIDDEN_EVERYWHERE = [
  "monaco",
  "web-llm",
  "speechSynthesis",
  "SpeechRecognition",
  "openai",
  "anthropic",
  "@ai-sdk",
];

const SRC = path.join(process.cwd(), "src");

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, files);
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

function isAllowed(file: string): boolean {
  return ALLOWED_DIRS.some((dir) => file.startsWith(path.join(process.cwd(), dir)));
}

const files = walk(SRC);
const violations: string[] = [];

for (const file of files) {
  const text = readFileSync(file, "utf8");
  const rel = path.relative(process.cwd(), file);

  for (const token of FORBIDDEN_EVERYWHERE) {
    if (text.includes(token)) {
      violations.push(`${rel} contains forbidden "${token}"`);
    }
  }

  if (!isAllowed(file)) {
    for (const token of ALLOWED_TOKENS) {
      if (text.includes(token)) {
        violations.push(`${rel} contains "${token}" outside editor/runtime — move it or tag the phase`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error("Phase boundary violated:");
  for (const violation of violations) {
    console.error(`  - ${violation}`);
  }
  process.exit(1);
}

console.log(`Phase boundary OK: no forbidden libs in src/ (${files.length} files checked).`);
