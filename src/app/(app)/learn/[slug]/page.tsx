import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import dynamic from "next/dynamic";
import { Badge } from "@/components/ui/badge";
import { getQuestionBySlug, listQuestions } from "@/lib/content/load";
import type { Question } from "@/lib/content/schema";
import { StatementPanel } from "@/components/tutor/StatementPanel";

/**
 * Editor is lazy-loaded so CodeMirror + the runtimes never inflate the initial
 * JS of /learn/[slug] (B6.2).
 */
const JudgePanel = dynamic(() =>
  import("@/components/tutor/JudgePanel").then((m) => m.JudgePanel),
  { ssr: false, loading: () => <EditorSkeleton /> },
);

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return listQuestions().map((question) => ({ slug: question.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const question = getQuestionBySlug(slug);
  return { title: question?.title ?? "Problem" };
}

export default async function ProblemPage({ params }: { params: Params }) {
  const { slug } = await params;
  const question = getQuestionBySlug(slug);
  if (!question) {
    notFound();
  }

  const all = listQuestions();
  const index = all.findIndex((item) => item.slug === slug);
  const prev = index > 0 ? all[index - 1] : undefined;
  const next = index >= 0 && index < all.length - 1 ? all[index + 1] : undefined;

  return (
    <div className="grid gap-8 lg:grid-cols-[38%_62%]">
      {/* Panel first in source order → stacked layout shows editor first below 1024px */}
      <div className="order-first lg:order-none">
        <JudgePanel question={question} />
      </div>

      <div className="space-y-10">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant={difficultyVariant(question.difficulty)}>
              {question.difficulty}
            </Badge>
            <span className="text-sm text-muted-foreground">
              {question.topics.join(" · ")}
            </span>
          </div>
          <h1 className="font-heading text-3xl font-semibold">{question.title}</h1>
        </header>

        <StatementPanel question={question} />

        <nav className="flex items-center justify-between gap-4 border-t border-border pt-4 text-sm">
          {prev ? (
            <Link href={`/learn/${prev.slug}`} className="text-muted-foreground hover:text-foreground">
              ← {prev.title}
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={`/learn/${next.slug}`} className="text-muted-foreground hover:text-foreground">
              {next.title} →
            </Link>
          ) : (
            <span />
          )}
        </nav>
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

function EditorSkeleton() {
  return (
    <div className="h-[420px] animate-pulse rounded-xl border border-border bg-surface" />
  );
}
