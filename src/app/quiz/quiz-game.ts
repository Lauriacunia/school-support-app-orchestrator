import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  InjectionToken,
  input,
  OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Quiz } from '../content/models';
import { QuizEngine, RandomSource, resultMessage, TIME_LIMIT_SECONDS } from './quiz-engine';
import { MusicService } from './music';
import { Shape, ShapeIcon } from './shape-icon';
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

interface TileStyle {
  shape: Shape;
  cls: string;
}
// White text on magenta/teal/purple, dark text on yellow (WCAG AA).
const TILES: TileStyle[] = [
  { shape: 'triangle', cls: 'tile-magenta' },
  { shape: 'diamond', cls: 'tile-teal' },
  { shape: 'circle', cls: 'tile-yellow' },
  { shape: 'square', cls: 'tile-purple' },
];

const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: ((i * 13) % 20) / 10,
  color: ['#c2185b', '#0b7a75', '#ffc800', '#6a3fd1'][i % 4],
}));

@Component({
  selector: 'app-quiz-game',
  providers: [MusicService],
  imports: [RouterLink, ShapeIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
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
        <section class="card-brutal mt-6 bg-pastel-lilac p-6 text-center sm:p-10">
          <h1 class="text-4xl sm:text-5xl">{{ quiz().title }}</h1>
          <p class="mt-3 text-2xl">{{ engine().total }} perguntas</p>
          <label class="toggle mt-6">
            <input type="checkbox" [checked]="engine().timed()" (change)="setTimed($event)" />
            <span>
              <strong>Jogar com tempo</strong>
              <span class="block text-base">{{ limit }} segundos por pergunta</span>
            </span>
          </label>
          <div class="mt-8">
            <button type="button" class="btn-primary text-2xl" (click)="begin()">Começar</button>
          </div>
        </section>
      }
      @case ('finished') {
        <section class="card-brutal relative mt-6 overflow-hidden bg-pastel-yellow p-6 text-center sm:p-10">
          @if (celebrate()) {
            <div class="confetti" aria-hidden="true">
              @for (c of confetti; track $index) {
                <span [style.left.%]="c.left" [style.animation-delay.s]="c.delay" [style.background]="c.color"></span>
              }
            </div>
          }
          <h1 #results tabindex="-1" class="relative text-5xl sm:text-6xl">{{ message().title }}</h1>
          <p class="relative mt-4 text-2xl">
            Acertaste em <strong>{{ engine().correctCount() }}</strong> de <strong>{{ engine().total }}</strong> perguntas
          </p>
          <dl class="relative mt-6 grid grid-cols-2 gap-4 text-xl">
            <div class="card-static bg-paper p-4">
              <dt>Pontos</dt>
              <dd class="font-display text-4xl font-extrabold">{{ engine().score() }}</dd>
            </div>
            <div class="card-static bg-paper p-4">
              <dt>Melhor sequência</dt>
              <dd class="font-display text-4xl font-extrabold">{{ engine().bestStreak() }}</dd>
            </div>
          </dl>
          <p class="font-hand relative mt-6 text-3xl">{{ message().text }}</p>
          <div class="relative mt-8 flex flex-wrap justify-center gap-4">
            <button type="button" class="btn-primary" data-tap-guard (click)="again()">Jogar outra vez</button>
            <a [routerLink]="['/semanas', weekId()]" class="btn-primary bg-paper!" data-tap-guard>Voltar à semana</a>
          </div>
        </section>
      }
      @default {
        @let q = engine().current()!;
        @let r = engine().result();
        <div class="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xl">
          <p class="pill-tag bg-pastel-lilac">Pergunta {{ engine().index() + 1 }} de {{ engine().total }}</p>
          <p>Pontos: <strong>{{ engine().score() }}</strong></p>
          <p>Sequência: <strong>{{ engine().streak() }}</strong> <span aria-hidden="true">🔥</span></p>
        </div>
        <div class="bar mt-3" aria-hidden="true"><span [style.width.%]="progress()"></span></div>

        @if (engine().timed() && phase() === 'question') {
          <div class="mt-3 flex items-center gap-3" role="timer" aria-live="off">
            <span class="sr-only">Tempo que falta:</span>
            <div class="bar timer grow" aria-hidden="true"><span [style.width.%]="timeFraction() * 100"></span></div>
            <span class="w-14 text-right text-xl font-extrabold">{{ secondsLeft() }} s</span>
          </div>
        }

        <section class="card-static mt-5 bg-paper p-5 sm:p-8" aria-label="Pergunta">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <h1 #prompt tabindex="-1" class="prompt min-w-0 text-2xl sm:text-4xl">{{ q.prompt }}</h1>
            @if (speech.available()) {
              <button type="button" class="speak self-end sm:order-last" aria-label="Ouvir a pergunta" (click)="speak()">
                <span aria-hidden="true">🔊</span>
              </button>
            }
          </div>
        </section>

        <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2" role="group" aria-label="Respostas">
          @for (opt of q.options; track $index) {
            <button
              type="button"
              class="tile {{ tileStyle($index).cls }}"
              [class.is-correct]="r && $index === q.correctIndex"
              [class.is-wrong]="r && $index === r.chosenIndex && !r.correct"
              [class.is-dim]="r && $index !== q.correctIndex && $index !== r.chosenIndex"
              data-tap-guard
              [disabled]="!!r"
              (click)="choose($index)"
            >
              <app-shape-icon [shape]="tileStyle($index).shape" />
              <span class="label grow">{{ opt.label }}</span>
              @if (r && $index === q.correctIndex) {
                <span class="mark" aria-hidden="true">✓</span>
                <span class="sr-only">(resposta certa)</span>
              } @else if (r && $index === r.chosenIndex) {
                <span class="mark" aria-hidden="true">✗</span>
                <span class="sr-only">(a tua resposta)</span>
              }
            </button>
          }
        </div>

        @if (r) {
          <section
            class="card-static mt-6 p-5 sm:p-6"
            [class.bg-pastel-mint]="r.correct"
            [class.bg-pastel-pink]="!r.correct"
            aria-label="Resultado"
          >
            <h2 class="flex items-center gap-3 text-3xl">
              <span class="icon" aria-hidden="true">{{ r.correct ? '✓' : '✗' }}</span>
              {{ headline() }}
            </h2>
            @if (!r.correct) {
              <p class="mt-2 text-xl">
                A resposta certa é: <strong>{{ q.options[q.correctIndex].label }}</strong>
              </p>
            }
            @if (q.explanation) {
              <p class="mt-2 text-xl">{{ q.explanation }}</p>
            }
            <p class="mt-3 text-2xl font-extrabold">
              {{ r.points > 0 ? '+' : '' }}{{ r.points }} pontos
              @if (bonusText(); as bonus) {
                <span class="text-base font-semibold">({{ bonus }})</span>
              }
            </p>
            <button #next type="button" class="btn-primary mt-5 scroll-mb-6" data-tap-guard (click)="goNext()">
              Seguinte <span aria-hidden="true">→</span>
            </button>
          </section>
        }
      }
    }
  `,
  styles: `
    .back-link {
      display: inline-flex;
      align-items: center;
      min-height: 2.75rem;
      font-weight: 800;
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    .card-static {
      border: 3px solid var(--color-ink);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-hard);
    }
    .toggle {
      display: inline-flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 3rem;
      padding: 0.5rem 1rem;
      border: 3px solid var(--color-ink);
      border-radius: 9999px;
      background: var(--color-paper);
      font-size: 1.25rem;
      text-align: left;
      cursor: pointer;
    }
    .toggle input {
      width: 1.75rem;
      height: 1.75rem;
      accent-color: var(--color-accent-purple);
    }
    .bar {
      height: 0.875rem;
      border: 3px solid var(--color-ink);
      border-radius: 9999px;
      background: var(--color-paper);
      overflow: hidden;
    }
    .bar > span {
      display: block;
      height: 100%;
      background: var(--color-accent-teal);
    }
    .timer > span {
      background: var(--color-accent-magenta);
    }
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
    .speak {
      flex: none;
      width: 3.5rem;
      height: 3.5rem;
      border: 3px solid var(--color-ink);
      border-radius: 9999px;
      background: var(--color-pastel-yellow);
      box-shadow: var(--shadow-hard-sm);
      font-size: 1.5rem;
      cursor: pointer;
    }
    .icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.5rem;
      height: 2.5rem;
      border: 3px solid var(--color-ink);
      border-radius: 9999px;
      background: var(--color-paper);
    }
    .prompt,
    .tile .label {
      overflow-wrap: break-word;
      hyphens: auto;
    }
    .tile {
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 1rem;
      min-height: 6rem;
      padding: 1rem 1.25rem;
      border: 3px solid var(--color-ink);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-hard);
      font-family: var(--font-display);
      font-size: 1.25rem;
      font-weight: 800;
      line-height: 1.2;
      text-align: left;
      cursor: pointer;
    }
    .tile:disabled {
      cursor: default;
    }
    /* Dimmed by dropping the shadow and some saturation: text contrast stays above 4.5:1. */
    .tile.is-dim {
      box-shadow: none;
      filter: saturate(0.45);
    }
    .tile.is-correct {
      outline: 5px solid var(--color-ink);
      outline-offset: 3px;
    }
    .tile.is-wrong {
      border-style: dashed;
    }
    .tile .mark {
      font-size: 2rem;
    }
    .tile-magenta { background: var(--color-accent-magenta); color: #fff; }
    .tile-teal { background: var(--color-accent-teal); color: #fff; }
    .tile-yellow { background: var(--color-accent-yellow); color: var(--color-ink); }
    .tile-purple { background: var(--color-accent-purple); color: #fff; }
    .confetti {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    .confetti span {
      position: absolute;
      top: -1rem;
      width: 0.75rem;
      height: 1.25rem;
      border: 2px solid var(--color-ink);
      border-radius: 2px;
      display: none;
    }
    @media (min-width: 640px) {
      .tile {
        font-size: 1.5rem;
      }
    }
    @media (prefers-reduced-motion: no-preference) {
      .tile,
      .bar > span {
        transition:
          transform 150ms ease,
          box-shadow 150ms ease,
          width 250ms linear;
      }
      .tile:enabled:hover {
        transform: translate(-2px, -2px);
        box-shadow: var(--shadow-hard-lg);
      }
      .tile:enabled:active {
        transform: translate(2px, 2px);
        box-shadow: var(--shadow-hard-sm);
      }
      .confetti span {
        display: block;
        animation: fall 3.5s ease-in 2 forwards;
      }
    }
    @keyframes fall {
      to {
        transform: translateY(70rem) rotate(540deg);
      }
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
  protected readonly confetti = CONFETTI;
  protected readonly engine = computed(() => new QuizEngine(this.quiz(), this.random));
  protected readonly phase = computed(() => this.engine().phase());
  protected readonly progress = computed(() => {
    const e = this.engine();
    return ((e.index() + (e.phase() === 'feedback' ? 1 : 0)) / e.total) * 100;
  });
  /** Confetti only from 50% correct answers. */
  protected readonly celebrate = computed(() => this.engine().correctCount() * 2 >= this.engine().total);
  protected readonly bonusText = computed(() => {
    const r = this.engine().result();
    if (!r) return '';
    const parts: string[] = [];
    if (r.streakBonus > 0) parts.push(`sequência +${r.streakBonus}`);
    if (r.speedBonus > 0) parts.push(`rapidez +${r.speedBonus}`);
    return parts.join(', ');
  });
  protected readonly message = computed(() => resultMessage(this.engine().correctCount(), this.engine().total));
  protected readonly headline = computed(() => {
    const r = this.engine().result();
    if (!r) return '';
    if (r.correct) return r.streakBonus > 0 ? 'Certo! Estás em grande!' : 'Certo!';
    return r.timedOut ? 'O tempo acabou!' : 'Quase!';
  });
  /** Text for the live region: result, correct answer and explanation. */
  protected readonly announcement = computed(() => {
    const e = this.engine();
    const r = e.result();
    const q = e.current();
    if (e.phase() !== 'feedback' || !r || !q) return '';
    const parts = [this.headline()];
    if (!r.correct) parts.push(`A resposta certa é: ${q.options[q.correctIndex].label}.`);
    if (q.explanation) parts.push(q.explanation);
    parts.push(`${r.points} pontos.`);
    return parts.join(' ');
  });

  private readonly msLeft = signal(TIME_LIMIT_SECONDS * 1000);
  protected readonly secondsLeft = computed(() => Math.ceil(this.msLeft() / 1000));
  protected readonly timeFraction = computed(() => this.msLeft() / (TIME_LIMIT_SECONDS * 1000));
  private timerId: ReturnType<typeof setInterval> | undefined;

  private readonly promptEl = viewChild<ElementRef<HTMLElement>>('prompt');
  private readonly nextEl = viewChild<ElementRef<HTMLElement>>('next');
  private readonly resultsEl = viewChild<ElementRef<HTMLElement>>('results');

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

  constructor() {
    // Capture phase on the host, so it runs before the buttons and links inside.
    afterNextRender(() => {
      this.host.addEventListener('click', this.guardClick, true);
      this.host.addEventListener('keydown', this.guardKey, true);
    });
    // Moves focus to the new question, the feedback button or the results heading.
    afterRenderEffect(() => {
      const phase = this.phase();
      this.engine().index();
      const target = phase === 'question' ? this.promptEl() : phase === 'feedback' ? this.nextEl() : this.resultsEl();
      target?.nativeElement.focus();
    });
  }

  ngOnDestroy(): void {
    this.host.removeEventListener('click', this.guardClick, true);
    this.host.removeEventListener('keydown', this.guardKey, true);
    this.stopTimer();
    this.speech.cancel();
  }

  protected tileStyle(index: number): TileStyle {
    return TILES[index % TILES.length];
  }

  protected setTimed(event: Event): void {
    this.engine().setTimed((event.target as HTMLInputElement).checked);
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
