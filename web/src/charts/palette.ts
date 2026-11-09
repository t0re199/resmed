import type { EventType, SleepState } from '../api/types';
import type { ColorScheme } from '../hooks/useColorScheme';
import type { AhiSeverity } from '../lib/severity';

/**
 * Chart colors (dataviz reference palette). Categorical sets were run through
 * the palette validator for adjacent-pair CVD separation in both modes:
 * - events (violet, aqua, yellow, magenta): worst adjacent CVD ΔE 9.1 light / 8.4 dark
 * - sleep (blue, orange) + neutral gray for "mask off" (absence of therapy).
 */
export interface ChartPalette {
  readonly surface: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly textMuted: string;
  readonly grid: string;
  readonly axis: string;
  readonly tooltipBackground: string;
  readonly tooltipBorder: string;
  readonly events: Readonly<Record<EventType, string>>;
  readonly sleep: Readonly<Record<SleepState, string>>;
  /** Single-series accent (slot 1 blue). */
  readonly accent: string;
  /** Second line in the same plot (mask pressure). */
  readonly accentSecondary: string;
  readonly reference: string;
  readonly highlight: string;
  /** Sequential blue ramp, light → dark (light mode) / dark → light (dark mode). */
  readonly sequential: readonly string[];
  readonly status: Readonly<Record<AhiSeverity, string>>;
}

const STATUS: Readonly<Record<AhiSeverity, string>> = {
  normal: '#0ca30c',
  mild: '#fab219',
  moderate: '#ec835a',
  severe: '#d03b3b',
};

const LIGHT: ChartPalette = {
  surface: '#fcfcfb',
  textPrimary: '#0b0b0b',
  textSecondary: '#52514e',
  textMuted: '#898781',
  grid: '#e1e0d9',
  axis: '#c3c2b7',
  tooltipBackground: '#fcfcfb',
  tooltipBorder: 'rgba(11,11,11,0.10)',
  events: { obstructive: '#6250d6', central: '#1baf7a', hypopnea: '#eda100', unclassified: '#e87ba4' },
  sleep: { asleep: '#2a78d6', awake: '#eb6834', mask_off: '#c3c2b7' },
  accent: '#2a78d6',
  accentSecondary: '#eb6834',
  reference: '#d03b3b',
  highlight: 'rgba(235,104,52,0.18)',
  sequential: ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b'],
  status: STATUS,
};

const DARK: ChartPalette = {
  surface: '#1a1a19',
  textPrimary: '#f0efec',
  textSecondary: '#c3c2b7',
  textMuted: '#898781',
  grid: '#2c2c2a',
  axis: '#383835',
  tooltipBackground: '#262624',
  tooltipBorder: 'rgba(255,255,255,0.10)',
  events: { obstructive: '#9085e9', central: '#199e70', hypopnea: '#c98500', unclassified: '#d55181' },
  sleep: { asleep: '#3987e5', awake: '#d95926', mask_off: '#52514e' },
  accent: '#3987e5',
  accentSecondary: '#d95926',
  reference: '#e66767',
  highlight: 'rgba(217,89,38,0.25)',
  sequential: ['#184f95', '#1c5cab', '#256abf', '#2a78d6', '#5598e7', '#86b6ef', '#b7d3f6'],
  status: STATUS,
};

export function chartPalette(scheme: ColorScheme): ChartPalette {
  return scheme === 'dark' ? DARK : LIGHT;
}

export const EVENT_LABELS: Readonly<Record<EventType, string>> = {
  obstructive: 'Obstructive apnea',
  central: 'Central apnea',
  hypopnea: 'Hypopnea',
  unclassified: 'Unclassified apnea',
};

export const SLEEP_LABELS: Readonly<Record<SleepState, string>> = {
  asleep: 'Asleep (est.)',
  awake: 'Awake, mask on (est.)',
  mask_off: 'Mask off',
};
