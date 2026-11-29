"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

interface Example {
  input: string;
  output: string;
}
interface TestCase {
  id: string;
  input: string;
  expected: string;
  hidden: boolean;
}
interface HintItem {
  level: number;
  kind: string;
  text: string;
}
interface Limits {
  timeMs: number;
  memoryMb?: number;
}
interface GlossaryEntry {
  term: string;
  plain: string;
}
interface HarnessPair {
  c: string;
  cpp: string;
}
interface QuestionDraft {
  id: string;
  slug: string;
  title: string;
  difficulty: string;
  source: string;
  topics: string[];
  ioMode: string;
  estimatedMinutes: number;
  voiceReady: boolean;
  statement: {
    markdown: string;
    inputFormat: string;
    outputFormat: string;
    examples: Example[];
  };
  constraints: string[];
  starterCode: { python: string; c: string; cpp: string };
  solution: {
    approachBullets: string[];
    commonMistakes: string[];
    complexity: { time: string; space: string };
    code: { python: string; c: string; cpp: string };
  };
  tests: TestCase[];
  hints: HintItem[];
  harness: { raw: HarnessPair; leetcode: HarnessPair };
  limits: Limits;
  glossary: GlossaryEntry[];
  tutorScript: {
    intro: string;
    conceptCheck: string[];
    stallPrompt: string;
    wrapUp: string[];
    coldOpen: { greet: string; frame: string; example: string; tests: string; handover: string };
  };
}

function template(): QuestionDraft {
  return {
    id: "example-question",
    slug: "example-question",
    title: "Example Question",
    difficulty: "easy",
    source: "custom",
    topics: ["array"],
    ioMode: "stdio",
    estimatedMinutes: 15,
    voiceReady: false,
    statement: {
      markdown: "Explain the problem here.",
      inputFormat: "First line: integer n.",
      outputFormat: "Print the answer.",
      examples: [{ input: "3\n1 2 3\n", output: "6" }],
    },
    constraints: ["1 <= n <= 100"],
    starterCode: { python: "", c: "// your code here", cpp: "// your code here" },
    solution: {
      approachBullets: ["Read the problem carefully.", "Look for the repeated pattern."],
      commonMistakes: ["Off-by-one errors."],
      complexity: { time: "O(n)", space: "O(1)" },
      code: { python: "", c: "// solution", cpp: "// solution" },
    },
    tests: [
      { id: "1", input: "3\n1 2 3\n", expected: "6", hidden: false },
      { id: "2", input: "0\n", expected: "0", hidden: true },
      { id: "3", input: "1\n7\n", expected: "7", hidden: true },
      { id: "4", input: "4\n-1 -2 -3 -4\n", expected: "-1", hidden: true },
    ],
    hints: [
      { level: 1, kind: "nudge", text: "Look for the simplest pattern first." },
      { level: 2, kind: "concept", text: "Try the two-pointer / running-total idea." },
      { level: 3, kind: "sketch", text: "Write the key steps before coding." },
    ],
    harness: {
      raw: { c: "", cpp: "" },
      leetcode: { c: "", cpp: "" },
    },
    glossary: [{ term: "", plain: "" }],
    tutorScript: {
      intro: "",
      conceptCheck: [""],
      stallPrompt: "",
      wrapUp: [""],
      coldOpen: { greet: "", frame: "", example: "", tests: "", handover: "" },
    },
    limits: { timeMs: 5000, memoryMb: 256 },
  };
}

function normalizeQuestion(raw: Partial<QuestionDraft>): QuestionDraft {
  const base = template();
  return {
    ...base,
    ...raw,
    topics: raw.topics ?? base.topics,
    statement: {
      ...base.statement,
      ...(raw.statement ?? {}),
      examples: raw.statement?.examples ?? base.statement.examples,
    },
    constraints: raw.constraints ?? base.constraints,
    starterCode: { ...base.starterCode, ...(raw.starterCode ?? {}) },
    solution: {
      ...base.solution,
      ...(raw.solution ?? {}),
      approachBullets: raw.solution?.approachBullets ?? base.solution.approachBullets,
      commonMistakes: raw.solution?.commonMistakes ?? base.solution.commonMistakes,
      complexity: { ...base.solution.complexity, ...(raw.solution?.complexity ?? {}) },
      code: { ...base.solution.code, ...(raw.solution?.code ?? {}) },
    },
    tests: raw.tests ?? base.tests,
    hints: raw.hints ?? base.hints,
    limits: { ...base.limits, ...(raw.limits ?? {}) },
    harness: {
      raw: { ...base.harness.raw, ...(raw.harness?.raw ?? {}) },
      leetcode: { ...base.harness.leetcode, ...(raw.harness?.leetcode ?? {}) },
    },
    glossary: raw.glossary ?? base.glossary,
    tutorScript: {
      ...base.tutorScript,
      ...(raw.tutorScript ?? {}),
      conceptCheck: raw.tutorScript?.conceptCheck ?? base.tutorScript.conceptCheck,
      wrapUp: raw.tutorScript?.wrapUp ?? base.tutorScript.wrapUp,
      coldOpen: { ...base.tutorScript.coldOpen, ...(raw.tutorScript?.coldOpen ?? {}) },
    },
  };
}

const FIELD_CLASS =
  "w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";
const LABEL_CLASS = "block text-[11px] font-medium uppercase tracking-wide text-muted-foreground";
const CARD_CLASS = "liquid-glass rounded-xl p-4";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label className={LABEL_CLASS}>{label}</label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function StringList({
  values,
  onChange,
  placeholder,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}) {
  const update = (i: number, v: string) => onChange(values.map((x, idx) => (idx === i ? v : x)));
  return (
    <div className="space-y-1.5">
      {values.map((value, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <input value={value} onChange={(e) => update(i, e.target.value)} placeholder={placeholder} className={FIELD_CLASS} />
          <button
            type="button"
            onClick={() => onChange(values.filter((_, idx) => idx !== i))}
            className="shrink-0 rounded-lg border border-border px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...values, ""])}
        className="rounded-lg border border-border px-2.5 py-1 text-xs text-foreground transition-colors hover:bg-surface-2"
      >
        + Add
      </button>
    </div>
  );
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
  const [q, setQ] = useState<QuestionDraft>(template);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [previewOn, setPreviewOn] = useState(false);
  const [existing, setExisting] = useState<Array<{ slug: string; title: string; difficulty: string }>>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const set = <K extends keyof QuestionDraft>(key: K, value: QuestionDraft[K]) =>
    setQ((prev) => ({ ...prev, [key]: value }));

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

  const loadList = async () => {
    try {
      const res = await fetch("/api/admin/questions");
      const data = (await res.json()) as { ok?: boolean; questions?: Array<{ slug: string; title: string; difficulty: string }> };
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
      const data = (await res.json()) as { ok?: boolean; question?: QuestionDraft };
      if (data.ok && data.question) setQ(normalizeQuestion(data.question));
    } catch {
      setResult("Failed to load that question.");
    }
  };

  const save = async () => {
    setBusy(true);
    setResult("");
    try {
      const res = await fetch("/api/admin/questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(q),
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
      const parsed = JSON.parse(text) as QuestionDraft | QuestionDraft[];
      const items = Array.isArray(parsed) ? parsed : [parsed];
      const res = await fetch("/api/admin/questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(items),
      });
      const data = (await res.json()) as { ok?: boolean; written?: string[]; errors?: string[]; error?: string };
      if (data.ok) {
        setResult(
          `Imported ${(data.written ?? []).length} question(s): ${(data.written ?? []).join(", ") || "ok"}` +
            ((data.errors ?? []).length ? ` | errors: ${(data.errors ?? []).join("; ")}` : ""),
        );
        if (items.length > 0) setQ(normalizeQuestion(items[0]!));
      } else {
        setResult(data.error ?? ((data.errors ?? []).join("; ") || "Import failed"));
      }
    } catch {
      setResult("File is not valid JSON.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const exportAll = async () => {
    try {
      const res = await fetch("/api/admin/questions?export=1");
      const data = (await res.json()) as { ok?: boolean; questions?: unknown[] };
      if (!data.ok) return;
      const blob = new Blob([JSON.stringify(data.questions ?? [], null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "questions-export.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch { /* ignore */ }
  };

  const deleteSelected = async () => {
    if (selected.length === 0) return;
    setBusy(true);
    setResult("");
    try {
      const res = await fetch("/api/admin/questions", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slugs: selected }),
      });
      const data = (await res.json()) as { ok?: boolean; deleted?: string[]; missing?: string[]; error?: string };
      if (data.ok) {
        const deleted = data.deleted ?? [];
        setResult(`Deleted ${deleted.length}: ${deleted.join(", ") || "none"}`);
        setSelected([]);
        await loadList();
      } else {
        setResult(data.error ?? "Delete failed");
      }
    } finally {
      setBusy(false);
    }
  };

  const downloadExample = () => {
    const blob = new Blob([JSON.stringify([template()], null, 2)], { type: "application/json" });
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
        <p className="mt-1 text-sm text-muted-foreground">Only admins can manage questions.</p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void login();
          }}
          placeholder="Admin password"
          className={"mt-4 " + FIELD_CLASS}
        />
        {authError && <p className="mt-2 text-xs text-accent">{authError}</p>}
        <button onClick={() => void login()} className="mt-3 w-full rounded-lg bg-accent px-4 py-2 text-sm font-medium text-primary-foreground">
          Sign in
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl overflow-y-auto px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Admin</p>
          <h1 className="text-xl font-semibold text-foreground">Question manager</h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={downloadExample} className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground">
            Download example JSON
          </button>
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
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Left sidebar: existing + import + actions */}
        <aside className="space-y-5">
          <div className={CARD_CLASS}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">Existing questions</h2>
              <div className="ml-auto flex items-center gap-1.5">
                <button onClick={() => void exportAll()} className="btn-glass rounded-lg border border-border px-2.5 py-1 text-xs text-foreground hover:bg-surface-2">
                  Export
                </button>
                <button
                  onClick={() => void deleteSelected()}
                  disabled={selected.length === 0 || busy}
                  className="rounded-lg border border-accent/50 px-2.5 py-1 text-xs text-accent hover:bg-accent/10 disabled:opacity-40"
                >
                  Delete ({selected.length})
                </button>
              </div>
            </div>
            <ul className="mt-2 max-h-72 divide-y divide-border overflow-y-auto">
              {existing.length === 0 && <li className="py-2 text-xs text-muted-foreground">None yet.</li>}
              {existing.map((item) => (
                <li key={item.slug} className="flex items-center gap-2 py-2">
                  <input
                    type="checkbox"
                    checked={selected.includes(item.slug)}
                    onChange={(e) =>
                      setSelected((prev) =>
                        e.target.checked ? [...prev, item.slug] : prev.filter((s) => s !== item.slug),
                      )
                    }
                    aria-label={`Select ${item.title}`}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">{item.title}</span>
                  <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] uppercase text-muted-foreground">
                    {item.difficulty}
                  </span>
                  <button onClick={() => void loadQuestion(item.slug)} className="rounded-lg border border-border px-2.5 py-1 text-xs text-foreground hover:bg-surface-2">
                    Edit
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className={CARD_CLASS}>
            <h2 className="text-sm font-semibold text-foreground">Import JSON</h2>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importFile(file);
              }}
              className="mt-2 block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:py-1.5 file:text-xs file:text-foreground"
            />
          </div>

          {result && (
            <div className={CARD_CLASS}>
              <p className="whitespace-pre-wrap text-sm text-foreground">{result}</p>
            </div>
          )}
        </aside>

        {/* Center: the form editor */}
        <div className="space-y-5 lg:col-span-2">
          <div className={CARD_CLASS}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Title">
                <input value={q.title} onChange={(e) => set("title", e.target.value)} className={FIELD_CLASS} />
              </Field>
              <Field label="Difficulty">
                <select value={q.difficulty} onChange={(e) => set("difficulty", e.target.value)} className={FIELD_CLASS}>
                  <option value="easy">easy</option>
                  <option value="medium">medium</option>
                  <option value="hard">hard</option>
                </select>
              </Field>
              <Field label="ID (auto-slug)">
                <input value={q.id} onChange={(e) => set("id", e.target.value)} className={FIELD_CLASS} />
              </Field>
              <Field label="Slug">
                <input value={q.slug} onChange={(e) => set("slug", e.target.value)} className={FIELD_CLASS} />
              </Field>
              <Field label="Topics (comma separated)">
                <input
                  value={q.topics.join(", ")}
                  onChange={(e) => set("topics", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
                  className={FIELD_CLASS}
                />
              </Field>
              <Field label="I/O mode">
                <select value={q.ioMode} onChange={(e) => set("ioMode", e.target.value)} className={FIELD_CLASS}>
                  <option value="stdio">stdio</option>
                  <option value="function">function (harness)</option>
                </select>
              </Field>
              <Field label="Estimated minutes">
                <input
                  type="number"
                  value={q.estimatedMinutes}
                  onChange={(e) => set("estimatedMinutes", Number(e.target.value) || 15)}
                  className={FIELD_CLASS}
                />
              </Field>
              <Field label="Voice-ready (tutor intro)">
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <input type="checkbox" checked={q.voiceReady} onChange={(e) => set("voiceReady", e.target.checked)} />
                  enable guided voice lesson
                </label>
              </Field>
            </div>
          </div>

          <div className={CARD_CLASS}>
            <h2 className="text-sm font-semibold text-foreground">Statement</h2>
            <div className="mt-3 space-y-3">
              <Field label="Markdown / description">
                <textarea value={q.statement.markdown} onChange={(e) => set("statement", { ...q.statement, markdown: e.target.value })} rows={4} className={FIELD_CLASS} />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Input format">
                  <textarea value={q.statement.inputFormat} onChange={(e) => set("statement", { ...q.statement, inputFormat: e.target.value })} rows={2} className={FIELD_CLASS} />
                </Field>
                <Field label="Output format">
                  <textarea value={q.statement.outputFormat} onChange={(e) => set("statement", { ...q.statement, outputFormat: e.target.value })} rows={2} className={FIELD_CLASS} />
                </Field>
              </div>
              <Field label="Examples">
                <div className="space-y-2">
                  {q.statement.examples.map((ex, i) => (
                    <div key={i} className="grid grid-cols-1 gap-2 rounded-lg bg-surface-2 p-2 sm:grid-cols-[1fr_1fr_auto]">
                      <textarea value={ex.input} onChange={(e) => set("statement", { ...q.statement, examples: q.statement.examples.map((x, idx) => (idx === i ? { ...x, input: e.target.value } : x)) })} placeholder="input" rows={2} className={FIELD_CLASS} />
                      <textarea value={ex.output} onChange={(e) => set("statement", { ...q.statement, examples: q.statement.examples.map((x, idx) => (idx === i ? { ...x, output: e.target.value } : x)) })} placeholder="output" rows={2} className={FIELD_CLASS} />
                      <button
                        type="button"
                        onClick={() => set("statement", { ...q.statement, examples: q.statement.examples.filter((_, idx) => idx !== i) })}
                        className="rounded-lg border border-border px-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => set("statement", { ...q.statement, examples: [...q.statement.examples, { input: "", output: "" }] })}
                    className="rounded-lg border border-border px-2.5 py-1 text-xs text-foreground hover:bg-surface-2"
                  >
                    + Example
                  </button>
                </div>
              </Field>
            </div>
          </div>

          <div className={CARD_CLASS}>
            <h2 className="text-sm font-semibold text-foreground">Constraints</h2>
            <div className="mt-3">
              <StringList values={q.constraints} onChange={(next) => set("constraints", next)} placeholder="e.g. 1 <= n <= 100" />
            </div>
          </div>

          <div className={CARD_CLASS}>
            <h2 className="text-sm font-semibold text-foreground">Starter code (raw vs LeetCode can differ)</h2>
            <div className="mt-3 grid grid-cols-1 gap-3">
              {(["python", "c", "cpp"] as const).map((lang) => (
                <Field key={lang} label={lang.toUpperCase()}>
                  <textarea value={q.starterCode[lang]} onChange={(e) => set("starterCode", { ...q.starterCode, [lang]: e.target.value })} rows={4} className={FIELD_CLASS} />
                </Field>
              ))}
            </div>
          </div>

          <div className={CARD_CLASS}>
            <h2 className="text-sm font-semibold text-foreground">Driver / Wrapper (hidden — inject with {"{{USER_CODE}}"})</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">
              If set, the compiled program is this wrapper with the student code injected at {"{{USER_CODE}}"}.
              Leave empty to use the built-in auto driver per mode.
            </p>
            <div className="mt-3 space-y-4">
              {(["raw", "leetcode"] as const).map((mode) => (
                <div key={mode}>
                  <p className="text-xs font-medium text-foreground">{mode === "raw" ? "Raw mode" : "LeetCode mode"}</p>
                  <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(["cpp", "c"] as const).map((lang) => (
                      <Field key={lang} label={lang.toUpperCase()}>
                        <textarea
                          value={q.harness[mode][lang]}
                          onChange={(e) =>
                            set("harness", {
                              ...q.harness,
                              [mode]: { ...q.harness[mode], [lang]: e.target.value },
                            })
                          }
                          rows={5}
                          placeholder={`${lang.toUpperCase()} wrapper template … {{USER_CODE}}`}
                          className={FIELD_CLASS}
                        />
                      </Field>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={CARD_CLASS}>
            <h2 className="text-sm font-semibold text-foreground">Solution</h2>
            <div className="mt-3 space-y-3">
              <Field label="Approach bullets">
                <StringList values={q.solution.approachBullets} onChange={(next) => set("solution", { ...q.solution, approachBullets: next })} placeholder="Explain a step of the approach" />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Time complexity">
                  <input value={q.solution.complexity.time} onChange={(e) => set("solution", { ...q.solution, complexity: { ...q.solution.complexity, time: e.target.value } })} placeholder="O(n)" className={FIELD_CLASS} />
                </Field>
                <Field label="Space complexity">
                  <input value={q.solution.complexity.space} onChange={(e) => set("solution", { ...q.solution, complexity: { ...q.solution.complexity, space: e.target.value } })} placeholder="O(1)" className={FIELD_CLASS} />
                </Field>
              </div>
              {(["python", "c", "cpp"] as const).map((lang) => (
                <Field key={lang} label={`Solution code — ${lang.toUpperCase()}`}>
                  <textarea value={q.solution.code[lang]} onChange={(e) => set("solution", { ...q.solution, code: { ...q.solution.code, [lang]: e.target.value } })} rows={4} className={FIELD_CLASS} />
                </Field>
              ))}
            </div>
          </div>

          <div className={CARD_CLASS}>
            <h2 className="text-sm font-semibold text-foreground">Hints & limits</h2>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className={LABEL_CLASS}>Hints (1–4)</p>
                <div className="mt-2 space-y-2">
                  {q.hints.map((hint, i) => (
                    <div key={i} className="grid grid-cols-[64px_1fr_auto] items-center gap-1.5">
                      <select
                        value={hint.level}
                        onChange={(e) => set("hints", q.hints.map((h, idx) => (idx === i ? { ...h, level: Number(e.target.value) } : h)))}
                        className={FIELD_CLASS}
                      >
                        {[1, 2, 3].map((level) => (
                          <option key={level} value={level}>{level}</option>
                        ))}
                      </select>
                      <input
                        value={hint.text}
                        onChange={(e) => set("hints", q.hints.map((h, idx) => (idx === i ? { ...h, text: e.target.value } : h)))}
                        placeholder="hint text"
                        className={FIELD_CLASS}
                      />
                      <button
                        type="button"
                        onClick={() => set("hints", q.hints.filter((_, idx) => idx !== i))}
                        className="rounded-lg border border-border px-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => set("hints", [...q.hints, { level: Math.min(q.hints.length + 1, 3), kind: "nudge", text: "" }])}
                    className="rounded-lg border border-border px-2.5 py-1 text-xs text-foreground hover:bg-surface-2"
                  >
                    + Hint
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 content-start">
                <Field label="Time limit (ms)">
                  <input type="number" value={q.limits.timeMs} onChange={(e) => set("limits", { ...q.limits, timeMs: Number(e.target.value) || 5000 })} className={FIELD_CLASS} />
                </Field>
                <Field label="Memory limit (MB)">
                  <input type="number" value={q.limits.memoryMb ?? ""} onChange={(e) => set("limits", { ...q.limits, memoryMb: e.target.value ? Number(e.target.value) : undefined })} className={FIELD_CLASS} />
                </Field>
              </div>
            </div>
          </div>

          <div className={CARD_CLASS}>
            <h2 className="text-sm font-semibold text-foreground">Test cases</h2>
            <div className="mt-3 space-y-2">
              {q.tests.map((test, i) => (
                <div key={i} className="rounded-lg bg-surface-2 p-2">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
                    <textarea value={test.input} onChange={(e) => set("tests", q.tests.map((t, idx) => (idx === i ? { ...t, input: e.target.value } : t)))} placeholder="input" rows={2} className={FIELD_CLASS} />
                    <textarea value={test.expected} onChange={(e) => set("tests", q.tests.map((t, idx) => (idx === i ? { ...t, expected: e.target.value } : t)))} placeholder="expected" rows={2} className={FIELD_CLASS} />
                    <label className="flex items-center gap-1.5 text-xs text-foreground">
                      <input type="checkbox" checked={test.hidden} onChange={(e) => set("tests", q.tests.map((t, idx) => (idx === i ? { ...t, hidden: e.target.checked } : t)))} />
                      hidden
                    </label>
                    <button type="button" onClick={() => set("tests", q.tests.filter((_, idx) => idx !== i))} className="rounded-lg border border-border px-2 text-xs text-muted-foreground hover:text-foreground">
                      ✕
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => set("tests", [...q.tests, { id: String(q.tests.length + 1), input: "", expected: "", hidden: false }])}
                className="rounded-lg border border-border px-2.5 py-1 text-xs text-foreground hover:bg-surface-2"
              >
                + Test case
              </button>
            </div>
          </div>

          <div className={CARD_CLASS}>
            <h2 className="text-sm font-semibold text-foreground">Voice lesson (optional)</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Intro">
                <input value={q.tutorScript.intro} onChange={(e) => set("tutorScript", { ...q.tutorScript, intro: e.target.value })} className={FIELD_CLASS} />
              </Field>
              <Field label="Stall prompt">
                <input value={q.tutorScript.stallPrompt} onChange={(e) => set("tutorScript", { ...q.tutorScript, stallPrompt: e.target.value })} className={FIELD_CLASS} />
              </Field>
              <Field label="Concept-check questions">
                <StringList values={q.tutorScript.conceptCheck} onChange={(next) => set("tutorScript", { ...q.tutorScript, conceptCheck: next })} placeholder="A question to ask while coding" />
              </Field>
              <Field label="Wrap-up lines">
                <StringList values={q.tutorScript.wrapUp} onChange={(next) => set("tutorScript", { ...q.tutorScript, wrapUp: next })} placeholder="Closing line" />
              </Field>
            </div>
            <div className="mt-4 rounded-lg border border-border p-3">
              <p className="text-xs font-medium text-foreground">Cold open beats</p>
              <div className="mt-2 grid grid-cols-1 gap-2">
                {(["greet", "frame", "example", "tests", "handover"] as const).map((beat) => (
                  <Field key={beat} label={beat}>
                    <textarea value={q.tutorScript.coldOpen[beat]} onChange={(e) => set("tutorScript", { ...q.tutorScript, coldOpen: { ...q.tutorScript.coldOpen, [beat]: e.target.value } })} rows={2} className={FIELD_CLASS} />
                  </Field>
                ))}
              </div>
            </div>
            <div className="mt-4">
              <p className={LABEL_CLASS}>Glossary</p>
              <div className="mt-2 space-y-2">
                {q.glossary.map((entry, i) => (
                  <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_2fr_auto]">
                    <input value={entry.term} onChange={(e) => set("glossary", q.glossary.map((g, idx) => (idx === i ? { ...g, term: e.target.value } : g)))} placeholder="term" className={FIELD_CLASS} />
                    <input value={entry.plain} onChange={(e) => set("glossary", q.glossary.map((g, idx) => (idx === i ? { ...g, plain: e.target.value } : g)))} placeholder="plain meaning" className={FIELD_CLASS} />
                    <button type="button" onClick={() => set("glossary", q.glossary.filter((_, idx) => idx !== i))} className="rounded-lg border border-border px-2 text-xs text-muted-foreground hover:text-foreground">
                      ✕
                    </button>
                  </div>
                ))}
                <button type="button" onClick={() => set("glossary", [...q.glossary, { term: "", plain: "" }])} className="rounded-lg border border-border px-2.5 py-1 text-xs text-foreground hover:bg-surface-2">
                  + Term
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => void save()} disabled={busy} className="btn-glass rounded-lg bg-accent px-5 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
              Save question
            </button>
            <button onClick={() => setPreviewOn((v) => !v)} className="btn-glass rounded-lg border border-border px-5 py-2 text-sm text-foreground">
              {previewOn ? "Hide preview" : "Preview"}
            </button>
            <button onClick={() => setQ(template())} className="btn-glass rounded-lg border border-border px-5 py-2 text-sm text-foreground">
              New / template
            </button>
          </div>

          {previewOn && <QuestionPreview question={q} />}
        </div>
      </div>
    </main>
  );
}

function QuestionPreview({ question }: { question: QuestionDraft }) {
  return (
    <section className={CARD_CLASS}>
      <div className="flex items-center gap-2">
        <h2 className="text-base font-semibold text-foreground">{question.title || "Untitled"}</h2>
        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] uppercase text-muted-foreground">{question.difficulty}</span>
      </div>
      {(question.topics ?? []).length > 0 && <p className="mt-1 text-xs text-muted-foreground">topics: {(question.topics ?? []).join(", ")}</p>}
      <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{question.statement.markdown}</p>
      {(question.statement.inputFormat || question.statement.outputFormat) && (
        <div className="mt-3 rounded-lg bg-surface-2 p-3 text-xs text-muted-foreground">
          <div>{question.statement.inputFormat}</div>
          {question.statement.outputFormat && <div className="mt-1">{question.statement.outputFormat}</div>}
        </div>
      )}
      {(question.constraints ?? []).length > 0 && <p className="mt-2 text-xs text-muted-foreground">constraints: {(question.constraints ?? []).join("; ")}</p>}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {question.statement.examples.map((ex, i) => (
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
          <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-surface-2 p-2 font-mono text-[11px] text-foreground/85">{question.starterCode.cpp || "(empty)"}</pre>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Starter C</p>
          <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-surface-2 p-2 font-mono text-[11px] text-foreground/85">{question.starterCode.c || "(empty)"}</pre>
        </div>
      </div>
      <div className="mt-4">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Tests ({question.tests.length})</p>
        <div className="mt-1 max-h-48 space-y-1 overflow-y-auto">
          {question.tests.map((test, i) => (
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
      <p className="mt-4 text-[11px] text-muted-foreground">Preview only — nothing is saved until you press Save question.</p>
    </section>
  );
}
