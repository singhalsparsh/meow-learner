import { describe, expect, it } from "vitest";
import { runTests } from "../../src/lib/runtime/judge";
import type { Question } from "../../src/lib/content/schema";
import type { RawRun } from "../../src/lib/runtime/worker-runtime";

/**
 * A hidden test that fails must never surface input/expected/actual — enforced
 * here at the judge boundary (B2/B6.6), not in the view.
 */
function questionFixture(): Question {
  return {
    version: 1,
    id: "two-sum",
    slug: "two-sum",
    title: "Two Sum",
    difficulty: "easy",
    topics: ["arrays"],
    ioMode: "stdio",
    statement: {
      markdown: "Find two positions whose values add up to the target.",
      examples: [{ input: "4\n2 7\n9", output: "0 1" }],
    },
    constraints: ["2 <= n <= 200000"],
    starterCode: {
      python: "def main():\n    pass\n",
      c: "int main(void) { return 0; }\n",
      cpp: "int main() { return 0; }\n",
    },
    tests: [
      { id: "t1", input: "in-visible", expected: "0 1", hidden: false, comparator: "tokens" },
      { id: "t2", input: "SECRET-INPUT", expected: "SECRET-OUTPUT", hidden: true, comparator: "tokens" },
    ],
    hints: [],
    solution: {
      code: {
        python: "def main():\n    pass\n",
        c: "int main(void) { return 0; }\n",
        cpp: "int main() { return 0; }\n",
      },
      approachBullets: ["a"],
      commonMistakes: ["b"],
      complexity: { time: "O(n)", space: "O(n)" },
    },
    tutorScript: { intro: "i", conceptCheck: ["c"], wrapUp: ["w"] },
    limits: { timeMs: 5000, memoryMb: 256 },
  };
}

function rawRun(partial: Partial<RawRun> = {}): RawRun {
  return {
    stdout: "",
    stderr: "",
    exitCode: 0,
    compileMs: 0,
    runMs: 0,
    timedOut: false,
    ...partial,
  };
}

describe("judge — hidden tests never leak", () => {
  it("strips input/expected/actual from a hidden failure", async () => {
    const seenInputs: string[] = [];
    const outcomes = await runTests(questionFixture(), "python", "source", {
      all: true,
      runner: async (_lang, _compiledId, stdin) => {
        seenInputs.push(stdin);
        return rawRun({ stdout: "wrong answer" });
      },
    });

    expect(outcomes).toHaveLength(2);

    const visible = outcomes[0]!;
    const hidden = outcomes[1]!;

    expect(visible.hidden).toBe(false);
    expect(visible.expected).toBe("0 1");
    expect(visible.actual).toBe("wrong answer");

    expect(hidden.hidden).toBe(true);
    expect(hidden.expected).toBeUndefined();
    expect(hidden.actual).toBeUndefined();
    // Hidden outcome must not carry the secret input anywhere.
    expect(JSON.stringify(hidden)).not.toContain("SECRET-INPUT");
    expect(JSON.stringify(hidden)).not.toContain("SECRET-OUTPUT");
    // The runner still saw the input, but it never reached the outcome.
    expect(seenInputs).toContain("SECRET-INPUT");
  });

  it("stops after the first failure unless all is set", async () => {
    const seen: string[] = [];
    const stopped = await runTests(questionFixture(), "python", "source", {
      runner: async (_lang, _compiledId, stdin, timeMs) => {
        seen.push(`${stdin}:${timeMs}`);
        return rawRun({ stdout: "x" });
      },
    });
    expect(stopped).toHaveLength(1);
    expect(seen).toHaveLength(1);

    const all = await runTests(questionFixture(), "python", "source", {
      all: true,
      runner: async (_lang, _compiledId, stdin, timeMs) => {
        seen.push(`${stdin}:${timeMs}`);
        return rawRun({ stdout: "x" });
      },
    });
    expect(all).toHaveLength(2);
    expect(seen).toHaveLength(3);
  });

  it("reports AC only when output matches", async () => {
    const outcomes = await runTests(questionFixture(), "python", "source", {
      runner: async () => rawRun({ stdout: "0 1" }),
    });
    expect(outcomes[0]!.passed).toBe(true);
    expect(outcomes[0]!.result.verdict).toBe("AC");
  });

  it("refuses ioMode 'function' questions with the Phase 5 message", async () => {
    const q = questionFixture();
    q.ioMode = "function";
    await expect(runTests(q, "python", "source", { runner: async () => rawRun() })).rejects.toThrow(
      "This question needs the function harness, coming in Phase 5.",
    );
  });

  it("visibleOnly runs only the non-hidden tests", async () => {
    const seen: string[] = [];
    const outcomes = await runTests(questionFixture(), "python", "source", {
      visibleOnly: true,
      runner: async (_lang, _compiledId, stdin) => {
        seen.push(stdin);
        return rawRun({ stdout: "0 1" });
      },
    });
    expect(seen).toEqual(["in-visible"]);
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0]!.hidden).toBe(false);
  });

  it("strips hidden stdout/stderr/diagnostics from the outcome", async () => {
    const outcomes = await runTests(questionFixture(), "python", "source", {
      all: true,
      runner: async (_lang, _compiledId, stdin) => {
        if (stdin === "SECRET-INPUT") {
          return rawRun({ stdout: "leak", stderr: "trace", diagnostics: "boom" });
        }
        return rawRun({ stdout: "0 1" });
      },
    });
    const hidden = outcomes[1]!;
    expect(hidden.result.stdout).toBe("");
    expect(hidden.result.stderr).toBe("");
    expect(hidden.result.diagnostics).toBeUndefined();
    expect(JSON.stringify(hidden)).not.toContain("leak");
  });

  describe("Defect 1 — compile is never charged to the run budget", () => {
    it("a compile budget timeout is CE, never TLE, and the runner is never called", async () => {
      let calls = 0;
      const outcomes = await runTests(questionFixture(), "cpp", "source", {
        all: true,
        prepared: { compiledId: "", compileMs: 30000, error: "Compilation timed out after 30s" },
        runner: async () => {
          calls += 1;
          return rawRun({ stdout: "0 1" });
        },
      });
      expect(calls).toBe(0);
      expect(outcomes).toHaveLength(2);
      for (const outcome of outcomes) {
        expect(outcome.result.verdict).toBe("CE");
        expect(outcome.result.timedOut).toBe(false);
        expect(outcome.result.diagnostics).toContain("Compilation timed out");
      }
    });

    it("compile diagnostics are CE with the compiler message", async () => {
      const outcomes = await runTests(questionFixture(), "cpp", "broken", {
        prepared: { compiledId: "x", compileMs: 900, diagnostics: "main.cpp:2:21: error: use of undeclared identifier 'nope'" },
        runner: async () => rawRun({ stdout: "0 1" }),
      });
      expect(outcomes[0]!.result.verdict).toBe("CE");
      expect(outcomes[0]!.result.diagnostics).toContain("main.cpp:2:21");
      expect(outcomes[0]!.result.compileMs).toBe(900);
    });

    it("prepare/run separation — runs happen per test, compile once", async () => {
      const runs: string[] = [];
      const outcomes = await runTests(questionFixture(), "cpp", "source", {
        prepared: { compiledId: "c1", compileMs: 3100 },
        runner: async (_lang, compiledId, stdin) => {
          expect(compiledId).toBe("c1");
          runs.push(stdin);
          return rawRun({ stdout: "0 1" });
        },
      });
      expect(runs).toHaveLength(2);
      expect(outcomes[0]!.passed).toBe(true);
      expect(outcomes[0]!.result.verdict).toBe("AC");
    });
  });
});
