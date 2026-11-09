import type { ReactElement } from 'react';
import { Link } from 'react-router';

import type { NightSummary } from '../api/types';
import { formatClock, formatDuration, formatNightShort } from '../lib/dates';
import { formatNumber, formatPercent } from '../lib/severity';

interface NightsTableProps {
  readonly nights: readonly NightSummary[];
  readonly linkState?: unknown;
}

/** One row per night with data; the table twin of the night timeline and heatmap. */
export function NightsTable({ nights, linkState }: NightsTableProps): ReactElement {
  return (
    <table>
      <caption className="visually-hidden">Nights in the selected period</caption>
      <thead>
        <tr>
          <th scope="col">Night</th>
          <th scope="col">Mask on</th>
          <th scope="col">Mask off</th>
          <th scope="col" className="num">
            Usage
          </th>
          <th scope="col" className="num">
            Sleep (est.)
          </th>
          <th scope="col" className="num">
            Awake
          </th>
          <th scope="col" className="num">
            Awakenings
          </th>
          <th scope="col" className="num">
            Efficiency
          </th>
          <th scope="col" className="num">
            AHI
          </th>
        </tr>
      </thead>
      <tbody>
        {nights.map((night) => (
          <tr key={night.date}>
            <th scope="row">
              <Link to={`/night/${night.date}`} state={linkState}>
                {formatNightShort(night.date)}
              </Link>
            </th>
            <td>{formatClock(night.start)}</td>
            <td>{formatClock(night.end)}</td>
            <td className="num">{formatDuration(night.usageMinutes)}</td>
            <td className="num">{formatDuration(night.sleepMinutes)}</td>
            <td className="num">{formatDuration(night.awakeMinutes)}</td>
            <td className="num">{night.awakenings}</td>
            <td className="num">{formatPercent(night.sleepEfficiency)}</td>
            <td className="num">{formatNumber(night.ahi, 2)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
