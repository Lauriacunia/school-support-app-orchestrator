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
| Framework | **Angular** (latest stable, standalone components, signals), prerendered to static HTML (SSG). Code follows the official Angular skill (`.claude/skills/angular-developer/`): `@Service()`, `inject()`, default OnPush, zoneless, `whenStable()` tests. | Known stack; every week becomes a static page. |
| Styling | **Tailwind CSS v4** with custom design tokens. No component library. | The target look (Tuckii reference) is custom neo-brutalist; Angular Material would fight it. |
| Game | **Built in-house** quiz engine, Kahoot-like look and feel. | Kahoot has no open API for creating quizzes and is built for multiplayer with a host screen. Our own engine works for one child at home, offline, with questions generated weekly from JSON. |
| Hosting | **Vercel**, connected to the GitHub repo (auto-deploy on push to `main`). Live at https://school-support-app-orchestrator.vercel.app/. Replaces the original Cloudflare Pages plan. | Static hosting with zero setup; the parent connected it directly. Public by decision of the parent (§3). |
| Progress | `localStorage` in the browser. | No backend needed. |
| Content creation | Claude Code generates each week from the teacher's file + workbook pages; the parent reviews and commits. | Low weekly effort, consistent output. |
| Agent team | One orchestrator + three subagents (developer, reviewer, teacher). See §10. | Enough separation (the author is never the reviewer) without extra handoffs. |
| Commits | Agents never commit or push; the parent does. Enforced by `permissions.deny` in `.claude/settings.json`. | The parent stays in control of what gets published. |

## 3. Privacy and copyright

- `sources/` (workbooks) and `inbox/` (teacher files) are **git-ignored and never published**. The workbooks are copyrighted, and the scans and teacher files contain the student's name.
- Generated content must not include the student's full name or classmates' names.
- **Denylist:** the parent keeps `content-denylist.txt` (git-ignored) in the repo root, one term per line (`#` for comments); `npm run validate:content` fails if any term appears in `content/`. Use full names or distinctive surnames: matching ignores word boundaries, so a short name like "Ana" would also match "semana".
- **PDF rendering** can only read files inside the week folder being rendered, so nothing from `sources/` or `inbox/` can be pulled into a published PDF by reference.
- The deployed site is **public** on Vercel, with no password (parent's decision, 2026-12-21). This holds only while `content/` has no personal data and no copied workbook material, so the rules above are mandatory for every new week.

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
  subjects.json            ← subject list, colors, labels, optional banner image
  subjects/                ← subject banner images (e.g. matematica.webp)
  weeks/
    2026-12-18-portugues/
      week.json
      homework-solutions.html  ← source, written by the teacher agent
      homework-solutions.pdf   ← rendered from the .html
      extra-exercises.html
      extra-exercises.pdf
      quiz-syllables.json
scripts/
  build-content-index.ts   ← scans content/weeks → public/content/index.json
  render-pdf.ts            ← week HTML → PDF (Playwright)
  validate-content.ts      ← week.json, quiz files, privacy denylist
src/                       ← Angular app
```

The content files are copied to the app's static assets at build time, and `build-content-index` writes one `index.json` that the home page reads.

## 5. Data model

### `content/subjects.json`

```json
[
  { "id": "portugues",      "label": "Português",      "color": "lilac",  "image": "subjects/portugues.webp" },
  { "id": "matematica",     "label": "Matemática",     "color": "yellow", "image": "subjects/matematica.webp" },
  { "id": "estudo-do-meio", "label": "Estudo do Meio", "color": "green"  }
]
```

Adding a subject (e.g. Inglês) means adding one entry here.

The optional `image` field holds a banner for the home week cards, which the parent makes at 850×210 and stores as WebP in `content/subjects/`. The path is relative to `content/` and must stay inside it, with a png/webp/jpg/avif/gif extension, and the file must exist; any violation fails the build. The build copies the file to `public/content/subjects/` and puts its URL in `index.json`. A subject without `image` shows its emoji header.

### `content/weeks/<id>/week.json`

`homeworkSolutions` is optional (a week may have no homework for the subject, or its book may be missing); when absent, the week page shows «Sem soluções de TPC nesta semana.» in that block. `extraExercises` stays required.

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

### Study cards (`study-cards.json`, optional, one per week)

Short explanations of each topic in the week's summary. They serve the child, and the parent who needs to understand a topic quickly to help and correct. Everything is pt-PT. The file is written by the teacher agent; if it is missing, the week page doesn't show the button.

```json
{
  "cards": [
    {
      "topic": "Acentos gráficos",
      "icon": "✏️",
      "explanation": [
        "O acento mostra a sílaba que se diz com mais força.",
        "Agudo (´) abre o som; circunflexo (^) fecha o som."
      ],
      "examples": ["café", "avô", "árvore"],
      "parents": {
        "commonMistakes": ["Trocar o acento agudo pelo circunflexo: «avô» / «avó»."],
        "howToCheck": "Peça para dizer a palavra em voz alta e bater palmas na sílaba mais forte.",
        "askTheChild": "Qual é a diferença entre «avó» e «avô»?"
      }
    }
  ]
}
```

Rules:
- One card per topic in `summary`, in the same order: about 3–6 cards.
- `topic` is short (≤ 40 characters).
- `icon` is one optional emoji.
- `explanation` is 1–3 short sentences, in words a child of 8 understands.
- `examples` has 2–5 short items.
- `parents` is optional. `commonMistakes` has 1–3 items. `howToCheck` is one sentence. `askTheChild` is one question.
- Never copy text from the workbooks.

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
| `/semanas/:weekId/estudar` | Study cards ("Cartões de estudo") |
| `/revisao` | Test review: pick subject + weeks → mixed quiz (phase 2) |

**Home heading:** a yellow pill above the `h1` reads «3.º ano · Ano letivo 2026/2027» (the `SCHOOL_YEAR_LABEL` constant in `src/app/home/home.ts`; change it once a year).

**Home card** (based on the "Helpful guides" cards): colored top band in the subject color with an illustration or icon; the bottom shows the subject pill tag (e.g. `PORTUGUÊS`) and the date range ("18 dez – 4 jan").

**Week detail** (based on the wireframe, styled like the numbered cards):
- Header: date range + subject tag
- `01` Resumo dos Conteúdos: bullet list, plus a "Cartões de estudo" button when the week has `study-cards.json`
- `02` Soluções dos Trabalhos de Casa: file name + Imprimir / Descarregar buttons
- `03` Exercícios Complementares: file name + Imprimir / Descarregar buttons
- `04` Vamos Brincar!: list of activities, each one opens the game

**Study cards page:** a header with the date range and subject tag, and a back link to the week. Below, a grid of open cards (one column on phones, two on wide screens), one per topic: icon and topic, explanation, examples as chips, and a collapsed "Para os pais" section (`<details>`) with common mistakes, how to check and a question to ask.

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

These become Tailwind theme tokens (`--color-pastel-pink`, `--shadow-hard`, …) so all components share them. They live in `src/styles.css` under `@theme static` (always emitted, so colors can be resolved at runtime), together with the reusable classes `card-brutal`, `pill-tag` and `btn-primary`.
- **Subject colors** come from the `color` name in `content/subjects.json` (`pink`, `yellow`, `green`, `lilac`), mapped to the pastel tokens in `src/app/content/subject-colors.ts`, which the app and the content build script share. Adding a subject only means editing `subjects.json`; an unknown color name fails the build. Current colors: Português lilac, Matemática yellow, Estudo do Meio green; the site header is pink. Interactive chips built on `pill-tag` need `min-height` 44 px.

## 8. Weekly content workflow

1. The parent gives the teacher's file to the orchestrator (or drops it into `inbox/<start-date>/` and runs `/new-week inbox/<start-date>`).
2. The orchestrator follows the `new-week` skill (`.claude/skills/new-week/SKILL.md`):
   - reads the teacher's file to get the subjects, date range and workbook pages;
   - the **teacher** agent (create mode) reads those pages from `sources/books/` (see [book-index.md](book-index.md)) and writes `week.json`, the homework solutions, the extra exercises and the `quiz-*.json` files;
   - a second **teacher** call (verify mode) solves the exercises without seeing the answers, and the orchestrator compares the two;
   - scripts validate the JSON and render the PDFs.
3. The parent reviews the result locally (`npm start`), then commits and pushes.
4. Vercel rebuilds and deploys.

**Homework solutions format:** a clean A4 document listing each workbook page and exercise with its answer ("Página 2 — Exercício 1: rinoceronte → ri-no-ce-ron-te, polissílabo"). We don't try to draw on top of the scanned pages.

**Extra exercises format:** a printable A4 worksheet in the workbook's style ("Estuda!" box + "Pratica!" exercises with answer lines), with no answers. The answer key is optional and goes on a separate last page.
- **At least 10 exercises** per worksheet.
- **Generous answer space:** writing lines at least ~1 cm apart, roomy boxes for calculations and drawings, body text ≥ 13 pt. Several pages are fine; an exercise never splits across pages.
- **Strictly black and white** to save ink: no colors, no grey or filled backgrounds; black text and outlines only. This also applies to the homework solutions.

**Disclaimer ("Aviso"):** every page of the app has a footer with the disclaimer (non-profit; content generated with AI and may contain errors; check the official sources), followed by a credit line linking to the developer's LinkedIn and GitHub (`src/app/app.ts`). Every PDF ends with the same disclaimer, which `render-pdf` adds automatically at render time from `scripts/pdf-disclaimer.ts`. The teacher's HTML never includes it.

## 9. Roadmap

**Phase 0: Setup**
- [x] Angular project + Tailwind v4 + fonts + design tokens (Angular 22, static prerender, Vitest, angular-eslint)
- [x] Deploy from `main`: Vercel, set up by the parent (https://school-support-app-orchestrator.vercel.app/)
- [x] Access protection: decided against; the site stays public (§3)
- [x] Basic CI: lint, test, build (`.github/workflows/ci.yml`)

**Phase 1: Core app (MVP)**
- [x] Content loading (`build-content-index`, typed models)
- [x] Home with week cards + subject filter
- [x] Week detail with summary and PDF print/download (PDF buttons show "Em preparação" when a week has no PDF yet; printing still to be tested on iPad Safari and Firefox)
- [x] First real week (2026-09-21, Português + Matemática), created and verified by the teacher agents

**Phase 2: Game**
- [x] Quiz engine with `multiple-choice` and `true-false` (`src/app/quiz/`)
- [x] Kahoot-style UI, scoring (points, streak and speed bonuses, optional timer), end screen with confetti at ≥ 50 %; a 500 ms tap guard after each screen change stops double taps from skipping feedback
- [x] Text-to-speech button (Web Speech API, pt-PT voice)
- [x] Background music (`src/app/quiz/music.ts`): loops at low volume from "Começar", quieter while the voice speaks, stops on the results screen; a 🎵/🔇 button with the choice saved in `localStorage`. The track goes in `public/audio/quiz-music.mp3` and must be royalty-free and licensed for web use (e.g. Pixabay Music; never a YouTube download). Without the file the button is hidden and the game works as before.
- [x] Music track: "Kids Music" by BombinSound (Pixabay Music, Pixabay Content License), chosen by the parent; source noted in `public/audio/README.md`.
- [ ] Still to test on a real iPad/phone (Safari): voice, double tap, hyphenation. Only Chromium has been tested.
- [x] The tap guard only covers the answer tiles and the "Seguinte"/results actions (`data-tap-guard`); the top back link, 🔊 and 🎵 respond immediately.

**Phase 3: Content pipeline**
- [x] `render-pdf` script (Playwright): each week's teacher-written `.html` → `.pdf`. No separate `templates/` folder; the HTML in the week folder is the source. Rendering runs locally (`npm run render:pdf`, or `npm run content:all`); the PDFs are committed, so CI and Vercel never need a browser.
- [x] `validate-content` script for `week.json`, quiz files, PDF/HTML pairing and the privacy denylist; runs in CI and before every build
- [x] PDFs for the first week (2026-09-21) rendered

**Phase 4: Extras**
- Home organization, planned for when there are about 4–5 weeks of content (parent's decision, 2026-12-23):
  - Highlight the current week at the top ("Esta semana").
  - Group the weeks **by month** with headers (Setembro, Outubro…). Parent's decision, 2026-12-23.
  - Collapse earlier months behind "Ver semanas anteriores".
  - Keep the subject filters.
  - Later, separate by school year (2026/27…).
  - Not planned: `@defer`, virtual scroll or pagination. At about 100 cards a year the cost is negligible. `index.json` is about 0.5 KB per week, there are only 3 cached banner images, and banners already lazy-load from the third card.
  - Newest-first sorting already exists (`build-content-index`).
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

- Inglês appears in some TPC lists. We have no Inglês books, so it is skipped for now. The model supports more subjects; only `subjects.json` changes.
- One teacher file covers several subjects, so one inbox entry produces several week folders. A subject gets a week folder when it appears in "A estudar" or has TPC we can solve. Estudo do Meio is included (parent's decision, 2026-12-23).
- **Homework from books we don't have yet (parent will upload them later).** Skipped for now; complete these weeks when the material arrives:
  - 2026-10-05 Português: Livro de Fichas, Ficha 2 (pp. 4–5).
  - 2026-10-12 Português: Livro de Fichas, Ficha 6 (p. 10). Matemática: Manual de Matemática p. A2 (decomposição e composição; leitura de numerais).
  - 2026-10-19 Estudo do Meio: Livro de Fichas, Fichas 5 (p. 11) and 6 (p. 12).
  - 2026-11-23 Português: Livro de Fichas, Ficha de consolidação da Missão 2 (pp. 34–37).
  - 2026-09-28 Português: "Ficha Autocorretiva de Escrita" (glued in the class notebook).
  - Inglês: 2026-10-19, 2026-10-26, 2026-11-30.
- Illustrations for the cards: simple icons per subject, or generated mascot-style illustrations like the reference?
- **Missing homework, week 2026-09-21 (Matemática):** the "perímetro" sheet is not in our workbook and the parent does not have it, so its solutions are left out for now.
- **Unknown URLs on Vercel:** home, weeks and quizzes are all prerendered. Check after the next deploy what Vercel serves for an unknown quiz or week URL (its own 404 page or our friendly message).
