import { z } from "zod";

/**
 * Zod mirrors of the client sync payload shapes (src/lib/sync/client.ts).
 * These run server-side so the push route rejects malformed deltas with a 400
 * before touching the database.
 */
export const progressDeltaSchema = z.object({
  userId: z.string().min(1),
  questionId: z.string().min(1),
  state: z.enum(["not_started", "learning", "solved"]),
  bestVerdict: z.string().nullable(),
  attemptsCount: z.number().int().nonnegative(),
  hintsUsed: z.number().int().nonnegative(),
  lastAttemptAt: z.string().nullable(),
  updatedAt: z.number().int().nonnegative(),
  xp: z.number().int().nonnegative(),
});

export const attemptDeltaSchema = z.object({
  userId: z.string().min(1),
  questionId: z.string().min(1),
  lang: z.string().min(1),
  verdict: z.string().min(1),
  codeHash: z.string().min(1),
  durationMs: z.number().int().nonnegative(),
  createdAt: z.number().int().nonnegative(),
});

export const pushBodySchema = z.object({
  progress: z.array(progressDeltaSchema).max(50),
  attempts: z.array(attemptDeltaSchema).max(20).optional(),
});

export type ProgressDelta = z.infer<typeof progressDeltaSchema>;
export type AttemptDelta = z.infer<typeof attemptDeltaSchema>;
export type PushBody = z.infer<typeof pushBodySchema>;
