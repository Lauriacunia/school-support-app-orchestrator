import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import type { ContentIndex, Week } from '../app/content/models';

export const testIndex: ContentIndex = {
  subjects: [
    { id: 'portugues', label: 'Português', color: 'pink' },
    { id: 'matematica', label: 'Matemática', color: 'yellow' },
    { id: 'estudo-do-meio', label: 'Estudo do Meio', color: 'green' },
  ],
  weeks: [
    {
      id: '2026-12-18-portugues',
      subject: 'portugues',
      startDate: '2026-12-18',
      endDate: '2027-01-04',
      available: { homeworkSolutions: true, extraExercises: true },
    },
    {
      id: '2026-09-28-matematica',
      subject: 'matematica',
      startDate: '2026-09-28',
      endDate: '2026-10-02',
      available: { homeworkSolutions: false, extraExercises: false },
    },
    {
      id: '2026-09-21-portugues',
      subject: 'portugues',
      startDate: '2026-09-21',
      endDate: '2026-09-25',
      available: { homeworkSolutions: true, extraExercises: false },
    },
  ],
};

export function testWeek(id: string): Week {
  const summary = testIndex.weeks.find((w) => w.id === id);
  return {
    id,
    subject: summary?.subject ?? 'portugues',
    startDate: summary?.startDate ?? '2026-09-21',
    endDate: summary?.endDate ?? '2026-09-25',
    summary: [`Primeiro ponto de ${id}.`, 'Segundo ponto.'],
    homeworkSolutions: { file: 'homework-solutions.pdf', label: 'Soluções.pdf' },
    extraExercises: { file: 'extra-exercises.pdf', label: 'Fichas.pdf' },
    activities: [{ id: 'jogo', title: 'Jogo de teste', file: 'quiz-jogo.json' }],
  };
}

/** Serves the test content from memory so components can use the real ContentService. */
export function contentInterceptor(index: ContentIndex = testIndex): HttpInterceptorFn {
  return (req) => {
    const url = req.url;
    if (url === '/content/index.json') {
      return of(new HttpResponse({ status: 200, body: index }));
    }
    const match = /^\/content\/weeks\/([^/]+)\/week\.json$/.exec(url);
    if (match && index.weeks.some((w) => w.id === decodeURIComponent(match[1]))) {
      return of(new HttpResponse({ status: 200, body: testWeek(decodeURIComponent(match[1])) }));
    }
    return throwError(() => new HttpErrorResponse({ status: 404, url }));
  };
}
