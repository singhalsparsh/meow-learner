"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useUser } from "@clerk/nextjs";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Mochi } from "@/components/mascot/Mochi";
import { cacheQuestions } from "@/lib/local/content.cache";
import { ANON_USER_ID, listProgress } from "@/lib/local/progress.repo";
import type { ProgressState } from "@/lib/local/dexie";
import type { Question } from "@/lib/content/schema";

/**
 * Client-rendered problem list. Content is served by the server render and
 * mirrored into the IndexedDB cache on mount (so client-side navigation works
 * offline while the page is loaded); progress is read live from Dexie.
 */
export function LearnList({ questions }: { questions: Question[] }) {
  const { user } = useUser();
  const userId = user?.id ?? ANON_USER_ID;

  useEffect(() => {
    void cacheQuestions(questions);
  }, [questions]);

  const progressRows = useLiveQuery(() => listProgress(userId), [userId]) ?? [];
  const statusBySlug = new Map<string, ProgressState>(
    progressRows.map((row) => [row.questionId, row.state]),
  );

  if (questions.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center">
        <Mochi variant="peek" size={72} className="text-accent" />
        <h1 className="font-heading text-xl font-semibold">No problems yet</h1>
        <Link href="/" className="text-muted-foreground hover:text-foreground">
          Go home
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto h-full w-full max-w-[1120px] flex-1 overflow-y-auto px-4 py-8 sm:px-6">
      <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="font-heading text-3xl font-semibold">Problems</h1>
        <p className="text-sm text-muted-foreground">
          {questions.length} problems available offline
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {questions.map((question) => {
          const status = statusBySlug.get(question.slug) ?? "not_started";
          return (
            <Card
              key={question.slug}
              className="transition-colors hover:border-accent/60"
            >
              <Link href={`/learn/${question.slug}`} className="block p-5">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={difficultyVariant(question.difficulty)}>
                    {question.difficulty}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {question.estimatedMinutes ?? "—"} min
                  </span>
                </div>
                <h2 className="mt-4 font-heading text-lg font-semibold">
                  {question.title}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {(question.topics ?? []).join(" · ")}
                </p>
                <div className="mt-4">
                  <StatusChip status={status} />
                </div>
              </Link>
            </Card>
          );
        })}
      </div>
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

function StatusChip({ status }: { status: ProgressState }) {
  const label =
    status === "solved" ? "Solved" : status === "learning" ? "Learning" : "Not started";
  const className =
    status === "solved"
      ? "bg-success/15 text-success"
      : status === "learning"
        ? "bg-accent-2/15 text-accent-2"
        : "bg-muted text-muted-foreground";
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${className}`}>{label}</span>;
}
