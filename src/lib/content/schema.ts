import { z } from "zod";

/**
 * Zod mirror of content/question.schema.json (the source of truth) for
 * JSON Schema draft 2020-12. Every `additionalProperties: false` object is a
 * strict object; every enum is a zod enum; every minItems/maxLength constraint
 * is preserved so build-time validation rejects the same files the contract
 * would reject.
 */
export const ExampleSchema = z
  .object({
    input: z.string(),
    output: z.string(),
    explanation: z.string().optional(),
  })
  .strict();

export const StatementSchema = z
  .object({
    markdown: z.string().min(40),
    inputFormat: z.string().optional(),
    outputFormat: z.string().optional(),
    examples: z.array(ExampleSchema).min(1),
  })
  .strict();

export const StarterCodeSchema = z
  .object({
    python: z.string(),
    c: z.string(),
    cpp: z.string(),
  })
  .strict();

export const HarnessSchema = z
  .object({
    python: z.string().optional(),
    c: z.string().optional(),
    cpp: z.string().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((code) => code !== undefined), {
    message: "harness must provide at least one language driver",
  })
  .optional();

export const TestSchema = z
  .object({
    id: z.string(),
    input: z.string(),
    expected: z.string(),
    hidden: z.boolean(),
    /**
     * "tokens" compares whitespace-separated tokens (default), "exact" compares
     * byte-for-byte, "float" compares numerically within floatTolerance.
     */
    comparator: z.enum(["exact", "tokens", "float"]).default("tokens"),
    floatTolerance: z.number().min(0).optional(),
    /** Shown by the tutor when this test fails — must read as a question. */
    explain: z.string().optional(),
  })
  .strict();

export const HintLevel = z.union([z.literal(1), z.literal(2), z.literal(3)]);

export const HintSchema = z
  .object({
    level: HintLevel,
    kind: z.enum(["nudge", "concept", "sketch", "reveal"]),
    text: z.string(),
  })
  .strict();

export const GlossaryEntrySchema = z
  .object({
    term: z.string().min(1),
    plain: z.string().min(1),
  })
  .strict();

export const LangPairSchema = z
  .object({
    c: z.string().optional(),
    cpp: z.string().optional(),
  })
  .strict();

export const HarnessSchema = z
  .object({
    raw: LangPairSchema.optional(),
    leetcode: LangPairSchema.optional(),
  })
  .strict();

export const ColdOpenSchema = z
  .object({
    greet: z.string().min(1),
    frame: z.string().min(1),
    example: z.string().min(1),
    tests: z.string().min(1),
    handover: z.string().min(1),
  })
  .strict();

export const SolutionSchema = z
  .object({
    code: StarterCodeSchema,
    approachBullets: z.array(z.string()).min(2),
    commonMistakes: z.array(z.string()).min(1),
    complexity: z
      .object({
        time: z.string(),
        space: z.string(),
      })
      .strict(),
  })
  .strict();

export const TutorScriptSchema = z
  .object({
    intro: z.string(),
    conceptCheck: z.array(z.string()).min(1),
    stallPrompt: z.string().optional(),
    wrapUp: z.array(z.string()).min(1),
    coldOpen: ColdOpenSchema.optional(),
  })
  .strict();

export const LimitsSchema = z
  .object({
    timeMs: z.number().int().min(1000).default(5000),
    memoryMb: z.number().int().optional(),
  })
  .strict();

export const QuestionSchema = z
  .object({
    version: z.number().int().min(1),
    id: z.string().regex(/^[a-z0-9-]+$/),
    slug: z.string().regex(/^[a-z0-9-]+$/),
    title: z.string().min(3).max(80),
    difficulty: z.enum(["easy", "medium", "hard"]),
    topics: z.array(z.string()).min(1),
    ioMode: z.enum(["stdio", "function"]),
    voiceReady: z.boolean().optional(),
    glossary: z.array(GlossaryEntrySchema).optional(),
    harness: HarnessSchema.optional(),
    estimatedMinutes: z.number().int().min(5).max(90).optional(),
    statement: StatementSchema,
    constraints: z.array(z.string()).min(1),
    starterCode: StarterCodeSchema,
    solutionLeet: StarterCodeSchema.optional(),
    harness: HarnessSchema,
    tests: z.array(TestSchema).min(4),
    hints: z.array(HintSchema).min(3).max(4),
    solution: SolutionSchema,
    tutorScript: TutorScriptSchema,
    limits: LimitsSchema,
  })
  .strict()
  .refine((question) => question.id === question.slug, {
    message: "id and slug must match",
    path: ["slug"],
  })
  .refine(
    (question) =>
      !question.voiceReady ||
      ((question.glossary?.length ?? 0) > 0 && Boolean(question.tutorScript.coldOpen)),
    {
      message: "voiceReady questions require glossary and tutorScript.coldOpen",
      path: ["voiceReady"],
    },
  );

export type Question = z.infer<typeof QuestionSchema>;
export type QuestionTest = z.infer<typeof TestSchema>;
export type Hint = z.infer<typeof HintSchema>;
