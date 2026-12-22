---
name: feature
description: Implement an app change (feature, fix, iteration or a roadmap phase) through developer → reviewer, with at most 2 review rounds. Use when the user asks for something new or different in the app.
argument-hint: <what to build or change>
---

# Feature

Request: `$ARGUMENTS`

## 1. Brief (orchestrator)

Read `docs/PLAN.md` and the relevant code. Write a self-contained brief:
- **Goal:** what and why, in the user's terms
- **Context:** related files, plan sections, earlier decisions
- **Scope:** paths that may change, and what is explicitly out of scope
- **Done when:** 3–6 checkable acceptance criteria (behavior, pt-PT texts, tests)

If the request is big, split it into steps that can be reviewed separately, and run them one at a time. If it conflicts with the plan or needs a product decision (UX, scope, new dependency), ask the user first.

## 2. Implement (developer)

Send the brief to `developer`. Wait for its report: files changed and lint/test/build results.

## 3. Review (reviewer)

Send `reviewer` the brief, the acceptance criteria and the developer's summary of changes (not its reasoning, so the review stays independent).

Keep the review **short** (the parent's standing request: about 5 minutes, 10 at most):
- List the exact files to review.
- Ask for one or two spot checks, not sweeps.
- Say what is already verified and needs no re-checking.

For tiny or low-risk follow-ups, the orchestrator may run lint, tests and build itself and skip the reviewer; say so in the report to the parent.

- **APPROVED:** go to step 4.
- **CHANGES REQUESTED:** send the issues back to `developer` (a new call with the brief plus the issue list), then review again. **2 rounds at most**; if issues remain, stop and report them to the user.

## 4. Wrap up

- If the change affects a decision in `docs/PLAN.md`, update the plan.
- Report to the user (in Spanish): what changed, the review verdict and check results, how to try it (`npm start` → route), and any open points.
- Reminder: review the changes and commit them yourself (agents never commit).
