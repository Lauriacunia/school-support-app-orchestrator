import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { RenderMode, ServerRoute } from '@angular/ssr';
import type { ContentIndex } from './content/models';

/** Reads the index written by scripts/build-content-index.ts (build time only). */
async function readWeekIds(): Promise<string[]> {
  const outDir = resolve(process.env['CONTENT_OUT_DIR'] ?? 'public/content');
  try {
    const index = JSON.parse(await readFile(join(outDir, 'index.json'), 'utf8')) as ContentIndex;
    return index.weeks.map((w) => w.id);
  } catch {
    return [];
  }
}

export const serverRoutes: ServerRoute[] = [
  {
    path: 'semanas/:weekId',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () => (await readWeekIds()).map((weekId) => ({ weekId })),
  },
  // The game is client-only for now (activity ids are not prerendered).
  { path: 'semanas/:weekId/brincar/:activityId', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Prerender },
];
