"use client";

import { useState } from "react";
import { toast } from "sonner";

interface MacCodeBlockProps {
  label?: string;
  code: string;
  lineNumbers?: boolean;
}

/**
 * Mac-style code block: rounded --surface-2 card, three 8px dots top-left
 * (skinned with our tokens, not the reference palette), a copy icon top-right,
 * and optional line numbers. 13px monospace.
 */
export function MacCodeBlock({ label, code, lineNumbers = true }: MacCodeBlockProps) {
  const [copied, setCopied] = useState(false);

  async function copyCode(): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast("Copied", { description: "Example copied to your clipboard." });
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // Clipboard unavailable — non-fatal.
    }
  }

  const lines = (code ?? "").replace(/\n$/, "").split("\n");

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface-2">
      <div className="flex items-center gap-3 border-b border-border px-3 py-2">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="size-2 rounded-full bg-muted" />
          <span className="size-2 rounded-full bg-accent-2" />
          <span className="size-2 rounded-full bg-success" />
        </div>
        {label && (
          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {label}
          </span>
        )}
        <button
          type="button"
          onClick={() => void copyCode()}
          aria-label="Copy example"
          className="ml-auto flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          {copied ? "✓" : "copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[13px] leading-relaxed text-foreground/90">
        <code>
          {lines.map((line, i) => (
            <span key={i} className="block">
              {lineNumbers && (
                <span className="mr-3 inline-block w-6 select-none text-right text-muted/60">
                  {i + 1}
                </span>
              )}
              {line || " "}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
