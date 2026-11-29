import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getQuestionBySlug, listQuestions } from "@/lib/content/load";
import { SubmissionReport } from "@/components/workspace/SubmissionReport";

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return listQuestions().map((question) => ({ slug: question.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const question = getQuestionBySlug(slug);
  return { title: question ? `Report · ${question.title}` : "Report" };
}

export default async function ReportPage({ params }: { params: Params }) {
  const { slug } = await params;
  const question = getQuestionBySlug(slug);
  if (!question) notFound();
  return <SubmissionReport question={question} />;
}
