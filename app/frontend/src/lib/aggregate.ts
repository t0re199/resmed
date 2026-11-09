import { addDays, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek } from 'date-fns';

import type { EventCounts, NightSummary } from '../api/types';
import { EVENT_TYPES } from '../api/schemas';
import { type DateKey, parseDateKey, toDateKey } from './dates';
import { type DateRange, type Granularity, WEEK_OPTIONS, countNights, formatRange } from './period';

/** A night with at least 4 h of use counts as "compliant" (common insurer rule). */
export const COMPLIANCE_MINUTES = 240;

export interface PeriodStats {
  /** Calendar nights in the bucket/range (with or without data). */
  readonly calendarNights: number;
  readonly nightsWithData: number;
  readonly avgUsageMinutes: number;
  readonly avgInBedMinutes: number;
  readonly avgSleepMinutes: number;
  readonly avgAwakeMinutes: number;
  readonly avgMaskOffMinutes: number;
  readonly avgAwakenings: number;
  /** Total estimated sleep / total time in bed, 0..1. */
  readonly sleepEfficiency: number | null;
  /** Mean of per-night 95th-percentile leak (L/min). */
  readonly avgLeakP95: number | null;
  readonly events: EventCounts;
  readonly totalEvents: number;
  readonly totalUsageMinutes: number;
  /** Total events / total usage hours. Null when there was no usage. */
  readonly ahi: number | null;
  readonly compliantNights: number;
  /** Compliant nights / calendar nights, 0..1. */
  readonly complianceRate: number;
}

export interface Bucket {
  /** Bucket start date key (first night of the night/week/month). */
  readonly key: DateKey;
  /** First and last calendar night in the bucket, clipped to the requested range. */
  readonly range: DateRange;
  readonly granularity: Granularity;
  readonly nights: readonly NightSummary[];
  /** Null when no night in the bucket has data. */
  readonly stats: PeriodStats | null;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function mean(values: readonly number[]): number | null {
  return values.length === 0 ? null : sum(values) / values.length;
}

export function emptyEventCounts(): EventCounts {
  return { obstructive: 0, central: 0, hypopnea: 0, unclassified: 0 };
}

export function totalEventCount(events: EventCounts): number {
  return EVENT_TYPES.reduce((total, type) => total + events[type], 0);
}

export function summarizeNights(nights: readonly NightSummary[], calendarNights: number): PeriodStats | null {
  const count = nights.length;
  if (count === 0) {
    return null;
  }
  const events = emptyEventCounts();
  for (const night of nights) {
    for (const type of EVENT_TYPES) {
      events[type] += night.events[type];
    }
  }
  const totalUsageMinutes = sum(nights.map((night) => night.usageMinutes));
  const totalSleep = sum(nights.map((night) => night.sleepMinutes));
  const totalInBed = sum(nights.map((night) => night.inBedMinutes));
  const totalEvents = totalEventCount(events);
  const leakValues = nights.flatMap((night) => (night.leak.p95 === null ? [] : [night.leak.p95]));
  const compliantNights = nights.filter((night) => night.usageMinutes >= COMPLIANCE_MINUTES).length;
  const nightsInPeriod = Math.max(calendarNights, count);

  return {
    calendarNights: nightsInPeriod,
    nightsWithData: count,
    avgUsageMinutes: totalUsageMinutes / count,
    avgInBedMinutes: totalInBed / count,
    avgSleepMinutes: totalSleep / count,
    avgAwakeMinutes: sum(nights.map((night) => night.awakeMinutes)) / count,
    avgMaskOffMinutes: sum(nights.map((night) => night.maskOffMinutes)) / count,
    avgAwakenings: sum(nights.map((night) => night.awakenings)) / count,
    sleepEfficiency: totalInBed > 0 ? totalSleep / totalInBed : null,
    avgLeakP95: mean(leakValues),
    events,
    totalEvents,
    totalUsageMinutes,
    ahi: totalUsageMinutes > 0 ? totalEvents / (totalUsageMinutes / 60) : null,
    compliantNights,
    complianceRate: compliantNights / nightsInPeriod,
  };
}

function bucketStart(date: Date, granularity: Granularity): Date {
  switch (granularity) {
    case 'night':
      return date;
    case 'week':
      return startOfWeek(date, WEEK_OPTIONS);
    case 'month':
      return startOfMonth(date);
  }
}

function bucketEnd(start: Date, granularity: Granularity): Date {
  switch (granularity) {
    case 'night':
      return start;
    case 'week':
      return endOfWeek(start, WEEK_OPTIONS);
    case 'month':
      return endOfMonth(start);
  }
}

/**
 * Group nights into contiguous night/week/month buckets covering the whole range,
 * including buckets without data (stats = null) so gaps stay visible.
 */
export function bucketNights(
  nights: readonly NightSummary[],
  input: DateRange,
  granularity: Granularity,
): Bucket[] {
  const buckets: Bucket[] = [];
  const byKey = new Map<DateKey, NightSummary[]>();
  for (const night of nights) {
    if (night.date < input.from || night.date > input.to) {
      continue;
    }
    const key = toDateKey(bucketStart(parseDateKey(night.date), granularity));
    const existing = byKey.get(key);
    if (existing === undefined) {
      byKey.set(key, [night]);
    } else {
      existing.push(night);
    }
  }

  const last = parseDateKey(input.to);
  let start = bucketStart(parseDateKey(input.from), granularity);
  while (start <= last) {
    const key = toDateKey(start);
    const fromKey = key < input.from ? input.from : key;
    const endKey = toDateKey(bucketEnd(start, granularity));
    const toKey = endKey > input.to ? input.to : endKey;
    const bucketRange: DateRange = { from: fromKey, to: toKey };
    const bucketNightsList = byKey.get(key) ?? [];
    buckets.push({
      key,
      range: bucketRange,
      granularity,
      nights: bucketNightsList,
      stats: summarizeNights(bucketNightsList, countNights(bucketRange)),
    });
    start = addDays(bucketEnd(start, granularity), 1);
  }
  return buckets;
}

/** Axis label for a bucket. */
export function bucketAxisLabel(bucket: Bucket): string {
  const start = parseDateKey(bucket.key);
  switch (bucket.granularity) {
    case 'night':
      return format(start, 'd MMM');
    case 'week':
      return format(parseDateKey(bucket.range.from), 'd MMM');
    case 'month':
      return format(start, 'MMM yy');
  }
}

/** Long label for tooltips and tables. */
export function bucketLongLabel(bucket: Bucket): string {
  const start = parseDateKey(bucket.key);
  switch (bucket.granularity) {
    case 'night':
      return `Night of ${format(start, 'EEE d MMM yyyy')}`;
    case 'week':
      return `Week ${formatRange(bucket.range)}`;
    case 'month':
      return format(start, 'MMMM yyyy');
  }
}
