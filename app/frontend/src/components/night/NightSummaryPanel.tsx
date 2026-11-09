import type { ReactElement, ReactNode } from 'react';

import type { NightSummary } from '../../api/types';
import { formatClock, formatDuration } from '../../lib/dates';
import type { GlossaryKey } from '../../lib/glossary';
import { formatNumber, formatPercent, severityInfo } from '../../lib/severity';
import { InfoTip } from '../InfoTip';
import { StatTile } from '../KpiTiles';
import tiles from '../KpiTiles.module.css';
import { SeverityBadge } from '../SeverityBadge';
import styles from './NightSummaryPanel.module.css';

function Fact({
  label,
  info,
  children,
}: {
  readonly label: string;
  readonly info?: GlossaryKey;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div className={styles.fact}>
      <dt>
        {label}
        {info !== undefined && <InfoTip topic={info} label={`About ${label}`} />}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

function formatSettings(settings: NightSummary['settings']): string {
  if (settings === null) {
    return '—';
  }
  const parts = [
    settings.mode,
    settings.minPressure !== null && settings.maxPressure !== null
      ? `${formatNumber(settings.minPressure)}–${formatNumber(settings.maxPressure)} cmH₂O`
      : null,
    settings.eprLevel === null ? null : `EPR ${formatNumber(settings.eprLevel, 0)}`,
  ];
  const text = parts.filter((part): part is string => part !== null && part !== '').join(' · ');
  return text === '' ? '—' : text;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** One plain-language sentence summarising the night. */
function describeNight(summary: NightSummary): string {
  const totalEvents =
    summary.events.obstructive + summary.events.central + summary.events.hypopnea + summary.events.unclassified;
  const severity = severityInfo(summary.ahi);
  const maskOff =
    summary.maskOffCount === 0
      ? 'The mask stayed on all night.'
      : `The mask was off ${plural(summary.maskOffCount, 'time')} (${formatDuration(summary.maskOffMinutes)} in total).`;
  return [
    `In bed from ${formatClock(summary.start)} to ${formatClock(summary.end)}, with the machine in use for ${formatDuration(summary.usageMinutes)}.`,
    `Estimated sleep about ${formatDuration(summary.sleepMinutes)}, waking up ${plural(summary.awakenings, 'time')}.`,
    maskOff,
    `${plural(totalEvents, 'breathing event')} — ${formatNumber(summary.ahi, 1)} per hour, ${severity.label.toLowerCase()} (${severity.range}).`,
  ].join(' ');
}

export function NightSummaryPanel({ summary }: { readonly summary: NightSummary }): ReactElement {
  const { events } = summary;
  return (
    <div className={styles.panel}>
      <p className={styles.narrative}>{describeNight(summary)}</p>
      <div className={tiles.grid}>
        <StatTile
          label="AHI"
          info="ahi"
          value={formatNumber(summary.ahi, 2)}
          unit="/h"
          detail={<SeverityBadge ahi={summary.ahi} />}
        />
        <StatTile
          label="Estimated sleep"
          info="sleepEstimate"
          value={formatDuration(summary.sleepMinutes)}
          detail={`Efficiency ${formatPercent(summary.sleepEfficiency)}`}
        />
        <StatTile
          label="In bed"
          value={formatDuration(summary.inBedMinutes)}
          detail={`${formatClock(summary.start)} → ${formatClock(summary.end)}`}
        />
        <StatTile
          label="Awakenings"
          info="awakenings"
          value={String(summary.awakenings)}
          detail={`${formatDuration(summary.awakeMinutes)} awake with mask on`}
        />
        <StatTile
          label="Mask off"
          info="maskOff"
          value={formatDuration(summary.maskOffMinutes)}
          detail={`${summary.maskOffCount} ${summary.maskOffCount === 1 ? 'time' : 'times'} during the night`}
        />
        <StatTile
          label="Leak (95th pct)"
          info="leak"
          value={formatNumber(summary.leak.p95)}
          unit="L/min"
          detail={`median ${formatNumber(summary.leak.p50)} · max ${formatNumber(summary.leak.max)}`}
        />
      </div>
      <dl className={styles.facts}>
        <Fact label="First mask on">{formatClock(summary.start)}</Fact>
        <Fact label="Last mask off">{formatClock(summary.end)}</Fact>
        <Fact label="Usage (mask on)" info="usage">
          {formatDuration(summary.usageMinutes)} · {summary.sessions} {summary.sessions === 1 ? 'session' : 'sessions'}
        </Fact>
        <Fact label="Sleep efficiency" info="sleepEfficiency">
          {formatPercent(summary.sleepEfficiency)}
        </Fact>
        <Fact label="Obstructive apneas" info="obstructive">
          {events.obstructive} ({formatNumber(summary.oai, 2)}/h)
        </Fact>
        <Fact label="Central apneas" info="central">
          {events.central} ({formatNumber(summary.cai, 2)}/h)
        </Fact>
        <Fact label="Hypopneas" info="hypopnea">
          {events.hypopnea} ({formatNumber(summary.hi, 2)}/h)
        </Fact>
        <Fact label="Unclassified apneas" info="unclassified">
          {events.unclassified} ({formatNumber(summary.uai, 2)}/h)
        </Fact>
        {summary.deviceAhi !== null && (
          <Fact label="AHI reported by machine" info="deviceAhi">
            {formatNumber(summary.deviceAhi, 2)}
          </Fact>
        )}
        {summary.csrMinutes > 0 && <Fact label="Cheyne-Stokes breathing">{formatDuration(summary.csrMinutes)}</Fact>}
        <Fact label="Pressure (median / 95%)" info="pressure">
          {formatNumber(summary.pressure.p50)} / {formatNumber(summary.pressure.p95)} cmH₂O
        </Fact>
        <Fact label="Breathing rate (median)">{formatNumber(summary.respRate.p50, 0)} /min</Fact>
        <Fact label="Settings">{formatSettings(summary.settings)}</Fact>
      </dl>
    </div>
  );
}
