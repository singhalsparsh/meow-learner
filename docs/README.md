# MEOW LEARNERS — docs index

| File | What it is |
|---|---|
| `00-master-plan.md` | The workflow: what we're building, locked tech decisions, 10 phases (0–9) with scope + "Done when" gates, latency budget, risk register, phase-prompt template. |
| `01-phase-1-prompt.md` | The copy-paste prompt for the AI coding agent for Phase 1 (shell, landing, Clerk, Aiven/Drizzle, Dexie, content contracts). |
| `content/question.schema.json` | The question content contract — hint ladder, tests, canonical solutions, tutor script. Everything downstream depends on this shape. |
| `content/questions/two-sum.json` | A fully-authored reference question. Copy `content/` into the repo before Phase 1; the agent treats this file as read-only. |

## How to run one phase
1. Open a fresh agent chat (Claude Code / Cursor / Codex) **at the repo root**.
2. Give it: `00-master-plan.md` + the matching phase file + the current file tree.
3. Make it write `PLAN.md` first. Review it. Only then let it code.
4. It reports; you check the "Done when" list yourself on your own laptop.
5. Only then write the next phase prompt (I'll write it with you, adjusted to what actually got built).

Never run two phases in one chat — context rot is how local-first projects turn into half-wired demos.
