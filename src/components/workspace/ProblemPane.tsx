"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useLiveQuery } from "dexie-react-hooks";
import { useUser } from "@clerk/nextjs";
import { toast } from "sonner";
import { db } from "@/lib/local/dexie";
import { ANON_USER_ID } from "@/lib/local/progress.repo";
import type { Question } from "@/lib/content/schema";
import { MacCodeBlock } from "./MacCodeBlock";
import { TestTabs, type ConsoleTab } from "./TestTabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const BOOKMARK_KEY = "mow.learn.bookmark";

interface ProblemPaneProps {
  question: Question;
}

/**
 * Left pane: Description card + Tests card (CodeHelp-style hierarchy, skinned
 * with our tokens). No fabricated stats — the Tests card reads the real local
 * attempt count from Dexie.
 */
export function ProblemPane({ question }: ProblemPaneProps) {
  const { user } = useUser();
  const userId = user?.id ?? ANON_USER_ID;
  const [bookmarked, setBookmarked] = useState(false);
  const [testTab, setTestTab] = useState<ConsoleTab>("testcases");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(`${BOOKMARK_KEY}.${question.slug}`);
        setBookmarked(raw === "1");
      } catch {
        // ignore
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [question.slug]);

  const toggleBookmark = () => {
    const next = !bookmarked;
    setBookmarked(next);
    try {
      window.localStorage.setItem(`${BOOKMARK_KEY}.${question.slug}`, next ? "1" : "0");
    } catch {
      // ignore
    }
    toast(next ? "Bookmarked" : "Bookmark removed", { description: question.title });
  };

  const copyStatement = async () => {
    try {
      await navigator.clipboard.writeText(question.statement.markdown);
      toast("Copied", { description: "Problem statement copied." });
    } catch {
      // ignore
    }
  };

  const attemptsCount = useLiveQuery(
    () => db.attempts.where("[userId+questionId]").equals([userId, question.slug]).count(),
    [userId, question.slug],
  ) ?? 0;

  return (
    <div className="meow-scroll h-full overflow-y-auto">
      <div className="flex h-full min-h-0 flex-col gap-4 p-4">
        {/* Description card */}
        <section className="rounded-2xl border border-border bg-surface">
          <header className="flex items-center gap-2 border-b border-border px-4 py-2.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Description
            </span>
            <div className="ml-auto flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => void copyStatement()}
                    aria-label="Copy statement"
                    className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
                  >
                    ⧉
                  </button>
                </TooltipTrigger>
                <TooltipContent>Copy statement</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={toggleBookmark}
                    aria-pressed={bookmarked}
                    aria-label="Bookmark problem"
                    className={
                      "flex size-7 items-center justify-center rounded-md transition-colors " +
                      (bookmarked
                        ? "text-accent"
                        : "text-muted-foreground hover:bg-surface-2 hover:text-foreground")
                    }
                  >
                    {bookmarked ? "★" : "☆"}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{bookmarked ? "Remove bookmark" : "Bookmark"}</TooltipContent>
              </Tooltip>
            </div>
          </header>

          <div className="px-5 py-4">
            <div className="max-w-[68ch] text-[15.5px] font-normal leading-[1.65] text-foreground/90">
              <ReactMarkdown
                components={{
                  h1: ({ children }) => (
                    <h1 className="mb-2 font-heading text-lg font-semibold">{children}</h1>
                  ),
                  h2: ({ children }) => (
                    <h2 className="mb-2 font-heading text-base font-semibold">{children}</h2>
                  ),
                  h3: ({ children }) => (
                    <h3 className="mb-2 font-heading text-sm font-semibold">{children}</h3>
                  ),
                  p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
                  ul: ({ children }) => (
                    <ul className="mb-3 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>
                  ),
                  code: ({ children }) => (
                    <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[13px]">
                      {children}
                    </code>
                  ),
                }}
              >
                {question.statement.markdown}
              </ReactMarkdown>
            </div>

            <div className="mt-4 space-y-4">
              {question.statement.examples.map((example, index) => (
                <div key={index} className="space-y-2">
                  <MacCodeBlock label="Input" code={example.input} />
                  <MacCodeBlock label="Output" code={example.output} />
                  {typeof example.explanation === "string" && (
                    <p className="px-1 text-[13.5px] text-muted-foreground">
                      {example.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <footer className="flex flex-wrap items-center gap-2 px-5 pb-4">
            {question.topics.map((topic) => (
              <span
                key={topic}
                className="rounded-full bg-surface-2 px-3 py-1 text-[12px] text-muted-foreground"
              >
                {topic}
              </span>
            ))}
          </footer>
        </section>

        {/* Tests card */}
        <section data-tests-card className="rounded-2xl border border-border bg-surface">
          <TestTabs
            active={testTab}
            onChange={setTestTab}
            right={
              <span className="text-[12px] text-muted-foreground">
                Attempts on this device:{" "}
                <span className="font-medium text-foreground">{attemptsCount}</span>
              </span>
            }
          />
          <div className="px-4 py-3 text-[13px] text-muted-foreground">
            {attemptsCount === 0
              ? "No attempts yet."
              : `${attemptsCount} local attempt${attemptsCount === 1 ? "" : "s"} recorded on this device.`}
          </div>
        </section>
      </div>
    </div>
  );
}
