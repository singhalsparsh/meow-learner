import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { getQuestionBySlug, getQuestionBySlugForSite, listQuestions, listQuestionsForSite } from "@/lib/content/load";
import { ProblemWorkspace } from "@/components/workspace/ProblemWorkspace";
import { GuidedTeacherOverlayHost } from "@/components/workspace/GuidedTeacherOverlay";
import { VoiceDock } from "@/components/workspace/VoiceDock";

type Params = Promise<{ slug: string }>;

export const instant = false;

export function generateStaticParams() {
  return listQuestions().map((question) => ({ slug: question.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const question = getQuestionBySlug(slug);
  return { title: question?.title ?? "Problem" };
}

export default async function ProblemPage({ params }: { params: Params }) {
  await headers();
  const { slug } = await params;
  const question = await getQuestionBySlugForSite(slug);
  if (!question) {
    notFound();
  }

  const all = await listQuestionsForSite();
  const index = all.findIndex((item) => item.slug === slug) + 1;

  return (
    <>
      <ProblemWorkspace question={question} index={index} />
      <GuidedTeacherOverlayHost question={question} />
      <VoiceDock question={question} />
    </>
  );
}
