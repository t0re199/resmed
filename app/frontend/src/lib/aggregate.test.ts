import { describe, expect, it } from 'vitest';

import type { NightSummary } from '../api/types';
import { bucketNights, summarizeNights } from './aggregate';

const percentiles = { p50: null, p95: null, max: null };

function night(date: string, overrides: Partial<NightSummary> = {}): NightSummary {
  return {
    date,
    start: `${date}T22:00:00`,
    end: `${date}T22:00:00`,
    usageMinutes: 480,
    inBedMinutes: 500,
    sleepMinutes: 420,
    awakeMinutes: 60,
    maskOffMinutes: 20,
    sleepEfficiency: 0.84,
    awakenings: 2,
    maskOffCount: 1,
    sessions: 2,
    events: { obstructive: 4, central: 2, hypopnea: 2, unclassified: 0 },
    csrMinutes: 0,
    ahi: 1,
    oai: 0.5,
    cai: 0.25,
    hi: 0.25,
    uai: 0,
    deviceAhi: null,
    leak: { p50: 2, p95: 10, max: 30 },
    pressure: percentiles,
    respRate: percentiles,
    tidalVolume: percentiles,
    minuteVent: percentiles,
    flowLimitation: percentiles,
    snore: percentiles,
    settings: null,
    ...overrides,
  };
}

describe('summarizeNights', () => {
  it('returns null without nights', () => {
    expect(summarizeNights([], 7)).toBeNull();
  });

  it('averages per-night values, sums events, and computes AHI from totals', () => {
    const stats = summarizeNights(
      [
        night('2026-11-02', {
          usageMinutes: 360,
          events: { obstructive: 6, central: 0, hypopnea: 0, unclassified: 0 },
        }),
        night('2026-11-03', {
          usageMinutes: 120,
          sleepMinutes: 100,
          awakenings: 4,
          leak: { p50: 1, p95: null, max: 5 },
          events: { obstructive: 0, central: 1, hypopnea: 1, unclassified: 0 },
        }),
      ],
      7,
    );
    expect(stats).not.toBeNull();
    if (stats === null) {
      return;
    }
    expect(stats.nightsWithData).toBe(2);
    expect(stats.calendarNights).toBe(7);
    expect(stats.avgUsageMinutes).toBe(240);
    expect(stats.avgSleepMinutes).toBe(260);
    expect(stats.avgAwakenings).toBe(3);
    expect(stats.events).toEqual({ obstructive: 6, central: 1, hypopnea: 1, unclassified: 0 });
    expect(stats.totalEvents).toBe(8);
    // 8 events over 8 hours of use - not the mean of per-night AHIs (1 and 1).
    expect(stats.ahi).toBeCloseTo(1);
    // Null leak values are skipped rather than counted as zero.
    expect(stats.avgLeakP95).toBe(10);
    // Only the 6 h night is >= 4 h; compliance is relative to calendar nights.
    expect(stats.compliantNights).toBe(1);
    expect(stats.complianceRate).toBeCloseTo(1 / 7);
  });

  it('weights AHI by usage hours', () => {
    const stats = summarizeNights(
      [
        night('2026-11-02', {
          usageMinutes: 60,
          events: { obstructive: 10, central: 0, hypopnea: 0, unclassified: 0 },
        }),
        night('2026-11-03', {
          usageMinutes: 540,
          events: { obstructive: 0, central: 0, hypopnea: 0, unclassified: 0 },
        }),
      ],
      2,
    );
    expect(stats?.ahi).toBeCloseTo(1);
  });
});

describe('bucketNights', () => {
  const nights = [night('2026-10-30'), night('2026-11-02'), night('2026-11-03'), night('2026-11-08')];

  it('creates one bucket per calendar night, including empty nights', () => {
    const buckets = bucketNights(nights, { from: '2026-11-01', to: '2026-11-04' }, 'night');
    expect(buckets.map((bucket) => bucket.key)).toEqual(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04']);
    expect(buckets.map((bucket) => bucket.stats?.nightsWithData ?? 0)).toEqual([0, 1, 1, 0]);
  });

  it('groups by Monday-based weeks and clips the edge buckets to the range', () => {
    const buckets = bucketNights(nights, { from: '2026-10-30', to: '2026-11-08' }, 'week');
    expect(buckets.map((bucket) => bucket.key)).toEqual(['2026-10-26', '2026-11-02']);
    expect(buckets[0]?.range).toEqual({ from: '2026-10-30', to: '2026-11-01' });
    expect(buckets[0]?.stats?.calendarNights).toBe(3);
    expect(buckets[1]?.stats?.nightsWithData).toBe(3);
    expect(buckets[1]?.stats?.events.obstructive).toBe(12);
  });

  it('groups by calendar month', () => {
    const buckets = bucketNights(nights, { from: '2026-10-01', to: '2026-11-30' }, 'month');
    expect(buckets.map((bucket) => [bucket.key, bucket.nights.length])).toEqual([
      ['2026-10-01', 1],
      ['2026-11-01', 3],
    ]);
  });

  it('ignores nights outside the range', () => {
    const buckets = bucketNights(nights, { from: '2026-11-02', to: '2026-11-02' }, 'month');
    expect(buckets).toHaveLength(1);
    expect(buckets[0]?.nights.map((item) => item.date)).toEqual(['2026-11-02']);
  });
});
