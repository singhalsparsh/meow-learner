/**
 * Phase-boundary checker. Fails by design once a later phase lands — e.g. it
 * will trip the moment Phase 2 adds the editor/judge packages — so it is a
 * script, not a unit test, and is deliberately kept OUT of the vitest suite
 * (which must stay green forever).
 *
 * TODO(phase-2): extend the forbidden list with whatever packages Phase 2
 * legitimately introduces once this check is expected to start failing.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const FORBIDDEN = [
  "codemirror",
  "monaco",
  "pyodide",
  "web-llm",
  "clang",
  "speechSynthesis",
  "SpeechRecognition",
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

const files = walk(SRC);
const violations: string[] = [];

for (const file of files) {
  const text = readFileSync(file, "utf8");
  const rel = path.relative(process.cwd(), file);
  for (const token of FORBIDDEN) {
    if (text.includes(token)) {
      violations.push(`${rel} contains "${token}"`);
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
