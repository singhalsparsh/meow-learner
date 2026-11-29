import { desc } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  serial,
} from "drizzle-orm/pg-core";

/**
 * Server-side mirror of the Dexie store (brief §5.4). Keyed on the Clerk user
 * id (clerkId) so sync deltas can be replayed 1:1 with the local `userId`.
 */

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkId: text("clerk_id").notNull().unique(),
  email: text("email"),
  name: text("name"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const progress = pgTable(
  "progress",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    questionId: text("question_id").notNull(),
    state: text("state").notNull().default("not_started"),
    bestVerdict: text("best_verdict"),
    attemptsCount: integer("attempts_count").notNull().default(0),
    hintsUsed: integer("hints_used").notNull().default(0),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    xp: integer("xp").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.questionId] }),
    index("progress_user_idx").on(table.userId),
  ],
);

export const attempts = pgTable(
  "attempts",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    questionId: text("question_id").notNull(),
    lang: text("lang").notNull(),
    verdict: text("verdict").notNull(),
    codeHash: text("code_hash").notNull(),
    durationMs: integer("duration_ms").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("attempts_user_created_idx").on(table.userId, desc(table.createdAt)),
  ],
);
