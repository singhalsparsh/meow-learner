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
    voiceReady: true,
    glossary: [
      { term: "array", plain: "a list of numbers in order" },
      { term: "target", plain: "the sum we are looking for" },
    ],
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
    tutorScript: {
      intro: "i",
      conceptCheck: ["c"],
      wrapUp: ["w"],
      coldOpen: {
        greet: "Hi, I'm Mochi. We'll solve this together, and I'll wait for you.",
        frame: "Two positions in the list add up to the target — find them.",
        example: "Two plus seven is nine, so the answer is zero and one.",
        tests: "Six tests exist, some hidden. Wrong answer means output didn't match.",
        handover: "Check every pair first. Say 'stuck' any time.",
      },
    },
    limits: { timeMs: 5000, memoryMb: 256 },
  };
}
