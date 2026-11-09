import { describe, expect, it } from 'vitest';

import { formatClock, formatClockSeconds, localTimeMs, setDisplayTimeZone, timestampMs, toApiIso } from './dates';

describe('timestamps', () => {
  setDisplayTimeZone('Europe/Berlin');

  it('formats UTC instants in the machine time zone, with DST', () => {
    expect(formatClock('2025-07-09T20:27:45Z')).toBe('22:27'); // CEST, +2
    expect(formatClock('2025-01-09T20:27:45Z')).toBe('21:27'); // CET, +1
  });

  it('measures real elapsed time across the autumn DST change', () => {
    // 22:30 CEST -> 05:00 CET is 7.5 real hours.
    const elapsedH = (timestampMs('2025-10-26T04:00:00Z') - timestampMs('2025-10-25T20:30:00Z')) / 3_600_000;
    expect(elapsedH).toBe(7.5);
  });

  it('resolves local wall-clock times on a night date', () => {
    expect(toApiIso(localTimeMs('2025-07-09', 18))).toBe('2025-07-09T16:00:00Z');
    expect(toApiIso(localTimeMs('2025-01-09', 18))).toBe('2025-01-09T17:00:00Z');
  });

  it('round-trips through the API format', () => {
    const iso = '2026-11-08T22:07:05Z';
    expect(toApiIso(timestampMs(iso))).toBe(iso);
    expect(formatClockSeconds(iso)).toBe('23:07:05');
  });
});
