import type { Metadata } from "next";
import { headers } from "next/headers";
import { listQuestionsForSite } from "@/lib/content/load";
import { LearnList } from "./learn-list";

export const metadata: Metadata = {
  title: "Learn",
};

export const instant = false;

export default async function LearnPage() {
  await headers();
  const questions = await listQuestionsForSite();
  return <LearnList questions={questions} />;
}
