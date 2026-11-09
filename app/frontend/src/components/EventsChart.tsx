import { type ReactElement, useMemo } from 'react';

import { EVENT_TYPES } from '../api/schemas';
import type { EventType } from '../api/types';
import { Chart } from '../charts/Chart';
import type { ChartOption } from '../charts/echarts';
import { type ChartPalette, EVENT_LABELS } from '../charts/palette';
import { readAxisIndex } from '../charts/params';
import { axisLineStyle, axisNameStyle, baseTooltip, splitLineStyle, tooltipRow, tooltipTitle } from '../charts/theme';
import { type Bucket, bucketAxisLabel, bucketLongLabel } from '../lib/aggregate';
import { formatNumber } from '../lib/severity';
import { BucketTable } from './BucketTable';
import { ChartCard, Legend } from './ChartCard';
import { InfoTip } from './InfoTip';

const GRID_LEFT = 48;
const GRID_RIGHT = 16;
const AHI_GRID_HEIGHT = 110;
const EVENTS_GRID_TOP = 24 + AHI_GRID_HEIGHT + 48;
const EVENTS_GRID_HEIGHT = 170;
const CHART_HEIGHT = EVENTS_GRID_TOP + EVENTS_GRID_HEIGHT + 34;

interface EventsChartProps {
  readonly buckets: readonly Bucket[];
  readonly palette: ChartPalette;
  readonly stale: boolean;
  readonly onSelectBucket: (bucket: Bucket) => void;
}

/** Topmost non-zero event type of a bucket, which gets the rounded data-end. */
function topType(bucket: Bucket): EventType | null {
  const events = bucket.stats?.events;
  if (events === undefined) {
    return null;
  }
  return EVENT_TYPES.findLast((type) => events[type] > 0) ?? null;
}

function buildOption(buckets: readonly Bucket[], palette: ChartPalette): ChartOption {
  const labels = buckets.map(bucketAxisLabel);
  const perNight = buckets[0]?.granularity !== 'night';
  const tops = buckets.map(topType);
  const axisStyle = axisLineStyle(palette);

  return {
    animationDuration: 300,
    aria: { enabled: true },
    textStyle: { fontFamily: 'inherit' },
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    grid: [
      { left: GRID_LEFT, right: GRID_RIGHT, top: 24, height: AHI_GRID_HEIGHT, outerBoundsMode: 'none' },
      { left: GRID_LEFT, right: GRID_RIGHT, top: EVENTS_GRID_TOP, height: EVENTS_GRID_HEIGHT, outerBoundsMode: 'none' },
    ],
    xAxis: [
      { type: 'category', gridIndex: 0, data: labels, ...axisStyle, axisLabel: { show: false } },
      { type: 'category', gridIndex: 1, data: labels, ...axisStyle },
    ],
    yAxis: [
      {
        type: 'value',
        gridIndex: 0,
        name: 'AHI (events/hour)',
        nameLocation: 'end',
        nameGap: 10,
        nameTextStyle: { ...axisNameStyle(palette), align: 'left' },
        min: 0,
        minInterval: 1,
        ...axisStyle,
        axisLine: { show: false },
        splitLine: splitLineStyle(palette),
        splitNumber: 3,
      },
      {
        type: 'value',
        gridIndex: 1,
        name: perNight ? 'Events (total)' : 'Events',
        nameLocation: 'end',
        nameGap: 10,
        nameTextStyle: { ...axisNameStyle(palette), align: 'left' },
        min: 0,
        minInterval: 1,
        ...axisStyle,
        axisLine: { show: false },
        splitLine: splitLineStyle(palette),
        splitNumber: 4,
      },
    ],
    tooltip: {
      ...baseTooltip(palette),
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(127,127,127,0.08)' } },
      formatter: (params: unknown) => {
        const index = readAxisIndex(params);
        const bucket = index === null ? undefined : buckets[index];
        if (bucket === undefined) {
          return '';
        }
        const stats = bucket.stats;
        if (stats === null) {
          return `${tooltipTitle(bucketLongLabel(bucket))}No data`;
        }
        const rows = [
          tooltipRow(palette.accent, 'AHI (events/hour)', formatNumber(stats.ahi, 2)),
          ...EVENT_TYPES.toReversed().map((type) =>
            tooltipRow(palette.events[type], EVENT_LABELS[type], String(stats.events[type])),
          ),
        ];
        const footer = perNight
          ? `<div style="opacity:.7;margin-top:4px">${stats.nightsWithData} nights with data</div>`
          : '';
        return `${tooltipTitle(bucketLongLabel(bucket))}${rows.join('')}${footer}`;
      },
    },
    series: [
      {
        id: 'ahi',
        name: 'AHI',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: buckets.map((bucket) => (bucket.stats?.ahi === null ? null : (bucket.stats?.ahi ?? null))),
        connectNulls: false,
        symbol: 'circle',
        symbolSize: buckets.length > 60 ? 0 : 8,
        showSymbol: buckets.length <= 60,
        lineStyle: { width: 2, color: palette.accent, cap: 'round', join: 'round' },
        itemStyle: { color: palette.accent, borderColor: palette.surface, borderWidth: 2 },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: palette.textMuted, type: 'dashed', width: 1 },
          label: { formatter: 'mild ≥ 5', color: palette.textMuted, fontSize: 10, position: 'insideEndTop' },
          data: [{ yAxis: 5 }],
        },
      },
      ...EVENT_TYPES.map((type) => ({
        id: type,
        name: EVENT_LABELS[type],
        type: 'bar' as const,
        stack: 'events',
        xAxisIndex: 1,
        yAxisIndex: 1,
        barMaxWidth: 24,
        itemStyle: { color: palette.events[type], borderColor: palette.surface, borderWidth: 1 },
        emphasis: { focus: 'none' as const },
        data: buckets.map((bucket, index) => {
          const value = bucket.stats === null ? null : bucket.stats.events[type];
          return {
            value: value === 0 ? null : value,
            itemStyle: { borderRadius: tops[index] === type ? [4, 4, 0, 0] : 0 },
          };
        }),
      })),
    ],
  };
}

export function EventsChart({ buckets, palette, stale, onSelectBucket }: EventsChartProps): ReactElement {
  const option = useMemo(() => buildOption(buckets, palette), [buckets, palette]);
  const legend = [
    { key: 'ahi', label: 'AHI (events per hour of use)', color: palette.accent, shape: 'line' as const },
    ...EVENT_TYPES.map((type) => ({ key: type, label: EVENT_LABELS[type], color: palette.events[type] })),
  ];
  const perNight = buckets[0]?.granularity !== 'night';
  return (
    <ChartCard
      title={
        <>
          Breathing events
          <InfoTip topic="ahi" label="What is AHI?" />
        </>
      }
      subtitle={
        perNight
          ? 'Top: AHI for each period (total events ÷ total hours of use). Bottom: total events by type. Click a bar to zoom in.'
          : 'Top: AHI each night. Bottom: number of events by type. Click a night to see its details.'
      }
      legend={<Legend entries={legend} />}
      table={<BucketTable buckets={buckets} variant="events" />}
      stale={stale}
    >
      <Chart
        option={option}
        height={CHART_HEIGHT}
        ariaLabel="AHI and breathing events per period"
        onAxisClick={(index) => {
          const bucket = buckets[index];
          if (bucket !== undefined) {
            onSelectBucket(bucket);
          }
        }}
        axisClickGrids={AXIS_CLICK_GRIDS}
      />
    </ChartCard>
  );
}

const AXIS_CLICK_GRIDS: readonly number[] = [0, 1];
