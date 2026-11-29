import ReactMarkdown from "react-markdown";
import type { Question } from "@/lib/content/schema";

/**
 * Read-only statement panel: markdown statement, monospace examples and the
 * constraints list. Pure server render — no editor, nothing interactive.
 */
export function StatementPanel({ question }: { question: Question }) {
  return (
    <article className="space-y-6">
      <div className="prose prose-invert max-w-none">
        <ReactMarkdown>{question.statement.markdown}</ReactMarkdown>
      </div>

      <section>
        <h2 className="font-heading text-lg font-semibold">Examples</h2>
        <div className="mt-3 space-y-3">
          {question.statement.examples.map((example, index) => (
            <figure key={index} className="rounded-xl border border-border bg-surface-2 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <figcaption className="text-xs uppercase tracking-wide text-muted-foreground">
                    Input
                  </figcaption>
                  <pre className="mt-1 overflow-x-auto rounded-lg bg-surface p-3 font-mono text-sm">{example.input}</pre>
                </div>
                <div>
                  <figcaption className="text-xs uppercase tracking-wide text-muted-foreground">
                    Output
                  </figcaption>
                  <pre className="mt-1 overflow-x-auto rounded-lg bg-surface p-3 font-mono text-sm text-accent">{example.output}</pre>
                </div>
              </div>
              {typeof example.explanation === "string" && (
                <p className="mt-3 text-sm text-muted-foreground">{example.explanation}</p>
              )}
            </figure>
          ))}
        </div>
      </section>

      <section>
        <h2 className="font-heading text-lg font-semibold">Constraints</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-muted-foreground">
          {question.constraints.map((constraint) => (
            <li key={constraint}>{constraint}</li>
          ))}
        </ul>
      </section>
    </article>
  );
}
