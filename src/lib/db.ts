import postgres from "postgres";

const isServer = typeof window === "undefined";

let cached: ReturnType<typeof createClient> | null = null;

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, { max: 3, idle_timeout: 20, prepare: false, ssl: "require" });
}

function sql() {
  if (!isServer) throw new Error("db.ts is server-only");
  if (!cached) cached = createClient();
  return cached;
}

let ensured = false;

export async function ensureQuestionsTable(): Promise<void> {
  if (ensured) return;
  await sql()`CREATE TABLE IF NOT EXISTS questions (
    slug text PRIMARY KEY,
    data jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`;
  ensured = true;
}

export async function listDbQuestions(): Promise<unknown[]> {
  await ensureQuestionsTable();
  const rows = await sql()`SELECT data FROM questions ORDER BY updated_at DESC`;
  return rows.map((row) => row.data);
}

export async function getDbQuestion(slug: string): Promise<unknown | null> {
  await ensureQuestionsTable();
  const rows = await sql()`SELECT data FROM questions WHERE slug = ${slug} LIMIT 1`;
  return rows.length ? rows[0]!.data : null;
}

export async function deleteDbQuestion(slug: string): Promise<void> {
  await ensureQuestionsTable();
  await sql()`DELETE FROM questions WHERE slug = ${slug}`;
}

export async function upsertQuestion(data: Record<string, unknown>): Promise<void> {
  await ensureQuestionsTable();
  await sql()`INSERT INTO questions (slug, data) VALUES (${String(data.slug)}, ${JSON.stringify(data)}::jsonb)
    ON CONFLICT (slug) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
}
