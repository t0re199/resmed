import type { ReactElement } from 'react';

import { type Bucket, bucketLongLabel } from '../lib/aggregate';
import { formatDuration } from '../lib/dates';
import { formatNumber } from '../lib/severity';

interface BucketTableProps {
  readonly buckets: readonly Bucket[];
  readonly variant: 'events' | 'sleep';
}

/** Accessible table twin of the overview charts. */
export function BucketTable({ buckets, variant }: BucketTableProps): ReactElement {
  const perNight = buckets[0]?.granularity !== 'night';
  return (
    <table>
      <caption className="visually-hidden">
        {variant === 'events' ? 'Breathing events per period' : 'Sleep per period'}
      </caption>
      <thead>
        <tr>
          <th scope="col">Period</th>
          {perNight && (
            <th scope="col" className="num">
              Nights used
            </th>
          )}
          {variant === 'events' ? (
            <>
              <th scope="col" className="num">
                AHI
              </th>
              <th scope="col" className="num">
                Obstructive
              </th>
              <th scope="col" className="num">
                Central
              </th>
              <th scope="col" className="num">
                Hypopnea
              </th>
              <th scope="col" className="num">
                Unclassified
              </th>
              <th scope="col" className="num">
                Leak p95
              </th>
            </>
          ) : (
            <>
              <th scope="col" className="num">
                {perNight ? 'Avg usage' : 'Usage'}
              </th>
              <th scope="col" className="num">
                {perNight ? 'Avg sleep' : 'Sleep'}
              </th>
              <th scope="col" className="num">
                {perNight ? 'Avg awake' : 'Awake'}
              </th>
              <th scope="col" className="num">
                {perNight ? 'Avg mask off' : 'Mask off'}
              </th>
              <th scope="col" className="num">
                {perNight ? 'Avg awakenings' : 'Awakenings'}
              </th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {buckets.map((bucket) => {
          const stats = bucket.stats;
          return (
            <tr key={bucket.key}>
              <th scope="row">{bucketLongLabel(bucket)}</th>
              {perNight && (
                <td className="num">
                  {stats?.nightsWithData ?? 0} / {stats?.calendarNights ?? bucket.nights.length}
                </td>
              )}
              {stats === null ? (
                <td className="num" colSpan={variant === 'events' ? 6 : 5}>
                  No data
                </td>
              ) : variant === 'events' ? (
                <>
                  <td className="num">{formatNumber(stats.ahi, 2)}</td>
                  <td className="num">{stats.events.obstructive}</td>
                  <td className="num">{stats.events.central}</td>
                  <td className="num">{stats.events.hypopnea}</td>
                  <td className="num">{stats.events.unclassified}</td>
                  <td className="num">{formatNumber(stats.avgLeakP95)}</td>
                </>
              ) : (
                <>
                  <td className="num">{formatDuration(stats.avgUsageMinutes)}</td>
                  <td className="num">{formatDuration(stats.avgSleepMinutes)}</td>
                  <td className="num">{formatDuration(stats.avgAwakeMinutes)}</td>
                  <td className="num">{formatDuration(stats.avgMaskOffMinutes)}</td>
                  <td className="num">{formatNumber(stats.avgAwakenings, perNight ? 1 : 0)}</td>
                </>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
