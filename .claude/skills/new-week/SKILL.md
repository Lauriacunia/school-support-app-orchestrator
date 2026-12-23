---
name: new-week
description: Turn the teacher's weekly file into week content for the app (summary, study cards, homework solutions, extra exercises, quizzes). Use when the user provides a teacher file or a folder in inbox/.
argument-hint: <inbox folder or teacher file>
---

# New week

Input: `$ARGUMENTS`, a folder in `inbox/` or a teacher file. If the file is somewhere else, copy it into `inbox/<start-date>/` first (create the folder; `inbox/` is git-ignored).

## 1. Read the teacher's file (orchestrator)

Find out:
- the date range (start and end date)
- the subject(s); one week folder per subject
- the topics to study and the workbook pages set as homework

If the date range or subjects are unclear, ask the user before going on. Check `content/weeks/` for an existing folder with the same id; if there is one, ask whether to replace it.

## 2. Create the content (teacher, create mode)

One `teacher` call per subject, in parallel. The brief includes:
- mode: **create**
- the inbox path and the subject, date range, topics and homework pages from step 1
- the target folder `content/weeks/<startDate>-<subject>/`
- a pointer to `docs/PLAN.md` §5 and §8 and `docs/book-index.md`

## 3. Verify the answers (teacher, verify mode)

For each subject, a **new** `teacher` call in verify mode. The brief includes:
- the homework workbook pages (subject PDF + page numbers)
- the path to `extra-exercises.html`, with the instruction to ignore its answer key page
- an explicit instruction **not** to read `homework-solutions.html`
- copies of the `quiz-*.json` files with `answer` and `explanation` removed (write them to the scratchpad), with the instruction not to read the originals

- the path to `study-cards.json`, with the instruction to check every explanation and example for correctness and clarity (this is a review, not a blind solve)

Compare its answers with `homework-solutions.html`, the extra-exercises answer key and the quiz `answer` fields:
- **All match:** go on.
- **Differences:** send them back to the create-mode teacher (a new call, with the list of differences and both answers) to decide and fix. If it's still unclear after that, flag it to the user. Don't guess.

## 4. Validate and render

Run the content validation and PDF render scripts if they exist (check `package.json`). If they don't exist yet, report that the PDFs are pending and that the `feature` skill should be used to build them (phase 3 of the plan).

Also check:
- `week.json`, the quiz files and `study-cards.json` parse and follow `docs/PLAN.md` §5
- every file referenced in `week.json` exists
- no student names and nothing copied from `sources/`

## 5. Report to the user (in Spanish)

- Week(s) created: subject, date range, folder
- Topics and workbook pages covered
- Verification result: answers matched, or what was fixed or flagged
- How to preview it (`npm start` → `/semanas/<id>`), if the app exists
- Reminder: review the changes and commit them yourself (agents never commit)
- If `content/weeks/` now holds about 4–5 or more distinct weeks (by start date) and the home organization in `docs/PLAN.md` §9 Phase 4 is still unticked, remind the parent and offer to implement it through the `feature` skill. Ask first: group by term or by month?
