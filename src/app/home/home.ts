import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ContentService } from '../content/content.service';
import { formatDateRange } from '../content/date-range';
import type { Subject } from '../content/models';
import { subjectColor, subjectIcon } from '../content/subject-style';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="text-4xl sm:text-5xl">Olá!</h1>
    <p class="font-hand mt-1 text-3xl text-accent-purple">
      Escolhe uma semana e vamos estudar, treinar e brincar!
    </p>

    @if (content.index.isLoading()) {
      <p class="mt-8 text-xl" role="status">A carregar…</p>
    } @else if (content.index.error()) {
      <p class="mt-8 text-xl" role="alert">Não foi possível carregar as semanas. Tenta outra vez mais tarde.</p>
    } @else if (weeks().length === 0 && selected() === null) {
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
        @for (subject of subjectsWithWeeks(); track subject.id) {
          <li>
            <button
              type="button"
              class="pill-tag chip"
              [style.background-color]="selected() === subject.id ? color(subject) : 'var(--color-paper)'"
              [attr.aria-pressed]="selected() === subject.id"
              (click)="selected.set(subject.id)"
            >
              {{ subject.label }}
            </button>
          </li>
        }
      </ul>

      <ul class="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        @for (week of visibleWeeks(); track week.id) {
          @let subject = subjectById().get(week.subject);
          <li>
            <a
              class="card-brutal block overflow-hidden"
              [routerLink]="['/semanas', week.id]"
            >
              @if (subject?.image; as image) {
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
                [style.background-color]="color(subject)"
                aria-hidden="true"
              >
                {{ icon(subject) }}
              </span>
              }
              <span class="flex flex-col items-start gap-3 p-5">
                <span class="pill-tag" [style.background-color]="color(subject)">
                  {{ subject?.label ?? week.subject }}
                </span>
                <span class="font-display text-xl font-bold">{{ range(week.startDate, week.endDate) }}</span>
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
  protected readonly content = inject(ContentService);
  protected readonly selected = signal<string | null>(null);

  private readonly allWeeks = computed(() => this.content.index.value()?.weeks ?? []);
  protected readonly subjectById = computed(
    () => new Map((this.content.index.value()?.subjects ?? []).map((s) => [s.id, s])),
  );
  protected readonly weeks = this.allWeeks;
  protected readonly subjectsWithWeeks = computed(() => {
    const used = new Set(this.allWeeks().map((w) => w.subject));
    return (this.content.index.value()?.subjects ?? []).filter((s) => used.has(s.id));
  });
  protected readonly visibleWeeks = computed(() => {
    const id = this.selected();
    return id === null ? this.allWeeks() : this.allWeeks().filter((w) => w.subject === id);
  });

  protected color(subject: Subject | undefined): string {
    return subjectColor(subject);
  }
  protected icon(subject: Subject | undefined): string {
    return subjectIcon(subject);
  }
  protected range(start: string, end: string): string {
    return formatDateRange(start, end);
  }
}
