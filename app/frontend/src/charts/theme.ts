import type { ChartOption } from './echarts';
import type { ChartPalette } from './palette';

type TooltipOption = Exclude<ChartOption['tooltip'], unknown[] | undefined>;

export const FONT_FAMILY = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export function textStyle(palette: ChartPalette): { color: string; fontFamily: string; fontSize: number } {
  return { color: palette.textSecondary, fontFamily: FONT_FAMILY, fontSize: 12 };
}

export function baseTooltip(palette: ChartPalette): TooltipOption {
  return {
    backgroundColor: palette.tooltipBackground,
    borderColor: palette.tooltipBorder,
    borderWidth: 1,
    padding: [8, 10],
    textStyle: { color: palette.textPrimary, fontFamily: FONT_FAMILY, fontSize: 12 },
    extraCssText: 'border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,0.12);',
    confine: true,
  };
}

export function axisLineStyle(palette: ChartPalette): {
  axisLine: { lineStyle: { color: string } };
  axisTick: { show: false };
  axisLabel: { color: string; fontFamily: string; fontSize: number };
} {
  return {
    axisLine: { lineStyle: { color: palette.axis } },
    axisTick: { show: false },
    axisLabel: { color: palette.textMuted, fontFamily: FONT_FAMILY, fontSize: 11 },
  };
}

export function splitLineStyle(palette: ChartPalette): {
  show: true;
  lineStyle: { color: string; width: 1; type: 'solid' };
} {
  return { show: true, lineStyle: { color: palette.grid, width: 1, type: 'solid' } };
}

export function axisNameStyle(palette: ChartPalette): { color: string; fontFamily: string; fontSize: number } {
  return { color: palette.textMuted, fontFamily: FONT_FAMILY, fontSize: 11 };
}

/** One line of an HTML tooltip: value leads (strong), series name follows, keyed by a short line. */
export function tooltipRow(color: string, label: string, value: string): string {
  return `<div style="display:flex;align-items:center;gap:8px;line-height:1.6">
<span style="display:inline-block;width:12px;height:3px;border-radius:2px;background:${color}"></span>
<strong style="min-width:3.5em">${value}</strong><span style="opacity:.75">${label}</span></div>`;
}

export function tooltipTitle(text: string): string {
  return `<div style="font-weight:600;margin-bottom:4px">${text}</div>`;
}
