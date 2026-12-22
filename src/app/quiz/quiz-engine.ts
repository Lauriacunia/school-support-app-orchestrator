import { computed, signal } from '@angular/core';
import type { Question, Quiz } from '../content/models';

/** Scoring rules, see docs/PLAN.md section 6. */
export const POINTS_CORRECT = 100;
export const STREAK_BONUS_STEP = 20;
export const STREAK_BONUS_CAP = 100;
export const SPEED_BONUS_MAX = 50;
export const TIME_LIMIT_SECONDS = 30;

export type Phase = 'start' | 'question' | 'feedback' | 'finished';

/** Returns a number in [0, 1), like Math.random. Injected so tests are deterministic. */
export type RandomSource = () => number;

export interface PlayOption {
  label: string;
  correct: boolean;
}

/** A question as shown in one play: options already shuffled (multiple choice). */
export interface PlayQuestion {
  type: Question['type'];
  prompt: string;
  options: PlayOption[];
  /** Index of the correct option in `options`. */
  correctIndex: number;
  explanation?: string;
}

export interface AnswerResult {
  /** Index into the shown options, or null when the time ran out. */
  chosenIndex: number | null;
  correct: boolean;
  timedOut: boolean;
  basePoints: number;
  streakBonus: number;
  speedBonus: number;
  /** Total points earned for this answer. */
  points: number;
}

/** Fisher-Yates shuffle; returns a new array. */
export function shuffle<T>(items: readonly T[], random: RandomSource): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function streakBonus(streakAfterAnswer: number): number {
  return Math.min(STREAK_BONUS_CAP, Math.max(0, streakAfterAnswer - 1) * STREAK_BONUS_STEP);
}

export function speedBonus(msLeft: number, limitSeconds = TIME_LIMIT_SECONDS): number {
  const fraction = Math.min(1, Math.max(0, msLeft / (limitSeconds * 1000)));
  return Math.round(SPEED_BONUS_MAX * fraction);
}

/** Builds the question as played: multiple-choice options shuffled, true/false fixed order. */
export function toPlayQuestion(question: Question, random: RandomSource): PlayQuestion {
  if (question.type === 'true-false') {
    return {
      type: question.type,
      prompt: question.prompt,
      options: [
        { label: 'Verdadeiro', correct: question.answer },
        { label: 'Falso', correct: !question.answer },
      ],
      correctIndex: question.answer ? 0 : 1,
      explanation: question.explanation,
    };
  }
  const options = shuffle(
    question.options.map((label, i) => ({ label, correct: i === question.answer })),
    random,
  );
  return {
    type: question.type,
    prompt: question.prompt,
    options,
    correctIndex: options.findIndex((o) => o.correct),
    explanation: question.explanation,
  };
}

/** Encouraging message for the end screen, by share of correct answers. */
export function resultMessage(correct: number, total: number): { title: string; text: string } {
  const ratio = total === 0 ? 0 : correct / total;
  if (ratio === 1) return { title: 'Perfeito!', text: 'Acertaste em todas! És uma verdadeira campeã!' };
  if (ratio >= 0.8) return { title: 'Fantástico!', text: 'Quase perfeito! Estás mesmo a saber isto muito bem.' };
  if (ratio >= 0.6) return { title: 'Muito bem!', text: 'Já sabes bastante. Que tal jogar outra vez para melhorar?' };
  if (ratio >= 0.4) return { title: 'Bom esforço!', text: 'Com mais um bocadinho de treino vais chegar lá.' };
  return { title: 'Continua a tentar!', text: 'Errar faz parte de aprender. Lê as explicações e joga outra vez!' };
}

/** Headline of the feedback panel; empty before an answer. */
export function resultHeadline(result: AnswerResult | null): string {
  if (!result) return '';
  if (result.correct) return result.streakBonus > 0 ? 'Certo! Estás em grande!' : 'Certo!';
  return result.timedOut ? 'O tempo acabou!' : 'Quase!';
}

/** The bonuses behind the points of an answer, e.g. "sequência +20, rapidez +45". */
export function bonusText(result: AnswerResult | null): string {
  if (!result) return '';
  const parts: string[] = [];
  if (result.streakBonus > 0) parts.push(`sequência +${result.streakBonus}`);
  if (result.speedBonus > 0) parts.push(`rapidez +${result.speedBonus}`);
  return parts.join(', ');
}

/**
 * State machine of one quiz: start -> question -> feedback -> ... -> finished.
 * Shuffling happens in start(), never before, so prerendered pages stay stable.
 */
export class QuizEngine {
  private readonly _phase = signal<Phase>('start');
  private readonly _questions = signal<PlayQuestion[]>([]);
  private readonly _index = signal(0);
  private readonly _score = signal(0);
  private readonly _streak = signal(0);
  private readonly _bestStreak = signal(0);
  private readonly _correctCount = signal(0);
  private readonly _result = signal<AnswerResult | null>(null);
  private readonly _timed = signal(false);
  private playTimed = false;

  readonly phase = this._phase.asReadonly();
  readonly index = this._index.asReadonly();
  readonly score = this._score.asReadonly();
  readonly streak = this._streak.asReadonly();
  readonly bestStreak = this._bestStreak.asReadonly();
  readonly correctCount = this._correctCount.asReadonly();
  readonly result = this._result.asReadonly();
  /** The "Jogar com tempo" choice; off by default. */
  readonly timed = this._timed.asReadonly();
  readonly total: number;
  readonly current = computed<PlayQuestion | undefined>(() => this._questions()[this._index()]);

  constructor(
    private readonly quiz: Quiz,
    private readonly random: RandomSource = Math.random,
  ) {
    this.total = quiz.questions.length;
  }

  setTimed(timed: boolean): void {
    this._timed.set(timed);
  }

  /** Shuffles and starts a new play. Works from any phase, so it also restarts. */
  start(): void {
    if (this.total === 0) return;
    this.playTimed = this._timed();
    this._questions.set(shuffle(this.quiz.questions, this.random).map((q) => toPlayQuestion(q, this.random)));
    this._index.set(0);
    this._score.set(0);
    this._streak.set(0);
    this._bestStreak.set(0);
    this._correctCount.set(0);
    this._result.set(null);
    this._phase.set('question');
  }

  restart(): void {
    this.start();
  }

  /**
   * Registers the answer. `msLeft` is the time left (only used when playing with time).
   * Returns null and changes nothing if no question is waiting for an answer.
   */
  answer(optionIndex: number, msLeft = 0): AnswerResult | null {
    const question = this.current();
    if (this._phase() !== 'question' || !question) return null;
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= question.options.length) return null;
    return this.settle(optionIndex, optionIndex === question.correctIndex, false, msLeft);
  }

  /** The countdown reached zero: counts as a wrong answer. */
  timeout(): AnswerResult | null {
    if (this._phase() !== 'question') return null;
    return this.settle(null, false, true, 0);
  }

  /** Leaves the feedback: next question, or the results after the last one. */
  next(): void {
    if (this._phase() !== 'feedback') return;
    if (this._index() + 1 >= this.total) {
      this._phase.set('finished');
    } else {
      this._index.update((i) => i + 1);
      this._result.set(null);
      this._phase.set('question');
    }
  }

  private settle(chosenIndex: number | null, correct: boolean, timedOut: boolean, msLeft: number): AnswerResult {
    let bonusStreak = 0;
    let bonusSpeed = 0;
    if (correct) {
      const streak = this._streak() + 1;
      this._streak.set(streak);
      this._bestStreak.update((best) => Math.max(best, streak));
      this._correctCount.update((n) => n + 1);
      bonusStreak = streakBonus(streak);
      bonusSpeed = this.playTimed ? speedBonus(msLeft) : 0;
    } else {
      this._streak.set(0);
    }
    const basePoints = correct ? POINTS_CORRECT : 0;
    const result: AnswerResult = {
      chosenIndex,
      correct,
      timedOut,
      basePoints,
      streakBonus: bonusStreak,
      speedBonus: bonusSpeed,
      points: basePoints + bonusStreak + bonusSpeed,
    };
    this._score.update((s) => s + result.points);
    this._result.set(result);
    this._phase.set('feedback');
    return result;
  }
}
