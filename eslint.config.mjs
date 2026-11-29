import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Vendored runtime assets (copied from node_modules) + gitignored scratch.
    "public/clang/**",
    "public/pyodide/**",
    "public/wasm/**",
    "public/workers/**",
    "spike/**",
  ]),
]);

export default eslintConfig;
