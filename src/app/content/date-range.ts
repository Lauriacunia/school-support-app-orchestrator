const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function parse(iso: string): { day: number; month: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new Error(`Invalid date "${iso}", expected YYYY-MM-DD`);
  return { day: Number(match[3]), month: Number(match[2]) - 1 };
}

/**
 * Formats a date range in pt-PT with abbreviated months and no year:
 * "21 – 25 set", "28 set – 2 out", "18 dez – 4 jan".
 * Parses the string directly, so there is no timezone shift.
 */
export function formatDateRange(startDate: string, endDate: string): string {
  const start = parse(startDate);
  const end = parse(endDate);
  if (start.month === end.month && start.day === end.day) {
    return `${start.day} ${MONTHS[start.month]}`;
  }
  if (start.month === end.month) {
    return `${start.day} – ${end.day} ${MONTHS[end.month]}`;
  }
  return `${start.day} ${MONTHS[start.month]} – ${end.day} ${MONTHS[end.month]}`;
}
