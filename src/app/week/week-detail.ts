import { Component, computed, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ContentService } from '../content/content';
import { formatDateRange } from '../content/date-range';
import { subjectColor } from '../content/subject-style';
import { printPdf } from '../print/print-pdf';
import { FileActions } from './file-actions';

@Component({
  selector: 'app-week-detail',
  imports: [RouterLink, FileActions],
  template: `
    <a routerLink="/" class="back-link">← Todas as semanas</a>

    @if (content.index.isLoading() || (summary() && week.isLoading())) {
      <p class="mt-8 text-xl" role="status">A carregar…</p>
    } @else if (!summary() || !data()) {
      <section class="card-brutal mt-6 bg-pastel-yellow p-6" aria-labelledby="not-found-title">
        <h1 id="not-found-title" class="text-3xl">Não encontrámos esta semana</h1>
        <p class="mt-2 text-xl">Pode ser que o endereço esteja errado ou que a semana ainda não exista.</p>
        <a routerLink="/" class="btn-primary mt-5">Voltar ao início</a>
      </section>
    } @else {
      @let w = data()!;
      <header class="mt-6 flex flex-wrap items-center gap-4">
        <h1 class="text-4xl sm:text-5xl">{{ range() }}</h1>
        <span class="pill-tag" [style.background-color]="color()">{{ subjectLabel() }}</span>
      </header>

      <div class="mt-8 grid grid-cols-1 gap-6">
        <section class="card-brutal min-w-0 p-5 sm:p-6" aria-labelledby="sec-summary">
          <h2 id="sec-summary" class="section-title">
            <span class="num bg-accent-magenta text-white" aria-hidden="true">01</span>
            Resumo dos Conteúdos
          </h2>
          <ul class="mt-4 list-disc space-y-2 pl-6 text-xl break-words">
            @for (item of w.summary; track $index) {
              <li>{{ item }}</li>
            }
          </ul>
          @if (summary()!.available.studyCards) {
            <a class="btn-primary mt-5" [routerLink]="['/semanas', w.id, 'estudar']">
              <span aria-hidden="true">🃏</span>
              Cartões de estudo
            </a>
          }
        </section>

        <section class="card-brutal min-w-0 p-5 sm:p-6" aria-labelledby="sec-homework">
          <h2 id="sec-homework" class="section-title">
            <span class="num bg-accent-teal text-white" aria-hidden="true">02</span>
            Soluções dos Trabalhos de Casa
          </h2>
          <div class="mt-4">
            @if (w.homeworkSolutions; as solutions) {
              <app-file-actions
                [label]="solutions.label"
                [url]="fileUrl(solutions.file)"
                [available]="summary()!.available.homeworkSolutions"
                (print)="print(solutions.file)"
              />
            } @else {
              <p class="font-hand text-2xl text-accent-purple">Sem soluções de TPC nesta semana.</p>
            }
          </div>
        </section>

        <section class="card-brutal min-w-0 p-5 sm:p-6" aria-labelledby="sec-extra">
          <h2 id="sec-extra" class="section-title">
            <span class="num bg-accent-purple text-white" aria-hidden="true">03</span>
            Exercícios Complementares
          </h2>
          <div class="mt-4">
            <app-file-actions
              [label]="w.extraExercises.label"
              [url]="fileUrl(w.extraExercises.file)"
              [available]="summary()!.available.extraExercises"
              (print)="print(w.extraExercises.file)"
            />
          </div>
        </section>

        <section class="card-brutal min-w-0 p-5 sm:p-6" aria-labelledby="sec-play">
          <h2 id="sec-play" class="section-title">
            <span class="num bg-accent-yellow text-ink" aria-hidden="true">04</span>
            Vamos Brincar!
          </h2>
          @if (w.activities.length === 0) {
            <p class="mt-4 text-xl">Ainda não há jogos nesta semana.</p>
          } @else {
            <ul class="mt-4 grid grid-cols-1 gap-4">
              @for (activity of w.activities; track activity.id) {
                <li>
                  <a
                    class="card-brutal flex min-h-14 items-center justify-between gap-3 bg-pastel-mint px-5 py-3 font-display text-xl font-bold"
                    [routerLink]="['/semanas', w.id, 'brincar', activity.id]"
                  >
                    {{ activity.title }}
                    <span aria-hidden="true">→</span>
                  </a>
                </li>
              }
            </ul>
          }
        </section>
      </div>
    }
  `,
  styles: `
    /* Narrow screens: badge above the title, smaller type, so no word is ever split.
       overflow-wrap: break-word only acts if a single word still cannot fit. */
    .section-title {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.5rem;
      min-width: 0;
      font-size: 1.5rem;
      line-height: 1.15;
      overflow-wrap: break-word;
    }
    @media (min-width: 640px) {
      .section-title {
        flex-direction: row;
        align-items: center;
        gap: 1rem;
        font-size: 1.75rem;
      }
    }
    .num {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 3rem;
      height: 3rem;
      border: 3px solid var(--color-ink);
      border-radius: 9999px;
      font-size: 1.25rem;
    }
  `,
})
export class WeekDetail {
  readonly weekId = input.required<string>();

  protected readonly content = inject(ContentService);
  private readonly title = inject(Title);

  protected readonly week = this.content.week(this.weekId);
  protected readonly summary = computed(() => this.content.index.value()?.weeks.find((w) => w.id === this.weekId()));
  protected readonly data = computed(() => (this.week.hasValue() ? this.week.value() : undefined));
  private readonly subject = computed(() =>
    this.content.index.value()?.subjects.find((s) => s.id === this.summary()?.subject),
  );
  protected readonly subjectLabel = computed(() => this.subject()?.label ?? this.summary()?.subject ?? '');
  protected readonly color = computed(() => subjectColor(this.subject()));
  protected readonly range = computed(() => {
    const s = this.summary();
    return s ? formatDateRange(s.startDate, s.endDate) : '';
  });

  /** Keeps the document title in sync with what the page shows. */
  private readonly syncTitle = effect(() => {
    if (this.content.index.isLoading() || this.week.isLoading()) return;
    this.title.setTitle(
      this.summary() && this.data() ? `${this.subjectLabel()} · ${this.range()}` : 'Semana não encontrada',
    );
  });

  protected fileUrl(file: string): string {
    return this.content.fileUrl(this.weekId(), file);
  }

  protected print(file: string): void {
    printPdf(this.fileUrl(file));
  }
}
