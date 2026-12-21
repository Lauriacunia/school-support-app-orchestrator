import { formatDateRange } from './date-range';

describe('formatDateRange', () => {
  it('collapses the month when both dates share it', () => {
    expect(formatDateRange('2026-09-21', '2026-09-25')).toBe('21 – 25 set');
  });

  it('shows both months when they differ', () => {
    expect(formatDateRange('2026-09-28', '2026-10-02')).toBe('28 set – 2 out');
  });

  it('handles ranges across the new year without the year', () => {
    expect(formatDateRange('2026-12-18', '2027-01-04')).toBe('18 dez – 4 jan');
  });

  it('handles a single day', () => {
    expect(formatDateRange('2026-03-05', '2026-03-05')).toBe('5 mar');
  });

  it('does not depend on the timezone', () => {
    // Midnight UTC would be the previous day in negative offsets if parsed as a Date.
    expect(formatDateRange('2026-01-01', '2026-01-02')).toBe('1 – 2 jan');
  });

  it('rejects malformed input', () => {
    expect(() => formatDateRange('21/09/2026', '2026-09-25')).toThrow();
  });
});
