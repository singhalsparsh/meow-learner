import type { Metadata } from "next";
import { listQuestions } from "@/lib/content/load";
import { LearnList } from "./learn-list";

export const metadata: Metadata = {
  title: "Learn",
};

export default function LearnPage() {
  const questions = listQuestions();
  return <LearnList questions={questions} />;
}
