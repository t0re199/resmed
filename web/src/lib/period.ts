import {
  type Day,
  addDays,
  addMonths,
  addYears,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isSameMonth,
  isSameYear,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
} from 'date-fns';

import { type DateKey, isDateKey, parseDateKey, toDateKey } from './dates';

export const WEEK_OPTIONS: { readonly weekStartsOn: Day } = { weekStartsOn: 1 };

export interface DateRange {
  readonly from: DateKey;
  readonly to: DateKey;
}

/** What the data covers; presets are anchored to the most recent night with data. */
export interface DataBounds {
  readonly firstNight: DateKey;
  readonly lastNight: DateKey;
  /** Night keys with data, ascending. */
  readonly nights: readonly DateKey[];
}

interface PresetDefinition {
  readonly id: string;
  readonly label: string;
}

export const PRESETS = [
  { id: 'last-night', label: 'Last night' },
  { id: 'this-week', label: 'This week' },
  { id: 'last-week', label: 'Last week' },
  { id: 'last-30', label: 'Last 30 days' },
  { id: 'this-month', label: 'This month' },
  { id: 'last-month', label: 'Last month' },
  { id: 'last-3-months', label: 'Last 3 months' },
  { id: 'this-year', label: 'This year' },
  { id: 'all', label: 'All' },
] as const satisfies readonly PresetDefinition[];

export type PresetId = (typeof PRESETS)[number]['id'];

export const GRANULARITIES = ['night', 'week', 'month'] as const;
export type Granularity = (typeof GRANULARITIES)[number];

export type PeriodSelection =
  | { readonly kind: 'preset'; readonly preset: PresetId }
  | { readonly kind: 'custom'; readonly range: DateRange };

export const DEFAULT_SELECTION: PeriodSelection = { kind: 'preset', preset: 'last-30' };

export function isPresetId(value: string): value is PresetId {
  return PRESETS.some((preset) => preset.id === value);
}

export function isGranularity(value: string): value is Granularity {
  return GRANULARITIES.some((granularity) => granularity === value);
}

export function presetLabel(id: PresetId): string {
  return PRESETS.find((preset) => preset.id === id)?.label ?? id;
}

function range(from: Date, to: Date): DateRange {
  return { from: toDateKey(from), to: toDateKey(to) };
}

/**
 * The nominal (unclamped) range of a preset. "This month" is the whole calendar
 * month even if data stops part-way through it, so shifting by one period lands
 * on whole months.
 */
export function resolvePreset(preset: PresetId, bounds: DataBounds): DateRange {
  const anchor = parseDateKey(bounds.lastNight);
  const weekOptions = WEEK_OPTIONS;
  switch (preset) {
    case 'last-night':
      return { from: bounds.lastNight, to: bounds.lastNight };
    case 'this-week':
      return range(startOfWeek(anchor, weekOptions), endOfWeek(anchor, weekOptions));
    case 'last-week': {
      const previous = addDays(anchor, -7);
      return range(startOfWeek(previous, weekOptions), endOfWeek(previous, weekOptions));
    }
    case 'last-30':
      return range(addDays(anchor, -29), anchor);
    case 'this-month':
      return range(startOfMonth(anchor), endOfMonth(anchor));
    case 'last-month': {
      const previous = subMonths(anchor, 1);
      return range(startOfMonth(previous), endOfMonth(previous));
    }
    case 'last-3-months':
      return range(addDays(subMonths(anchor, 3), 1), anchor);
    case 'this-year':
      return range(startOfYear(anchor), endOfYear(anchor));
    case 'all':
      return { from: bounds.firstNight, to: bounds.lastNight };
  }
}

export function selectionRange(selection: PeriodSelection, bounds: DataBounds): DateRange {
  return selection.kind === 'preset' ? resolvePreset(selection.preset, bounds) : selection.range;
}

/** Intersect a range with the data bounds; null when they do not overlap. */
export function clampRange(input: DateRange, bounds: DataBounds): DateRange | null {
  const from = input.from > bounds.firstNight ? input.from : bounds.firstNight;
  const to = input.to < bounds.lastNight ? input.to : bounds.lastNight;
  return from <= to ? { from, to } : null;
}

/** Number of calendar nights in an inclusive range. */
export function countNights(input: DateRange): number {
  return differenceInCalendarDays(parseDateKey(input.to), parseDateKey(input.from)) + 1;
}

export function defaultGranularity(input: DateRange): Granularity {
  const nights = countNights(input);
  if (nights <= 92) {
    return 'night';
  }
  if (nights <= 400) {
    return 'week';
  }
  return 'month';
}

function isWholeYears(from: Date, to: Date): boolean {
  return (
    from.getMonth() === 0 && from.getDate() === 1 && to.getMonth() === 11 && to.getDate() === 31
  );
}

function isWholeMonths(from: Date, to: Date): boolean {
  return from.getDate() === 1 && toDateKey(endOfMonth(to)) === toDateKey(to);
}

/** Shift a range by its own length, keeping calendar alignment (whole months/years). */
export function shiftNominalRange(input: DateRange, direction: -1 | 1): DateRange {
  const from = parseDateKey(input.from);
  const to = parseDateKey(input.to);
  if (isWholeYears(from, to)) {
    const years = to.getFullYear() - from.getFullYear() + 1;
    const nextFrom = addYears(from, years * direction);
    return range(nextFrom, endOfYear(addYears(nextFrom, years - 1)));
  }
  if (isWholeMonths(from, to)) {
    const months = differenceInCalendarMonths(to, from) + 1;
    const nextFrom = addMonths(from, months * direction);
    return range(nextFrom, endOfMonth(addMonths(nextFrom, months - 1)));
  }
  const days = countNights(input) * direction;
  return range(addDays(from, days), addDays(to, days));
}

function adjacentNight(nights: readonly DateKey[], date: DateKey, direction: -1 | 1): DateKey | null {
  if (direction === 1) {
    return nights.find((night) => night > date) ?? null;
  }
  return nights.findLast((night) => night < date) ?? null;
}

/**
 * The range one period before/after. A single night jumps to the adjacent night
 * that has data. Returns null when the shifted range has no overlap with the data.
 */
export function shiftRange(input: DateRange, direction: -1 | 1, bounds: DataBounds): DateRange | null {
  if (input.from === input.to) {
    const night = adjacentNight(bounds.nights, input.from, direction);
    return night === null ? null : { from: night, to: night };
  }
  const shifted = shiftNominalRange(input, direction);
  return clampRange(shifted, bounds) === null ? null : shifted;
}

/** Which preset (if any) currently resolves to exactly this range. */
export function matchPreset(input: DateRange, bounds: DataBounds): PresetId | null {
  const match = PRESETS.find((preset) => {
    const resolved = resolvePreset(preset.id, bounds);
    return resolved.from === input.from && resolved.to === input.to;
  });
  return match?.id ?? null;
}

/** "3–9 Nov 2026", "28 Oct – 3 Nov 2026", "1 Dec 2025 – 4 Jan 2026" */
export function formatRange(input: DateRange): string {
  const from = parseDateKey(input.from);
  const to = parseDateKey(input.to);
  if (input.from === input.to) {
    return format(from, 'EEE d MMM yyyy');
  }
  if (isSameMonth(from, to)) {
    return `${format(from, 'd')}–${format(to, 'd MMM yyyy')}`;
  }
  if (isSameYear(from, to)) {
    return `${format(from, 'd MMM')} – ${format(to, 'd MMM yyyy')}`;
  }
  return `${format(from, 'd MMM yyyy')} – ${format(to, 'd MMM yyyy')}`;
}

// ---------------------------------------------------------------------------
// URL query params: ?p=last-30&g=week  or  ?from=2025-01-01&to=2025-01-31&g=night

export interface PeriodParams {
  readonly selection: PeriodSelection;
  /** Explicit granularity from the URL; null = derive from range length. */
  readonly granularity: Granularity | null;
}

export function parsePeriodParams(params: URLSearchParams): PeriodParams {
  const granularityParam = params.get('g');
  const granularity = granularityParam !== null && isGranularity(granularityParam) ? granularityParam : null;

  const from = params.get('from');
  const to = params.get('to');
  if (from !== null && to !== null && isDateKey(from) && isDateKey(to)) {
    const ordered = from <= to ? { from, to } : { from: to, to: from };
    return { selection: { kind: 'custom', range: ordered }, granularity };
  }

  const preset = params.get('p');
  if (preset !== null && isPresetId(preset)) {
    return { selection: { kind: 'preset', preset }, granularity };
  }
  return { selection: DEFAULT_SELECTION, granularity };
}

export function periodToParams(period: PeriodParams): URLSearchParams {
  const params = new URLSearchParams();
  if (period.selection.kind === 'preset') {
    params.set('p', period.selection.preset);
  } else {
    params.set('from', period.selection.range.from);
    params.set('to', period.selection.range.to);
  }
  if (period.granularity !== null) {
    params.set('g', period.granularity);
  }
  return params;
}
