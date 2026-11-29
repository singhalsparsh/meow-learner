import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { QuestionSchema, type Question } from "./schema";

/**
 * Server-side question loader. Content is build-time static data; we read the
 * JSON files once at module load, validate every file against QuestionSchema,
 * and throw a descriptive error if anything is broken (covers "throw at build
 * time when a file fails validation or two questions share a slug").
 */
const QUESTIONS_DIR = path.join(process.cwd(), "content", "questions");

function loadQuestions(): Question[] {
  const entries = readdirSync(QUESTIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .sort((a, b) => a.name.localeCompare(b.name));

  const questions: Question[] = [];
  const errors: string[] = [];

  for (const entry of entries) {
    const filePath = path.join(QUESTIONS_DIR, entry.name);
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(filePath, "utf8"));
    } catch (error) {
      errors.push(`${entry.name}: not valid JSON (${(error as Error).message})`);
      continue;
    }
    const parsed = QuestionSchema.safeParse(raw);
    if (!parsed.success) {
      const detail = parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ");
      errors.push(`${entry.name}: ${detail}`);
      continue;
    }
    questions.push(parsed.data);
  }

  const seen = new Map<string, string>();
  for (const question of questions) {
    if (seen.has(question.slug)) {
      errors.push(`duplicate slug "${question.slug}" in ${seen.get(question.slug)} and ${question.id}.json`);
    }
    seen.set(question.slug, `${question.id}.json`);
  }

  if (errors.length > 0) {
    throw new Error(`Content validation failed (${errors.length} issue(s)):\n- ${errors.join("\n- ")}`);
  }

  return questions;
}

export const questions: Question[] = loadQuestions();

export function listQuestions(): Question[] {
  return questions;
}

export function getQuestionBySlug(slug: string): Question | undefined {
  return questions.find((question) => question.slug === slug);
}

// ---- Database-backed dynamic loading (admin-added questions appear live) ----

export async function listQuestionsForSite(): Promise<Question[]> {
  try {
    const { listDbQuestions } = await import("@/lib/db");
    const rows = await listDbQuestions();
    if (rows.length > 0) {
      const valid = rows.filter((row) => QuestionSchema.safeParse(row).success) as Question[];
      if (valid.length > 0) return valid;
    }
  } catch {
    // DB unavailable — fall back to bundled content.
  }
  return listQuestions();
}

export async function getQuestionBySlugForSite(slug: string): Promise<Question | undefined> {
  try {
    const { getDbQuestion } = await import("@/lib/db");
    const row = await getDbQuestion(slug);
    if (row && QuestionSchema.safeParse(row).success) return row as Question;
  } catch {
    // fall through
  }
  return questions.find((question) => question.slug === slug);
}

export function questionCount(): number {
  return questions.length;
}
