"use client";

import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { Badge } from "@/components/ui/badge";
import type { Question } from "@/lib/content/schema";
import { ANON_USER_ID } from "@/lib/local/progress.repo";
import { useJudgeStore } from "@/stores/judge";
import { WorkspaceShell } from "./WorkspaceShell";

interface ProblemWorkspaceProps {
  question: Question;
  index: number;
}

/**
 * CodeHelp-style problem workspace chrome: title row with back link, index,
 * title, difficulty badge and live Run/Submit actions, then the three-pane
 * shell. The judge runs fully in-browser (see src/lib/runtime).
 */
export function ProblemWorkspace({ question, index }: ProblemWorkspaceProps) {
  const { user } = useUser();
  const userId = user?.id ?? ANON_USER_ID;
  const launch = useJudgeStore((state) => state.launch);
  const status = useJudgeStore((state) => state.status);
  const busy = status === "warming" || status === "compiling" || status === "running";

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
      <div className="shrink-0 px-4 pt-3 sm:px-6">
        <div className="flex max-w-[1600px] items-center gap-2.5">
          <Link
            href="/learn"
            aria-label="Back to question list"
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            ‹
          </Link>
          <span className="font-mono text-sm text-muted-foreground">#{index}</span>
          <h1 className="truncate font-heading text-lg font-semibold">{question.title}</h1>
          <Badge variant={difficultyVariant(question.difficulty)}>{question.difficulty}</Badge>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void launch("run", question, userId)}
              className="rounded-lg border border-border px-3 py-1.5 text-[13px] text-foreground transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Run
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void launch("submit", question, userId)}
              className="rounded-lg bg-accent px-3 py-1.5 text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Submit
            </button>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden pt-2">
        <WorkspaceShell question={question} />
      </div>
    </div>
  );
}

function difficultyVariant(
  difficulty: Question["difficulty"],
): "default" | "secondary" | "destructive" {
  if (difficulty === "easy") return "secondary";
  if (difficulty === "medium") return "default";
  return "destructive";
}
