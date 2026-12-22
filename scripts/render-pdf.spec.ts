import { spawnSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Browser } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { argValue } from './cli-args.ts';
import { countPdfPages, isAllowedRequest, listRenderJobs, normalizePdfDates, renderHtmlToPdf } from './render-pdf.ts';

const FIXTURES = resolve(dirname(fileURLToPath(import.meta.url)), '__fixtures__/content');

let tmp: string;
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'render-pdf-'));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

describe('isAllowedRequest', () => {
  it.each(['data:image/png;base64,AAAA', 'blob:null/1', 'about:blank'])('allows %s', (url) => {
    expect(isAllowedRequest(url, tmp)).toBe(true);
  });
  it.each(['http://example.com/x.css', 'https://fonts.googleapis.com/css', 'ftp://x/y', '//cdn.test/a.js'])(
    'blocks %s',
    (url) => {
      expect(isAllowedRequest(url, tmp)).toBe(false);
    },
  );

  describe('file: URLs', () => {
    let week: string;
    beforeEach(() => {
      week = join(tmp, 'week');
      mkdirSync(join(week, 'img'), { recursive: true });
      mkdirSync(join(tmp, 'secret'));
      writeFileSync(join(week, 'a.html'), 'x');
      writeFileSync(join(week, 'my file.png'), 'x');
      writeFileSync(join(tmp, 'secret', 'page.txt'), 'x');
      symlinkSync(join(tmp, 'secret'), join(week, 'link'));
      symlinkSync(join(tmp, 'secret', 'page.txt'), join(week, 'link.txt'));
    });
    const url = (...p: string[]) => pathToFileURL(join(...p)).href;

    it('allows files inside the week folder, also percent-encoded, missing or with query/hash', () => {
      expect(isAllowedRequest(url(week, 'a.html'), week)).toBe(true);
      expect(isAllowedRequest(url(week, 'my file.png'), week)).toBe(true);
      expect(isAllowedRequest(`${url(week, 'img', 'x.png')}?v=1#h`, week)).toBe(true);
      expect(isAllowedRequest(url(week), week)).toBe(true);
    });
    it('blocks parent folders, siblings, absolute paths and ../ tricks', () => {
      expect(isAllowedRequest(url(tmp, 'secret', 'page.txt'), week)).toBe(false);
      expect(isAllowedRequest(url(tmp), week)).toBe(false);
      expect(isAllowedRequest(`${url(week)}/../secret/page.txt`, week)).toBe(false);
      expect(isAllowedRequest(`${url(week)}/%2e%2e/secret/page.txt`, week)).toBe(false);
      expect(isAllowedRequest('file:///etc/passwd', week)).toBe(false);
      expect(isAllowedRequest(`${url(tmp, 'week-evil')}/x.png`, week)).toBe(false);
    });
    it('blocks symlinks that point outside', () => {
      expect(isAllowedRequest(url(week, 'link.txt'), week)).toBe(false);
      expect(isAllowedRequest(url(week, 'link', 'page.txt'), week)).toBe(false);
    });
    it('blocks file URLs with a remote host', () => {
      expect(isAllowedRequest('file://example.com/etc/passwd', week)).toBe(false);
    });
  });
});

describe('listRenderJobs', () => {
  it('lists both documents of every week with their sources', () => {
    const jobs = listRenderJobs(FIXTURES);
    expect(jobs).toHaveLength(6);
    const job = jobs.find((j) => j.weekId === '2026-09-21-portugues' && j.pdfPath.endsWith('homework-solutions.pdf'));
    expect(job?.htmlPath).toMatch(/homework-solutions\.html$/);
    expect(job?.label).toBe('Soluções de teste.pdf');
    expect(job?.missingHtml).toBe(false);
  });

  it('flags a missing html source', () => {
    const jobs = listRenderJobs(FIXTURES, '2026-09-21-portugues');
    expect(jobs.map((j) => [j.pdfPath.split('/').pop(), j.missingHtml])).toEqual([
      ['homework-solutions.pdf', false],
      ['extra-exercises.pdf', true],
    ]);
  });

  it('filters by week, honours the output dir and rejects unknown weeks', () => {
    const jobs = listRenderJobs(FIXTURES, '2026-12-18-portugues', join(tmp, 'out'));
    expect(jobs.every((j) => j.weekId === '2026-12-18-portugues')).toBe(true);
    expect(jobs[0].pdfPath).toBe(join(tmp, 'out', '2026-12-18-portugues', 'homework-solutions.pdf'));
    expect(() => listRenderJobs(FIXTURES, 'nope')).toThrow('not found');
  });

  it('returns nothing when there is no weeks folder', () => {
    expect(listRenderJobs(tmp)).toEqual([]);
  });
});

describe('PDF helpers', () => {
  it('replaces dates with a fixed value of the same length', () => {
    const pdf = Buffer.from("/CreationDate (D:20261221103045+00'00')\n/ModDate (D:20261221103045+00'00')\n");
    const out = normalizePdfDates(pdf);
    expect(out.length).toBe(pdf.length);
    expect(out.toString()).toContain("/CreationDate (D:20000101000000+00'00')");
  });

  it('counts pages but not the page tree', () => {
    const pdf = Buffer.from('<< /Type /Pages >> << /Type /Page >> << /Type /Page /X 1 >>');
    expect(countPdfPages(pdf)).toBe(2);
  });
});

describe('renderHtmlToPdf (needs Chromium)', () => {
  let browser: Browser | undefined;
  beforeAll(async () => {
    try {
      const { chromium } = await import('playwright');
      browser = await chromium.launch();
    } catch {
      browser = undefined; // Chromium not installed: the tests below skip themselves.
    }
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });

  const write = (name: string, body: string) => {
    const dir = join(tmp, 'html');
    mkdirSync(dir, { recursive: true });
    const path = join(dir, name);
    writeFileSync(path, `<!doctype html><meta charset="utf-8"><style>@page{size:A4;margin:15mm}</style>${body}`);
    return path;
  };

  it('renders a two-page A4 PDF with the label as title', async (ctx) => {
    if (!browser) return ctx.skip();
    const path = write(
      'ok.html',
      '<p>Página um</p><p style="break-before:page">Página dois</p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">',
    );
    const pdf = await renderHtmlToPdf(browser, path, 'Ficha de teste');
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(countPdfPages(pdf)).toBe(2);
    expect(pdf.toString('latin1')).toContain("D:20000101000000+00'00'");
    expect(pdf.toString('latin1')).toContain('Ficha de teste');
    writeFileSync(join(tmp, 'ok.pdf'), pdf);
    expect(readFileSync(join(tmp, 'ok.pdf')).length).toBeGreaterThan(500);
  }, 60_000);

  it('refuses remote resources', async (ctx) => {
    if (!browser) return ctx.skip();
    const path = write('remote.html', '<img src="http://127.0.0.1:9/x.png"><link rel="stylesheet" href="https://example.invalid/a.css">');
    await expect(renderHtmlToPdf(browser, path, 'x')).rejects.toThrow('remote resources');
  }, 60_000);

  describe('file access', () => {
    const SECRET = 'TEXTO-SECRETO-FORA';
    const secret = () => {
      mkdirSync(join(tmp, 'secret'), { recursive: true });
      writeFileSync(join(tmp, 'secret', 'page.txt'), SECRET);
      writeFileSync(join(tmp, 'secret', 'bg.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
      return join(tmp, 'secret');
    };

    it.each([
      ['an iframe with ../', () => '<iframe src="../secret/page.txt"></iframe>', 'page.txt'],
      ['an absolute path', () => `<iframe src="${pathToFileURL(join(tmp, 'secret', 'page.txt')).href}"></iframe>`, 'page.txt'],
      ['an image outside', () => '<img src="../secret/bg.svg">', 'bg.svg'],
      ['CSS url() outside', () => '<div style="background:url(../secret/bg.svg);width:5px;height:5px">x</div>', 'bg.svg'],
    ])('fails on %s', async (_n, body, name) => {
      if (!browser) return;
      secret();
      const path = write('escape.html', body());
      const error = await renderHtmlToPdf(browser, path, 'x').then(
        () => undefined,
        (e: Error) => e,
      );
      expect(error?.message).toContain(name);
      expect(error?.message).toContain('outside the week folder');
    }, 60_000);

    it('fails on a symlink inside the week folder that points outside', async () => {
      if (!browser) return;
      const dir = secret();
      const path = write('link.html', '<iframe src="link.txt"></iframe>');
      symlinkSync(join(dir, 'page.txt'), join(dirname(path), 'link.txt'));
      await expect(renderHtmlToPdf(browser, path, 'x')).rejects.toThrow('link');
    }, 60_000);

    it('allows images and files from the same folder', async () => {
      if (!browser) return;
      const path = write('same.html', '<img src="pic.svg"><iframe src="note.txt"></iframe><p>ok</p>');
      writeFileSync(join(dirname(path), 'pic.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="5" height="5"/>');
      writeFileSync(join(dirname(path), 'note.txt'), 'nota');
      const pdf = await renderHtmlToPdf(browser, path, 'x');
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    }, 60_000);
  });

  describe('requests that must not escape', () => {
    let server: Server;
    let port: number;
    let hits: string[];
    beforeAll(async () => {
      hits = [];
      server = createServer((req, res) => {
        hits.push(req.url ?? '');
        res.end('x');
      });
      server.on('upgrade', (req, socket) => {
        hits.push(`upgrade ${req.url}`);
        socket.destroy();
      });
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
      port = (server.address() as { port: number }).port;
    });
    afterAll(() => {
      server.close();
    });
    beforeEach(() => {
      hits.length = 0;
    });

    it('fails on a remote background that only loads in print media', async (ctx) => {
      if (!browser) return ctx.skip();
      const path = write(
        'print.html',
        `<style>@media print{body{background:url(http://127.0.0.1:${port}/print.png)}}</style><p>x</p>`,
      );
      await expect(renderHtmlToPdf(browser, path, 'x')).rejects.toThrow(`http://127.0.0.1:${port}/print.png`);
      expect(hits).toEqual([]);
    }, 60_000);

    it('never lets a script open a WebSocket or fetch later', async (ctx) => {
      if (!browser) return ctx.skip();
      const path = write(
        'script.html',
        `<p>x</p><script>
          new WebSocket('ws://127.0.0.1:${port}/ws');
          setTimeout(() => fetch('http://127.0.0.1:${port}/late'), 700);
        </script>`,
      );
      await renderHtmlToPdf(browser, path, 'x').catch(() => undefined);
      await new Promise((r) => setTimeout(r, 1200));
      expect(hits).toEqual([]);
    }, 60_000);
  });
});

describe('argValue', () => {
  it('returns the value, undefined when absent, and throws when missing', () => {
    expect(argValue(['--week', 'a'], '--week')).toBe('a');
    expect(argValue(['--week', 'a'], '--out')).toBeUndefined();
    expect(() => argValue(['--week'], '--week')).toThrow('--week needs a value');
    expect(() => argValue(['--week', '--out', 'x'], '--week')).toThrow('--week needs a value');
  });
});

describe('render-pdf command line', () => {
  it.each([['--week'], ['--out'], ['--content']])('rejects %s without a value', (flag) => {
    const r = spawnSync(
      process.execPath,
      ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', join(dirname(fileURLToPath(import.meta.url)), 'render-pdf.ts'), flag, '--other'],
      { encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`${flag} needs a value`);
  });
});
