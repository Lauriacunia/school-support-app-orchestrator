import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ContentService } from '../content/content.service';
import { QuizGame } from './quiz-game';

/** Route component of /semanas/:weekId/brincar/:activityId: loads the quiz and handles errors. */
@Component({
  selector: 'app-quiz-page',
  imports: [RouterLink, QuizGame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <a [routerLink]="['/semanas', weekId()]" class="back-link">← Voltar à semana</a>
      <p class="mt-8 text-xl" role="status">A carregar…</p>
    } @else if (state() === 'no-week') {
      <section class="card-brutal mt-6 bg-pastel-yellow p-6" aria-labelledby="quiz-error">
        <h1 id="quiz-error" class="text-3xl">Não encontrámos esta semana</h1>
        <p class="mt-2 text-xl">Pode ser que o endereço esteja errado ou que a semana ainda não exista.</p>
        <a routerLink="/" class="btn-primary mt-5">Voltar ao início</a>
      </section>
    } @else if (state() === 'no-activity') {
      <section class="card-brutal mt-6 bg-pastel-yellow p-6" aria-labelledby="quiz-error">
        <h1 id="quiz-error" class="text-3xl">Não encontrámos este jogo</h1>
        <p class="mt-2 text-xl">Pode ser que o endereço esteja errado ou que o jogo já não exista.</p>
        <a [routerLink]="['/semanas', weekId()]" class="btn-primary mt-5">Voltar à semana</a>
      </section>
    } @else if (state() === 'broken') {
      <section class="card-brutal mt-6 bg-pastel-yellow p-6" aria-labelledby="quiz-error">
        <h1 id="quiz-error" class="text-3xl">Não conseguimos abrir este jogo</h1>
        <p class="mt-2 text-xl">Algo correu mal. Tenta outra vez daqui a pouco.</p>
        <a [routerLink]="['/semanas', weekId()]" class="btn-primary mt-5">Voltar à semana</a>
      </section>
    } @else {
      <app-quiz-game [quiz]="quiz.value()!" [weekId]="weekId()" />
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
  `,
})
export class QuizPage {
  readonly weekId = input.required<string>();
  readonly activityId = input.required<string>();

  private readonly content = inject(ContentService);
  private readonly title = inject(Title);

  private readonly week = this.content.week(this.weekId);
  private readonly summary = computed(() => this.content.index.value()?.weeks.find((w) => w.id === this.weekId()));
  private readonly weekData = computed(() => (this.week.hasValue() ? this.week.value() : undefined));
  private readonly activity = computed(() => this.weekData()?.activities.find((a) => a.id === this.activityId()));
  protected readonly quiz = this.content.quiz(
    this.weekId,
    computed(() => this.activity()?.file),
  );
  private readonly subjectLabel = computed(() => {
    const id = this.summary()?.subject;
    return this.content.index.value()?.subjects.find((s) => s.id === id)?.label ?? '';
  });

  protected readonly loading = computed(
    () =>
      this.content.index.isLoading() ||
      (!!this.summary() && this.week.isLoading()) ||
      (!!this.activity() && this.quiz.isLoading()),
  );

  protected readonly state = computed<'ok' | 'no-week' | 'no-activity' | 'broken'>(() => {
    if (!this.summary() || !this.weekData()) return 'no-week';
    if (!this.activity()) return 'no-activity';
    const quiz = this.quiz.hasValue() ? this.quiz.value() : undefined;
    return quiz && Array.isArray(quiz.questions) && quiz.questions.length > 0 ? 'ok' : 'broken';
  });

  constructor() {
    effect(() => {
      if (this.loading()) return;
      const activity = this.activity();
      const state = this.state();
      this.title.setTitle(
        state === 'no-week'
          ? 'Semana não encontrada'
          : state === 'no-activity'
            ? 'Jogo não encontrado'
            : `${activity!.title}${this.subjectLabel() ? ' · ' + this.subjectLabel() : ''}`,
      );
    });
  }
}
