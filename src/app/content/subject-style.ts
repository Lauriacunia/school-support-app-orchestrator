import type { Subject } from './models';
import { PASTEL_BY_COLOR } from './subject-colors';


const ICON_BY_SUBJECT: Record<string, string> = {
  portugues: '📖',
  matematica: '🔢',
  'estudo-do-meio': '🌳',
};

/** CSS color value for the subject tint (band and pill). */
export function subjectColor(subject: Subject | undefined): string {
  return `var(--color-${(PASTEL_BY_COLOR as Record<string, string>)[subject?.color ?? ''] ?? 'pastel-lilac'})`;
}

/** Decorative emoji for the subject; always render it aria-hidden. */
export function subjectIcon(subject: Subject | undefined): string {
  return ICON_BY_SUBJECT[subject?.id ?? ''] ?? '⭐';
}
