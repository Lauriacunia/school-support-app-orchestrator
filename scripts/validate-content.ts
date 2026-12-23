// Validates everything under content/ before it ships.
//
// Usage: node scripts/validate-content.ts [--content <dir>] [--denylist <file>]
// Env:   CONTENT_DIR, CONTENT_DENYLIST (arguments win over env).
// Exit code 1 if there is at least one error. Warnings never fail the run.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argValue } from './cli-args.ts';
import { readSubjects, validateWeek } from './build-content-index.ts';
import type { Subject, Week } from '../src/app/content/models.ts';

export interface ValidationReport {
  errors: string[];
  warnings: string[];
  infos: string[];
}

export interface ValidateOptions {
  contentDir: string;
  /** Optional git-ignored file with one forbidden literal per line. */
  denylistPath?: string;
  /** True when the path was given with --denylist or CONTENT_DENYLIST: a missing file is then an error. */
  denylistExplicit?: boolean;
}

const TEXT_FILE_RE = /\.(json|html?|md|txt|svg|css|csv)$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns one message per problem found in a parsed quiz file (docs/PLAN.md section 5). */
export function validateQuiz(raw: unknown, where: string): string[] {
  const errors: string[] = [];
  if (!isRecord(raw)) return [`${where}: quiz must be an object`];
  if (typeof raw['title'] !== 'string' || raw['title'].trim() === '') {
    errors.push(`${where}: "title" must be a non-empty string`);
  }
  const questions = raw['questions'];
  if (!Array.isArray(questions) || questions.length === 0) {
    errors.push(`${where}: "questions" must be a non-empty array`);
    return errors;
  }
  questions.forEach((q: unknown, i) => {
    const at = `${where} (questions[${i}])`;
    if (!isRecord(q)) {
      errors.push(`${at}: must be an object`);
      return;
    }
    if (typeof q['prompt'] !== 'string' || q['prompt'].trim() === '') {
      errors.push(`${at}: "prompt" must be a non-empty string`);
    }
    if (q['explanation'] !== undefined && typeof q['explanation'] !== 'string') {
      errors.push(`${at}: "explanation" must be a string when present`);
    }
    switch (q['type']) {
      case 'multiple-choice': {
        const options = q['options'];
        if (!Array.isArray(options) || options.length < 2 || options.length > 4) {
          errors.push(`${at}: "options" must be an array with 2 to 4 items`);
        } else if (options.some((o) => typeof o !== 'string' || o.trim() === '')) {
          errors.push(`${at}: every option must be a non-empty string`);
        }
        const answer = q['answer'];
        const count = Array.isArray(options) ? options.length : 0;
        if (typeof answer !== 'number' || !Number.isInteger(answer) || answer < 0 || answer >= count) {
          errors.push(`${at}: "answer" must be an integer index into "options" (0 to ${Math.max(count - 1, 0)})`);
        }
        break;
      }
      case 'true-false':
        if (typeof q['answer'] !== 'boolean') errors.push(`${at}: "answer" must be a boolean`);
        break;
      default:
        errors.push(`${at}: unknown "type" ${JSON.stringify(q['type'])}; allowed: multiple-choice, true-false`);
    }
  });
  return errors;
}

const TOPIC_MAX_LENGTH = 40;
const CARD_KEYS = ['topic', 'icon', 'explanation', 'examples', 'parents'];
const PARENTS_KEYS = ['commonMistakes', 'howToCheck', 'askTheChild'];

const GRAPHEMES = new Intl.Segmenter('pt-PT', { granularity: 'grapheme' });

/** One grapheme (ZWJ sequences and variation selectors count as one) that contains an emoji. */
function isSingleEmoji(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  return [...GRAPHEMES.segment(value)].length === 1 && /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(value);
}

function unknownKeys(obj: Record<string, unknown>, allowed: string[]): string[] {
  return Object.keys(obj).filter((k) => !allowed.includes(k));
}

/** Checks a string array field with a length range; pushes one message per problem. */
function checkStringList(errors: string[], at: string, obj: Record<string, unknown>, key: string, min: number, max: number): void {
  const list = obj[key];
  if (!Array.isArray(list) || list.length < min || list.length > max) {
    errors.push(`${at}: "${key}" must be an array with ${min} to ${max} items`);
  } else if (list.some((s) => typeof s !== 'string' || s.trim() === '')) {
    errors.push(`${at}: every item of "${key}" must be a non-empty string`);
  }
}

/** Returns one message per problem found in a parsed study-cards.json (docs/PLAN.md section 5). */
export function validateStudyCards(raw: unknown, where: string): string[] {
  const errors: string[] = [];
  if (!isRecord(raw)) return [`${where}: study cards must be an object`];
  for (const key of unknownKeys(raw, ['cards'])) errors.push(`${where}: unknown key "${key}"`);
  const cards = raw['cards'];
  if (!Array.isArray(cards) || cards.length === 0) {
    errors.push(`${where}: "cards" must be a non-empty array`);
    return errors;
  }
  cards.forEach((card: unknown, i) => {
    const at = `${where} (cards[${i}])`;
    if (!isRecord(card)) {
      errors.push(`${at}: must be an object`);
      return;
    }
    for (const key of unknownKeys(card, CARD_KEYS)) errors.push(`${at}: unknown key "${key}"`);
    const topic = card['topic'];
    if (typeof topic !== 'string' || topic.trim() === '') {
      errors.push(`${at}: "topic" must be a non-empty string`);
    } else if ([...topic].length > TOPIC_MAX_LENGTH) {
      errors.push(`${at}: "topic" must have at most ${TOPIC_MAX_LENGTH} characters, got ${[...topic].length}`);
    }
    const icon = card['icon'];
    if (icon !== undefined && !isSingleEmoji(icon)) {
      errors.push(`${at}: "icon" must be a single emoji when present, got ${JSON.stringify(icon)}`);
    }
    checkStringList(errors, at, card, 'explanation', 1, 3);
    checkStringList(errors, at, card, 'examples', 2, 5);

    const parents = card['parents'];
    if (parents === undefined) return;
    const pat = `${at} (parents)`;
    if (!isRecord(parents)) {
      errors.push(`${pat}: must be an object when present`);
      return;
    }
    for (const key of unknownKeys(parents, PARENTS_KEYS)) errors.push(`${pat}: unknown key "${key}"`);
    if (parents['commonMistakes'] !== undefined) checkStringList(errors, pat, parents, 'commonMistakes', 1, 3);
    for (const key of ['howToCheck', 'askTheChild']) {
      const value = parents[key];
      if (value !== undefined && (typeof value !== 'string' || value.trim() === '')) {
        errors.push(`${pat}: "${key}" must be a non-empty string when present`);
      }
    }
  });
  return errors;
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(path));
    else out.push(path);
  }
  return out;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ensp: ' ', emsp: ' ', thinsp: ' ',
  shy: '', ndash: '-', mdash: '-', hellip: '...', lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"',
  laquo: '«', raquo: '»', ordm: 'º', ordf: 'ª', deg: '°',
  agrave: 'à', aacute: 'á', acirc: 'â', atilde: 'ã', auml: 'ä', aring: 'å',
  egrave: 'è', eacute: 'é', ecirc: 'ê', euml: 'ë',
  igrave: 'ì', iacute: 'í', icirc: 'î', iuml: 'ï',
  ograve: 'ò', oacute: 'ó', ocirc: 'ô', otilde: 'õ', ouml: 'ö',
  ugrave: 'ù', uacute: 'ú', ucirc: 'û', uuml: 'ü',
  ccedil: 'ç', ntilde: 'ñ',
  Agrave: 'À', Aacute: 'Á', Acirc: 'Â', Atilde: 'Ã', Auml: 'Ä', Aring: 'Å',
  Egrave: 'È', Eacute: 'É', Ecirc: 'Ê', Euml: 'Ë',
  Igrave: 'Ì', Iacute: 'Í', Icirc: 'Î', Iuml: 'Ï',
  Ograve: 'Ò', Oacute: 'Ó', Ocirc: 'Ô', Otilde: 'Õ', Ouml: 'Ö',
  Ugrave: 'Ù', Uacute: 'Ú', Ucirc: 'Û', Uuml: 'Ü',
  Ccedil: 'Ç', Ntilde: 'Ñ',
};

function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]*));/g, (m, dec?: string, hex?: string, name?: string) => {
    if (name !== undefined) return NAMED_ENTITIES[name] ?? m;
    const code = dec !== undefined ? Number.parseInt(dec, 10) : Number.parseInt(hex ?? '', 16);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : m;
  });
}

/** Canonical form used to compare text with denylist terms. */
export function normalizeForMatch(text: string): string {
  return decodeEntities(text)
    .normalize('NFC')
    .replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '') // invisible: delete, do not split words
    .replace(/[\s\u00a0]+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Like normalizeForMatch, for file paths: "-", "_", "." and path separators count as spaces. */
export function normalizePathForMatch(text: string): string {
  return normalizeForMatch(text).replace(/[-_./\\\s]+/g, ' ').trim();
}

const MARKUP_FILE_RE = /\.(html?|svg)$/i;
const TAG_RE = /<!--[\s\S]*?-->|<[^>]*>/g;

/** All keys and string values of a JSON document, one per line; undefined if it is not valid JSON. */
function jsonStrings(raw: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  const out: string[] = [];
  const walk = (v: unknown): void => {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (isRecord(v)) {
      for (const [k, x] of Object.entries(v)) {
        out.push(k);
        walk(x);
      }
    }
  };
  walk(parsed);
  return out.join('\n');
}

/** Texts to compare with the denylist for one file: the raw text plus derived views of it. */
function textVariants(file: string, raw: string): string[] {
  const variants = [raw];
  if (MARKUP_FILE_RE.test(file)) {
    variants.push(raw.replace(TAG_RE, ''), raw.replace(TAG_RE, ' '));
  } else if (/\.json$/i.test(file)) {
    const strings = jsonStrings(raw);
    if (strings !== undefined) variants.push(strings);
  }
  return variants;
}

/** Reads the denylist: one literal per line, blank lines and "#" comments ignored. */
export function readDenylist(path: string): string[] {
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#'))
    .map(normalizeForMatch)
    .filter((l) => l !== '');
}

/** 1-based line numbers (in the original text) of every match of `term` in the normalized text. */
function matchLines(raw: string, term: string): number[] {
  const normalized = normalizeForMatch(raw);
  const lines = raw.split(/\r?\n/);
  const found = new Set<number>();
  for (let at = normalized.indexOf(term); at >= 0; at = normalized.indexOf(term, at + 1)) {
    // The match starts in the first line whose normalized prefix reaches past its start.
    let prefix = '';
    let line = lines.length;
    for (let i = 0; i < lines.length; i++) {
      prefix += `${lines[i]}\n`;
      if (normalizeForMatch(prefix).length > at) {
        line = i + 1;
        break;
      }
    }
    found.add(line);
  }
  return [...found];
}

/**
 * Finds denylisted terms in file names and in the text files (whole content, so a name split
 * across lines is caught). Messages give file and line only, never the term.
 */
export function scanDenylist(contentDir: string, terms: string[]): string[] {
  const errors: string[] = [];
  if (terms.length === 0) return errors;
  for (const file of listFiles(contentDir)) {
    const shown = relative(process.cwd(), file) || file;
    const relPath = file.slice(contentDir.length);
    const pathText = normalizeForMatch(relPath);
    const pathSpaced = normalizePathForMatch(relPath);
    if (terms.some((t) => pathText.includes(t) || pathSpaced.includes(normalizePathForMatch(t)))) {
      errors.push(`${shown}: file path matches an entry of the privacy denylist`);
    }
    if (!TEXT_FILE_RE.test(file)) continue;
    const raw = readFileSync(file, 'utf8');
    const lines = new Set<number>();
    let matched = false;
    for (const [index, variant] of textVariants(file, raw).entries()) {
      const whole = normalizeForMatch(variant);
      for (const t of terms) {
        if (!whole.includes(t)) continue;
        matched = true;
        // The JSON strings view (always last for .json) has no meaningful line numbers.
        if (!(index > 0 && /\.json$/i.test(file))) matchLines(variant, t).forEach((l) => lines.add(l));
      }
    }
    for (const l of [...lines].sort((a, b) => a - b)) {
      errors.push(`${shown}:${l}: text matches an entry of the privacy denylist`);
    }
    if (matched && lines.size === 0) errors.push(`${shown}: text matches an entry of the privacy denylist`);
  }
  return errors;
}

function readJsonSafe(path: string, errors: string[]): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    errors.push(`${path}: cannot read JSON (${(error as Error).message})`);
    return undefined;
  }
}

export function validateContent({ contentDir, denylistPath, denylistExplicit = false }: ValidateOptions): ValidationReport {
  const report: ValidationReport = { errors: [], warnings: [], infos: [] };
  const { errors, warnings, infos } = report;

  if (!existsSync(contentDir)) {
    errors.push(`${contentDir}: content directory not found`);
    return report;
  }

  let subjects: Subject[] = [];
  try {
    subjects = readSubjects(contentDir);
  } catch (error) {
    errors.push((error as Error).message);
  }

  const denylistActive = Boolean(denylistPath && existsSync(denylistPath) && statSync(denylistPath).isFile());

  const weeksDir = join(contentDir, 'weeks');
  const folders = existsSync(weeksDir)
    ? readdirSync(weeksDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
    : [];

  for (const folder of folders) {
    const weekDir = join(weeksDir, folder);
    const weekPath = join(weekDir, 'week.json');
    if (!existsSync(weekPath)) {
      errors.push(`${weekDir}: week.json not found`);
      continue;
    }
    const raw = readJsonSafe(weekPath, errors);
    if (raw === undefined) continue;
    let week: Week;
    try {
      week = validateWeek(raw, folder, subjects, weekPath);
    } catch (error) {
      errors.push((error as Error).message);
      continue;
    }

    for (const activity of week.activities) {
      const quizPath = join(weekDir, activity.file);
      if (!existsSync(quizPath)) {
        errors.push(`${weekPath} (activities "${activity.id}"): quiz file "${activity.file}" not found`);
        continue;
      }
      const quiz = readJsonSafe(quizPath, errors);
      if (quiz !== undefined) errors.push(...validateQuiz(quiz, quizPath));
    }

    const cardsPath = join(weekDir, 'study-cards.json');
    if (existsSync(cardsPath)) {
      const cards = readJsonSafe(cardsPath, errors);
      if (cards !== undefined) errors.push(...validateStudyCards(cards, cardsPath));
    }

    for (const key of ['homeworkSolutions', 'extraExercises'] as const) {
      const ref = week[key];
      if (ref === undefined) continue; // homeworkSolutions is optional
      const { file } = ref;
      const hasPdf = existsSync(join(weekDir, file));
      const hasHtml = existsSync(join(weekDir, file.replace(/\.pdf$/, '.html')));
      const htmlName = file.replace(/\.pdf$/, '.html');
      if (!hasPdf && !hasHtml) {
        errors.push(`${weekPath} (${key}): neither "${file}" nor its source "${htmlName}" exists`);
      } else if (hasPdf && !hasHtml && denylistActive) {
        errors.push(
          `${weekPath} (${key}): "${file}" has no source "${htmlName}", so it cannot be checked against the privacy denylist`,
        );
      } else if (hasPdf && !hasHtml) {
        warnings.push(`${weekPath} (${key}): "${file}" exists but its source "${htmlName}" is missing`);
      } else if (!hasPdf) {
        infos.push(`${weekPath} (${key}): "${file}" not rendered yet (run npm run render:pdf)`);
      }
    }
  }

  if (denylistActive && denylistPath) {
    const terms = readDenylist(denylistPath);
    infos.push(`privacy denylist ${denylistPath}: ${terms.length} entr${terms.length === 1 ? 'y' : 'ies'} checked`);
    errors.push(...scanDenylist(contentDir, terms));
  } else if (denylistExplicit) {
    errors.push(`privacy denylist ${denylistPath ?? '(none)'}: file not found (it was given explicitly)`);
  } else {
    infos.push(`privacy denylist: ${denylistPath ?? 'content-denylist.txt'} not found, skipping the check`);
  }

  return report;
}

function main(): void {
  const args = process.argv.slice(2);
  let contentArg: string | undefined;
  let denylistArg: string | undefined;
  try {
    contentArg = argValue(args, '--content');
    denylistArg = argValue(args, '--denylist');
  } catch (error) {
    console.error(`validate-content: ${(error as Error).message}`);
    process.exit(1);
  }
  const contentDir = resolve(contentArg ?? process.env['CONTENT_DIR'] ?? 'content');
  const explicit = denylistArg ?? (process.env['CONTENT_DENYLIST'] || undefined);
  const denylistPath = resolve(explicit ?? 'content-denylist.txt');
  const report = validateContent({ contentDir, denylistPath, denylistExplicit: explicit !== undefined });
  for (const m of report.infos) console.log(`validate-content: info: ${m}`);
  for (const m of report.warnings) console.warn(`validate-content: warning: ${m}`);
  for (const m of report.errors) console.error(`validate-content: error: ${m}`);
  if (report.errors.length > 0) {
    console.error(`validate-content: FAILED with ${report.errors.length} error(s), ${report.warnings.length} warning(s)`);
    process.exit(1);
  }
  console.log(`validate-content: OK (${report.warnings.length} warning(s)) for ${contentDir}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
