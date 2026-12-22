import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type Shape = 'triangle' | 'diamond' | 'circle' | 'square';

/** Decorative answer shape (color is never the only cue). */
@Component({
  selector: 'app-shape-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', style: 'display: inline-flex; flex: none' },
  template: `
    <svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor">
      @switch (shape()) {
        @case ('triangle') {
          <polygon points="12,3 22,21 2,21" />
        }
        @case ('diamond') {
          <polygon points="12,2 22,12 12,22 2,12" />
        }
        @case ('circle') {
          <circle cx="12" cy="12" r="10" />
        }
        @default {
          <rect x="3" y="3" width="18" height="18" rx="2" />
        }
      }
    </svg>
  `,
})
export class ShapeIcon {
  readonly shape = input.required<Shape>();
}
