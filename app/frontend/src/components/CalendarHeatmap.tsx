import { type ReactElement, useId, useMemo, useState } from 'react';

import type { NightSummary } from '../api/types';
import { Chart, type ChartEventHandler } from '../charts/Chart';
import type { ChartOption } from '../charts/echarts';
import type { ChartPalette } from '../charts/palette';
import { escapeHtml } from '../charts/params';
import { FONT_FAMILY, baseTooltip, tooltipTitle } from '../charts/theme';
import { type DateKey, formatDuration, formatNightShort } from '../lib/dates';
import type { DateRange } from '../lib/period';
import { formatNumber } from '../lib/severity';
import { ChartCard } from './ChartCard';
import { InfoTip } from './InfoTip';
import { NightsTable } from './NightsTable';
import ui from './ui.module.css';

const METRICS = ['ahi', 'usage'] as const;
type Metric = (typeof METRICS)[number];

const YEAR_HEIGHT = 150;
const TOP = 64;

function readCellDate(params: unknown): DateKey | null {
  if (typeof params !== 'object' || params === null || !('data' in params)) {
    return null;
  }
  const data = params.data;
  if (Array.isArray(data) && typeof data[0] === 'string') {
    return data[0];
  }
  return null;
}

function metricValue(night: NightSummary, metric: Metric): number {
  return metric === 'ahi' ? night.ahi : Math.round((night.usageMinutes / 60) * 10) / 10;
}

function years(range: DateRange): number[] {
  const first = Number(range.from.slice(0, 4));
  const last = Number(range.to.slice(0, 4));
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

function buildOption(
  nights: readonly NightSummary[],
  range: DateRange,
  metric: Metric,
  palette: ChartPalette,
): ChartOption {
  const yearList = years(range);
  const byDate = new Map(nights.map((night) => [night.date, night]));
  const sortedAhi = nights.map((night) => night.ahi).toSorted((a, b) => a - b);
  const ahiP95 = sortedAhi[Math.floor(sortedAhi.length * 0.95)] ?? 5;
  const max = metric === 'ahi' ? Math.max(5, Math.ceil(ahiP95)) : 10;

  return {
    animation: false,
    aria: { enabled: true },
    tooltip: {
      ...baseTooltip(palette),
      trigger: 'item',
      formatter: (params: unknown) => {
        const date = readCellDate(params);
        const night = date === null ? undefined : byDate.get(date);
        if (date === null || night === undefined) {
          return '';
        }
        return `${tooltipTitle(escapeHtml(formatNightShort(date)))}AHI <strong>${formatNumber(
          night.ahi,
          2,
        )}</strong><br/>Usage <strong>${formatDuration(night.usageMinutes)}</strong><br/>Sleep (est.) <strong>${formatDuration(
          night.sleepMinutes,
        )}</strong>`;
      },
    },
    visualMap: {
      type: 'continuous',
      min: 0,
      max,
      calculable: false,
      orient: 'horizontal',
      right: 16,
      top: 0,
      itemHeight: 160,
      itemWidth: 10,
      text: [metric === 'ahi' ? `${max}+ /h` : `${max}+ h`, '0'],
      textStyle: { color: palette.textMuted, fontFamily: FONT_FAMILY, fontSize: 11 },
      inRange: { color: [...palette.sequential] },
      outOfRange: { color: palette.grid },
    },
    calendar: yearList.map((year, index) => ({
      top: TOP + index * YEAR_HEIGHT,
      left: 48,
      right: 16,
      cellSize: ['auto', 14],
      // Whole years keep cells the same size and aligned across rows.
      range: String(year),
      orient: 'horizontal',
      splitLine: { show: false },
      itemStyle: { color: palette.surface, borderColor: palette.surface, borderWidth: 2 },
      yearLabel: { show: true, position: 'left', color: palette.textSecondary, fontFamily: FONT_FAMILY, fontSize: 13 },
      monthLabel: { color: palette.textMuted, fontFamily: FONT_FAMILY, fontSize: 11 },
      dayLabel: { firstDay: 1, nameMap: ['S', 'M', 'T', 'W', 'T', 'F', 'S'], color: palette.textMuted, fontSize: 10 },
    })),
    series: yearList.map((year, index) => ({
      type: 'heatmap' as const,
      coordinateSystem: 'calendar' as const,
      calendarIndex: index,
      itemStyle: { borderRadius: 2, borderColor: palette.surface, borderWidth: 1 },
      data: nights
        .filter((night) => night.date.startsWith(String(year)) && night.date >= range.from && night.date <= range.to)
        .map((night) => [night.date, metricValue(night, metric)]),
    })),
  };
}

interface CalendarHeatmapProps {
  readonly nights: readonly NightSummary[];
  readonly range: DateRange;
  readonly palette: ChartPalette;
  readonly stale: boolean;
  readonly linkState: unknown;
  readonly onSelectNight: (date: DateKey) => void;
}

export function CalendarHeatmap({
  nights,
  range,
  palette,
  stale,
  linkState,
  onSelectNight,
}: CalendarHeatmapProps): ReactElement {
  const [metric, setMetric] = useState<Metric>('ahi');
  const radioName = useId();
  const option = useMemo(() => buildOption(nights, range, metric, palette), [nights, range, metric, palette]);
  const onEvents = useMemo<Record<string, ChartEventHandler>>(
    () => ({
      click: (params: unknown) => {
        const date = readCellDate(params);
        if (date !== null) {
          onSelectNight(date);
        }
      },
    }),
    [onSelectNight],
  );
  const height = TOP + years(range).length * YEAR_HEIGHT;

  return (
    <ChartCard
      title={
        <>
          Calendar
          <InfoTip
            topic={metric === 'ahi' ? 'ahi' : 'usage'}
            label={metric === 'ahi' ? 'What is AHI?' : 'What is usage?'}
          />
        </>
      }
      subtitle={
        metric === 'ahi'
          ? 'AHI each night — the stronger the blue, the more events per hour. Empty squares are nights without data. Click a day for details.'
          : 'Hours of use each night — the stronger the blue, the longer the use. Empty squares are nights without data. Click a day for details.'
      }
      actions={
        <div className={ui.segmented} role="radiogroup" aria-label="Calendar metric">
          {METRICS.map((choice) => (
            <label key={choice} className={ui.segment}>
              <input
                type="radio"
                name={radioName}
                className="visually-hidden"
                checked={metric === choice}
                onChange={() => setMetric(choice)}
              />
              {choice === 'ahi' ? 'AHI' : 'Usage'}
            </label>
          ))}
        </div>
      }
      table={<NightsTable nights={nights} linkState={linkState} />}
      stale={stale}
    >
      <Chart
        option={option}
        height={height}
        ariaLabel={`Calendar of ${metric === 'ahi' ? 'AHI' : 'usage'} per night`}
        onEvents={onEvents}
      />
    </ChartCard>
  );
}
