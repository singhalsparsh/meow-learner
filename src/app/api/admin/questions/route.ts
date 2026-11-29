import { NextResponse } from "next/server";
import { writeFile, mkdir, readdir, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { QuestionSchema } from "@/lib/content/schema";

const QUESTIONS_DIR = path.join(process.cwd(), "content", "questions");

function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toFile(question: unknown) {
  const parsed = QuestionSchema.safeParse(question);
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
