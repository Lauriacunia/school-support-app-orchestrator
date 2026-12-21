import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Placeholder until the game is built (docs/PLAN.md Phase 2). */
@Component({
  selector: 'app-quiz-placeholder',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      [routerLink]="['/semanas', weekId()]"
      class="inline-flex min-h-11 items-center font-extrabold underline underline-offset-4"
    >
      ← Voltar à semana
    </a>
    <section class="card-brutal mt-6 bg-pastel-lilac p-8 text-center">
      <h1 class="text-5xl">Em breve!</h1>
      <p class="font-hand mt-2 text-3xl">Este jogo ainda está a ser preparado.</p>
    </section>
  `,
})
export class QuizPlaceholder {
  readonly weekId = input.required<string>();
}
