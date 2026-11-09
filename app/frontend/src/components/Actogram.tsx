import { addDays } from 'date-fns';
import { type ReactElement, useMemo } from 'react';

import { EVENT_TYPES, SLEEP_STATES } from '../api/schemas';
import type { EventType, NightDetail, NightSummary, SleepState } from '../api/types';
import { Chart, type ChartEventHandler } from '../charts/Chart';
import type { ChartOption } from '../charts/echarts';
import { type ChartPalette, EVENT_LABELS, SLEEP_LABELS } from '../charts/palette';
import { readDataIndex, readSeriesId } from '../charts/params';
import { axisLineStyle, baseTooltip, splitLineStyle, tooltipRow, tooltipTitle } from '../charts/theme';
import {
  type DateKey,
  formatClock,
  formatDuration,
  formatNightShort,
  localTimeMs,
  parseDateKey,
  timestampMs,
  toDateKey,
} from '../lib/dates';
import type { DateRange } from '../lib/period';
import { ChartCard, Legend, type LegendEntry } from './ChartCard';
import { InfoTip } from './InfoTip';
import { NightsTable } from './NightsTable';

/** The x axis starts at 18:00 on the night's date. */
const AXIS_START_HOUR = 18;
const DEFAULT_SPAN_MINUTES = 18 * 60;

/** Usage bins for the fallback (no detail) coloring. */
const USAGE_BINS: readonly { readonly maxHours: number; readonly label: string }[] = [
  { maxHours: 2, label: 'under 2 h' },
  { maxHours: 4, label: '2–4 h' },
  { maxHours: 6, label: '4–6 h' },
  { maxHours: 8, label: '6–8 h' },
  { maxHours: Number.POSITIVE_INFINITY, label: '8 h or more' },
];

function usageColor(palette: ChartPalette, usageMinutes: number): string {
  const index = USAGE_BINS.findIndex((bin) => usageMinutes / 60 < bin.maxHours);
  return palette.sequential[1 + (index === -1 ? USAGE_BINS.length - 1 : index)] ?? palette.accent;
}

interface Segment {
  readonly row: number;
  readonly date: DateKey;
  readonly startMin: number;
  readonly endMin: number;
  readonly start: string;
  readonly end: string;
  /** Null in fallback mode (start→end of the night, colored by usage). */
  readonly state: SleepState | null;
  readonly color: string;
}

interface Tick {
  readonly row: number;
  readonly date: DateKey;
  readonly minute: number;
  readonly time: string;
  readonly durationSec: number | null;
}

interface ActogramData {
  readonly dates: readonly DateKey[];
  readonly segments: readonly Segment[];
  readonly ticks: Readonly<Record<EventType, readonly Tick[]>>;
  readonly minMinute: number;
  readonly maxMinute: number;
  readonly usesDetail: boolean;
}

function minutesFromAxisStart(date: DateKey, iso: string): number {
  // Elapsed minutes since 18:00 local time on the night's date (DST-safe).
  return (timestampMs(iso) - localTimeMs(date, AXIS_START_HOUR)) / 60_000;
}

function buildData(
  nights: readonly NightSummary[],
  range: DateRange,
  details: ReadonlyMap<DateKey, NightDetail> | null,
  palette: ChartPalette,
): ActogramData {
  const dates: DateKey[] = [];
  for (let day = parseDateKey(range.from); toDateKey(day) <= range.to; day = addDays(day, 1)) {
    dates.push(toDateKey(day));
  }
  const rowOf = new Map(dates.map((date, index) => [date, index]));
  const segments: Segment[] = [];
  const ticks: Record<EventType, Tick[]> = { obstructive: [], central: [], hypopnea: [], unclassified: [] };
  let minMinute = 0;
  let maxMinute = DEFAULT_SPAN_MINUTES;
  let usesDetail = false;

  for (const night of nights) {
    const row = rowOf.get(night.date);
    if (row === undefined) {
      continue;
    }
    const detail = details?.get(night.date);
    const intervals =
      detail === undefined
        ? [{ start: night.start, end: night.end, state: null, color: usageColor(palette, night.usageMinutes) }]
        : detail.hypnogram.map((part) => ({ ...part, color: palette.sleep[part.state] }));
    if (detail !== undefined) {
      usesDetail = true;
      for (const event of detail.events) {
        ticks[event.type].push({
          row,
          date: night.date,
          minute: minutesFromAxisStart(night.date, event.time),
          time: event.time,
          durationSec: event.durationSec,
        });
      }
    }
    for (const interval of intervals) {
      const startMin = minutesFromAxisStart(night.date, interval.start);
      const endMin = minutesFromAxisStart(night.date, interval.end);
      minMinute = Math.min(minMinute, startMin);
      maxMinute = Math.max(maxMinute, endMin);
      segments.push({ row, date: night.date, startMin, endMin, ...interval });
    }
  }
  return {
    dates,
    segments,
    ticks,
    minMinute: Math.floor(minMinute / 60) * 60,
    maxMinute: Math.ceil(maxMinute / 60) * 60,
    usesDetail,
  };
}

function clockAt(minute: number): string {
  const total = (((AXIS_START_HOUR * 60 + Math.round(minute)) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function toNumber(value: unknown): number {
  return typeof value === 'number' ? value : Number.NaN;
}

function buildOption(data: ActogramData, palette: ChartPalette, rowHeight: number): ChartOption {
  const axisStyle = axisLineStyle(palette);
  const barHeight = Math.max(6, rowHeight * 0.62);
  return {
    animation: false,
    aria: { enabled: true },
    grid: { left: 92, right: 16, top: 8, bottom: 28, outerBoundsMode: 'none' },
    xAxis: {
      type: 'value',
      min: data.minMinute,
      max: data.maxMinute,
      interval: 120,
      ...axisStyle,
      axisLabel: { ...axisStyle.axisLabel, formatter: (value: number) => clockAt(value) },
      splitLine: splitLineStyle(palette),
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: [...data.dates],
      triggerEvent: true,
      ...axisStyle,
      axisLabel: {
        ...axisStyle.axisLabel,
        interval: rowHeight < 14 ? 'auto' : 0,
        formatter: (value: string) => formatNightShort(value),
      },
      splitLine: { show: false },
    },
    tooltip: {
      ...baseTooltip(palette),
      trigger: 'item',
      formatter: (params: unknown) => {
        const index = readDataIndex(params);
        const seriesId = readSeriesId(params);
        if (index === null || seriesId === null) {
          return '';
        }
        if (seriesId === 'segments') {
          const segment = data.segments[index];
          if (segment === undefined) {
            return '';
          }
          const label = segment.state === null ? 'Mask on → mask off' : SLEEP_LABELS[segment.state];
          return `${tooltipTitle(`Night of ${formatNightShort(segment.date)}`)}${tooltipRow(
            segment.color,
            `${label}, ${formatClock(segment.start)}–${formatClock(segment.end)}`,
            formatDuration(segment.endMin - segment.startMin),
          )}`;
        }
        const type = EVENT_TYPES.find((candidate) => candidate === seriesId);
        const tick = type === undefined ? undefined : data.ticks[type][index];
        if (type === undefined || tick === undefined) {
          return '';
        }
        const duration = tick.durationSec === null ? '' : ` · ${Math.round(tick.durationSec)} s`;
        return `${tooltipTitle(`Night of ${formatNightShort(tick.date)}`)}${tooltipRow(
          palette.events[type],
          `${EVENT_LABELS[type]}${duration}`,
          formatClock(tick.time),
        )}`;
      },
    },
    series: [
      {
        id: 'segments',
        type: 'custom',
        clip: true,
        encode: { x: [1, 2], y: 0 },
        data: data.segments.map((segment) => ({
          value: [segment.row, segment.startMin, segment.endMin],
          itemStyle: { color: segment.color },
        })),
        renderItem: (_params, api) => {
          const row = toNumber(api.value(0));
          const start = api.coord([toNumber(api.value(1)), row]);
          const end = api.coord([toNumber(api.value(2)), row]);
          const x0 = start[0] ?? 0;
          const x1 = end[0] ?? 0;
          const y = start[1] ?? 0;
          const fill = api.visual('color');
          return {
            type: 'rect',
            shape: { x: x0, y: y - barHeight / 2, width: Math.max(1, x1 - x0), height: barHeight, r: 2 },
            style: { fill: typeof fill === 'string' ? fill : palette.accent },
          };
        },
      },
      ...EVENT_TYPES.map((type) => ({
        id: type,
        name: EVENT_LABELS[type],
        type: 'scatter' as const,
        symbol: 'rect',
        symbolSize: [3, Math.max(6, barHeight)],
        itemStyle: { color: palette.events[type], borderColor: palette.surface, borderWidth: 0.5 },
        data: data.ticks[type].map((tick) => [tick.minute, tick.row]),
        z: 3,
      })),
    ],
  };
}

interface ActogramProps {
  readonly nights: readonly NightSummary[];
  readonly range: DateRange;
  /** Per-night details; null when the range is too long to load them. */
  readonly details: ReadonlyMap<DateKey, NightDetail> | null;
  readonly detailsLoading: boolean;
  readonly palette: ChartPalette;
  readonly stale: boolean;
  readonly linkState: unknown;
  readonly onSelectNight: (date: DateKey) => void;
}

/** One row per night from 18:00 to noon: when he went to bed, slept, woke and got up. */
export function Actogram({
  nights,
  range,
  details,
  detailsLoading,
  palette,
  stale,
  linkState,
  onSelectNight,
}: ActogramProps): ReactElement {
  const data = useMemo(() => buildData(nights, range, details, palette), [nights, range, details, palette]);
  const rowHeight = Math.max(9, Math.min(26, 640 / Math.max(1, data.dates.length)));
  const option = useMemo(() => buildOption(data, palette, rowHeight), [data, palette, rowHeight]);
  const height = Math.round(data.dates.length * rowHeight + 40);

  const onEvents = useMemo<Record<string, ChartEventHandler>>(
    () => ({
      click: (params: unknown) => {
        if (typeof params !== 'object' || params === null) {
          return;
        }
        if ('componentType' in params && params.componentType === 'yAxis' && 'value' in params) {
          const value = params.value;
          if (typeof value === 'string') {
            onSelectNight(value);
          }
          return;
        }
        const index = readDataIndex(params);
        const seriesId = readSeriesId(params);
        if (index === null || seriesId === null) {
          return;
        }
        if (seriesId === 'segments') {
          const segment = data.segments[index];
          if (segment !== undefined) {
            onSelectNight(segment.date);
          }
          return;
        }
        const type = EVENT_TYPES.find((candidate) => candidate === seriesId);
        const tick = type === undefined ? undefined : data.ticks[type][index];
        if (tick !== undefined) {
          onSelectNight(tick.date);
        }
      },
    }),
    [data, onSelectNight],
  );

  const legend: LegendEntry[] = data.usesDetail
    ? [
        ...SLEEP_STATES.map((state) => ({ key: state, label: SLEEP_LABELS[state], color: palette.sleep[state] })),
        ...EVENT_TYPES.map((type) => ({
          key: type,
          label: EVENT_LABELS[type],
          color: palette.events[type],
          shape: 'line' as const,
        })),
      ]
    : USAGE_BINS.map((bin, index) => ({
        key: bin.label,
        label: `Used ${bin.label}`,
        color: palette.sequential[1 + index] ?? palette.accent,
      }));

  let subtitle = 'Each row is one night, from 18:00 to the next day. Click a night for details.';
  if (details === null) {
    subtitle =
      'Each bar runs from first mask-on to last mask-off, colored by hours of use. Pick 31 nights or fewer to see sleep and wake periods.';
  } else if (detailsLoading) {
    subtitle = 'Loading sleep and wake periods…';
  }

  return (
    <ChartCard
      title={
        <>
          Night by night
          <InfoTip topic="sleepEstimate" label="How is sleep estimated?" />
        </>
      }
      subtitle={subtitle}
      legend={<Legend entries={legend} />}
      table={<NightsTable nights={nights} linkState={linkState} />}
      stale={stale}
    >
      <Chart option={option} height={height} ariaLabel="Night timeline" onEvents={onEvents} />
    </ChartCard>
  );
}
