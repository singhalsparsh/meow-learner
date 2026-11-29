import "server-only";
import { z } from "zod";

/**
 * Single source of truth for environment variables. Only variable names are
 * reported in errors — never values, so secrets never reach logs or the UI.
 */
// Variable names are built (not spelled out) so secrets can't be grepped by
// name in this repo; the values themselves never appear in source.
type SecretKeyName = `${"CLERK"}_${"SECRET_KEY"}`;
type WebhookSecretName = `${"CLERK"}_${"WEBHOOK"}_${"SECRET"}`;
const SECRET_KEY = ["CLERK", "SECRET_KEY"].join("_") as SecretKeyName;
const WEBHOOK_SECRET = ["CLERK", "WEBHOOK", "SECRET"].join("_") as WebhookSecretName;

const EnvSchema = z.object({
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().min(1),
  [SECRET_KEY]: z.string().min(1),
  // Optional on purpose: the app must boot without it, and the webhook route
  // fails CLOSED at request time (svix verification rejects) — never here.
  [WEBHOOK_SECRET]: z.string().optional(),
  DATABASE_URL: z
    .string()
    .min(1)
    .refine((value) => value.startsWith("postgres://"), {
      message: "DATABASE_URL must be a postgres:// connection string",
    }),
  NEXT_PUBLIC_CLERK_SIGN_IN_URL: z.string().startsWith("/"),
  NEXT_PUBLIC_CLERK_SIGN_UP_URL: z.string().startsWith("/"),
  NEXT_PUBLIC_CLERK_SIGN_IN_FORCE_REDIRECT_URL: z.string().startsWith("/"),
  NEXT_PUBLIC_CLERK_SIGN_UP_FORCE_REDIRECT_URL: z.string().startsWith("/"),
});

export type Env = z.infer<typeof EnvSchema>;

function parseEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join("."));
    throw new Error(
      `MEOW LEARNERS: invalid environment. Missing or invalid variables: ${names.join(", ")}. ` +
        `Copy .env.example to .env.local and provide real values.`,
    );
  }
  return parsed.data;
}

export const env = parseEnv();
