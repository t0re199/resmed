/**
 * Type guards for ECharts event / formatter params, which the library types
 * loosely. We read only what we need and verify it at runtime.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function readDataIndex(params: unknown): number | null {
  if (isRecord(params) && typeof params.dataIndex === 'number') {
    return params.dataIndex;
  }
  return null;
}

export function readSeriesId(params: unknown): string | null {
  if (isRecord(params) && typeof params.seriesId === 'string') {
    return params.seriesId;
  }
  return null;
}

export function readComponentType(params: unknown): string | null {
  if (isRecord(params) && typeof params.componentType === 'string') {
    return params.componentType;
  }
  return null;
}

/** First element of an axis-tooltip params array (or the params object itself). */
export function readAxisIndex(params: unknown): number | null {
  const first = Array.isArray(params) ? params[0] : params;
  return readDataIndex(first);
}

export interface AxisTooltipItem {
  readonly seriesName: string;
  readonly seriesId: string;
  readonly color: string;
  readonly value: unknown;
  readonly dataIndex: number;
  readonly axisValue: unknown;
}

export function readAxisItems(params: unknown): AxisTooltipItem[] {
  const list: unknown[] = Array.isArray(params) ? params : [params];
  return list.flatMap((item) => {
    if (!isRecord(item) || typeof item.dataIndex !== 'number') {
      return [];
    }
    return [
      {
        seriesName: typeof item.seriesName === 'string' ? item.seriesName : '',
        seriesId: typeof item.seriesId === 'string' ? item.seriesId : '',
        color: typeof item.color === 'string' ? item.color : 'currentColor',
        value: item.value,
        dataIndex: item.dataIndex,
        axisValue: item.axisValue,
      },
    ];
  });
}

/** Extract the y value from a `[x, y]` pair or a plain number. */
export function readNumericValue(value: unknown, index = 1): number | null {
  if (typeof value === 'number') {
    return value;
  }
  if (Array.isArray(value)) {
    const item: unknown = value[index];
    return typeof item === 'number' ? item : null;
  }
  return null;
}

/** Visible window of a dataZoom event as start/end percentages. */
export function readZoomPercent(params: unknown): { start: number; end: number } | null {
  const source = isRecord(params) && Array.isArray(params.batch) ? params.batch[0] : params;
  if (isRecord(source) && typeof source.start === 'number' && typeof source.end === 'number') {
    return { start: source.start, end: source.end };
  }
  return null;
}

/** Escape text that goes into an HTML tooltip string. */
export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
