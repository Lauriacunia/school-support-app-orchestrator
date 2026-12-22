import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { RenderMode, ServerRoute } from '@angular/ssr';
import type { ContentIndex, Week } from './content/models';

const outDir = () => resolve(process.env['CONTENT_OUT_DIR'] ?? 'public/content');

/** Reads the index written by scripts/build-content-index.ts (build time only). */
async function readWeekIds(): Promise<string[]> {
  try {
    const index = JSON.parse(await readFile(join(outDir(), 'index.json'), 'utf8')) as ContentIndex;
    return index.weeks.map((w) => w.id);
  } catch {
    return [];
  }
}

/** Every week/activity pair, from the generated week.json files. */
async function readActivityParams(): Promise<{ weekId: string; activityId: string }[]> {
  const params: { weekId: string; activityId: string }[] = [];
  for (const weekId of await readWeekIds()) {
    try {
      const week = JSON.parse(await readFile(join(outDir(), 'weeks', weekId, 'week.json'), 'utf8')) as Week;
      for (const activity of week.activities) params.push({ weekId, activityId: activity.id });
    } catch {
      // A week without a readable week.json has no quiz pages.
    }
  }
  return params;
}

export const serverRoutes: ServerRoute[] = [
  {
    path: 'semanas/:weekId',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: async () => (await readWeekIds()).map((weekId) => ({ weekId })),
  },
  {
    path: 'semanas/:weekId/brincar/:activityId',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: readActivityParams,
  },
  { path: '**', renderMode: RenderMode.Prerender },
];
