"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { Question } from "@/lib/content/schema";

type Lang = "python" | "c" | "cpp";

const LANGS: ReadonlyArray<{ id: Lang; label: string }> = [
  { id: "python", label: "Python" },
  { id: "c", label: "C" },
  { id: "cpp", label: "C++" },
];

/**
 * Read-only starter code with a language tab strip. Tabs only switch which
 * snippet is shown — nothing runs this phase. Copy uses the async clipboard
 * API with a quiet toast on success.
 */
export function StarterCodeBlock({ question }: { question: Question }) {
  const [lang, setLang] = useState<Lang>("python");
  const code = question.starterCode[lang];

  async function copyCode(): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      toast("Copied", { description: `${lang} starter code is on your clipboard.` });
    } catch {
      // Clipboard unavailable (permissions / insecure context) — non-fatal.
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div role="tablist" aria-label="Starter code language" className="flex gap-1">
          {LANGS.map((entry) => {
            const active = entry.id === lang;
            return (
              <button
                key={entry.id}
                role="tab"
                aria-selected={active}
                onClick={() => setLang(entry.id)}
                className={
                  "rounded-lg px-3 py-1 text-sm transition-colors " +
                  (active
                    ? "bg-accent text-primary-foreground"
                    : "text-muted-foreground hover:bg-surface-2 hover:text-foreground")
                }
              >
                {entry.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void copyCode()}
          className="text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          Copy code
        </button>
      </div>
      <pre className="max-h-[420px] overflow-auto p-4 font-mono text-sm leading-relaxed text-foreground">
        <code>{code}</code>
      </pre>
    </div>
  );
}
