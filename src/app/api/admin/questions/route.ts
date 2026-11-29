import { NextResponse } from "next/server";
import { writeFile, mkdir, readdir, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { QuestionSchema } from "@/lib/content/schema";
import { deleteDbQuestion, upsertQuestion } from "@/lib/db";

const QUESTIONS_DIR = path.join(process.cwd(), "content", "questions");

function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function str(value: unknown): string {
  return value == null ? "" : String(value);
}

function strArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => str(item)).filter((item) => item.trim().length > 0);
}

function coerceQuestion(rawValue: unknown): Record<string, unknown> {
  const t = (rawValue ?? {}) as Record<string, unknown>;
  const slug = sanitizeSlug(str(t.slug || t.id));
  const topics = strArray(t.topics);
  const testsRaw = Array.isArray(t.tests) ? t.tests : [];
  const tests = testsRaw.map((item, index) => {
    const test = (item ?? {}) as Record<string, unknown>;
    return {
      id: str(test.id) || String(index + 1),
      input: str(test.input),
      expected: str(test.expected),
      hidden: Boolean(test.hidden),
      explain: test.explain == null ? undefined : str(test.explain),
    };
  });
  while (tests.length < 4) {
    const last = tests[tests.length - 1];
    tests.push({
      id: String(tests.length + 1),
      input: str(last?.input),
      expected: str(last?.expected),
      hidden: true,
      explain: undefined,
    });
  }

  const bullets = strArray((t.solution as Record<string, unknown> | undefined)?.approachBullets);
  const approachBullets =
    bullets.length >= 2 ? bullets : ["Read the problem carefully.", "Look for the repeated pattern."];
  const mistakes = strArray((t.solution as Record<string, unknown> | undefined)?.commonMistakes);
  const commonMistakes = mistakes.length >= 1 ? mistakes : ["Off-by-one errors."];

  const complexityRaw = (t.solution as Record<string, unknown> | undefined)?.complexity;
  const complexity =
    typeof complexityRaw === "object" && complexityRaw !== null
      ? { time: str((complexityRaw as Record<string, unknown>).time), space: str((complexityRaw as Record<string, unknown>).space) }
      : { time: str(complexityRaw) || "O(n)", space: "O(1)" };

  const codeOf = (source: unknown) => {
    const s = (source ?? {}) as Record<string, unknown>;
    return { python: str(s.python), c: str(s.c), cpp: str(s.cpp) };
  };
  const starter = codeOf(t.starterCode);
  const solutionCode = codeOf((t.solution as Record<string, unknown> | undefined)?.code);

  const hintsRaw = Array.isArray(t.hints) ? t.hints : [];
  const hints =
    hintsRaw.length >= 3
      ? hintsRaw.slice(0, 4).map((hint, index) => {
          const h = (hint ?? {}) as Record<string, unknown>;
          return {
            level: Number(h.level) || Math.min(index + 1, 3),
            kind: ["nudge", "concept", "sketch", "reveal"].includes(str(h.kind)) ? str(h.kind) : "nudge",
            text: str(h.text) || approachBullets[Math.min(index, approachBullets.length - 1)]!,
          };
        })
      : [
          { level: 1, kind: "nudge", text: approachBullets[0]! },
          { level: 2, kind: "concept", text: approachBullets[1]! },
          { level: 3, kind: "sketch", text: approachBullets[2] ?? "Write out the key steps." },
        ];

  const scriptRaw = (t.tutorScript ?? {}) as Record<string, unknown>;
  const coldRaw = (scriptRaw.coldOpen ?? {}) as Record<string, unknown>;
  const glossaryRaw = Array.isArray(t.glossary) ? t.glossary : [];
  const harnessRaw = (t.harness ?? {}) as Record<string, unknown>;
  const pair = (mode: unknown) => {
    const m = (mode ?? {}) as Record<string, unknown>;
    return { c: m.c == null ? "" : str(m.c), cpp: m.cpp == null ? "" : str(m.cpp) };
  };

  return {
    version: Number(t.version) || 1,
    id: slug,
    slug,
    title: str(t.title) || "Untitled",
    difficulty: ["easy", "medium", "hard"].includes(str(t.difficulty)) ? str(t.difficulty) : "easy",
    topics: topics.length ? topics : ["general"],
    ioMode: str(t.ioMode) === "function" ? "function" : "stdio",
    voiceReady: Boolean(t.voiceReady),
    glossary: glossaryRaw
      .filter((entry) => {
        const e = entry as Record<string, unknown>;
        return Boolean(e.term && e.plain);
      })
      .map((entry) => {
        const e = entry as Record<string, unknown>;
        return { term: str(e.term), plain: str(e.plain) };
      }),
    harness: {
      raw: pair(harnessRaw.raw),
      leetcode: pair(harnessRaw.leetcode),
    },
    estimatedMinutes: Number(t.estimatedMinutes) || 15,
    statement: {
      markdown:
        str((t.statement as Record<string, unknown> | undefined)?.markdown) ||
        `Problem: ${slug}. Given the input format described, compute the required output and print it exactly as expected.`,
      inputFormat: str((t.statement as Record<string, unknown> | undefined)?.inputFormat),
      outputFormat: str((t.statement as Record<string, unknown> | undefined)?.outputFormat),
      examples: (Array.isArray((t.statement as Record<string, unknown> | undefined)?.examples)
        ? ((t.statement as Record<string, unknown>).examples as unknown[])
        : [{ input: "", output: "" }]
      )
        .slice(0, 9)
        .map((example) => {
          const e = example as Record<string, unknown>;
          return { input: str(e.input), output: str(e.output) };
        }),
    },
    constraints: strArray(t.constraints).length ? strArray(t.constraints) : ["No extra constraints"],
    starterCode: starter,
    solutionLeet: t.solutionLeet == null ? undefined : codeOf(t.solutionLeet),
    solution: {
      code: solutionCode,
      approachBullets,
      commonMistakes,
      complexity,
    },
    tests,
    hints,
    tutorScript: {
      intro: str(scriptRaw.intro),
      conceptCheck: strArray(scriptRaw.conceptCheck).length ? strArray(scriptRaw.conceptCheck) : ["What is the first step?"],
      stallPrompt: scriptRaw.stallPrompt == null ? undefined : str(scriptRaw.stallPrompt),
      wrapUp: strArray(scriptRaw.wrapUp).length ? strArray(scriptRaw.wrapUp) : ["Nice work."],
      coldOpen: coldRaw.greet || coldRaw.frame || coldRaw.example || coldRaw.tests || coldRaw.handover
        ? {
            greet: str(coldRaw.greet),
            frame: str(coldRaw.frame),
            example: str(coldRaw.example),
            tests: str(coldRaw.tests),
            handover: str(coldRaw.handover),
          }
        : undefined,
    },
    limits: {
      timeMs: Number((t.limits as Record<string, unknown> | undefined)?.timeMs) || 5000,
      memoryMb: (t.limits as Record<string, unknown> | undefined)?.memoryMb == null
        ? undefined
        : Number((t.limits as Record<string, unknown>).memoryMb),
    },
  };
}

function toFile(question: unknown) {
  const coerced = coerceQuestion(question);
  const parsed = QuestionSchema.safeParse(coerced);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  }
  const q = parsed.data;
  const slug = sanitizeSlug(q.slug || q.id);
  if (!slug) return { ok: false as const, error: "slug is required" };
  const payload = { ...q, id: slug, slug };
  return { ok: true as const, slug, payload };
}

export async function GET(request: Request) {
  try {
    await mkdir(QUESTIONS_DIR, { recursive: true });
    const url = new URL(request.url);
    const slug = url.searchParams.get("slug");
    if (url.searchParams.get("export") === "1") {
      const files = (await readdir(QUESTIONS_DIR)).filter((f) => f.endsWith(".json"));
      const all: unknown[] = [];
      for (const file of files) {
        try {
          all.push(JSON.parse(await readFile(path.join(QUESTIONS_DIR, file), "utf8")));
        } catch {
          // skip malformed
        }
      }
      return NextResponse.json({ ok: true, questions: all });
    }
    if (slug) {
      const filePath = path.join(QUESTIONS_DIR, `${sanitizeSlug(slug)}.json`);
      const raw = JSON.parse(await readFile(filePath, "utf8"));
      return NextResponse.json({ ok: true, question: raw });
    }
    const files = (await readdir(QUESTIONS_DIR)).filter((f) => f.endsWith(".json"));
    const questions = [];
    for (const file of files) {
      try {
        const raw = JSON.parse(await readFile(path.join(QUESTIONS_DIR, file), "utf8"));
        questions.push({
          id: raw.id,
          slug: raw.slug,
          title: raw.title,
          difficulty: raw.difficulty,
          topics: raw.topics ?? [],
        });
      } catch {
        // skip malformed files
      }
    }
    questions.sort((a, b) => String(a.title).localeCompare(String(b.title)));
    return NextResponse.json({ ok: true, questions });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await mkdir(QUESTIONS_DIR, { recursive: true });
    const body = (await request.json()) as { slugs?: string[] };
    const slugs = (body.slugs ?? []).map(sanitizeSlug).filter(Boolean);
    const deleted: string[] = [];
    const missing: string[] = [];
    for (const slug of slugs) {
      const filePath = path.join(QUESTIONS_DIR, `${slug}.json`);
      try {
        await unlink(filePath);
        try {
          await deleteDbQuestion(slug);
        } catch {
          // DB unavailable
        }
        deleted.push(slug);
      } catch {
        missing.push(slug);
      }
    }
    return NextResponse.json({ ok: true, deleted, missing });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    await mkdir(QUESTIONS_DIR, { recursive: true });
    const body = await request.json();
    const items = Array.isArray(body) ? body : [body];

    if (items.length === 0) {
      return NextResponse.json({ ok: false, error: "No questions supplied" }, { status: 400 });
    }

    const written: string[] = [];
    const errors: string[] = [];

    for (const item of items) {
      const result = toFile(item);
      if (!result.ok) {
        errors.push(result.error);
        continue;
      }
      const filePath = path.join(QUESTIONS_DIR, `${result.slug}.json`);
      await writeFile(filePath, JSON.stringify(result.payload, null, 2) + "\n", "utf8");
      try {
        await upsertQuestion(result.payload as Record<string, unknown>);
      } catch {
        // DB unavailable — file write still persisted.
      }
      written.push(result.slug);
    }

    return NextResponse.json({ ok: true, written, errors });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
