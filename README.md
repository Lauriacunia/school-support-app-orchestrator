# School Support App: an agent-orchestration project

**Live app:** https://school-support-app-orchestrator.vercel.app/

A small web app that helps a 3rd-grade student in Portugal (3.º ano, 1.º ciclo) with weekend homework and test review. The app is built and filled with content by a team of AI agents.

The project has two goals:

1. **A real use case.** It solves an actual weekly need for one family. Every Friday the teacher sends a file listing what to study and which workbook pages to do. That file becomes a "week" in the app, with a summary of the topics, solved homework, extra printable exercises and a Kahoot-style quiz.
2. **Practice with multi-agent orchestration.** The project tests how far a small team of [Claude Code](https://claude.com/claude-code) agents can go on a real, ongoing workload. One orchestrator plans and delegates. Specialist agents write code, review it and create educational content. A human stays in control of every commit.

A real use case keeps the experiment honest. Content arrives every week, the output has to be correct for a child, and the code has to keep working as features are added.

---

## The app

| Screen | What it does |
|---|---|
| **Home** (`/`) | One card per week, showing the subject tag and the date range, newest first, with subject filters. |
| **Week** (`/semanas/:weekId`) | `01` Content summary · `02` Homework solutions (PDF: print or download) · `03` Extra exercises (PDF) · `04` *Vamos Brincar!* games |
| **Quiz** (`/semanas/:weekId/brincar/:activityId`) | One question at a time, big colored answer tiles, points and streaks, instant feedback, and a read-aloud button using the browser's pt-PT voice. |
| **Review** (`/revisao`) | Pick a subject and several weeks, then play a mixed review before a test. |

The app's text is in **European Portuguese (pt-PT)**. Code and documentation are in English.

### Stack

- **Angular 22**: standalone components, signals, new control flow. The app is prerendered to static HTML.
- **Tailwind CSS v4**: custom neo-brutalist design tokens with a cream background, thick dark borders, hard offset shadows, pastel subject colors, and the fonts Bricolage Grotesque, Caveat and Nunito. No component library.
- **No backend and no database.** Content is versioned as JSON and PDF files in `content/`. Progress is stored in `localStorage`.
- **Vitest** for unit tests, **angular-eslint** for linting, and **GitHub Actions** for CI.
- **Hosting:** Vercel, auto-deployed from the GitHub repository on every push to `main`.

See [docs/PLAN.md](docs/PLAN.md) for the full plan, data model and design system.

---

## The agent team

The project uses Claude Code's subagents. The main session runs as the **orchestrator**, set by `"agent": "orchestrator"` in [.claude/settings.json](.claude/settings.json). The orchestrator never writes app code or content itself. It delegates that work to three specialists.

```
                     ┌──────────────┐
      parent  ◄────► │ orchestrator │  plans, delegates, integrates, reports
                     └──────┬───────┘
          ┌─────────────────┼─────────────────┐
          ▼                 ▼                 ▼
   ┌────────────┐    ┌────────────┐    ┌────────────┐
   │ developer  │    │  reviewer  │    │  teacher   │
   │ code+tests │    │ read-only  │    │  content   │
   └────────────┘    └────────────┘    └────────────┘
```

| Agent | Role | Writes to | Model |
|---|---|---|---|
| [`orchestrator`](.claude/agents/orchestrator.md) | Understands the request, picks the workflow, writes self-contained briefs, checks results, keeps the plan current | `docs/`, `.claude/` | Opus |
| [`developer`](.claude/agents/developer.md) | Angular app, build scripts, PDF templates, unit tests | `src/`, `scripts/`, `templates/`, config | Sonnet |
| [`reviewer`](.claude/agents/reviewer.md) | Code review and lint, test and build checks. Never edits files. | nothing | Opus |
| [`teacher`](.claude/agents/teacher.md) | Primary-school teacher persona. Creates the weekly content, then verifies it independently. | `content/` | Opus |

### Workflows

Each workflow is a Claude Code skill in [.claude/skills/](.claude/skills/).

**`feature`**: build or change part of the app.
1. The orchestrator reads the plan and writes a brief with the goal, context, scope and acceptance criteria.
2. The `developer` implements the change and runs lint, tests and build.
3. The `reviewer` gets the brief and a summary of the changes, but not the developer's reasoning, so the review stays independent. It answers *APPROVED* or *CHANGES REQUESTED*.
4. If changes are requested, the work loops back to the developer, for **2 review rounds at most**. After that, the human decides.

**`new-week`**: turn the teacher's weekly file into app content.
1. The orchestrator reads the teacher's file and finds the date range, subjects, topics and workbook pages.
2. A `teacher` agent in **create mode** writes `week.json`, the homework solutions, the extra exercises and the quiz files.
3. A fresh `teacher` agent in **verify mode** solves the same exercises without seeing the answers.
4. The orchestrator compares the two sets of answers. Disagreements go back to be resolved, or to the parent if they are still unclear.
5. Scripts validate the JSON and render the PDFs.

### Lessons built into the setup

- **Briefs must be self-contained.** Subagents start with no memory and cannot talk to each other, so every handoff goes through the orchestrator with full context.
- **The author never reviews their own work.** For code, the developer writes and the reviewer checks. For content, verify mode solves the exercises without seeing the answers.
- **Each agent stays in its lane.** Every agent owns specific paths, and the reviewer cannot edit anything.
- **Review loops are capped.** After 2 rounds the orchestrator stops and asks the human instead of looping.
- **A human commits.** Agents never commit or push. `git commit` and `git push` are denied in [.claude/settings.json](.claude/settings.json), and the parent reviews and commits every change.

---

## Privacy and copyright

The app holds a child's schoolwork, so privacy is built in from the start:

- `sources/` holds the copyrighted workbooks and `inbox/` holds the teacher's files, which contain personal data. Both are **git-ignored** and never copied into `content/`, `src/` or any published file.
- Generated content never includes the student's or classmates' names.
- The deployed site is public, so generated content must never contain personal data or copied workbook material. `npm run validate:content` checks it against a local, git-ignored list of forbidden names.

---

## Repository layout

```
.claude/
  agents/          orchestrator, developer, reviewer, teacher
  skills/          feature, new-week
  settings.json    main agent + denied git commands
docs/
  PLAN.md          plan, architecture, data model, roadmap
  book-index.md    workbook topics → page numbers
src/               Angular app
content/           weekly content (week.json, PDFs, quizzes)
scripts/           content index, PDF rendering, validation
sources/  inbox/   private, git-ignored
AGENTS.md          rules for every agent (language, git)
CLAUDE.md          project context loaded by Claude Code
```

The printable worksheets have no separate templates folder: each week folder holds the teacher-written HTML and the PDF rendered from it.

---

## Getting started

Requires Node 24.

```bash
npm ci
npm start        # dev server on http://localhost:4200
npm run lint
npm test         # headless, non-interactive (Vitest + jsdom)
npm run build    # static site in dist/school-support-app/browser
```

### Working with the agents

Open the project in Claude Code, in the terminal or the VS Code extension. The session starts as the orchestrator. Then just describe what you want:

- *"Process `inbox/2026-12-18/`"* runs the `new-week` workflow.
- *"Add a subject filter to the home page"* runs the `feature` workflow.

When a workflow finishes, the changes are left uncommitted. Review them with `git diff` and commit them yourself.

---

## Roadmap

| Phase | Scope | Status |
|---|---|---|
| 0. Setup | Angular, Tailwind v4, fonts, design tokens, CI, Vercel deploy | ✅ Done |
| 1. Core app | Content loading, home cards, week detail, PDF print and download, first real week | ✅ Done |
| 2. Game | Quiz engine, Kahoot-style UI, scoring, text-to-speech | ✅ Done (real-device testing pending) |
| 3. Content pipeline | PDF rendering, content validation, privacy denylist | ✅ Done |
| 4. Extras | Test review mode, progress tracking, more question types | ⏳ Next |

Details are in [docs/PLAN.md §9](docs/PLAN.md#9-roadmap).
