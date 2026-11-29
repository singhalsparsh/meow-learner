"use client";

import { useEffect, useRef, useState } from "react";

const TEMPLATE = {
  id: "example-question",
  slug: "example-question",
  title: "Example Question",
  difficulty: "easy",
  source: "custom",
  topics: ["array"],
  ioMode: "stdio",
  estimatedMinutes: 15,
  statement: {
    markdown: "Explain the problem here.",
    inputFormat: "First line: integer n.",
    outputFormat: "Print the answer.",
    examples: [{ input: "3\n1 2 3\n", output: "6" }],
  },
  constraints: ["1 <= n <= 100"],
  starterCode: { python: "", c: "// your code here", cpp: "// your code here" },
  solution: {
    approachBullets: ["Explain the approach."],
    complexity: "O(n)",
    code: { python: "", c: "// solution", cpp: "// solution" },
  },
  tests: [
    { input: "3\n1 2 3\n", expected: "6", hidden: false },
    { input: "0\n", expected: "0", hidden: true },
  ],
};

const EXAMPLE_JSON = JSON.stringify([TEMPLATE], null, 2);

function blankTemplateJson(): string {
  return JSON.stringify(TEMPLATE, null, 2);
}

export function AdminPage() {
  const [authed, setAuthed] = useState(() => {
    try {
      return window.localStorage.getItem("mow.admin.ok") === "1";
    } catch {
      return false;
    }
  });
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [draft, setDraft] = useState(blankTemplateJson());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [existing, setExisting] = useState<Array<{ id: string; slug: string; title: string; difficulty: string }>>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadList = async () => {
    try {
      const res = await fetch("/api/admin/questions");
      const data = (await res.json()) as { ok?: boolean; questions?: Array<{ id: string; slug: string; title: string; difficulty: string }> };
      if (data.ok) setExisting(data.questions ?? []);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (!authed) return;
    const timer = window.setTimeout(() => void loadList(), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  const loadQuestion = async (slug: string) => {
    try {
      const res = await fetch(`/api/admin/questions?slug=${encodeURIComponent(slug)}`);
      const data = (await res.json()) as { ok?: boolean; question?: unknown };
      if (data.ok && data.question) setDraft(JSON.stringify(data.question, null, 2));
    } catch {
      setResult("Failed to load that question.");
    }
  };

  const showPreview = () => {
    try {
      JSON.parse(draft);
      setPreview(draft);
      setResult("");
    } catch {
      setResult("Cannot preview: the JSON is invalid.");
    }
  };

  const login = async () => {
    setAuthError("");
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (data.ok) {
        try {
          window.localStorage.setItem("mow.admin.ok", "1");
        } catch { /* ignore */ }
        setAuthed(true);
      } else {
        setAuthError(data.error ?? "Login failed");
      }
    } catch {
      setAuthError("Couldn't reach the auth endpoint.");
    }
  };

  const saveDraft = async () => {
    setBusy(true);
    setResult("");
    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(draft);
      } catch {
        setResult("JSON parse error — check the syntax.");
        return;
      }
      const res = await fetch("/api/admin/questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = (await res.json()) as { ok?: boolean; written?: string[]; errors?: string[]; error?: string };
      if (data.ok) {
        setResult(`Saved: ${(data.written ?? []).join(", ") || "ok"}`);
      } else {
        setResult(data.error ?? ((data.errors ?? []).join("; ") || "Failed"));
      }
    } finally {
      setBusy(false);
    }
  };

  const importFile = async (file: File) => {
    setBusy(true);
    setResult("");
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        setResult("File is not valid JSON.");
        return;
      }
      const res = await fetch("/api/admin/questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = (await res.json()) as { ok?: boolean; written?: string[]; errors?: string[]; error?: string };
      if (data.ok) {
        setResult(
          `Imported ${(data.written ?? []).length} question(s): ${(data.written ?? []).join(", ") || "ok"}` +
            ((data.errors ?? []).length ? ` | errors: ${(data.errors ?? []).join("; ")}` : ""),
        );
      } else {
        setResult(data.error ?? ((data.errors ?? []).join("; ") || "Import failed"));
      }
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const downloadExample = () => {
    const blob = new Blob([EXAMPLE_JSON], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "question-import-example.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authed) {
    return (
      <main className="mx-auto max-w-md px-6 py-16">
        <h1 className="text-xl font-semibold text-foreground">Admin sign in</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Only admins can manage questions. (Separate from student logins.)
        </p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void login();
          }}
          placeholder="Admin password"
          className="mt-4 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60"
        />
        {authError && <p className="mt-2 text-xs text-accent">{authError}</p>}
        <button
          onClick={() => void login()}
          className="mt-3 w-full rounded-lg bg-accent px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Sign in
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Admin</p>
          <h1 className="text-xl font-semibold text-foreground">Question manager</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              try {
                window.localStorage.removeItem("mow.admin.ok");
              } catch { /* ignore */ }
              setAuthed(false);
            }}
            className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground"
          >
            Sign out
          </button>
          <button onClick={downloadExample} className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground">
            Download example JSON
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-surface p-4">
          <h2 className="text-sm font-semibold text-foreground">Question JSON</h2>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Required: id, slug, title, difficulty, topics, ioMode, statement (markdown, examples), constraints,
            starterCode (python/c/cpp), solution (approachBullets, code python/c/cpp), tests (input/expected/hidden).
            Optional: voiceReady, glossary, tutorScript.coldOpen.
          </p>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            className="mt-3 h-96 w-full resize-y rounded-lg border border-border bg-surface-2 p-3 font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          />
          <div className="mt-3 flex items-center gap-2">
            <button
              onClick={() => void saveDraft()}
              disabled={busy}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              Save question
            </button>
            <button
              onClick={() => setDraft(blankTemplateJson())}
              className="rounded-lg border border-border px-3 py-2 text-sm text-foreground"
            >
              Reset to template
            </button>
            <button
              onClick={showPreview}
              className="rounded-lg border border-border px-3 py-2 text-sm text-foreground"
            >
              Preview
            </button>
          </div>
        </section>

        <section className="space-y-6">
          <div className="rounded-xl border border-border bg-surface p-4">
            <h2 className="text-sm font-semibold text-foreground">Existing questions</h2>
            <ul className="mt-2 max-h-64 divide-y divide-border overflow-y-auto">
              {existing.length === 0 && (
                <li className="py-2 text-xs text-muted-foreground">None yet — add your first above.</li>
              )}
              {existing.map((q) => (
                <li key={q.slug} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">{q.title}</span>
                  <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] uppercase text-muted-foreground">
                    {q.difficulty}
                  </span>
                  <button
                    onClick={() => void loadQuestion(q.slug)}
                    className="rounded-lg border border-border px-2.5 py-1 text-xs text-foreground transition-colors hover:bg-surface-2"
                  >
                    Edit
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-border bg-surface p-4">
            <h2 className="text-sm font-semibold text-foreground">Import questions from JSON</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Accepts a single question object or an array. Each is validated and written to content/questions/.
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importFile(file);
              }}
              className="mt-3 block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:py-1.5 file:text-xs file:text-foreground"
            />
          </div>

          {result && (
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="whitespace-pre-wrap text-sm text-foreground">{result}</p>
            </div>
          )}

          <div className="rounded-xl border border-border bg-surface p-4">
            <h2 className="text-sm font-semibold text-foreground">Notes</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
              <li>Hidden tests: set “hidden”: true — they are validated but never shown.</li>
              <li>Starter code can differ for raw vs LeetCode; the judge uses the harness in LeetCode mode.</li>
              <li>After adding questions, restart the server (or rebuild) so the question list picks them up.</li>
            </ul>
          </div>
        </section>
      </div>

      {preview &&
        (() => {
          let parsed: unknown;
          try {
            parsed = JSON.parse(preview);
          } catch {
            return null;
          }
          return <QuestionPreview question={parsed} />;
        })()}
    </main>
  );
}

function QuestionPreview({ question }: { question: unknown }) {
  const q = question as {
    title?: string;
    difficulty?: string;
    topics?: string[];
    statement?: { markdown?: string; inputFormat?: string; outputFormat?: string; examples?: Array<{ input: string; output: string }> };
    constraints?: string[];
    starterCode?: { c?: string; cpp?: string };
    tests?: Array<{ input: string; expected: string; hidden?: boolean }>;
  };

  return (
    <section className="mt-6 rounded-xl border border-border bg-surface p-5">
      <div className="flex items-center gap-2">
        <h2 className="text-base font-semibold text-foreground">{q.title ?? "Untitled"}</h2>
        {q.difficulty && (
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] uppercase text-muted-foreground">
            {q.difficulty}
          </span>
        )}
      </div>
      {q.topics && q.topics.length > 0 && (
        <p className="mt-1 text-xs text-muted-foreground">topics: {q.topics.join(", ")}</p>
      )}
      <div className="mt-3 space-y-4">
        {q.statement?.markdown && (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{q.statement.markdown}</p>
        )}
        {(q.statement?.inputFormat || q.statement?.outputFormat) && (
          <div className="rounded-lg bg-surface-2 p-3 text-xs text-muted-foreground">
            <div>{q.statement?.inputFormat}</div>
            {q.statement?.outputFormat && <div className="mt-1">{q.statement.outputFormat}</div>}
          </div>
        )}
        {q.constraints && q.constraints.length > 0 && (
          <div className="text-xs text-muted-foreground">
            constraints: {q.constraints.join("; ")}
          </div>
        )}
        {q.statement?.examples?.map((ex, i) => (
          <div key={i} className="rounded-lg border border-border p-3">
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Example {i + 1}</div>
            <div className="mt-1 font-mono text-xs text-foreground/90">input: {ex.input}</div>
            <div className="font-mono text-xs text-foreground/90">output: {ex.output}</div>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Starter C++</p>
          <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-surface-2 p-2 font-mono text-[11px] text-foreground/85">
            {q.starterCode?.cpp ?? "(empty)"}
          </pre>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Starter C</p>
          <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-surface-2 p-2 font-mono text-[11px] text-foreground/85">
            {q.starterCode?.c ?? "(empty)"}
          </pre>
        </div>
      </div>
      <div className="mt-4">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Tests ({q.tests?.length ?? 0})</p>
        <div className="mt-1 max-h-48 space-y-1 overflow-y-auto">
          {(q.tests ?? []).map((test, i) => (
            <div key={i} className="flex items-center gap-2 rounded-lg bg-surface-2 px-2 py-1 text-xs">
              <span className={"rounded-full px-1.5 text-[10px] font-medium " + (test.hidden ? "bg-accent/15 text-accent" : "bg-success/15 text-success")}>
                {test.hidden ? "hidden" : "shown"}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">{test.input}</span>
              <span className="font-mono text-foreground/85">→ {test.expected}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-4 text-[11px] text-muted-foreground">
        Preview only — nothing is saved until you press Save question.
      </p>
    </section>
  );
}
