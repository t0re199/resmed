import { type ReactElement, useMemo } from 'react';

import { useFlow } from '../../api/queries';
import type { FlowWindow, NightEvent } from '../../api/types';
import { Chart } from '../../charts/Chart';
import type { ChartOption } from '../../charts/echarts';
import { type ChartPalette, EVENT_LABELS } from '../../charts/palette';
import { readAxisItems, readNumericValue } from '../../charts/params';
import { FONT_FAMILY, axisLineStyle, baseTooltip, splitLineStyle, tooltipRow, tooltipTitle } from '../../charts/theme';
import { formatClockSeconds, formatDeviceTime, timestampMs, toApiIso } from '../../lib/dates';
import { formatNumber } from '../../lib/severity';
import { ErrorState, Loading } from '../Status';

/** Seconds of context shown before and after the event. */
const CONTEXT_SEC = 90;

function flowWindowFor(event: NightEvent): { start: string; end: string } {
  const startMs = timestampMs(event.time);
  return {
    start: toApiIso(startMs - CONTEXT_SEC * 1000),
    end: toApiIso(startMs + ((event.durationSec ?? 0) + CONTEXT_SEC) * 1000),
  };
}

const GRID_LEFT = 56;
const GRID_RIGHT = 20;

function buildOption(flow: FlowWindow, event: NightEvent, palette: ChartPalette): ChartOption {
  const startMs = timestampMs(flow.start);
  const stepMs = 1000 / flow.sampleRate;
  const time = Array.from({ length: flow.flow.length }, (_, index) => startMs + index * stepMs);
  const eventStart = timestampMs(event.time);
  const eventEnd = eventStart + (event.durationSec ?? 0) * 1000;
  const axisStyle = axisLineStyle(palette);
  const minMs = time[0] ?? startMs;
  const maxMs = time[time.length - 1] ?? startMs;

  const eventArea: [{ xAxis: number }, { xAxis: number }] = [{ xAxis: eventStart }, { xAxis: eventEnd }];
  const highlight =
    event.durationSec === null
      ? {
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: palette.events[event.type], width: 2, type: 'solid' as const },
            label: { formatter: 'detected', color: palette.textSecondary, fontSize: 10 },
            data: [{ xAxis: eventStart }],
          },
        }
      : {
          markArea: {
            silent: true,
            itemStyle: { color: palette.highlight },
            label: {
              show: true,
              formatter: EVENT_LABELS[event.type],
              color: palette.textSecondary,
              fontSize: 10,
              position: 'insideTop' as const,
            },
            data: [eventArea],
          },
        };

  const timeAxis = (gridIndex: number, showLabels: boolean): Exclude<ChartOption['xAxis'], unknown[] | undefined> => ({
    type: 'time',
    gridIndex,
    min: minMs,
    max: maxMs,
    ...axisStyle,
    axisLabel: {
      ...axisStyle.axisLabel,
      show: showLabels,
      formatter: (value: number) => formatClockSeconds(value),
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
    dataset: { source: { time, flow: flow.flow, pressure: flow.pressure } },
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    title: [
      {
        text: 'Airflow  ·  L/min',
        left: GRID_LEFT - 4,
        top: 0,
        textStyle: { color: palette.textSecondary, fontFamily: FONT_FAMILY, fontSize: 12, fontWeight: 600 },
      },
      {
        text: 'Pressure  ·  cmH₂O',
        left: GRID_LEFT - 4,
        top: 196,
        textStyle: { color: palette.textSecondary, fontFamily: FONT_FAMILY, fontSize: 12, fontWeight: 600 },
      },
    ],
    grid: [
      { left: GRID_LEFT, right: GRID_RIGHT, top: 24, height: 150, outerBoundsMode: 'none' },
      { left: GRID_LEFT, right: GRID_RIGHT, top: 220, height: 70, outerBoundsMode: 'none' },
    ],
    xAxis: [timeAxis(0, false), timeAxis(1, true)],
    yAxis: [
      {
        type: 'value',
        gridIndex: 0,
        ...axisStyle,
        axisLine: { show: false },
        splitLine: splitLineStyle(palette),
        splitNumber: 4,
      },
      {
        type: 'value',
        gridIndex: 1,
        ...axisStyle,
        axisLine: { show: false },
        splitLine: splitLineStyle(palette),
        splitNumber: 2,
        min: (extent: { min: number }) => Math.floor(extent.min),
      },
    ],
    dataZoom: [{ type: 'inside', xAxisIndex: [0, 1], filterMode: 'none' }],
    tooltip: {
      ...baseTooltip(palette),
      trigger: 'axis',
      formatter: (params: unknown) => {
        const items = readAxisItems(params);
        const first = items[0];
        if (first === undefined) {
          return '';
        }
        const index = first.dataIndex;
        const at = time[index];
        return `${tooltipTitle(at === undefined ? '' : formatDeviceTime(at, 'HH:mm:ss.S'))}${tooltipRow(
          palette.accent,
          'airflow (L/min)',
          formatNumber(flow.flow[index] ?? readNumericValue(first.value), 1),
        )}${tooltipRow(palette.accentSecondary, 'pressure (cmH₂O)', formatNumber(flow.pressure[index] ?? null, 1))}`;
      },
    },
    series: [
      {
        id: 'flow',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        encode: { x: 'time', y: 'flow' },
        showSymbol: false,
        connectNulls: false,
        lineStyle: { width: 1.2, color: palette.accent },
        itemStyle: { color: palette.accent },
        ...highlight,
      },
      {
        id: 'pressure',
        type: 'line',
        xAxisIndex: 1,
        yAxisIndex: 1,
        encode: { x: 'time', y: 'pressure' },
        showSymbol: false,
        connectNulls: false,
        lineStyle: { width: 1.5, color: palette.accentSecondary },
        itemStyle: { color: palette.accentSecondary },
        ...highlight,
      },
    ],
  };
}

interface FlowWaveformProps {
  readonly event: NightEvent;
  readonly palette: ChartPalette;
}

/** Raw 25 Hz airflow and pressure for ±90 s around an event. */
export function FlowWaveform({ event, palette }: FlowWaveformProps): ReactElement {
  const request = useMemo(() => flowWindowFor(event), [event]);
  const query = useFlow(request);
  const option = useMemo(
    () => (query.data === undefined ? null : buildOption(query.data, event, palette)),
    [query.data, event, palette],
  );

  const description = `${EVENT_LABELS[event.type]} at ${formatClockSeconds(event.time)}${
    event.durationSec === null ? '' : `, lasting ${Math.round(event.durationSec)} s`
  }`;

  if (query.isPending) {
    return <Loading label="Loading breathing waveform…" />;
  }
  if (query.isError) {
    return (
      <ErrorState
        title="Could not load the breathing waveform"
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (option === null || query.data.flow.length === 0) {
    return <ErrorState title="No waveform recorded around this event" error={null} />;
  }
  return (
    <div>
      <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '0 0 6px' }}>
        {description}. The shaded part is the event; the line shows air going in (up) and out (down). Scroll to zoom.
      </p>
      <Chart option={option} height={310} ariaLabel={`Airflow and pressure around ${description}`} />
    </div>
  );
}
