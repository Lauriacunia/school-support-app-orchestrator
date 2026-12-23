import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import type { ContentIndex, Quiz, StudyCards, Week } from '../app/content/models';

/** Week id whose test data has no `homeworkSolutions`. */
export const NO_HOMEWORK_WEEK = '2026-10-05-matematica';

export const testIndex: ContentIndex = {
  subjects: [
    { id: 'portugues', label: 'Português', color: 'lilac' },
    { id: 'matematica', label: 'Matemática', color: 'yellow', image: '/content/subjects/matematica.webp' },
    { id: 'estudo-do-meio', label: 'Estudo do Meio', color: 'green' },
  ],
  weeks: [
    {
      id: '2026-12-18-portugues',
      subject: 'portugues',
      startDate: '2026-12-18',
      endDate: '2027-01-04',
      available: { homeworkSolutions: true, extraExercises: true, studyCards: false },
    },
    {
      id: '2026-09-28-matematica',
      subject: 'matematica',
      startDate: '2026-09-28',
      endDate: '2026-10-02',
      available: { homeworkSolutions: false, extraExercises: false, studyCards: false },
    },
    {
      id: '2026-09-21-portugues',
      subject: 'portugues',
      startDate: '2026-09-21',
      endDate: '2026-09-25',
      available: { homeworkSolutions: true, extraExercises: false, studyCards: true },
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
    ...(id === NO_HOMEWORK_WEEK ? {} : { homeworkSolutions: { file: 'homework-solutions.pdf', label: 'Soluções.pdf' } }),
    extraExercises: { file: 'extra-exercises.pdf', label: 'Fichas.pdf' },
    activities: [{ id: 'jogo', title: 'Jogo de teste', file: 'quiz-jogo.json' }],
  };
}

export const testQuiz: Quiz = {
  title: 'Jogo de teste',
  questions: [
    {
      type: 'multiple-choice',
      prompt: 'Quanto é 2 + 2?',
      options: ['3', '4', '5', '6'],
      answer: 1,
      explanation: 'Dois mais dois são quatro.',
    },
    { type: 'true-false', prompt: 'O céu é azul.', answer: true },
    { type: 'multiple-choice', prompt: 'Quanto é 3 × 3?', options: ['6', '9'], answer: 1 },
  ],
};

export const testStudyCards: StudyCards = {
  cards: [
    {
      topic: 'Acentos gráficos',
      icon: '✏️',
      explanation: ['O acento mostra a sílaba mais forte.', 'Agudo abre o som.'],
      examples: ['café', 'avô', 'árvore'],
      parents: {
        commonMistakes: ['Trocar «avó» por «avô».', 'Esquecer o acento em «árvore».'],
        howToCheck: 'Peça para dizer a palavra em voz alta.',
        askTheChild: 'Qual é a diferença entre «avó» e «avô»?',
      },
    },
    {
      topic: 'Sílabas',
      explanation: ['Uma sílaba é um som que se diz de uma vez.'],
      examples: ['ca-sa', 'pa-pel'],
    },
  ],
};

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
    const quizMatch = /^\/content\/weeks\/([^/]+)\/quiz-jogo\.json$/.exec(url);
    if (quizMatch && index.weeks.some((w) => w.id === decodeURIComponent(quizMatch[1]))) {
      return of(new HttpResponse({ status: 200, body: testQuiz }));
    }
    const cardsMatch = /^\/content\/weeks\/([^/]+)\/study-cards\.json$/.exec(url);
    if (cardsMatch && index.weeks.some((w) => w.id === decodeURIComponent(cardsMatch[1]) && w.available.studyCards)) {
      return of(new HttpResponse({ status: 200, body: testStudyCards }));
    }
    return throwError(() => new HttpErrorResponse({ status: 404, url }));
  };
}
