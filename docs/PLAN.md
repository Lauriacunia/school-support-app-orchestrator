# Project Plan — School Support App

A small web app that helps a 3rd-grade student (3.º ano, Portugal) do her weekend homework and review before tests. Each week the teacher sends a file listing what to study and which homework pages to do; we turn it into a "week" in the app with a summary, solved homework, extra printable exercises and a Kahoot-style game.

See [AGENTS.md](../AGENTS.md) for language rules: code and docs in English, UI in European Portuguese (pt-PT).

---

## 1. Goals

- **Home:** one card per weekly content, showing only the subject tag and the week date range.
- **Week detail page:**
  1. Content summary (*Resumo dos Conteúdos*)
  2. Homework solutions PDF (*Soluções dos Trabalhos de Casa*): download or print
  3. Extra exercises PDF, similar to the workbook (*Exercícios Complementares*): download or print
  4. One or more Kahoot-style games (*Vamos Brincar!*)
- **Test review:** pick a subject and several weeks, then play a mixed review (phase 2).
- Content is in pt-PT and matches the tone, vocabulary and exercise style of the school workbooks.

## 2. Key decisions

| Topic | Decision | Why |
|---|---|---|
| Database | **None.** Content lives as files in the repo (`content/weeks/`). | One family, one new week per weekend. Git gives history and backups for free. Can migrate to Supabase/Firebase later if uploading from a phone becomes necessary. |
| Framework | **Angular** (latest stable, standalone components, signals), prerendered to static HTML (SSG). | Known stack; every week becomes a static page. |
| Styling | **Tailwind CSS v4** with custom design tokens. No component library. | The target look (Tuckii reference) is custom neo-brutalist; Angular Material would fight it. |
| Game | **Built in-house** quiz engine, Kahoot-like look and feel. | Kahoot has no open API for creating quizzes and is built for multiplayer with a host screen. Our own engine works for one child at home, offline, with questions generated weekly from JSON. |
| Hosting | **Cloudflare Pages**, protected with **Cloudflare Access** (free tier). | Static hosting, auto-deploy on push, and the site is private: it holds a child's schoolwork. |
| Progress | `localStorage` in the browser. | No backend needed. |
| Content creation | Claude Code generates each week from the teacher's file + workbook pages; the parent reviews and commits. | Low weekly effort, consistent output. |
| Agent team | One orchestrator + three subagents (developer, reviewer, teacher). See §10. | Enough separation (the author is never the reviewer) without extra handoffs. |
| Commits | Agents never commit or push; the parent does. Enforced by `permissions.deny` in `.claude/settings.json`. | The parent stays in control of what gets published. |

## 3. Privacy and copyright

- `sources/` (workbooks) and `inbox/` (teacher files) are **git-ignored and never published**. The workbooks are copyrighted, and the scans and teacher files contain the student's name.
- Generated content must not include the student's full name or classmates' names.
- The deployed site sits behind Cloudflare Access (allow-list of family emails).

## 4. Repository structure

```
AGENTS.md
docs/
  PLAN.md                  ← this file
  book-index.md            ← workbook topics → page numbers
sources/                   ← git-ignored
  books/
    portugues-3-ano.pdf
    matematica-3-ano.pdf
    estudo-do-meio-3-ano.pdf
inbox/                     ← git-ignored; teacher's weekly files, homework photos
  2026-12-18/
content/
  subjects.json            ← subject list, colors, labels
  weeks/
    2026-12-18-portugues/
      week.json
      homework-solutions.pdf
      extra-exercises.pdf
      quiz-syllables.json
scripts/
  build-content-index.ts   ← scans content/weeks → public/content/index.json
  render-pdf.ts            ← HTML template → PDF (Playwright)
templates/
  homework-solutions.html
  extra-exercises.html
src/                       ← Angular app
```

The content files are copied to the app's static assets at build time, and `build-content-index` writes one `index.json` that the home page reads.

## 5. Data model

### `content/subjects.json`

```json
[
  { "id": "portugues",      "label": "Português",      "color": "pink"   },
  { "id": "matematica",     "label": "Matemática",     "color": "yellow" },
  { "id": "estudo-do-meio", "label": "Estudo do Meio", "color": "green"  }
]
```

Adding a subject (e.g. Inglês) means adding one entry here.

### `content/weeks/<id>/week.json`

A "week" is a **date range**, not an ISO week: it can span holidays (e.g. 18 Dec – 4 Jan).

```json
{
  "id": "2026-12-18-portugues",
  "subject": "portugues",
  "startDate": "2026-12-18",
  "endDate": "2027-01-04",
  "summary": [
    "Classificação das palavras quanto ao número de sílabas.",
    "Sílaba tónica e sílabas átonas.",
    "Palavras agudas, graves e esdrúxulas."
  ],
  "bookPages": [2, 3],
  "homeworkSolutions": { "file": "homework-solutions.pdf", "label": "Português - 18 dez a 4 jan.pdf" },
  "extraExercises":    { "file": "extra-exercises.pdf",    "label": "Fichas de Trabalho Extra.pdf" },
  "activities": [
    { "id": "syllables", "title": "A contar sílabas", "file": "quiz-syllables.json" }
  ]
}
```

### Quiz file (`quiz-*.json`)

```json
{
  "title": "A contar sílabas",
  "questions": [
    {
      "type": "multiple-choice",
      "prompt": "Quantas sílabas tem a palavra «rinoceronte»?",
      "options": ["3", "4", "5", "6"],
      "answer": 2,
      "explanation": "ri-no-ce-ron-te: 5 sílabas, é polissílaba."
    },
    {
      "type": "true-false",
      "prompt": "«Dominó» é uma palavra aguda.",
      "answer": true
    }
  ]
}
```

Question types:
- **v1:** `multiple-choice`, `true-false`
- **v2:** `order` (put items in order), `tap-syllables` (split a word), `fill-blank`

## 6. Screens and routes

URL slugs are user-facing, so they are in pt-PT.

| Route | Screen |
|---|---|
| `/` | Home: grid of week cards, newest first, filter chips by subject |
| `/semanas/:weekId` | Week detail |
| `/semanas/:weekId/brincar/:activityId` | Quiz game |
| `/revisao` | Test review: pick subject + weeks → mixed quiz (phase 2) |

**Home card** (based on the "Helpful guides" cards): colored top band in the subject color with an illustration or icon; the bottom shows the subject pill tag (e.g. `PORTUGUÊS`) and the date range ("18 dez – 4 jan").

**Week detail** (based on the wireframe, styled like the numbered cards):
- Header: date range + subject tag
- `01` Resumo dos Conteúdos: bullet list
- `02` Soluções dos Trabalhos de Casa: file name + Imprimir / Descarregar buttons
- `03` Exercícios Complementares: file name + Imprimir / Descarregar buttons
- `04` Vamos Brincar!: list of activities, each one opens the game

**Quiz game:** one question at a time, four big colored answer tiles with shapes (Kahoot style), optional countdown, points and a streak counter, instant feedback with the explanation, and a celebration screen at the end with the score. A 🔊 button reads the question aloud with the browser's pt-PT voice (Web Speech API).

**Print / download:** download through `<a download>`; print by loading the PDF into a hidden iframe and calling `print()`, with "open in a new tab" as a fallback for browsers that block it.

## 7. Design system

Taken from the Tuckii reference:

- **Background:** warm cream (`#FFFBEA`-ish); cards white or cream.
- **Borders:** 2–3 px solid near-black; large radius (~20 px).
- **Shadow:** hard offset, no blur, e.g. `4px 4px 0 #1a1a1a`. On hover the card lifts; on press the shadow shrinks.
- **Palette:** pastel pink, yellow, mint green and lilac for card bands; saturated accents (magenta, teal, yellow, purple) for numbered circles.
- **Typography:** *Bricolage Grotesque* (heavy, headings), *Caveat* (handwritten accent for callouts), *Nunito* (body). Self-hosted via `@fontsource` packages, no font CDN. Large sizes (base 18 px), because the reader is 8 years old.
- **Tags:** uppercase pill with border, tinted with the subject color.
- **Buttons:** yellow primary with border + hard shadow, like "Get the app →".
- **Accessibility:** WCAG AA contrast, large tap targets (≥ 44 px), works on tablet.

These become Tailwind theme tokens (`--color-subject-portugues`, `--shadow-hard`, …) so all components share them. They live in `src/styles.css` under `@theme static` (always emitted, so subject colors can be resolved at runtime by id), together with the reusable classes `card-brutal`, `pill-tag` and `btn-primary`. Interactive chips built on `pill-tag` need `min-height` 44 px.

## 8. Weekly content workflow

1. The parent gives the teacher's file to the orchestrator (or drops it into `inbox/<start-date>/` and runs `/new-week inbox/<start-date>`).
2. The orchestrator follows the `new-week` skill (`.claude/skills/new-week/SKILL.md`):
   - reads the teacher's file to get the subjects, date range and workbook pages;
   - the **teacher** agent (create mode) reads those pages from `sources/books/` (see [book-index.md](book-index.md)) and writes `week.json`, the homework solutions, the extra exercises and the `quiz-*.json` files;
   - a second **teacher** call (verify mode) solves the exercises without seeing the answers, and the orchestrator compares the two;
   - scripts validate the JSON and render the PDFs.
3. The parent reviews the result locally (`npm start`), then commits and pushes.
4. Cloudflare Pages rebuilds and deploys.

**Homework solutions format:** a clean A4 document listing each workbook page and exercise with its answer ("Página 2 — Exercício 1: rinoceronte → ri-no-ce-ron-te, polissílabo"). We don't try to draw on top of the scanned pages.

**Extra exercises format:** a printable A4 worksheet in the workbook's style ("Estuda!" box + "Pratica!" exercises with answer lines), black-and-white friendly, with no answers. The answer key is optional and goes on a separate last page.

## 9. Roadmap

**Phase 0: Setup**
- [x] Angular project + Tailwind v4 + fonts + design tokens (Angular 22, static prerender, Vitest, angular-eslint)
- [ ] Cloudflare Pages deploy from `main` + Cloudflare Access (needs the parent's Cloudflare account)
- [x] Basic CI: lint, test, build (`.github/workflows/ci.yml`)

**Phase 1: Core app (MVP)**
- Content loading (`build-content-index`, typed models)
- Home with week cards + subject filter
- Week detail with summary and PDF print/download
- One real week created by hand to validate the model

**Phase 2: Game**
- Quiz engine with `multiple-choice` and `true-false`
- Kahoot-style UI, scoring, end screen
- Text-to-speech button

**Phase 3: Content pipeline**
- HTML templates + `render-pdf` script
- Validation script for `week.json` and quiz files
- Generate the first weeks from real teacher files

**Phase 4: Extras**
- Test review mode (`/revisao`)
- Progress in `localStorage`: week done, best score, and a self-check that mirrors the workbook ("Estudei e pratiquei!" / "Já sei!" / "Tenho dúvidas!")
- More question types (`order`, `tap-syllables`, `fill-blank`)

## 10. Agent team

The project is built and fed by a Claude Code multi-agent setup:

| Agent | Role | Owns | Model | Color |
|---|---|---|---|---|
| `orchestrator` (main session) | Plans, delegates, integrates, reports to the parent | `docs/`, `.claude/` | Opus | purple |
| `developer` | Angular app, scripts, templates, unit tests | `src/`, `scripts/`, `templates/`, config | Sonnet | blue |
| `reviewer` | Code review + lint/tests/build; read-only | — | Opus | green |
| `teacher` | Weekly content (create mode) and independent answer checking (verify mode) | `content/` | Opus | orange |

- Definitions: `.claude/agents/*.md`. The main session runs as the orchestrator through `"agent": "orchestrator"` in `.claude/settings.json`.
- Workflows (skills): `new-week` (§8) and `feature` (developer → reviewer, at most 2 review rounds).
- Subagents can't spawn other agents or talk to each other: everything goes through the orchestrator with self-contained briefs.

## 11. Open questions

- Are there subjects beyond Português, Matemática and Estudo do Meio (e.g. Inglês)? The model supports more; only `subjects.json` changes.
- Does one teacher file cover several subjects at once? If so, one inbox entry produces several week folders.
- Illustrations for the cards: simple icons per subject, or generated mascot-style illustrations like the reference?
