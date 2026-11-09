import { type ReactElement, type ReactNode, useId, useState } from 'react';

import { cx } from '../lib/cx';
import styles from './ChartCard.module.css';

interface ChartCardProps {
  readonly title: ReactNode;
  readonly subtitle?: ReactNode;
  readonly actions?: ReactNode;
  readonly legend?: ReactNode;
  /** Accessible table twin of the chart, shown on demand. */
  readonly table?: ReactNode;
  /** Dim while newer data loads, keeping the previous frame. */
  readonly stale?: boolean;
  readonly children: ReactNode;
}

export function ChartCard({
  title,
  subtitle,
  actions,
  legend,
  table,
  stale = false,
  children,
}: ChartCardProps): ReactElement {
  const [showTable, setShowTable] = useState(false);
  const titleId = useId();
  return (
    <figure className={styles.card} aria-labelledby={titleId}>
      <div className={styles.header}>
        <div className={styles.titles}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {subtitle !== undefined && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        <div className={styles.actions}>
          {actions}
          {table !== undefined && (
            <button
              type="button"
              className={styles.toggle}
              aria-pressed={showTable}
              onClick={() => setShowTable((previous) => !previous)}
            >
              {showTable ? 'Show chart' : 'Show table'}
            </button>
          )}
        </div>
      </div>
      {!showTable && legend}
      <div className={cx(styles.body, stale && styles.stale)} aria-busy={stale}>
        {showTable && table !== undefined ? <div className={styles.tableWrap}>{table}</div> : children}
      </div>
    </figure>
  );
}

export interface LegendEntry {
  readonly key: string;
  readonly label: string;
  readonly color: string;
  readonly shape?: 'rect' | 'line';
}

export function Legend({ entries }: { readonly entries: readonly LegendEntry[] }): ReactElement {
  return (
    <ul className={styles.legend}>
      {entries.map((entry) => (
        <li key={entry.key} className={styles.legendItem}>
          <span
            aria-hidden="true"
            className={entry.shape === 'line' ? styles.swatchLine : styles.swatchRect}
            style={{ background: entry.color }}
          />
          {entry.label}
        </li>
      ))}
    </ul>
  );
}
