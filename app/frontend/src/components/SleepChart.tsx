import { type ReactElement, useMemo } from 'react';

import { SLEEP_STATES } from '../api/schemas';
import type { SleepState } from '../api/types';
import { Chart } from '../charts/Chart';
import type { ChartOption } from '../charts/echarts';
import { type ChartPalette, SLEEP_LABELS } from '../charts/palette';
import { readAxisIndex } from '../charts/params';
import { axisLineStyle, axisNameStyle, baseTooltip, splitLineStyle, tooltipRow, tooltipTitle } from '../charts/theme';
import { type Bucket, type PeriodStats, bucketAxisLabel, bucketLongLabel } from '../lib/aggregate';
import { formatDuration } from '../lib/dates';
import { formatNumber, formatPercent } from '../lib/severity';
import { BucketTable } from './BucketTable';
import { ChartCard, Legend } from './ChartCard';
import { InfoTip } from './InfoTip';

const CHART_HEIGHT = 260;

function minutesFor(stats: PeriodStats, state: SleepState): number {
  switch (state) {
    case 'asleep':
      return stats.avgSleepMinutes;
    case 'awake':
      return stats.avgAwakeMinutes;
    case 'mask_off':
      return stats.avgMaskOffMinutes;
  }
}

function topState(stats: PeriodStats | null): SleepState | null {
  if (stats === null) {
    return null;
  }
  return SLEEP_STATES.findLast((state) => minutesFor(stats, state) > 0) ?? null;
}

function buildOption(buckets: readonly Bucket[], palette: ChartPalette): ChartOption {
  const perNight = buckets[0]?.granularity !== 'night';
  const tops = buckets.map((bucket) => topState(bucket.stats));
  const axisStyle = axisLineStyle(palette);
  return {
    animationDuration: 300,
    aria: { enabled: true },
    grid: { left: 48, right: 16, top: 30, bottom: 30, outerBoundsMode: 'none' },
    xAxis: { type: 'category', data: buckets.map(bucketAxisLabel), ...axisStyle },
    yAxis: {
      type: 'value',
      name: perNight ? 'Hours (average per night)' : 'Hours',
      nameLocation: 'end',
      nameGap: 12,
      nameTextStyle: { ...axisNameStyle(palette), align: 'left' },
      min: 0,
      minInterval: 1,
      ...axisStyle,
      axisLine: { show: false },
      splitLine: splitLineStyle(palette),
    },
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
        const rows = SLEEP_STATES.toReversed().map((state) =>
          tooltipRow(palette.sleep[state], SLEEP_LABELS[state], formatDuration(minutesFor(stats, state))),
        );
        const extra = [
          `Awakenings: ${formatNumber(stats.avgAwakenings, perNight ? 1 : 0)}${perNight ? ' / night' : ''}`,
          `Sleep efficiency: ${formatPercent(stats.sleepEfficiency)}`,
          perNight ? `${stats.nightsWithData} nights with data` : '',
        ]
          .filter((line) => line !== '')
          .join('<br/>');
        return `${tooltipTitle(bucketLongLabel(bucket))}${rows.join('')}<div style="opacity:.75;margin-top:4px">${extra}</div>`;
      },
    },
    series: SLEEP_STATES.map((state) => ({
      id: state,
      name: SLEEP_LABELS[state],
      type: 'bar' as const,
      stack: 'sleep',
      barMaxWidth: 24,
      itemStyle: { color: palette.sleep[state], borderColor: palette.surface, borderWidth: 1 },
      emphasis: { focus: 'none' as const },
      data: buckets.map((bucket, index) => {
        const minutes = bucket.stats === null ? 0 : minutesFor(bucket.stats, state);
        return {
          value: minutes > 0 ? Math.round((minutes / 60) * 100) / 100 : null,
          itemStyle: { borderRadius: tops[index] === state ? [4, 4, 0, 0] : 0 },
        };
      }),
    })),
  };
}

interface SleepChartProps {
  readonly buckets: readonly Bucket[];
  readonly palette: ChartPalette;
  readonly stale: boolean;
  readonly onSelectBucket: (bucket: Bucket) => void;
}

export function SleepChart({ buckets, palette, stale, onSelectBucket }: SleepChartProps): ReactElement {
  const option = useMemo(() => buildOption(buckets, palette), [buckets, palette]);
  const perNight = buckets[0]?.granularity !== 'night';
  return (
    <ChartCard
      title={
        <>
          Time in bed
          <InfoTip topic="sleepEstimate" label="How is sleep estimated?" />
        </>
      }
      subtitle={
        perNight
          ? 'Average hours per night: estimated sleep, awake with the mask on, and mask off.'
          : 'Hours each night: estimated sleep, awake with the mask on, and mask off.'
      }
      legend={
        <Legend
          entries={SLEEP_STATES.map((state) => ({
            key: state,
            label: SLEEP_LABELS[state],
            color: palette.sleep[state],
          }))}
        />
      }
      table={<BucketTable buckets={buckets} variant="sleep" />}
      stale={stale}
    >
      <Chart
        option={option}
        height={CHART_HEIGHT}
        ariaLabel="Sleep, awake and mask-off hours per period"
        onAxisClick={(index) => {
          const bucket = buckets[index];
          if (bucket !== undefined) {
            onSelectBucket(bucket);
          }
        }}
      />
    </ChartCard>
  );
}
