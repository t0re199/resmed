import { type ReactElement, useCallback, useEffect, useRef } from 'react';
import ReactEChartsCore from 'echarts-for-react/esm/core';

import type { EChartsType } from 'echarts/core';

import { type ChartOption, echarts } from './echarts';

export type ChartEventHandler = (params: unknown) => void;

const DEFAULT_GRIDS: readonly number[] = [0];
const NO_EVENTS: Readonly<Record<string, ChartEventHandler>> = {};

interface ChartProps {
  readonly option: ChartOption;
  readonly height: number;
  /** Accessible name for the canvas region (charts also ship a table view). */
  readonly ariaLabel: string;
  readonly onEvents?: Readonly<Record<string, ChartEventHandler>>;
  /** Replace instead of merge on update (use when the series list changes shape). */
  readonly notMerge?: boolean;
  readonly className?: string;
  /**
   * Click anywhere inside a grid (not only on a mark): receives the category
   * index under the pointer. Gives bars a full-column hit area. Grid `i` must
   * use x axis `i`.
   */
  readonly onAxisClick?: (categoryIndex: number) => void;
  readonly axisClickGrids?: readonly number[];
}

function readCategoryIndex(value: unknown): number | null {
  const first: unknown = Array.isArray(value) ? value[0] : value;
  return typeof first === 'number' && Number.isFinite(first) ? Math.round(first) : null;
}

/** Typed wrapper around echarts-for-react using the tree-shaken ECharts core. */
export function Chart({
  option,
  height,
  ariaLabel,
  onEvents,
  notMerge = true,
  className,
  onAxisClick,
  axisClickGrids = DEFAULT_GRIDS,
}: ChartProps): ReactElement {
  // Latest-callback refs so the zrender listener bound once always sees current props.
  const axisClickRef = useRef(onAxisClick);
  const gridsRef = useRef(axisClickGrids);
  useEffect(() => {
    axisClickRef.current = onAxisClick;
    gridsRef.current = axisClickGrids;
  }, [onAxisClick, axisClickGrids]);

  const handleReady = useCallback((instance: EChartsType) => {
    instance.getZr().on('click', (event) => {
      const handler = axisClickRef.current;
      if (handler === undefined) {
        return;
      }
      const point = [event.offsetX, event.offsetY];
      const grid = gridsRef.current.find((gridIndex) => instance.containPixel({ gridIndex }, point));
      if (grid === undefined) {
        return;
      }
      const index = readCategoryIndex(instance.convertFromPixel({ xAxisIndex: grid }, point));
      if (index !== null) {
        handler(index);
      }
    });
  }, []);

  return (
    <div role="img" aria-label={ariaLabel} className={className}>
      <ReactEChartsCore
        echarts={echarts}
        option={option}
        notMerge={notMerge}
        lazyUpdate
        style={{ height, width: '100%' }}
        onEvents={onEvents ?? NO_EVENTS}
        opts={{ renderer: 'canvas' }}
        onChartReady={handleReady}
      />
    </div>
  );
}
