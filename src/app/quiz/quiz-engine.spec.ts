import type { Quiz } from '../content/models';
import {
  AnswerResult,
  bonusText,
  QuizEngine,
  resultHeadline,
  resultMessage,
  shuffle,
  speedBonus,
  streakBonus,
} from './quiz-engine';

const quiz: Quiz = {
  title: 'Teste',
  questions: Array.from({ length: 8 }, (_, i) => ({
    type: 'multiple-choice' as const,
    prompt: `P${i}`,
    options: ['a', 'b', 'c', 'd'],
    answer: 2,
    explanation: `E${i}`,
  })),
};

/** Deterministic pseudo-random source. */
function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function started(timed = false) {
  const engine = new QuizEngine(quiz, seeded());
  engine.setTimed(timed);
  engine.start();
  return engine;
}

const correctIndex = (e: QuizEngine) => e.current()!.correctIndex;
const wrongIndex = (e: QuizEngine) => (correctIndex(e) + 1) % 4;

describe('QuizEngine', () => {
  it('starts in the start phase with the time off', () => {
    const engine = new QuizEngine(quiz, seeded());
    expect(engine.phase()).toBe('start');
    expect(engine.timed()).toBe(false);
    expect(engine.current()).toBeUndefined();
    expect(engine.total).toBe(8);
  });

  it('gives 100 points for a correct answer and moves to the feedback', () => {
    const e = started();
    const r = e.answer(correctIndex(e))!;
    expect(r).toMatchObject({ correct: true, points: 100, streakBonus: 0, speedBonus: 0 });
    expect(e.phase()).toBe('feedback');
    expect(e.score()).toBe(100);
  });

  it('gives 0 points and resets the streak on a wrong answer', () => {
    const e = started();
    e.answer(correctIndex(e));
    e.next();
    e.answer(correctIndex(e));
    e.next();
    expect(e.streak()).toBe(2);
    const r = e.answer(wrongIndex(e))!;
    expect(r).toMatchObject({ correct: false, points: 0, timedOut: false });
    expect(e.streak()).toBe(0);
    expect(e.bestStreak()).toBe(2);
    expect(e.score()).toBe(100 + 120);
  });

  it('adds +20 per consecutive correct answer after the first, capped at +100', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(streakBonus)).toEqual([0, 20, 40, 60, 80, 100, 100]);
    const e = started();
    const points: number[] = [];
    for (let i = 0; i < 8; i++) {
      points.push(e.answer(correctIndex(e))!.points);
      e.next();
    }
    expect(points).toEqual([100, 120, 140, 160, 180, 200, 200, 200]);
    expect(e.bestStreak()).toBe(8);
    expect(e.correctCount()).toBe(8);
  });

  it('adds up to +50 for speed only when the countdown is on', () => {
    expect(speedBonus(30_000)).toBe(50);
    expect(speedBonus(15_000)).toBe(25);
    expect(speedBonus(0)).toBe(0);
    expect(speedBonus(99_000)).toBe(50);
    expect(speedBonus(-5)).toBe(0);

    const timed = started(true);
    expect(timed.answer(correctIndex(timed), 24_000)!.speedBonus).toBe(40);
    const untimed = started(false);
    expect(untimed.answer(correctIndex(untimed), 24_000)!.speedBonus).toBe(0);
  });

  it('gives no speed bonus for a wrong answer', () => {
    const e = started(true);
    expect(e.answer(wrongIndex(e), 29_000)!.points).toBe(0);
  });

  it('counts a timeout as a wrong answer', () => {
    const e = started(true);
    e.answer(correctIndex(e), 10_000);
    e.next();
    const r = e.timeout()!;
    expect(r).toMatchObject({ correct: false, timedOut: true, chosenIndex: null, points: 0 });
    expect(e.phase()).toBe('feedback');
    expect(e.streak()).toBe(0);
    expect(e.score()).toBe(100 + speedBonus(10_000));
  });

  it('ignores a second answer (or a timeout) to the same question', () => {
    const e = started();
    e.answer(correctIndex(e));
    expect(e.answer(correctIndex(e))).toBeNull();
    expect(e.timeout()).toBeNull();
    expect(e.score()).toBe(100);
    expect(e.correctCount()).toBe(1);
  });

  it('ignores invalid options and answers outside the question phase', () => {
    const e = new QuizEngine(quiz, seeded());
    expect(e.answer(0)).toBeNull();
    e.start();
    expect(e.answer(4)).toBeNull();
    expect(e.answer(-1)).toBeNull();
    expect(e.answer(1.5)).toBeNull();
    expect(e.phase()).toBe('question');
  });

  it('finishes after the last feedback and never goes negative', () => {
    const e = started();
    for (let i = 0; i < 8; i++) {
      expect(e.index()).toBe(i);
      e.answer(wrongIndex(e));
      e.next();
    }
    expect(e.phase()).toBe('finished');
    expect(e.score()).toBe(0);
    expect(e.correctCount()).toBe(0);
  });

  it('next() does nothing while a question waits for its answer', () => {
    const e = started();
    e.next();
    expect(e.index()).toBe(0);
    expect(e.phase()).toBe('question');
  });

  it('shuffles questions and options but keeps the correct answer mapped', () => {
    const marked: Quiz = {
      title: 'M',
      questions: Array.from({ length: 6 }, (_, i) => ({
        type: 'multiple-choice' as const,
        prompt: `P${i}`,
        options: ['w0', `right${i}`, 'w2', 'w3'],
        answer: 1,
      })),
    };
    const e = new QuizEngine(marked, seeded(7));
    e.start();
    const order: string[] = [];
    let moved = false;
    for (let i = 0; i < 6; i++) {
      const q = e.current()!;
      order.push(q.prompt);
      expect(q.options.map((o) => o.label).sort()).toEqual(['right' + q.prompt.slice(1), 'w0', 'w2', 'w3'].sort());
      expect(q.options[q.correctIndex].label).toBe('right' + q.prompt.slice(1));
      if (q.correctIndex !== 1) moved = true;
      expect(e.answer(q.correctIndex)!.correct).toBe(true);
      e.next();
    }
    expect([...order].sort()).toEqual(['P0', 'P1', 'P2', 'P3', 'P4', 'P5']);
    expect(order).not.toEqual(['P0', 'P1', 'P2', 'P3', 'P4', 'P5']);
    expect(moved).toBe(true);
  });

  it('keeps Verdadeiro before Falso and maps the answer', () => {
    const tf: Quiz = {
      title: 'TF',
      questions: [
        { type: 'true-false', prompt: 'V', answer: true },
        { type: 'true-false', prompt: 'F', answer: false },
      ],
    };
    const e = new QuizEngine(tf, seeded(3));
    e.start();
    for (let i = 0; i < 2; i++) {
      const q = e.current()!;
      expect(q.options.map((o) => o.label)).toEqual(['Verdadeiro', 'Falso']);
      expect(q.correctIndex).toBe(q.prompt === 'V' ? 0 : 1);
      e.answer(q.correctIndex);
      e.next();
    }
  });

  it('does not shuffle before start()', () => {
    const random = vi.fn(() => 0.5);
    const e = new QuizEngine(quiz, random);
    expect(random).not.toHaveBeenCalled();
    e.start();
    expect(random).toHaveBeenCalled();
  });

  it('restarts with fresh state and keeps the time setting', () => {
    const e = started(true);
    e.answer(correctIndex(e), 30_000);
    e.next();
    e.answer(correctIndex(e), 30_000);
    e.restart();
    expect(e.phase()).toBe('question');
    expect(e.index()).toBe(0);
    expect(e.score()).toBe(0);
    expect(e.streak()).toBe(0);
    expect(e.bestStreak()).toBe(0);
    expect(e.correctCount()).toBe(0);
    expect(e.result()).toBeNull();
    expect(e.timed()).toBe(true);
  });

  it('does not start a quiz without questions', () => {
    const e = new QuizEngine({ title: 'Vazio', questions: [] }, seeded());
    e.start();
    expect(e.phase()).toBe('start');
  });
});

describe('shuffle', () => {
  it('returns a permutation and does not mutate the input', () => {
    const input = [1, 2, 3, 4, 5];
    const out = shuffle(input, seeded(5));
    expect([...out].sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('resultMessage', () => {
  it('changes with the score range', () => {
    const titles = [10, 8, 6, 4, 0].map((n) => resultMessage(n, 10).title);
    expect(new Set(titles).size).toBe(5);
    expect(resultMessage(0, 0).title).toBeTruthy();
  });
});

describe('resultHeadline and bonusText', () => {
  const answer = (over: Partial<AnswerResult>): AnswerResult => ({
    chosenIndex: 0,
    correct: true,
    timedOut: false,
    basePoints: 100,
    streakBonus: 0,
    speedBonus: 0,
    points: 100,
    ...over,
  });

  it('are empty before an answer', () => {
    expect(resultHeadline(null)).toBe('');
    expect(bonusText(null)).toBe('');
  });

  it('picks the headline from the outcome', () => {
    expect(resultHeadline(answer({}))).toBe('Certo!');
    expect(resultHeadline(answer({ streakBonus: 20 }))).toBe('Certo! Estás em grande!');
    expect(resultHeadline(answer({ correct: false }))).toBe('Quase!');
    expect(resultHeadline(answer({ correct: false, timedOut: true }))).toBe('O tempo acabou!');
  });

  it('lists only the bonuses that were earned', () => {
    expect(bonusText(answer({}))).toBe('');
    expect(bonusText(answer({ streakBonus: 20 }))).toBe('sequência +20');
    expect(bonusText(answer({ streakBonus: 20, speedBonus: 45 }))).toBe('sequência +20, rapidez +45');
  });
});
