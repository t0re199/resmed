import type { ReactElement, ReactNode } from 'react';

import { formatDuration } from '../lib/dates';
import type { PeriodStats } from '../lib/aggregate';
import type { GlossaryKey } from '../lib/glossary';
import { formatNumber, formatPercent } from '../lib/severity';
import { InfoTip } from './InfoTip';
import styles from './KpiTiles.module.css';
import { SeverityBadge } from './SeverityBadge';

interface StatTileProps {
  readonly label: string;
  readonly info?: GlossaryKey;
  readonly value: ReactNode;
  readonly unit?: string;
  readonly detail?: ReactNode;
}

export function StatTile({ label, info, value, unit, detail }: StatTileProps): ReactElement {
  return (
    <div className={styles.tile}>
      <div className={styles.label}>
        {label}
        {info !== undefined && <InfoTip topic={info} label={`About ${label}`} />}
      </div>
      <div className={styles.value}>
        {value}
        {unit !== undefined && <span className={styles.unit}>{unit}</span>}
      </div>
      {detail !== undefined && <div className={styles.detail}>{detail}</div>}
    </div>
  );
}

interface KpiTilesProps {
  readonly stats: PeriodStats;
  /** Single night: drop the "average" wording. */
  readonly single: boolean;
}

export function KpiTiles({ stats, single }: KpiTilesProps): ReactElement {
  const avg = single ? '' : 'Avg ';
  const perNight = single ? undefined : 'per night with data';
  return (
    <div className={styles.grid}>
      <StatTile
        label={single ? 'AHI' : 'AHI (whole period)'}
        info="ahi"
        value={formatNumber(stats.ahi)}
        unit="/h"
        detail={stats.ahi === null ? undefined : <SeverityBadge ahi={stats.ahi} />}
      />
      <StatTile
        label={`${avg}usage`}
        info="usage"
        value={formatDuration(stats.avgUsageMinutes)}
        detail={perNight}
      />
      <StatTile
        label={`${avg}estimated sleep`}
        info="sleepEstimate"
        value={formatDuration(stats.avgSleepMinutes)}
        detail={`${formatDuration(stats.avgAwakeMinutes)} awake · efficiency ${formatPercent(stats.sleepEfficiency)}`}
      />
      <StatTile
        label={single ? 'Awakenings' : 'Avg awakenings'}
        info="awakenings"
        value={formatNumber(stats.avgAwakenings, single ? 0 : 1)}
        detail={`mask off ${formatDuration(stats.avgMaskOffMinutes)}${single ? '' : ' / night'}`}
      />
      {!single && (
        <StatTile
          label="Nights ≥ 4 h"
          info="compliance"
          value={formatPercent(stats.complianceRate)}
          detail={`${stats.compliantNights} of ${stats.calendarNights} nights · ${stats.nightsWithData} used`}
        />
      )}
      <StatTile
        label={single ? 'Leak (95th pct)' : 'Avg leak (95th pct)'}
        info="leak"
        value={formatNumber(stats.avgLeakP95)}
        unit="L/min"
        detail={
          stats.avgLeakP95 !== null && stats.avgLeakP95 > 24 ? 'Above the 24 L/min large-leak level' : 'Large leak: above 24'
        }
      />
      <StatTile
        label="Total events"
        info="ahi"
        value={stats.totalEvents.toLocaleString()}
        detail={`OA ${stats.events.obstructive} · CA ${stats.events.central} · H ${stats.events.hypopnea} · UA ${stats.events.unclassified}`}
      />
    </div>
  );
}
