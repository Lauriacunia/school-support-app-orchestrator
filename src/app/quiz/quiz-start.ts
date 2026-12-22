import { Component, input, output } from '@angular/core';

/** Start screen of a quiz: title, number of questions, the countdown toggle and the start button. */
@Component({
  selector: 'app-quiz-start',
  host: { class: 'block' },
  template: `
    <section class="card-brutal mt-6 bg-pastel-lilac p-6 text-center sm:p-10">
      <h1 class="text-4xl sm:text-5xl">{{ title() }}</h1>
      <p class="mt-3 text-2xl">{{ total() }} perguntas</p>
      <label class="toggle mt-6">
        <input type="checkbox" [checked]="timed()" (change)="toggleTimed($event)" />
        <span>
          <strong>Jogar com tempo</strong>
          <span class="block text-base">{{ limitSeconds() }} segundos por pergunta</span>
        </span>
      </label>
      <div class="mt-8">
        <button type="button" class="btn-primary text-2xl" (click)="begin.emit()">Começar</button>
      </div>
    </section>
  `,
  styles: `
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
  `,
})
export class QuizStart {
  readonly title = input.required<string>();
  readonly total = input.required<number>();
  readonly timed = input.required<boolean>();
  readonly limitSeconds = input.required<number>();
  readonly timedChange = output<boolean>();
  readonly begin = output<void>();

  protected toggleTimed(event: Event): void {
    this.timedChange.emit((event.target as HTMLInputElement).checked);
  }
}
