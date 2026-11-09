import type { ReactElement } from 'react';

import type { NightEvent } from '../../api/types';
import { type ChartPalette, EVENT_LABELS } from '../../charts/palette';
import { cx } from '../../lib/cx';
import { formatClockSeconds } from '../../lib/dates';
import styles from './EventTable.module.css';
import { eventKey } from './eventKey';

interface EventTableProps {
  readonly events: readonly NightEvent[];
  readonly palette: ChartPalette;
  readonly selectedKey: string | null;
  readonly onSelect: (event: NightEvent) => void;
}

export function EventTable({ events, palette, selectedKey, onSelect }: EventTableProps): ReactElement {
  return (
    <div className={styles.wrap}>
      <table>
        <caption className="visually-hidden">Breathing events during the night</caption>
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Type</th>
            <th scope="col" className="num">
              Duration
            </th>
            <th scope="col">
              <span className="visually-hidden">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => {
            const key = eventKey(event);
            const selected = key === selectedKey;
            return (
              <tr
                key={key}
                className={cx(styles.row, selected && styles.selected)}
                aria-selected={selected}
                onClick={() => onSelect(event)}
              >
                <td className="num">{formatClockSeconds(event.time)}</td>
                <td>
                  <span className={styles.type}>
                    <span
                      aria-hidden="true"
                      className={styles.swatch}
                      style={{ background: palette.events[event.type] }}
                    />
                    {EVENT_LABELS[event.type]}
                  </span>
                </td>
                <td className="num">{event.durationSec === null ? '—' : `${Math.round(event.durationSec)} s`}</td>
                <td>
                  <button
                    type="button"
                    className={styles.rowButton}
                    aria-label={`View breathing around ${EVENT_LABELS[event.type]} at ${formatClockSeconds(event.time)}`}
                    onClick={(clickEvent) => {
                      clickEvent.stopPropagation();
                      onSelect(event);
                    }}
                  >
                    {selected ? 'Shown' : 'View'}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
