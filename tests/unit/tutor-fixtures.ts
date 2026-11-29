import type { Question } from "../../src/lib/content/schema";

export function questionFixture(): Question {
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
      { id: "t1", input: "4\n2 7 11\n9", expected: "0 1", hidden: false, comparator: "tokens" },
      { id: "t2", input: "SECRET", expected: "SECRET", hidden: true, comparator: "tokens" },
    ],
    hints: [
      { level: 1, kind: "nudge", text: "Brute force checks every pair." },
      { level: 2, kind: "concept", text: "Compute the partner you still need." },
      { level: 3, kind: "sketch", text: "Keep a map from value to index." },
    ],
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
