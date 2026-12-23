import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PASTEL_BY_COLOR, SUBJECT_COLOR_NAMES } from '../src/app/content/subject-colors.ts';
import { buildContentIndex } from './build-content-index.ts';

const FIXTURES = resolve(dirname(fileURLToPath(import.meta.url)), '__fixtures__/content');

let tmp: string;
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'content-index-'));
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
  vi.restoreAllMocks();
});

const baseWeek = {
  id: '2026-09-21-portugues',
  subject: 'portugues',
  startDate: '2026-09-21',
  endDate: '2026-09-25',
  summary: ['Um ponto.'],
  homeworkSolutions: { file: 'homework-solutions.pdf', label: 'a.pdf' },
  extraExercises: { file: 'extra-exercises.pdf', label: 'b.pdf' },
  activities: [],
};

/** Writes a one-week content dir, with overrides merged into week.json. */
function makeContent(overrides: Record<string, unknown> = {}, folder = baseWeek.id): string {
  const contentDir = join(tmp, 'content');
  mkdirSync(join(contentDir, 'weeks', folder), { recursive: true });
  writeFileSync(
    join(contentDir, 'subjects.json'),
    JSON.stringify([{ id: 'portugues', label: 'Português', color: 'pink' }]),
  );
  writeFileSync(join(contentDir, 'weeks', folder, 'week.json'), JSON.stringify({ ...baseWeek, ...overrides }));
  return contentDir;
}

const run = (contentDir: string) => buildContentIndex({ contentDir, outDir: join(tmp, 'out') });

/** Like makeContent, with a subject entry carrying `image` (and an optional real file at `file`). */
function makeContentWithImage(image: unknown, file?: string): string {
  const contentDir = makeContent();
  writeFileSync(
    join(contentDir, 'subjects.json'),
    JSON.stringify([{ id: 'portugues', label: 'Português', color: 'pink', image }]),
  );
  if (file) {
    mkdirSync(dirname(join(contentDir, file)), { recursive: true });
    writeFileSync(join(contentDir, file), 'img');
  }
  return contentDir;
}

describe('subject images', () => {
  it('copies the image and exposes its public URL', () => {
    const index = run(makeContentWithImage('subjects/portugues.webp', 'subjects/portugues.webp'));
    expect(index.subjects[0].image).toBe('/content/subjects/portugues.webp');
    expect(readFileSync(join(tmp, 'out/subjects/portugues.webp'), 'utf8')).toBe('img');
    expect(JSON.parse(readFileSync(join(tmp, 'out/index.json'), 'utf8')).subjects[0].image).toBe(
      '/content/subjects/portugues.webp',
    );
  });

  it('copies the fixture image and leaves subjects without one untouched', () => {
    const index = run(FIXTURES);
    expect(index.subjects.find((s) => s.id === 'matematica')?.image).toBe('/content/subjects/matematica.webp');
    expect(index.subjects.find((s) => s.id === 'portugues')).not.toHaveProperty('image');
    expect(existsSync(join(tmp, 'out/subjects/matematica.webp'))).toBe(true);
  });

  it('fails when the image file is missing', () => {
    expect(() => run(makeContentWithImage('subjects/nope.webp'))).toThrow(/image file "subjects\/nope.webp" not found/);
  });

  it('fails when the path leaves content/', () => {
    const contentDir = makeContentWithImage('../secret.png');
    writeFileSync(join(tmp, 'secret.png'), 'x');
    expect(() => run(contentDir)).toThrow(/must be a path inside content/);
    expect(() => run(makeContentWithImage('/etc/passwd.png'))).toThrow(/must be a path inside content/);
  });
});

describe('buildContentIndex with fixtures', () => {
  it('sorts weeks newest first and writes index.json', () => {
    const outDir = join(tmp, 'out');
    const index = buildContentIndex({ contentDir: FIXTURES, outDir });
    expect(index.weeks.map((w) => w.id)).toEqual([
      '2026-12-18-portugues',
      '2026-10-05-matematica',
      '2026-09-28-matematica',
      '2026-09-21-portugues',
    ]);
    expect(index.subjects.map((s) => s.id)).toEqual(['portugues', 'matematica', 'estudo-do-meio']);
    expect(JSON.parse(readFileSync(join(outDir, 'index.json'), 'utf8'))).toEqual(index);
  });

  it('flags PDF availability per file', () => {
    const index = run(FIXTURES);
    const math = index.weeks.find((w) => w.id === '2026-09-28-matematica');
    expect(math?.available).toEqual({ homeworkSolutions: false, extraExercises: true, studyCards: false });
    const pt = index.weeks.find((w) => w.id === '2026-09-21-portugues');
    expect(pt?.available).toEqual({ homeworkSolutions: true, extraExercises: true, studyCards: true });
  });

  it('accepts a week without homeworkSolutions and marks it unavailable', () => {
    const index = run(FIXTURES);
    const week = index.weeks.find((w) => w.id === '2026-10-05-matematica');
    expect(week?.available).toEqual({ homeworkSolutions: false, extraExercises: false, studyCards: false });
    expect(() => run(makeContent({ homeworkSolutions: undefined }))).not.toThrow();
    expect(() => run(makeContent({ homeworkSolutions: { file: 'x.pdf' } }))).toThrow(/label/);
  });

  it('copies study-cards.json and flags it only where it exists', () => {
    const index = run(FIXTURES);
    expect(index.weeks.filter((w) => w.available.studyCards).map((w) => w.id)).toEqual(['2026-09-21-portugues']);
    expect(existsSync(join(tmp, 'out/weeks/2026-09-21-portugues/study-cards.json'))).toBe(true);
    expect(existsSync(join(tmp, 'out/weeks/2026-09-28-matematica/study-cards.json'))).toBe(false);
  });

  it('copies public files but not the .html sources', () => {
    run(FIXTURES);
    const dir = join(tmp, 'out/weeks/2026-09-21-portugues');
    for (const name of ['week.json', 'homework-solutions.pdf', 'extra-exercises.pdf', 'quiz-jogo.json']) {
      expect(existsSync(join(dir, name))).toBe(true);
    }
    expect(existsSync(join(dir, 'homework-solutions.html'))).toBe(false);
  });

  it('removes weeks from a previous run', () => {
    run(FIXTURES);
    run(makeContent());
    expect(existsSync(join(tmp, 'out/weeks/2026-12-18-portugues'))).toBe(false);
  });
});

describe('buildContentIndex without content', () => {
  it('writes an empty index when the content dir is missing', () => {
    const index = run(join(tmp, 'nope'));
    expect(index).toEqual({ subjects: [], weeks: [] });
    expect(existsSync(join(tmp, 'out/index.json'))).toBe(true);
  });
});

describe('buildContentIndex validation', () => {
  it('accepts a valid week', () => {
    expect(run(makeContent()).weeks).toHaveLength(1);
  });

  it('rejects an unknown subject', () => {
    expect(() => run(makeContent({ subject: 'ingles' }))).toThrow(/unknown subject "ingles"/);
  });

  it('rejects a folder name that differs from the id', () => {
    expect(() => run(makeContent({}, 'outra-pasta'))).toThrow(/does not match folder name "outra-pasta"/);
  });

  it('rejects endDate before startDate', () => {
    expect(() => run(makeContent({ endDate: '2026-09-20' }))).toThrow(/before startDate/);
  });

  it('rejects an invalid date', () => {
    expect(() => run(makeContent({ startDate: '2026-02-30' }))).toThrow(/startDate/);
  });

  it('rejects missing required fields', () => {
    expect(() => run(makeContent({ summary: undefined }))).toThrow(/summary/);
    expect(() => run(makeContent({ extraExercises: { file: 'x.pdf' } }))).toThrow(/label/);
    expect(() => run(makeContent({ activities: undefined }))).toThrow(/activities/);
  });

  it('rejects a missing week.json and malformed JSON', () => {
    const contentDir = makeContent();
    rmSync(join(contentDir, 'weeks', baseWeek.id, 'week.json'));
    expect(() => run(contentDir)).toThrow(/week\.json not found/);
    writeFileSync(join(contentDir, 'weeks', baseWeek.id, 'week.json'), '{ nope');
    expect(() => run(contentDir)).toThrow(/cannot read JSON/);
  });

  it('warns, but does not fail, when an activity file is missing', () => {
    const contentDir = makeContent({ activities: [{ id: 'a', title: 'A', file: 'quiz-a.json' }] });
    expect(run(contentDir).weeks).toHaveLength(1);
    expect(console.warn).toHaveBeenCalled();
  });

  it.each([
    ['uppercase extension', 'homeworkSolutions', { file: 'Solucoes.PDF', label: 'a' }, /homeworkSolutions\.file.*lowercase ".pdf"/],
    ['wrong extension', 'extraExercises', { file: 'fichas.docx', label: 'b' }, /extraExercises\.file.*lowercase ".pdf"/],
    ['parent directory', 'homeworkSolutions', { file: '../other/x.pdf', label: 'a' }, /homeworkSolutions\.file.*plain file name/],
    ['subdirectory', 'extraExercises', { file: 'sub/x.pdf', label: 'b' }, /extraExercises\.file.*plain file name/],
    ['backslash', 'extraExercises', { file: 'sub\\x.pdf', label: 'b' }, /extraExercises\.file.*plain file name/],
  ])('rejects a PDF reference with %s', (_name, field, value, message) => {
    const error = () => run(makeContent({ [field]: value }));
    expect(error).toThrow(message);
    expect(error).toThrow(baseWeek.id);
  });

  it.each([
    ['not named quiz-*.json', 'jogo.json', /activities\[0\].*"file" must be a "quiz-\*\.json"/],
    ['wrong extension', 'quiz-a.JSON', /"quiz-\*\.json"/],
    ['a path', '../quiz-a.json', /plain file name/],
    ['a subdirectory', 'sub/quiz-a.json', /plain file name/],
  ])('rejects an activity file that is %s', (_name, file, message) => {
    const contentDir = makeContent({ activities: [{ id: 'a', title: 'A', file }] });
    expect(() => run(contentDir)).toThrow(message);
    expect(() => run(contentDir)).toThrow(baseWeek.id);
  });

  it('rejects an unknown subject color and lists the allowed names', () => {
    const contentDir = makeContent();
    writeFileSync(join(contentDir, 'subjects.json'), JSON.stringify([{ id: 'portugues', label: 'P', color: 'blue' }]));
    expect(() => run(contentDir)).toThrow(/unknown color "blue"; allowed: pink, yellow, green, lilac/);
  });

  it('accepts every allowed subject color', () => {
    const contentDir = makeContent();
    writeFileSync(
      join(contentDir, 'subjects.json'),
      JSON.stringify(SUBJECT_COLOR_NAMES.map((color) => ({ id: color === 'pink' ? 'portugues' : color, label: color, color }))),
    );
    expect(run(contentDir).subjects).toHaveLength(SUBJECT_COLOR_NAMES.length);
  });

  it('keeps the allowed colors in sync with the pastel tokens', () => {
    expect(SUBJECT_COLOR_NAMES).toEqual(Object.keys(PASTEL_BY_COLOR));
  });
});
