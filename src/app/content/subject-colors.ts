// Single source of truth for the color names allowed in content/subjects.json.
// Shared by the app (subject-style.ts) and scripts/build-content-index.ts, so keep
// it free of imports: the script loads it with Node's type stripping.

/** Color name in subjects.json -> pastel token suffix (--color-<token> in src/styles.css). */
export const PASTEL_BY_COLOR = {
  pink: 'pastel-pink',
  yellow: 'pastel-yellow',
  green: 'pastel-mint',
  lilac: 'pastel-lilac',
} as const;

export const SUBJECT_COLOR_NAMES: readonly string[] = Object.keys(PASTEL_BY_COLOR);
