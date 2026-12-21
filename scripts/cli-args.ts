// Tiny shared helper for the content scripts' command-line flags.

/**
 * Value of `--name <value>`, or undefined when the flag is absent.
 * Throws when the flag is present without a value or followed by another flag.
 */
export function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const value = args[i + 1];
  if (value === undefined || value.startsWith('--') || value.trim() === '') {
    throw new Error(`${name} needs a value`);
  }
  return value;
}
