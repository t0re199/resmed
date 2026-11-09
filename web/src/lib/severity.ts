export type AhiSeverity = 'normal' | 'mild' | 'moderate' | 'severe';

export interface SeverityInfo {
  readonly severity: AhiSeverity;
  readonly label: string;
  readonly range: string;
}

const SEVERITIES: readonly SeverityInfo[] = [
  { severity: 'normal', label: 'Normal', range: 'under 5 per hour' },
  { severity: 'mild', label: 'Mild', range: '5 to 15 per hour' },
  { severity: 'moderate', label: 'Moderate', range: '15 to 30 per hour' },
  { severity: 'severe', label: 'Severe', range: '30 or more per hour' },
];

export function ahiSeverity(ahi: number): AhiSeverity {
  if (ahi < 5) {
    return 'normal';
  }
  if (ahi < 15) {
    return 'mild';
  }
  if (ahi < 30) {
    return 'moderate';
  }
  return 'severe';
}

export function severityInfo(ahi: number): SeverityInfo {
  const severity = ahiSeverity(ahi);
  return SEVERITIES.find((info) => info.severity === severity) ?? { severity, label: severity, range: '' };
}

export function formatNumber(value: number | null, fractionDigits = 1): string {
  if (value === null || !Number.isFinite(value)) {
    return '—';
  }
  return value.toLocaleString(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

export function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '—';
  }
  return `${Math.round(value * 100)}%`;
}
