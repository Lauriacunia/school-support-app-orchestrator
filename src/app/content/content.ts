import { httpResource } from '@angular/common/http';
import { Signal, Service } from '@angular/core';
import type { ContentIndex, Quiz, StudyCards, Week } from './models';

/**
 * Loads the generated content (see scripts/build-content-index.ts).
 * Uses httpResource, so loading is tracked during prerender and the responses
 * are transferred to the browser through Angular's HTTP transfer cache.
 */
@Service()
export class ContentService {
  readonly index = httpResource<ContentIndex>(() => '/content/index.json');

  /** Must be called in an injection context (e.g. a field initializer). */
  week(weekId: Signal<string | undefined>) {
    return httpResource<Week>(() => {
      const id = weekId();
      return id ? `/content/weeks/${encodeURIComponent(id)}/week.json` : undefined;
    });
  }

  /** Must be called in an injection context. Idle while `file` is undefined. */
  quiz(weekId: Signal<string | undefined>, file: Signal<string | undefined>) {
    return httpResource<Quiz>(() => {
      const id = weekId();
      const name = file();
      return id && name ? this.fileUrl(id, name) : undefined;
    });
  }

  /** Must be called in an injection context. Idle while `enabled` is false (the week has no cards). */
  studyCards(weekId: Signal<string | undefined>, enabled: Signal<boolean>) {
    return httpResource<StudyCards>(() => {
      const id = weekId();
      return id && enabled() ? this.fileUrl(id, 'study-cards.json') : undefined;
    });
  }

  fileUrl(weekId: string, file: string): string {
    return `/content/weeks/${encodeURIComponent(weekId)}/${encodeURIComponent(file)}`;
  }
}
