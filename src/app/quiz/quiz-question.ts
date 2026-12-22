import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { bonusText, QuizEngine, resultHeadline, TIME_LIMIT_SECONDS } from './quiz-engine';
import { Shape, ShapeIcon } from './shape-icon';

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

/** One question with its answer tiles, the countdown and, after answering, the feedback panel. */
@Component({
  selector: 'app-quiz-question',
  imports: [ShapeIcon],
  host: { class: 'block' },
  template: `
    @let q = engine().current()!;
    @let r = engine().result();
    <div class="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xl">
      <p class="pill-tag bg-pastel-lilac">Pergunta {{ engine().index() + 1 }} de {{ engine().total }}</p>
      <p>Pontos: <strong>{{ engine().score() }}</strong></p>
      <p>Sequência: <strong>{{ engine().streak() }}</strong> <span aria-hidden="true">🔥</span></p>
    </div>
    <div class="bar mt-3" aria-hidden="true"><span [style.width.%]="progress()"></span></div>

    @if (engine().timed() && engine().phase() === 'question') {
      <div class="mt-3 flex items-center gap-3" role="timer" aria-live="off">
        <span class="sr-only">Tempo que falta:</span>
        <div class="bar timer grow" aria-hidden="true"><span [style.width.%]="timeFraction() * 100"></span></div>
        <span class="w-14 text-right text-xl font-extrabold">{{ secondsLeft() }} s</span>
      </div>
    }

    <section class="card-static mt-5 bg-paper p-5 sm:p-8" aria-label="Pergunta">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <h1 #prompt tabindex="-1" class="prompt min-w-0 text-2xl sm:text-4xl">{{ q.prompt }}</h1>
        @if (canSpeak()) {
          <button type="button" class="speak self-end sm:order-last" aria-label="Ouvir a pergunta" (click)="speak.emit()">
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
          (click)="choose.emit($index)"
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
          @if (bonus(); as bonusLabel) {
            <span class="text-base font-semibold">({{ bonusLabel }})</span>
          }
        </p>
        <button #next type="button" class="btn-primary mt-5 scroll-mb-6" data-tap-guard (click)="goNext.emit()">
          Seguinte <span aria-hidden="true">→</span>
        </button>
      </section>
    }
  `,
  styles: `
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
    }
  `,
})
export class QuizQuestion {
  readonly engine = input.required<QuizEngine>();
  /** Milliseconds left on the countdown; only shown for timed games. */
  readonly msLeft = input.required<number>();
  readonly canSpeak = input.required<boolean>();
  readonly choose = output<number>();
  readonly goNext = output<void>();
  readonly speak = output<void>();

  protected readonly progress = computed(() => {
    const e = this.engine();
    return ((e.index() + (e.phase() === 'feedback' ? 1 : 0)) / e.total) * 100;
  });
  protected readonly secondsLeft = computed(() => Math.ceil(this.msLeft() / 1000));
  protected readonly timeFraction = computed(() => this.msLeft() / (TIME_LIMIT_SECONDS * 1000));
  protected readonly headline = computed(() => resultHeadline(this.engine().result()));
  protected readonly bonus = computed(() => bonusText(this.engine().result()));

  private readonly promptEl = viewChild<ElementRef<HTMLElement>>('prompt');
  private readonly nextEl = viewChild<ElementRef<HTMLElement>>('next');

  /** Moves focus to the new question, or to the Seguinte button once it is answered. */
  private readonly focusCurrent = afterRenderEffect(() => {
    const phase = this.engine().phase();
    this.engine().index();
    (phase === 'question' ? this.promptEl() : this.nextEl())?.nativeElement.focus();
  });

  protected tileStyle(index: number): TileStyle {
    return TILES[index % TILES.length];
  }
}
