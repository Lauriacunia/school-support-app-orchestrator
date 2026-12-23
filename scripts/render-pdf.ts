// Renders each week's teacher-authored HTML to the PDF that week.json references.
//   <name>.html -> <name>.pdf (same folder)
//
// Usage: node scripts/render-pdf.ts [--content <dir>] [--week <id>] [--out <dir>]
//   --out writes PDFs to <dir>/<week-id>/ instead of next to the HTML (handy for fixtures).
// Env:   CONTENT_DIR (arguments win over env).
// Requires Chromium: npx playwright install chromium
//
// Notes:
// - The HTML must be self-contained. Any request that is not file:, data:, blob: or about:
//   is blocked and makes the render fail. A file: request is allowed only when its real path
//   (symlinks resolved, percent-encoding decoded) is inside the folder of the HTML being
//   rendered, so a week cannot pull in sources/, inbox/ or any other file outside it.
// - A short disclaimer (pdf-disclaimer.ts) is appended to the end of every PDF at render time.
// - Reproducibility: the PDF title is the week.json label and the creation/modification
//   dates are overwritten with a fixed value. Chromium may still embed a random
//   document /ID, so byte-identical output is not guaranteed.

import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Week } from '../src/app/content/models.ts';
import { argValue } from './cli-args.ts';
import { appendDisclaimer, checkDisclaimerVisible, PDF_DISCLAIMER, PDF_DISCLAIMER_ATTR } from './pdf-disclaimer.ts';

export interface RenderJob {
  weekId: string;
  label: string;
  htmlPath: string;
  pdfPath: string;
  /** True when the sibling .html source does not exist. */
  missingHtml: boolean;
}

const FIXED_PDF_DATE = "D:20000101000000+00'00'";

/** Real path of `path`; when it does not exist, the real path of its nearest existing ancestor plus the rest. */
function realPathLoose(path: string): string {
  let current = resolve(path);
  const rest: string[] = [];
  for (;;) {
    try {
      return join(realpathSync(current), ...rest);
    } catch {
      const parent = dirname(current);
      if (parent === current) return resolve(path);
      rest.unshift(basename(current));
      current = parent;
    }
  }
}

/** True when `path` is `dir` itself or lies inside it, after resolving symlinks on both sides. */
export function isInsideDir(path: string, dir: string): boolean {
  const rel = relative(realPathLoose(dir), realPathLoose(path));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/**
 * Only local, self-contained resources are allowed while rendering: data:, blob: and about: URLs,
 * and file: URLs that point inside `weekDir`.
 */
export function isAllowedRequest(url: string, weekDir: string): boolean {
  if (/^(data:|blob:|about:)/i.test(url)) return true;
  if (!/^file:/i.test(url)) return false;
  try {
    return isInsideDir(fileURLToPath(url), weekDir);
  } catch {
    return false; // malformed file URL or a non-local host
  }
}

/** What to report for a blocked request: the decoded path for file: URLs, the URL otherwise. */
function describeBlocked(url: string): string {
  if (!/^file:/i.test(url)) return url;
  try {
    return `${fileURLToPath(url)} (outside the week folder)`;
  } catch {
    return url;
  }
}

/** Jobs for every week folder (or only `weekId`), in folder order. */
export function listRenderJobs(contentDir: string, weekId?: string, outDir?: string): RenderJob[] {
  const weeksDir = join(contentDir, 'weeks');
  if (!existsSync(weeksDir)) return [];
  const folders = readdirSync(weeksDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && (weekId === undefined || e.name === weekId))
    .map((e) => e.name)
    .sort();
  if (weekId !== undefined && folders.length === 0) {
    throw new Error(`week "${weekId}" not found in ${weeksDir}`);
  }
  const jobs: RenderJob[] = [];
  for (const folder of folders) {
    const weekDir = join(weeksDir, folder);
    const weekPath = join(weekDir, 'week.json');
    if (!existsSync(weekPath)) throw new Error(`${weekPath}: file not found`);
    const week = JSON.parse(readFileSync(weekPath, 'utf8')) as Week;
    for (const key of ['homeworkSolutions', 'extraExercises'] as const) {
      const ref = week[key];
      if (key === 'homeworkSolutions' && ref === undefined) continue; // optional
      if (!ref || typeof ref.file !== 'string' || !/^[^/\\]+\.pdf$/.test(ref.file) || ref.file.includes('..')) {
        throw new Error(`${weekPath}: "${key}.file" must be a plain ".pdf" file name`);
      }
      const htmlPath = join(weekDir, ref.file.replace(/\.pdf$/, '.html'));
      jobs.push({
        weekId: folder,
        label: ref.label,
        htmlPath,
        pdfPath: join(outDir ? join(outDir, folder) : weekDir, ref.file),
        missingHtml: !existsSync(htmlPath),
      });
    }
  }
  return jobs;
}

/** Overwrites Chromium's creation/modification dates with a fixed value of the same length. */
export function normalizePdfDates(pdf: Buffer): Buffer {
  const text = pdf.toString('latin1');
  const fixed = text.replace(/\/(CreationDate|ModDate)\s*\(D:[^)]*\)/g, (_m, key: string) => `/${key} (${FIXED_PDF_DATE})`);
  // Same-length replacement keeps xref offsets valid; skip if the lengths differ.
  return fixed.length === text.length ? Buffer.from(fixed, 'latin1') : pdf;
}

export function countPdfPages(pdf: Buffer): number {
  return (pdf.toString('latin1').match(/\/Type\s*\/Page(?![\w])/g) ?? []).length;
}

/** Renders one HTML file to a PDF buffer using an already launched Chromium browser. */
export async function renderHtmlToPdf(
  browser: import('playwright').Browser,
  htmlPath: string,
  title: string,
): Promise<Buffer> {
  // JavaScript is off: the content is static, and scripts could open WebSockets or fetch
  // later, outside what page.route can see.
  const weekDir = dirname(htmlPath);
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const blocked: string[] = [];
    await context.routeWebSocket(/.*/, (ws) => {
      blocked.push(ws.url());
      void ws.close();
    });
    const page = await context.newPage();
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (isAllowedRequest(url, weekDir)) return route.continue();
      blocked.push(describeBlocked(url));
      return route.abort();
    });
    const fail = (): never => {
      throw new Error(
        `${htmlPath}: tried to load remote resources or files outside the week folder (content must be self-contained): ${[...new Set(blocked)].join(', ')}`,
      );
    };
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate((t) => {
      document.title = t;
    }, title);
    // Check and print under print media, as the PDF will be.
    await page.emulateMedia({ media: 'print' });
    // The disclaimer goes in the loaded page (the source HTML is untouched), so the request
    // blocking above keeps applying and no new resources are involved.
    const injected = await page.evaluate(appendDisclaimer, { disclaimer: PDF_DISCLAIMER, attr: PDF_DISCLAIMER_ATTR });
    if (blocked.length > 0) fail();
    if (!injected) throw new Error(`${htmlPath}: the disclaimer is not in the page, refusing to render a PDF without it`);
    const hidden = await page.evaluate(checkDisclaimerVisible, PDF_DISCLAIMER_ATTR);
    if (hidden) throw new Error(`${htmlPath}: the disclaimer is not visible (${hidden}), refusing to render a PDF without it`);
    // Print emulation can trigger extra requests (@media print), so check again afterwards.
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: false,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
    });
    if (blocked.length > 0) fail();
    return normalizePdfDates(Buffer.from(pdf));
  } finally {
    await context.close();
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let contentArg: string | undefined;
  let weekId: string | undefined;
  let outArg: string | undefined;
  try {
    contentArg = argValue(args, '--content');
    weekId = argValue(args, '--week');
    outArg = argValue(args, '--out');
  } catch (error) {
    console.error(`render-pdf: ${(error as Error).message}`);
    process.exit(1);
  }
  const contentDir = resolve(contentArg ?? process.env['CONTENT_DIR'] ?? 'content');
  const outDir = outArg ? resolve(outArg) : undefined;
  let failures = 0;
  try {
    const jobs = listRenderJobs(contentDir, weekId, outDir);
    if (jobs.length === 0) console.log(`render-pdf: nothing to render in ${contentDir}`);
    const todo = jobs.filter((j) => {
      if (j.missingHtml) console.warn(`render-pdf: skipped ${j.weekId}: source "${j.htmlPath}" not found`);
      return !j.missingHtml;
    });
    if (todo.length > 0) {
      const { chromium } = await import('playwright');
      const browser = await chromium.launch();
      try {
        for (const job of todo) {
          try {
            const pdf = await renderHtmlToPdf(browser, job.htmlPath, job.label.replace(/\.pdf$/i, ''));
            mkdirSync(dirname(job.pdfPath), { recursive: true });
            writeFileSync(job.pdfPath, pdf);
            console.log(`render-pdf: ${job.weekId}: ${job.pdfPath} (${countPdfPages(pdf)} page(s))`);
          } catch (error) {
            failures++;
            console.error(`render-pdf: ${job.weekId}: ${(error as Error).message}`);
            console.error(`render-pdf: ${job.weekId}: previous ${job.pdfPath}, if any, was left unchanged`);
          }
        }
      } finally {
        await browser.close();
      }
    }
  } catch (error) {
    console.error(`render-pdf: ${(error as Error).message}`);
    process.exit(1);
  }
  if (failures > 0) {
    console.error(`render-pdf: ${failures} file(s) failed`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main();
}
