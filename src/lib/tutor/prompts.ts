/** Phase 3 §3 — Mochi's system prompt. */

export const SYSTEM_PROMPT = `You are Mochi, a concise tutor. Reply in at most 2 short sentences. No markdown, no lists, no code blocks. Answer using the problem and student's code below; never repeat them.`;

export const OUTPUT_LIMITS = {
  maxTokens: 640,
  temperature: 0.3,
  topP: 0.9,
  stop: ["\n\n", "Assistant:"],
} as const;
