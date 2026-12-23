import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ContentService } from '../content/content';
import { formatDateRange } from '../content/date-range';
import { subjectColor, subjectIcon } from '../content/subject-style';

/** Grade and school year shown above the home heading. Update once a year. */
export const SCHOOL_YEAR_LABEL = '3.º ano · Ano letivo 2026/2027';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  template: `
    <div class="mb-5 flex justify-end">
      <p class="pill-tag max-w-full bg-pastel-yellow text-base" data-testid="school-year">
        {{ schoolYearLabel }}
      </p>
    </div>
    <h1 class="text-4xl sm:text-5xl">Olá!</h1>
    <p class="font-hand mt-1 text-3xl text-accent-purple">
      Escolhe uma semana e vamos estudar, treinar e brincar!
    </p>

    @if (content.index.isLoading()) {
      <p class="mt-8 text-xl" role="status">A carregar…</p>
    } @else if (content.index.error()) {
      <p class="mt-8 text-xl" role="alert">Não foi possível carregar as semanas. Tenta outra vez mais tarde.</p>
    } @else if (allWeeks().length === 0 && selected() === null) {
      <p class="card-brutal mt-8 bg-pastel-yellow p-6 text-xl" role="status">
        Ainda não há semanas. Volta em breve!
      </p>
    } @else {
      <ul class="mt-8 flex flex-wrap gap-3" aria-label="Filtrar por disciplina">
        <li>
          <button
            type="button"
            class="pill-tag chip"
            [style.background-color]="selected() === null ? 'var(--color-accent-yellow)' : 'var(--color-paper)'"
            [attr.aria-pressed]="selected() === null"
            (click)="selected.set(null)"
          >
            Todas
          </button>
        </li>
        @for (chip of subjectChips(); track chip.id) {
          <li>
            <button
              type="button"
              class="pill-tag chip"
              [style.background-color]="selected() === chip.id ? chip.color : 'var(--color-paper)'"
              [attr.aria-pressed]="selected() === chip.id"
              (click)="selected.set(chip.id)"
            >
              {{ chip.label }}
            </button>
          </li>
        }
      </ul>

      <ul class="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        @for (card of cards(); track card.id) {
          <li>
            <a
              class="card-brutal block overflow-hidden"
              [routerLink]="['/semanas', card.id]"
            >
              @if (card.image; as image) {
                <img
                  class="block aspect-[850/210] w-full border-b-[3px] border-ink object-cover"
                  [src]="image"
                  width="850"
                  height="210"
                  alt=""
                  [attr.loading]="$index < 2 ? null : 'lazy'"
                />
              } @else {
              <span
                class="flex h-24 items-center justify-center border-b-[3px] border-ink text-5xl"
                [style.background-color]="card.color"
                aria-hidden="true"
              >
                {{ card.icon }}
              </span>
              }
              <span class="flex flex-col items-start gap-3 p-5">
                <span class="pill-tag" [style.background-color]="card.color">
                  {{ card.label }}
                </span>
                <span class="font-display text-xl font-bold">{{ card.range }}</span>
              </span>
            </a>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .chip {
      min-height: 2.75rem;
      cursor: pointer;
      font-size: 1rem;
      padding-inline: 1.25rem;
    }
    .chip[aria-pressed='true'] {
      box-shadow: var(--shadow-hard-sm);
    }
  `,
})
export class Home {
  protected readonly schoolYearLabel = SCHOOL_YEAR_LABEL;
  protected readonly content = inject(ContentService);
  protected readonly selected = signal<string | null>(null);

  protected readonly allWeeks = computed(() => this.content.index.value()?.weeks ?? []);
  private readonly subjects = computed(() => this.content.index.value()?.subjects ?? []);
  private readonly subjectById = computed(() => new Map(this.subjects().map((s) => [s.id, s])));
  protected readonly subjectChips = computed(() => {
    const used = new Set(this.allWeeks().map((w) => w.subject));
    return this.subjects()
      .filter((s) => used.has(s.id))
      .map((s) => ({ id: s.id, label: s.label, color: subjectColor(s) }));
  });
  /** One ready-to-render card per visible week, so the template does no formatting work. */
  protected readonly cards = computed(() => {
    const id = this.selected();
    const weeks = id === null ? this.allWeeks() : this.allWeeks().filter((w) => w.subject === id);
    return weeks.map((week) => {
      const subject = this.subjectById().get(week.subject);
      return {
        id: week.id,
        image: subject?.image,
        color: subjectColor(subject),
        icon: subjectIcon(subject),
        label: subject?.label ?? week.subject,
        range: formatDateRange(week.startDate, week.endDate),
      };
    });
  });
}
