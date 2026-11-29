/**
 * Content QA script: validates every content/questions/*.json against the zod
 * contract and prints a summary table. Exits non-zero on any broken file so CI
 * fails loudly. Run via `pnpm content:validate`.
 */
import { listQuestions } from "../src/lib/content/load";

function main(): void {
  const questions = listQuestions();

  console.log(`Validated ${questions.length} question file(s)\n`);
  console.log("slug".padEnd(16) + "difficulty".padEnd(12) + "tests".padEnd(6) + "visible".padEnd(8) + "hints".padEnd(6) + "langs");
  console.log("-".repeat(64));

  for (const question of questions) {
    const visible = question.tests.filter((test) => !test.hidden).length;
    const langs = Object.keys(question.starterCode).join(",");
    console.log(
      question.slug.padEnd(16) +
        question.difficulty.padEnd(12) +
        String(question.tests.length).padEnd(6) +
        String(visible).padEnd(8) +
        String(question.hints.length).padEnd(6) +
        langs,
    );
  }

  console.log("\nContent OK.");
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
