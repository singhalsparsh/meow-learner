"use client";

import dynamic from "next/dynamic";
import type { Question } from "@/lib/content/schema";

/**
 * Client-side lazy wrapper — `ssr: false` is only allowed in a Client
 * Component, so it lives here; the server page imports this wrapper.
 */
const JudgePanel = dynamic(() =>
  import("@/components/tutor/JudgePanel").then((m) => m.JudgePanel),
  {
    ssr: false,
    loading: () => (
      <div className="h-[420px] animate-pulse rounded-xl border border-border bg-surface" />
    ),
  },
);

export function DynamicJudgePanel({ question }: { question: Question }) {
  return <JudgePanel question={question} />;
}
