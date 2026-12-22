import { afterRenderEffect, Component, computed, ElementRef, input, output, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { resultMessage } from './quiz-engine';

const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: ((i * 13) % 20) / 10,
  color: ['#c2185b', '#0b7a75', '#ffc800', '#6a3fd1'][i % 4],
}));

/** End screen of a quiz: score, best streak, a message and the way out. */
@Component({
  selector: 'app-quiz-results',
  imports: [RouterLink],
  host: { class: 'block' },
  template: `
    <section class="card-brutal relative mt-6 overflow-hidden bg-pastel-yellow p-6 text-center sm:p-10">
      @if (celebrate()) {
        <div class="confetti" aria-hidden="true">
          @for (c of confetti; track $index) {
            <span [style.left.%]="c.left" [style.animation-delay.s]="c.delay" [style.background]="c.color"></span>
          }
        </div>
      }
      <h1 #heading tabindex="-1" class="relative text-5xl sm:text-6xl">{{ message().title }}</h1>
      <p class="relative mt-4 text-2xl">
        Acertaste em <strong>{{ correctCount() }}</strong> de <strong>{{ total() }}</strong> perguntas
      </p>
      <dl class="relative mt-6 grid grid-cols-2 gap-4 text-xl">
        <div class="card-static bg-paper p-4">
          <dt>Pontos</dt>
          <dd class="font-display text-4xl font-extrabold">{{ score() }}</dd>
        </div>
        <div class="card-static bg-paper p-4">
          <dt>Melhor sequência</dt>
          <dd class="font-display text-4xl font-extrabold">{{ bestStreak() }}</dd>
        </div>
      </dl>
      <p class="font-hand relative mt-6 text-3xl">{{ message().text }}</p>
      <div class="relative mt-8 flex flex-wrap justify-center gap-4">
        <button type="button" class="btn-primary" data-tap-guard (click)="playAgain.emit()">Jogar outra vez</button>
        <a [routerLink]="['/semanas', weekId()]" class="btn-primary bg-paper!" data-tap-guard>Voltar à semana</a>
      </div>
    </section>
  `,
  styles: `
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
    @media (prefers-reduced-motion: no-preference) {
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
export class QuizResults {
  readonly weekId = input.required<string>();
  readonly correctCount = input.required<number>();
  readonly total = input.required<number>();
  readonly score = input.required<number>();
  readonly bestStreak = input.required<number>();
  readonly playAgain = output<void>();

  protected readonly confetti = CONFETTI;
  protected readonly message = computed(() => resultMessage(this.correctCount(), this.total()));
  /** Confetti only from 50% correct answers. */
  protected readonly celebrate = computed(() => this.correctCount() * 2 >= this.total());
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  /** Moves focus to the results heading, for screen readers and keyboard users. */
  private readonly focusHeading = afterRenderEffect(() => this.heading().nativeElement.focus());
}
