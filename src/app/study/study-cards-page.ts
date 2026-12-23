import { Component, computed, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ContentService } from '../content/content';
import { formatDateRange } from '../content/date-range';
import { subjectColor } from '../content/subject-style';

/** Route component of /semanas/:weekId/estudar: one open card per topic of the week. */
@Component({
  selector: 'app-study-cards-page',
  imports: [RouterLink],
  template: `
    <a [routerLink]="['/semanas', weekId()]" class="back-link">← Voltar à semana</a>

    @if (loading()) {
      <p class="mt-8 text-xl" role="status">A carregar…</p>
    } @else if (state() === 'no-week') {
      <section class="card-brutal mt-6 bg-pastel-yellow p-6" aria-labelledby="cards-error">
        <h1 id="cards-error" class="text-3xl">Não encontrámos esta semana</h1>
        <p class="mt-2 text-xl">Pode ser que o endereço esteja errado ou que a semana ainda não exista.</p>
        <a routerLink="/" class="btn-primary mt-5">Voltar ao início</a>
      </section>
    } @else if (state() === 'no-cards') {
      <section class="card-brutal mt-6 bg-pastel-yellow p-6" aria-labelledby="cards-error">
        <h1 id="cards-error" class="text-3xl">Ainda não há cartões de estudo</h1>
        <p class="mt-2 text-xl">Esta semana ainda não tem cartões de estudo. Volta cá mais tarde.</p>
        <a [routerLink]="['/semanas', weekId()]" class="btn-primary mt-5">Voltar à semana</a>
      </section>
    } @else {
      <header class="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 class="text-4xl sm:text-5xl">Cartões de estudo</h1>
        <span class="pill-tag" [style.background-color]="color()">{{ subjectLabel() }}</span>
      </header>
      <p class="mt-2 font-display text-xl font-bold">{{ range() }}</p>

      <div class="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        @for (card of cards(); track $index) {
          <article class="card-static flex min-w-0 flex-col overflow-hidden bg-paper" [attr.aria-labelledby]="'card-' + $index">
            <div class="flex items-center gap-3 border-b-[3px] border-ink px-4 py-3" [style.background-color]="color()">
              <span class="badge" aria-hidden="true">{{ $index + 1 }}</span>
              <h2 [id]="'card-' + $index" class="card-title">
                @if (card.icon) {
                  <span aria-hidden="true">{{ card.icon }}</span>
                }
                {{ card.topic }}
              </h2>
            </div>

            <div class="flex flex-1 flex-col gap-4 p-4 sm:p-5">
              <div class="space-y-2 text-xl">
                @for (paragraph of card.explanation; track $index) {
                  <p>{{ paragraph }}</p>
                }
              </div>

              <ul class="flex flex-wrap gap-2" aria-label="Exemplos">
                @for (example of card.examples; track $index) {
                  <li class="example">{{ example }}</li>
                }
              </ul>

              @if (card.parents; as parents) {
                <details class="parents mt-auto">
                  <summary>Para os pais</summary>
                  <div class="space-y-3 px-4 pt-3 pb-4 text-lg">
                    @if (parents.commonMistakes?.length) {
                      <div>
                        <h3 class="parents-title">Erros comuns</h3>
                        <ul class="mt-1 list-disc space-y-1 pl-6">
                          @for (mistake of parents.commonMistakes; track $index) {
                            <li>{{ mistake }}</li>
                          }
                        </ul>
                      </div>
                    }
                    @if (parents.howToCheck) {
                      <div>
                        <h3 class="parents-title">Como verificar</h3>
                        <p class="mt-1">{{ parents.howToCheck }}</p>
                      </div>
                    }
                    @if (parents.askTheChild) {
                      <div>
                        <h3 class="parents-title">Pergunta para fazer</h3>
                        <p class="mt-1">{{ parents.askTheChild }}</p>
                      </div>
                    }
                  </div>
                </details>
              }
            </div>
          </article>
        }
      </div>
    }
  `,
  styles: `
    /* Never split a word in a heading; overflow-wrap only acts if a single word cannot fit. */
    .card-title {
      min-width: 0;
      font-size: 1.5rem;
      line-height: 1.15;
      overflow-wrap: break-word;
      hyphens: none;
    }
    .badge {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 2.5rem;
      height: 2.5rem;
      border: 3px solid var(--color-ink);
      border-radius: 9999px;
      background-color: var(--color-paper);
      font-family: var(--font-display);
      font-size: 1.125rem;
      font-weight: 800;
    }
    .example {
      padding: 0.25rem 0.875rem;
      border: 2px solid var(--color-ink);
      border-radius: 9999px;
      background-color: var(--color-paper);
      font-size: 1.125rem;
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .parents {
      border: 2px solid var(--color-ink);
      border-radius: 1rem;
      background-color: var(--color-cream);
    }
    .parents summary {
      display: flex;
      align-items: center;
      min-height: 2.75rem;
      padding: 0.5rem 1rem;
      border-radius: 0.875rem;
      cursor: pointer;
      font-family: var(--font-display);
      font-size: 1.125rem;
      font-weight: 800;
    }
    .parents summary:focus-visible {
      outline: 3px solid var(--color-ink);
      outline-offset: 2px;
    }
    .parents-title {
      font-size: 1rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
  `,
})
export class StudyCardsPage {
  readonly weekId = input.required<string>();

  private readonly content = inject(ContentService);
  private readonly title = inject(Title);

  private readonly week = this.content.week(this.weekId);
  private readonly summary = computed(() => this.content.index.value()?.weeks.find((w) => w.id === this.weekId()));
  private readonly hasCards = computed(() => this.summary()?.available.studyCards === true);
  private readonly studyCards = this.content.studyCards(this.weekId, this.hasCards);
  private readonly subject = computed(() =>
    this.content.index.value()?.subjects.find((s) => s.id === this.summary()?.subject),
  );

  protected readonly cards = computed(() => (this.studyCards.hasValue() ? this.studyCards.value().cards : []));
  protected readonly subjectLabel = computed(() => this.subject()?.label ?? this.summary()?.subject ?? '');
  protected readonly color = computed(() => subjectColor(this.subject()));
  protected readonly range = computed(() => {
    const s = this.summary();
    return s ? formatDateRange(s.startDate, s.endDate) : '';
  });

  protected readonly loading = computed(
    () =>
      this.content.index.isLoading() ||
      (!!this.summary() && this.week.isLoading()) ||
      (this.hasCards() && this.studyCards.isLoading()),
  );

  protected readonly state = computed<'ok' | 'no-week' | 'no-cards'>(() => {
    if (!this.summary() || !this.week.hasValue()) return 'no-week';
    return Array.isArray(this.cards()) && this.cards().length > 0 ? 'ok' : 'no-cards';
  });

  /** Keeps the document title in sync with what the page shows. */
  private readonly syncTitle = effect(() => {
    if (this.loading()) return;
    const state = this.state();
    this.title.setTitle(
      state === 'no-week'
        ? 'Semana não encontrada'
        : state === 'no-cards'
          ? 'Sem cartões de estudo'
          : `Cartões de estudo · ${this.subjectLabel()} · ${this.range()}`,
    );
  });
}
