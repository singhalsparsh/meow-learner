"use client";

import { useRef, useState } from "react";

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
  const fileRef = useRef<HTMLInputElement | null>(null);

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
          </div>
        </section>

        <section className="space-y-6">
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
    </main>
  );
}
