/**
 * Minimal ambient declarations for @live-codes/clang-wasm (JSDoc source, no
 * bundled .d.ts). Only the surface the Phase 2 judge uses is typed.
 */
declare module "@live-codes/clang-wasm" {
  export interface CompilerRunResult {
    stdout: string;
    stderr: string;
    output: string;
    errors: string[];
    exitCode: number | null;
    compileMs?: number;
    runMs?: number | null;
    timedOut?: boolean;
  }

  export interface Compiler {
    readonly std: string | null;
    readonly standards: string[];
    run(
      code: string,
      input?: string | Uint8Array,
      runOptions?: {
        std?: string | null;
        args?: string[];
      },
    ): Promise<CompilerRunResult>;
    dispose(): Promise<void>;
  }

  export interface CreateCompilerOptions {
    baseUrl?: string | URL;
    objectiveCBaseUrl?: string | URL;
    std?: string | null;
    compileArgs?: string[];
    args?: string[];
    fileName?: string;
    onProgress?: (value: number) => void;
    maxAssetBytes?: number;
  }

  export function createCompiler(
    language: string,
    options?: CreateCompilerOptions,
  ): Promise<Compiler>;

  export function standardsFor(language: string): string[];

  export const LANGUAGE_IDS: readonly string[];
}
