import type { Metadata } from "next";
import { listQuestionsForSite } from "@/lib/content/load";
import { LearnList } from "./learn-list";

export const metadata: Metadata = {
  title: "Learn",
};

export const dynamic = "force-dynamic";

export default async function LearnPage() {
  const questions = await listQuestionsForSite();
  return <LearnList questions={questions} />;
}
