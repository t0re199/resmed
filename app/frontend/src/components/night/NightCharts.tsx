import { type ReactElement, useEffect, useMemo, useRef } from 'react';

import { EVENT_TYPES, SLEEP_STATES } from '../../api/schemas';
import type { EventType, NightDetail, NightEvent, SeriesKey } from '../../api/types';
import { Chart, type ChartEventHandler } from '../../charts/Chart';
import type { ChartOption } from '../../charts/echarts';
import { type ChartPalette, EVENT_LABELS, SLEEP_LABELS } from '../../charts/palette';
import { readSeriesId, readZoomPercent } from '../../charts/params';
import { FONT_FAMILY, axisLineStyle, baseTooltip, splitLineStyle, tooltipRow, tooltipTitle } from '../../charts/theme';
import { formatClock, formatClockSeconds, timestampMs } from '../../lib/dates';
import { formatNumber } from '../../lib/severity';
import { ChartCard, Legend } from '../ChartCard';
import { InfoTip } from '../InfoTip';
import type { ZoomWindow } from './zoom';

interface PanelSeries {
  readonly key: SeriesKey;
  readonly label: string;
}

interface Panel {
  readonly title: string;
  readonly unit: string;
  readonly series: readonly PanelSeries[];
  readonly digits: number;
  readonly reference?: { readonly value: number; readonly label: string };
}

const PANELS: readonly Panel[] = [
  {
    title: 'Pressure',
    unit: 'cmH₂O',
    digits: 1,
    series: [
      { key: 'pressure', label: 'Pressure' },
      { key: 'maskPressure', label: 'Mask pressure' },
    ],
  },
  {
    title: 'Leak',
    unit: 'L/min',
    digits: 1,
    series: [{ key: 'leak', label: 'Leak' }],
    reference: { value: 24, label: 'large leak 24' },
  },
  { title: 'Breathing rate', unit: 'breaths/min', digits: 0, series: [{ key: 'respRate', label: 'Breathing rate' }] },
  { title: 'Tidal volume', unit: 'mL', digits: 0, series: [{ key: 'tidalVolume', label: 'Tidal volume' }] },
  {
    title: 'Minute ventilation',
    unit: 'L/min',
    digits: 1,
    series: [{ key: 'minuteVent', label: 'Minute ventilation' }],
  },
  { title: 'Flow limitation', unit: '0–1', digits: 2, series: [{ key: 'flowLimitation', label: 'Flow limitation' }] },
  { title: 'Snore', unit: 'index', digits: 2, series: [{ key: 'snore', label: 'Snore' }] },
];

const GRID_LEFT = 56;
const GRID_RIGHT = 20;
const BAND_TOP = 30;
const BAND_HEIGHT = 56;
const PANEL_TITLE = 22;
const PANEL_HEIGHT = 74;
const PANEL_GAP = 16;
const FIRST_PANEL_TOP = BAND_TOP + BAND_HEIGHT + 34 + PANEL_TITLE;
const SLIDER_SPACE = 64;

function panelTop(index: number): number {
  return FIRST_PANEL_TOP + index * (PANEL_TITLE + PANEL_HEIGHT + PANEL_GAP);
}

const CHART_HEIGHT = panelTop(PANELS.length) - PANEL_TITLE - PANEL_GAP + SLIDER_SPACE;
const ZOOM_SETTLE_MS = 350;

/** Lane indices on the band's category axis (bottom → top). */
const SLEEP_LANE = 0;
const EVENT_LANE = 1;

type XAxisOption = Exclude<ChartOption['xAxis'], unknown[] | undefined>;

function toNumber(value: unknown): number {
  return typeof value === 'number' ? value : Number.NaN;
}

function clock(value: number): string {
  return formatClock(value);
}

interface Timeline {
  /** Timestamp of series sample 0. */
  readonly seriesStartMs: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly stepMs: number;
  readonly time: number[];
}

function buildTimeline(detail: NightDetail): Timeline {
  const startMs = timestampMs(detail.series.start);
  const stepMs = detail.series.stepSec * 1000;
  const count = detail.series.pressure.length;
  const time = Array.from({ length: count }, (_, index) => startMs + index * stepMs);
  const endMs = Math.max(timestampMs(detail.summary.end), startMs + count * stepMs);
  return { seriesStartMs: startMs, startMs: Math.min(startMs, timestampMs(detail.summary.start)), endMs, stepMs, time };
}

/** Events grouped by type, keeping each event's index in `detail.events`. */
function eventsByType(events: readonly NightEvent[]): Record<EventType, [number, number, number][]> {
  const grouped: Record<EventType, [number, number, number][]> = {
    obstructive: [],
    central: [],
    hypopnea: [],
    unclassified: [],
  };
  events.forEach((event, index) => {
    grouped[event.type].push([timestampMs(event.time), EVENT_LANE, index]);
  });
  return grouped;
}

function buildOption(
  detail: NightDetail,
  timeline: Timeline,
  palette: ChartPalette,
  zoom: ZoomWindow | null,
  selectedEvent: NightEvent | null,
): ChartOption {
  const axisStyle = axisLineStyle(palette);
  const gridCount = PANELS.length + 1;
  const allAxes = Array.from({ length: gridCount }, (_, index) => index);
  const grouped = eventsByType(detail.events);
  const selectedMs = selectedEvent === null ? null : timestampMs(selectedEvent.time);
  const selectionMarker =
    selectedMs === null
      ? undefined
      : {
          silent: true,
          symbol: 'none',
          animation: false,
          lineStyle: { color: palette.textPrimary, type: 'solid' as const, width: 1 },
          label: { show: false },
          data: [{ xAxis: selectedMs }],
        };

  const source: Record<string, (number | null)[]> = { time: timeline.time };
  for (const panel of PANELS) {
    for (const series of panel.series) {
      source[series.key] = detail.series[series.key];
    }
  }

  const timeAxis = (gridIndex: number, showLabels: boolean): XAxisOption => ({
    type: 'time',
    gridIndex,
    min: timeline.startMs,
    max: timeline.endMs,
    ...axisStyle,
    axisLabel: {
      ...axisStyle.axisLabel,
      show: showLabels,
      formatter: (value: number) => clock(value),
      hideOverlap: true,
    },
    splitLine: { show: false },
    axisPointer: { label: { show: false } },
  });

  return {
    animation: false,
    // Ticks on UTC boundaries; labels are formatted in the machine's time zone (lib/dates.ts).
    useUTC: true,
    aria: { enabled: true },
    dataset: { source },
    axisPointer: { link: [{ xAxisIndex: 'all' }], lineStyle: { color: palette.textMuted, width: 1 } },
    title: PANELS.map((panel, index) => ({
      text: `${panel.title}  ·  ${panel.unit}`,
      left: GRID_LEFT - 4,
      top: panelTop(index) - PANEL_TITLE,
      textStyle: { color: palette.textSecondary, fontFamily: FONT_FAMILY, fontSize: 12, fontWeight: 600 },
    })),
    grid: [
      { left: GRID_LEFT, right: GRID_RIGHT, top: BAND_TOP, height: BAND_HEIGHT, outerBoundsMode: 'none' },
      ...PANELS.map((_, index) => ({
        left: GRID_LEFT,
        right: GRID_RIGHT,
        top: panelTop(index),
        height: PANEL_HEIGHT,
        outerBoundsMode: 'none' as const,
      })),
    ],
    xAxis: [timeAxis(0, true), ...PANELS.map((_, index) => timeAxis(index + 1, index === PANELS.length - 1))],
    yAxis: [
      {
        type: 'category',
        gridIndex: 0,
        data: ['Sleep', 'Events'],
        ...axisStyle,
        axisLine: { show: false },
      },
      ...PANELS.map((panel, index) => ({
        type: 'value' as const,
        gridIndex: index + 1,
        min: 0,
        splitNumber: 2,
        ...axisStyle,
        axisLine: { show: false },
        splitLine: splitLineStyle(palette),
        max:
          panel.reference === undefined
            ? undefined
            : (extent: { max: number }) =>
                Math.ceil(Math.max(extent.max, (panel.reference?.value ?? 0) * 1.2) / 10) * 10,
      })),
    ],
    dataZoom: [
      {
        type: 'inside',
        xAxisIndex: allAxes,
        filterMode: 'none',
        ...(zoom === null ? { start: 0, end: 100 } : { startValue: zoom.startMs, endValue: zoom.endMs }),
      },
      {
        type: 'slider',
        xAxisIndex: allAxes,
        filterMode: 'none',
        bottom: 12,
        height: 22,
        left: GRID_LEFT,
        right: GRID_RIGHT,
        labelFormatter: (value: number) => clock(value),
        textStyle: { color: palette.textMuted, fontSize: 11 },
        borderColor: palette.grid,
        fillerColor: 'rgba(127,127,127,0.12)',
        dataBackground: { lineStyle: { color: palette.axis }, areaStyle: { color: palette.grid } },
        ...(zoom === null ? { start: 0, end: 100 } : { startValue: zoom.startMs, endValue: zoom.endMs }),
      },
    ],
    tooltip: {
      ...baseTooltip(palette),
      trigger: 'axis',
      formatter: (params: unknown) => {
        const first: unknown = Array.isArray(params) ? params[0] : params;
        const axisValue = typeof first === 'object' && first !== null && 'axisValue' in first ? first.axisValue : null;
        const time = toNumber(axisValue);
        if (!Number.isFinite(time)) {
          return '';
        }
        const index = Math.round((time - timeline.seriesStartMs) / timeline.stepMs);
        const state = detail.hypnogram.find((part) => timestampMs(part.start) <= time && time < timestampMs(part.end));
        const rows = [
          state === undefined
            ? ''
            : tooltipRow(palette.sleep[state.state], 'estimated state', SLEEP_LABELS[state.state]),
          ...PANELS.flatMap((panel) =>
            panel.series.map((series, seriesIndex) => {
              const value = detail.series[series.key][index] ?? null;
              const color = seriesIndex === 0 ? palette.accent : palette.accentSecondary;
              return tooltipRow(color, `${series.label} (${panel.unit})`, formatNumber(value, panel.digits));
            }),
          ),
        ];
        return `${tooltipTitle(formatClockSeconds(time))}${rows.join('')}`;
      },
    },
    series: [
      {
        id: 'hypnogram',
        type: 'custom',
        clip: true,
        xAxisIndex: 0,
        yAxisIndex: 0,
        encode: { x: [0, 1], y: 2 },
        tooltip: { show: false },
        data: detail.hypnogram.map((part) => ({
          value: [timestampMs(part.start), timestampMs(part.end), SLEEP_LANE],
          itemStyle: { color: palette.sleep[part.state] },
        })),
        renderItem: (_params, api) => {
          const lane = toNumber(api.value(2));
          const start = api.coord([toNumber(api.value(0)), lane]);
          const end = api.coord([toNumber(api.value(1)), lane]);
          const x0 = start[0] ?? 0;
          const x1 = end[0] ?? 0;
          const y = start[1] ?? 0;
          const height = 16;
          const fill = api.visual('color');
          return {
            type: 'rect',
            shape: { x: x0, y: y - height / 2, width: Math.max(1, x1 - x0), height },
            style: { fill: typeof fill === 'string' ? fill : palette.accent },
          };
        },
        markArea:
          detail.csr.length === 0
            ? undefined
            : {
                silent: true,
                itemStyle: { color: 'rgba(127,127,127,0.18)' },
                label: { show: false },
                data: detail.csr.map((period) => [
                  { xAxis: timestampMs(period.start) },
                  { xAxis: timestampMs(period.end) },
                ]),
              },
        markLine: selectionMarker,
      },
      ...EVENT_TYPES.map((type) => ({
        id: `event:${type}`,
        name: EVENT_LABELS[type],
        type: 'scatter' as const,
        xAxisIndex: 0,
        yAxisIndex: 0,
        symbol: 'rect',
        symbolSize: [3, 16],
        cursor: 'pointer',
        itemStyle: { color: palette.events[type] },
        emphasis: { scale: 1.6 },
        data: grouped[type],
        z: 3,
      })),
      ...PANELS.flatMap((panel, panelIndex) =>
        panel.series.map((series, seriesIndex) => ({
          id: series.key,
          name: series.label,
          type: 'line' as const,
          xAxisIndex: panelIndex + 1,
          yAxisIndex: panelIndex + 1,
          encode: { x: 'time', y: series.key },
          showSymbol: false,
          connectNulls: false,
          sampling: 'lttb' as const,
          lineStyle: {
            width: seriesIndex === 0 ? 1.5 : 1,
            color: seriesIndex === 0 ? palette.accent : palette.accentSecondary,
          },
          itemStyle: { color: seriesIndex === 0 ? palette.accent : palette.accentSecondary },
          areaStyle:
            seriesIndex === 0 && panel.series.length === 1 ? { color: palette.accent, opacity: 0.1 } : undefined,
          markLine:
            seriesIndex !== 0
              ? undefined
              : {
                  silent: true,
                  symbol: 'none',
                  animation: false,
                  label: {
                    show: panel.reference !== undefined,
                    formatter: panel.reference?.label ?? '',
                    position: 'insideEndTop' as const,
                    color: palette.textMuted,
                    fontSize: 10,
                  },
                  data: [
                    ...(panel.reference === undefined
                      ? []
                      : [
                          {
                            yAxis: panel.reference.value,
                            lineStyle: { color: palette.reference, type: 'dashed' as const, width: 1 },
                          },
                        ]),
                    ...(selectedMs === null
                      ? []
                      : [
                          {
                            xAxis: selectedMs,
                            lineStyle: { color: palette.textPrimary, type: 'solid' as const, width: 1 },
                            label: { show: false },
                          },
                        ]),
                  ],
                },
        })),
      ),
    ],
  };
}

function readEventIndex(params: unknown): number | null {
  if (typeof params !== 'object' || params === null || !('data' in params)) {
    return null;
  }
  const data = params.data;
  if (Array.isArray(data) && typeof data[2] === 'number') {
    return data[2];
  }
  return null;
}

interface NightChartsProps {
  readonly detail: NightDetail;
  readonly palette: ChartPalette;
  readonly zoom: ZoomWindow | null;
  readonly onZoomChange: (zoom: ZoomWindow | null) => void;
  readonly selectedEvent: NightEvent | null;
  readonly onSelectEvent: (event: NightEvent) => void;
  readonly loadingFiner: boolean;
}

/** Sleep/wake band with event markers, then x-synchronized therapy signals. */
export function NightCharts({
  detail,
  palette,
  zoom,
  onZoomChange,
  selectedEvent,
  onSelectEvent,
  loadingFiner,
}: NightChartsProps): ReactElement {
  const timeline = useMemo(() => buildTimeline(detail), [detail]);
  const option = useMemo(
    () => buildOption(detail, timeline, palette, zoom, selectedEvent),
    [detail, timeline, palette, zoom, selectedEvent],
  );

  const settleTimer = useRef<number | null>(null);
  // Cancel a pending zoom report on unmount.
  useEffect(
    () => () => {
      if (settleTimer.current !== null) {
        window.clearTimeout(settleTimer.current);
      }
    },
    [],
  );

  const onEvents = useMemo<Record<string, ChartEventHandler>>(
    () => ({
      datazoom: (params: unknown) => {
        const percent = readZoomPercent(params);
        if (percent === null) {
          return;
        }
        const span = timeline.endMs - timeline.startMs;
        const next: ZoomWindow | null =
          percent.start <= 0.01 && percent.end >= 99.99
            ? null
            : {
                startMs: timeline.startMs + (span * percent.start) / 100,
                endMs: timeline.startMs + (span * percent.end) / 100,
              };
        if (settleTimer.current !== null) {
          window.clearTimeout(settleTimer.current);
        }
        // Report once the user stops zooming, so we refetch at a finer step only when settled.
        settleTimer.current = window.setTimeout(() => {
          settleTimer.current = null;
          onZoomChange(next);
        }, ZOOM_SETTLE_MS);
      },
      click: (params: unknown) => {
        const seriesId = readSeriesId(params);
        if (seriesId === null || !seriesId.startsWith('event:')) {
          return;
        }
        const index = readEventIndex(params);
        const event = index === null ? undefined : detail.events[index];
        if (event !== undefined) {
          onSelectEvent(event);
        }
      },
    }),
    [timeline, onZoomChange, detail.events, onSelectEvent],
  );

  const legend = [
    ...SLEEP_STATES.map((state) => ({ key: state, label: SLEEP_LABELS[state], color: palette.sleep[state] })),
    ...EVENT_TYPES.map((type) => ({
      key: type,
      label: EVENT_LABELS[type],
      color: palette.events[type],
      shape: 'line' as const,
    })),
    { key: 'pressure', label: 'Pressure / signal', color: palette.accent, shape: 'line' as const },
    { key: 'mask', label: 'Mask pressure', color: palette.accentSecondary, shape: 'line' as const },
  ];

  return (
    <ChartCard
      title={
        <>
          Through the night
          <InfoTip topic="sleepEstimate" label="How is sleep estimated?" />
        </>
      }
      subtitle={`Scroll or drag the bar at the bottom to zoom — all charts move together. Click an event marker to see the breathing around it. Resolution: ${detail.series.stepSec} s${loadingFiner ? ' (loading finer detail…)' : ''}.`}
      legend={<Legend entries={legend} />}
    >
      <Chart
        option={option}
        height={CHART_HEIGHT}
        ariaLabel="Night timeline with therapy signals"
        onEvents={onEvents}
      />
    </ChartCard>
  );
}
