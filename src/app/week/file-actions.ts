import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** File name plus Imprimir / Descarregar buttons; disabled with "Em preparação" when unavailable. */
@Component({
  selector: 'app-file-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="font-display text-lg font-bold wrap-anywhere">{{ label() }}</p>
    @if (!available()) {
      <p class="font-hand mt-1 text-2xl text-accent-purple">Em preparação</p>
    }
    <div class="mt-4 flex flex-wrap gap-4">
      <button type="button" class="btn-primary action" [disabled]="!available()" (click)="print.emit()">
        <span aria-hidden="true">🖨️</span> Imprimir
      </button>
      @if (available()) {
        <a class="btn-primary action" [href]="url()" [attr.download]="label()">
          <span aria-hidden="true">⬇️</span> Descarregar
        </a>
      } @else {
        <button type="button" class="btn-primary action" disabled>
          <span aria-hidden="true">⬇️</span> Descarregar
        </button>
      }
    </div>
  `,
  styles: `
    .action:disabled {
      cursor: not-allowed;
      opacity: 0.55;
      box-shadow: none;
      transform: none;
    }
  `,
})
export class FileActions {
  readonly label = input.required<string>();
  readonly url = input.required<string>();
  readonly available = input.required<boolean>();
  readonly print = output<void>();
}
