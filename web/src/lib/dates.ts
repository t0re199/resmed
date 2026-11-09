import { TZDate } from '@date-fns/tz';
import { format, isValid, parse } from 'date-fns';

/** "YYYY-MM-DD" night key (the evening the night starts). */
export type DateKey = string;

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: string): boolean {
  if (!DATE_KEY_PATTERN.test(value)) {
    return false;
  }
  return isValid(parse(value, 'yyyy-MM-dd', new Date(2000, 0, 1)));
}

/** Parse a "YYYY-MM-DD" key as local midnight. */
export function parseDateKey(key: DateKey): Date {
  return parse(key, 'yyyy-MM-dd', new Date(2000, 0, 1));
}

export function toDateKey(date: Date): DateKey {
  return format(date, 'yyyy-MM-dd');
}

/*
 * API timestamps are UTC instants ("2025-07-09T20:27:45Z"); the backend already
 * corrected the machine's fixed-offset clock (it ignores DST). We display them in
 * the machine's time zone (Meta.timeZone), not the browser's, so the times match
 * what happened at home even when viewed from elsewhere. All arithmetic is done on
 * epoch milliseconds, which are continuous across DST changes.
 */

let displayTimeZone = 'UTC';

/** Set once from Meta.timeZone, before any timestamp is formatted. */
export function setDisplayTimeZone(zone: string): void {
  displayTimeZone = zone;
}

export function getDisplayTimeZone(): string {
  return displayTimeZone;
}

/** API timestamp (ISO with Z) -> epoch milliseconds. */
export function timestampMs(iso: string): number {
  return Date.parse(iso);
}

/** Epoch milliseconds -> API timestamp (UTC ISO, second precision). */
export function toApiIso(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}

/** Epoch ms of a wall-clock time on a night-key date, in the machine's time zone. */
export function localTimeMs(key: DateKey, hours: number, minutes = 0): number {
  const [year = 1970, month = 1, day = 1] = key.split('-').map(Number);
  return new TZDate(year, month - 1, day, hours, minutes, 0, displayTimeZone).getTime();
}

/** Format an instant (ISO or epoch ms) in the machine's time zone with a date-fns pattern. */
export function formatDeviceTime(value: string | number, pattern: string): string {
  const ms = typeof value === 'string' ? timestampMs(value) : value;
  return format(new TZDate(ms, displayTimeZone), pattern);
}

export function formatClock(value: string | number): string {
  return formatDeviceTime(value, 'HH:mm');
}

export function formatClockSeconds(value: string | number): string {
  return formatDeviceTime(value, 'HH:mm:ss');
}

/** "7 h 05 min", "45 min" */
export function formatDuration(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) {
    return '—';
  }
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours === 0) {
    return `${mins} min`;
  }
  return `${hours} h ${String(mins).padStart(2, '0')} min`;
}

/** Compact "7:05" style for axis ticks / tables. */
export function formatHoursShort(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) {
    return '—';
  }
  const rounded = Math.round(minutes);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
}

export function formatNightLong(key: DateKey): string {
  return format(parseDateKey(key), 'EEEE d MMMM yyyy');
}

export function formatNightShort(key: DateKey): string {
  return format(parseDateKey(key), 'EEE d MMM');
}

export function formatDayMonthYear(key: DateKey): string {
  return format(parseDateKey(key), 'd MMM yyyy');
}
