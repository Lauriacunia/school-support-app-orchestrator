@AGENTS.md

# Project

A web app that helps a 3rd-grade student (3.º ano, Portugal) with weekend homework and test review. Each week the teacher's file becomes a "week" in the app: summary, solved homework (PDF), extra exercises (PDF) and Kahoot-style games.

- Plan, architecture and data model: [docs/PLAN.md](docs/PLAN.md)
- Workbook topics → pages: [docs/book-index.md](docs/book-index.md)

## Team

The main session runs as the **orchestrator** (`.claude/agents/orchestrator.md`, set in `.claude/settings.json`). It delegates to three subagents:

| Agent | Role |
|---|---|
| `developer` | Builds the Angular app and scripts, with unit tests |
| `reviewer` | Reviews code and runs lint/tests/build. Read-only. |
| `teacher` | Creates and verifies the weekly educational content |

Workflows: the `new-week` skill (teacher file → week content) and the `feature` skill (app change → implement → review).

## Rules for every agent

- **Privacy:** `sources/` (copyrighted workbooks) and `inbox/` (teacher files) are git-ignored and must never be copied into `content/`, `src/` or any published file. Never write the student's full name or classmates' names anywhere.
- **Read before writing:** follow `docs/PLAN.md`. If a task needs to deviate from it, say so in your report rather than deviating silently.
- **Stay in your lane:** only edit the paths your role owns (see your agent definition).
