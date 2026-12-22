import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  InjectionToken,
  input,
  OnDestroy,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Quiz } from '../content/models';
import { MusicService } from './music';
import { QuizEngine, RandomSource, resultHeadline, TIME_LIMIT_SECONDS } from './quiz-engine';
import { QuizQuestion } from './quiz-question';
import { QuizResults } from './quiz-results';
import { QuizStart } from './quiz-start';
import { SpeechService } from './speech';
import { speechText } from './speech-text';

/** Random source for shuffling; tests can provide a deterministic one. */
export const QUIZ_RANDOM = new InjectionToken<RandomSource>('QUIZ_RANDOM', {
  providedIn: 'root',
  factory: () => Math.random,
});

/** Clock used by the double-tap guard; tests can provide a controllable one. */
export const QUIZ_NOW = new InjectionToken<() => number>('QUIZ_NOW', {
  providedIn: 'root',
  factory: () => () => Date.now(),
});

/** Taps this soon after a screen change are ignored (double taps, bouncing fingers). */
const GUARD_MS = 500;

/**
 * One play of a quiz. Owns the game state (engine, timer, tap guard, speech and music) and
 * shows the start, question or results screen; the screens only render and emit events.
 */
@Component({
  selector: 'app-quiz-game',
  providers: [MusicService],
  imports: [RouterLink, QuizStart, QuizQuestion, QuizResults],
  template: `
    <p class="sr-only" role="status" aria-live="polite">{{ announcement() }}</p>

    <div class="flex items-center justify-between gap-3">
      <a [routerLink]="['/semanas', weekId()]" class="back-link">← Voltar à semana</a>
      @if (music.available()) {
        <button
          type="button"
          class="music"
          [attr.aria-pressed]="music.muted()"
          [attr.aria-label]="music.muted() ? 'Ligar a música' : 'Desligar a música'"
          (click)="music.toggleMuted()"
        >
          <span aria-hidden="true">{{ music.muted() ? '🔇' : '🎵' }}</span>
        </button>
      }
    </div>

    @switch (phase()) {
      @case ('start') {
        <app-quiz-start
          [title]="quiz().title"
          [total]="engine().total"
          [timed]="engine().timed()"
          [limitSeconds]="limit"
          (timedChange)="engine().setTimed($event)"
          (begin)="begin()"
        />
      }
      @case ('finished') {
        <app-quiz-results
          [weekId]="weekId()"
          [correctCount]="engine().correctCount()"
          [total]="engine().total"
          [score]="engine().score()"
          [bestStreak]="engine().bestStreak()"
          (playAgain)="again()"
        />
      }
      @default {
        <app-quiz-question
          [engine]="engine()"
          [msLeft]="msLeft()"
          [canSpeak]="speech.available()"
          (choose)="choose($event)"
          (goNext)="goNext()"
          (speak)="speak()"
        />
      }
    }
  `,
  styles: `
    .music {
      flex: none;
      width: 2.75rem;
      height: 2.75rem;
      border: 3px solid var(--color-ink);
      border-radius: 9999px;
      background: var(--color-pastel-yellow);
      box-shadow: var(--shadow-hard-sm);
      font-size: 1.25rem;
      cursor: pointer;
    }
    .music[aria-pressed='true'] {
      background: var(--color-paper);
    }
  `,
})
export class QuizGame implements OnDestroy {
  readonly quiz = input.required<Quiz>();
  readonly weekId = input.required<string>();

  protected readonly speech = inject(SpeechService);
  protected readonly music = inject(MusicService);
  private readonly random = inject(QUIZ_RANDOM);
  private readonly now = inject(QUIZ_NOW);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private lockUntil = 0;

  protected readonly limit = TIME_LIMIT_SECONDS;
  protected readonly engine = computed(() => new QuizEngine(this.quiz(), this.random));
  protected readonly phase = computed(() => this.engine().phase());
  /** Text for the live region: result, correct answer and explanation. */
  protected readonly announcement = computed(() => {
    const e = this.engine();
    const r = e.result();
    const q = e.current();
    if (e.phase() !== 'feedback' || !r || !q) return '';
    const parts = [resultHeadline(r)];
    if (!r.correct) parts.push(`A resposta certa é: ${q.options[q.correctIndex].label}.`);
    if (q.explanation) parts.push(q.explanation);
    parts.push(`${r.points} pontos.`);
    return parts.join(' ');
  });

  protected readonly msLeft = signal(TIME_LIMIT_SECONDS * 1000);
  private timerId: ReturnType<typeof setInterval> | undefined;

  /** True for the answer tiles and the Seguinte / results actions (marked data-tap-guard). */
  private static isGuarded(event: Event): boolean {
    return event.target instanceof Element && event.target.closest('[data-tap-guard]') !== null;
  }

  /**
   * Ignores taps on guarded controls right after a screen change, and key-repeat activations
   * while a key is held. The top back link and the read-aloud button are never guarded.
   */
  private readonly guardClick = (event: Event) => {
    if (QuizGame.isGuarded(event) && this.now() < this.lockUntil) {
      event.stopPropagation();
      event.preventDefault();
    }
  };
  private readonly guardKey = (event: KeyboardEvent) => {
    if (QuizGame.isGuarded(event) && event.repeat && (event.key === 'Enter' || event.key === ' ')) {
      event.stopPropagation();
      event.preventDefault();
    }
  };

  /** Capture phase on the host, so the guard runs before the buttons and links inside. */
  private readonly installGuard = afterNextRender(() => {
    this.host.addEventListener('click', this.guardClick, true);
    this.host.addEventListener('keydown', this.guardKey, true);
  });

  ngOnDestroy(): void {
    this.host.removeEventListener('click', this.guardClick, true);
    this.host.removeEventListener('keydown', this.guardKey, true);
    this.stopTimer();
    this.speech.cancel();
  }

  private lock(): void {
    this.lockUntil = this.now() + GUARD_MS;
  }

  protected begin(): void {
    this.lock();
    this.music.start();
    this.engine().start();
    this.startTimer();
  }

  protected again(): void {
    this.lock();
    this.speech.cancel();
    this.music.start();
    this.engine().restart();
    this.startTimer();
  }

  protected choose(index: number): void {
    this.lock();
    const ms = this.msLeft();
    this.stopTimer();
    this.speech.cancel();
    this.engine().answer(index, ms);
  }

  protected goNext(): void {
    this.lock();
    this.speech.cancel();
    this.engine().next();
    if (this.engine().phase() === 'finished') this.music.stop();
    this.startTimer();
  }

  protected speak(): void {
    const q = this.engine().current();
    if (q) this.speech.speak(speechText(q));
  }

  private startTimer(): void {
    this.stopTimer();
    const engine = this.engine();
    if (!engine.timed() || engine.phase() !== 'question') return;
    const total = TIME_LIMIT_SECONDS * 1000;
    const deadline = Date.now() + total;
    this.msLeft.set(total);
    this.timerId = setInterval(() => {
      const left = Math.max(0, deadline - Date.now());
      this.msLeft.set(left);
      if (left <= 0) {
        this.stopTimer();
        this.speech.cancel();
        this.lock();
        engine.timeout();
      }
    }, 200);
  }

  private stopTimer(): void {
    if (this.timerId !== undefined) clearInterval(this.timerId);
    this.timerId = undefined;
  }
}
