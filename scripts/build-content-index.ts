// Scans content/ and prepares the static assets the app reads:
//   public/content/index.json            subjects + week summaries (newest first)
//   public/content/weeks/<id>/...        week.json, study-cards.json, *.pdf and quiz-*.json (not the .html sources)
//
// Usage: node scripts/build-content-index.ts [--content <dir>] [--out <dir>]
// Env:   CONTENT_DIR, CONTENT_OUT_DIR (arguments win over env).
// Runs with Node's native TypeScript support (Node >= 22.18), no extra dependency.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUBJECT_COLOR_NAMES } from '../src/app/content/subject-colors.ts';
import type { ContentIndex, Subject, Week, WeekSummary } from '../src/app/content/models.ts';

export interface BuildOptions {
  contentDir: string;
  outDir: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PDF_FILE_RE = /^[^/\\]+\.pdf$/;
const QUIZ_FILE_RE = /^quiz-.+\.json$/;
const IMAGE_FILE_RE = /\.(png|webp|jpe?g|avif|gif)$/i;
const PUBLIC_FILE_RE = /^(week\.json|study-cards\.json|quiz-.*\.json|.*\.pdf)$/;

function fail(where: string, message: string): never {
  throw new Error(`${where}: ${message}`);
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    return fail(path, `cannot read JSON (${(error as Error).message})`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(where: string, obj: Record<string, unknown>, key: string): string {
  const value = obj[key];
  if (typeof value !== 'string' || value.trim() === '') {
    fail(where, `missing or empty string field "${key}"`);
  }
  return value;
}

function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function requireDate(where: string, obj: Record<string, unknown>, key: string): string {
  const value = requireString(where, obj, key);
  if (!isValidDate(value)) fail(where, `"${key}" must be a valid YYYY-MM-DD date, got "${value}"`);
  return value;
}

/** A plain file name: no path separators or "..", and it matches `pattern`. */
function requireFileName(where: string, field: string, value: string, pattern: RegExp, expected: string): string {
  if (/[/\\]/.test(value) || value.includes('..')) {
    fail(where, `"${field}" must be a plain file name without "/", "\\" or "..", got "${value}"`);
  }
  if (!pattern.test(value)) fail(where, `"${field}" must be ${expected}, got "${value}"`);
  return value;
}

function requireFileRef(where: string, obj: Record<string, unknown>, key: string) {
  const ref = obj[key];
  if (!isRecord(ref)) return fail(where, `missing object field "${key}"`);
  const fileWhere = `${where} (${key})`;
  return {
    file: requireFileName(fileWhere, `${key}.file`, requireString(fileWhere, ref, 'file'), PDF_FILE_RE, 'a lowercase ".pdf" file name'),
    label: requireString(`${where} (${key})`, ref, 'label'),
  };
}

/** Checks a subject image path: relative, inside contentDir, an existing image file. */
function requireSubjectImage(where: string, contentDir: string, value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') fail(where, '"image" must be a non-empty string');
  const full = resolve(contentDir, value);
  const rel = relative(resolve(contentDir), full);
  if (isAbsolute(value) || rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
    fail(where, `"image" must be a path inside content/, got "${value}"`);
  }
  if (!IMAGE_FILE_RE.test(value)) fail(where, `"image" must be a png, webp, jpg, avif or gif file, got "${value}"`);
  if (!existsSync(full)) fail(where, `image file "${value}" not found in ${contentDir}`);
  return rel.split('\\').join('/');
}

export function readSubjects(contentDir: string): Subject[] {
  const path = join(contentDir, 'subjects.json');
  if (!existsSync(path)) fail(path, 'file not found');
  const raw = readJson(path);
  if (!Array.isArray(raw)) fail(path, 'must be an array');
  const seen = new Set<string>();
  return raw.map((item, i) => {
    const where = `${path} [${i}]`;
    if (!isRecord(item)) fail(where, 'must be an object');
    const subject: Subject = {
      id: requireString(where, item, 'id'),
      label: requireString(where, item, 'label'),
      color: requireString(where, item, 'color'),
    };
    if (item['image'] !== undefined) subject.image = requireSubjectImage(where, contentDir, item['image']);
    if (!SUBJECT_COLOR_NAMES.includes(subject.color)) {
      fail(where, `unknown color "${subject.color}"; allowed: ${SUBJECT_COLOR_NAMES.join(', ')}`);
    }
    if (seen.has(subject.id)) fail(where, `duplicate subject id "${subject.id}"`);
    seen.add(subject.id);
    return subject;
  });
}

export function validateWeek(raw: unknown, folderName: string, subjects: Subject[], where: string): Week {
  if (!isRecord(raw)) return fail(where, 'must be an object');
  const id = requireString(where, raw, 'id');
  if (id !== folderName) fail(where, `id "${id}" does not match folder name "${folderName}"`);
  const subject = requireString(where, raw, 'subject');
  if (!subjects.some((s) => s.id === subject)) fail(where, `unknown subject "${subject}"`);
  const startDate = requireDate(where, raw, 'startDate');
  const endDate = requireDate(where, raw, 'endDate');
  if (endDate < startDate) fail(where, `endDate ${endDate} is before startDate ${startDate}`);

  const summary = raw['summary'];
  if (!Array.isArray(summary) || summary.length === 0 || summary.some((s) => typeof s !== 'string' || !s.trim())) {
    fail(where, '"summary" must be a non-empty array of non-empty strings');
  }
  const bookPages = raw['bookPages'];
  if (bookPages !== undefined && (!Array.isArray(bookPages) || bookPages.some((p) => !Number.isInteger(p)))) {
    fail(where, '"bookPages" must be an array of integers');
  }
  const activitiesRaw = raw['activities'];
  if (!Array.isArray(activitiesRaw)) return fail(where, '"activities" must be an array');
  const activities = activitiesRaw.map((a, i) => {
    const aw = `${where} (activities[${i}])`;
    if (!isRecord(a)) return fail(aw, 'must be an object');
    const file = requireFileName(aw, 'file', requireString(aw, a, 'file'), QUIZ_FILE_RE, 'a "quiz-*.json" file name');
    return { id: requireString(aw, a, 'id'), title: requireString(aw, a, 'title'), file };
  });
  const ids = new Set(activities.map((a) => a.id));
  if (ids.size !== activities.length) fail(where, 'duplicate activity id');

  return {
    id,
    subject,
    startDate,
    endDate,
    summary: summary as string[],
    ...(bookPages ? { bookPages: bookPages as number[] } : {}),
    ...(raw['homeworkSolutions'] === undefined ? {} : { homeworkSolutions: requireFileRef(where, raw, 'homeworkSolutions') }),
    extraExercises: requireFileRef(where, raw, 'extraExercises'),
    activities,
  };
}

export function buildContentIndex({ contentDir, outDir }: BuildOptions): ContentIndex {
  // Only generated entries are removed, never the whole output directory.
  rmSync(join(outDir, 'index.json'), { force: true });
  rmSync(join(outDir, 'weeks'), { recursive: true, force: true });
  rmSync(join(outDir, 'subjects'), { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const write = (index: ContentIndex) => {
    writeFileSync(join(outDir, 'index.json'), JSON.stringify(index, null, 2) + '\n');
    return index;
  };

  if (!existsSync(contentDir)) {
    console.warn(`build-content-index: "${contentDir}" not found, writing an empty index.`);
    return write({ subjects: [], weeks: [] });
  }

  const subjects = readSubjects(contentDir).map((subject) => {
    if (!subject.image) return subject;
    // Copy the image and expose its public URL instead of the content-relative path.
    const target = join(outDir, subject.image);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(contentDir, subject.image), target);
    return { ...subject, image: `/content/${subject.image}` };
  });
  const weeksDir = join(contentDir, 'weeks');
  const folders = existsSync(weeksDir)
    ? readdirSync(weeksDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
    : [];

  const weeks: WeekSummary[] = [];
  for (const folder of folders) {
    const weekDir = join(weeksDir, folder);
    const weekPath = join(weekDir, 'week.json');
    if (!existsSync(weekPath)) fail(weekDir, 'week.json not found');
    const week = validateWeek(readJson(weekPath), folder, subjects, weekPath);

    for (const activity of week.activities) {
      if (!existsSync(join(weekDir, activity.file))) {
        console.warn(`build-content-index: ${weekPath}: activity file "${activity.file}" not found`);
      }
    }

    const outWeekDir = join(outDir, 'weeks', folder);
    mkdirSync(outWeekDir, { recursive: true });
    for (const name of readdirSync(weekDir)) {
      if (PUBLIC_FILE_RE.test(name)) copyFileSync(join(weekDir, name), join(outWeekDir, name));
    }

    weeks.push({
      id: week.id,
      subject: week.subject,
      startDate: week.startDate,
      endDate: week.endDate,
      available: {
        homeworkSolutions: week.homeworkSolutions !== undefined && existsSync(join(outWeekDir, week.homeworkSolutions.file)),
        extraExercises: existsSync(join(outWeekDir, week.extraExercises.file)),
        studyCards: existsSync(join(outWeekDir, 'study-cards.json')),
      },
    });
  }

  weeks.sort((a, b) => b.startDate.localeCompare(a.startDate) || a.id.localeCompare(b.id));
  return write({ subjects, weeks });
}

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function main(): void {
  const args = process.argv.slice(2);
  const contentDir = resolve(argValue(args, '--content') ?? process.env['CONTENT_DIR'] ?? 'content');
  const outDir = resolve(argValue(args, '--out') ?? process.env['CONTENT_OUT_DIR'] ?? 'public/content');
  try {
    const index = buildContentIndex({ contentDir, outDir });
    console.log(`build-content-index: ${index.weeks.length} week(s) from ${contentDir} -> ${outDir}`);
  } catch (error) {
    console.error(`build-content-index: ${(error as Error).message}`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
