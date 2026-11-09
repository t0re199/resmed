import { type ReactElement, useCallback, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { useMeta, useNightDetails, useNights } from '../api/queries';
import { Actogram } from '../components/Actogram';
import { CalendarHeatmap } from '../components/CalendarHeatmap';
import { EventsChart } from '../components/EventsChart';
import { KpiTiles } from '../components/KpiTiles';
import { NightDetailContent } from '../components/night/NightDetailContent';
import { PeriodControls } from '../components/PeriodControls';
import { SleepChart } from '../components/SleepChart';
import { EmptyState, ErrorState, Loading } from '../components/Status';
import ui from '../components/ui.module.css';
import { useChartPalette } from '../hooks/useChartPalette';
import { useDataBounds } from '../hooks/useDataBounds';
import { usePeriodParams } from '../hooks/usePeriodParams';
import { type Bucket, bucketNights, summarizeNights } from '../lib/aggregate';
import { type DateKey, formatNightLong } from '../lib/dates';
import { overviewLinkState } from '../lib/navigation';
import {
  type DataBounds,
  clampRange,
  countNights,
  defaultGranularity,
  matchPreset,
  selectionRange,
  shiftRange,
} from '../lib/period';
import styles from './Page.module.css';

/** Load per-night sleep/wake detail for the timeline only up to this many nights. */
const MAX_DETAIL_NIGHTS = 31;
/** Low resolution is enough for the hypnogram and event times. */
const TIMELINE_DETAIL_STEP = 300;
/** Show the calendar heatmap for ranges longer than this. */
const HEATMAP_MIN_NIGHTS = 93;

const NO_DATES: readonly DateKey[] = [];

export function OverviewPage(): ReactElement {
  const meta = useMeta();
  const bounds = useDataBounds(meta.data);
  if (meta.isPending) {
    return <Loading label="Loading…" />;
  }
  if (meta.isError) {
    return <ErrorState title="Could not reach the data server" error={meta.error} onRetry={() => void meta.refetch()} />;
  }
  if (bounds === null) {
    return (
      <EmptyState title="No nights recorded yet">
        Copy the SD card from the machine and use “Reload data”.
      </EmptyState>
    );
  }
  return <Overview bounds={bounds} />;
}

function Overview({ bounds }: { readonly bounds: DataBounds }): ReactElement {
  const period = usePeriodParams();
  const navigate = useNavigate();
  const location = useLocation();
  const palette = useChartPalette();

  const nominal = selectionRange(period.selection, bounds);
  const { from: nominalFrom, to: nominalTo } = nominal;
  const range = useMemo(() => ({ from: nominalFrom, to: nominalTo }), [nominalFrom, nominalTo]);
  const effective = useMemo(() => clampRange(range, bounds), [range, bounds]);
  const granularity = period.granularity ?? defaultGranularity(effective ?? range);
  const activePreset = period.selection.kind === 'preset' ? period.selection.preset : matchPreset(range, bounds);

  const nightsQuery = useNights(effective);
  const nights = useMemo(() => nightsQuery.data ?? [], [nightsQuery.data]);
  const stale = nightsQuery.isPlaceholderData;

  const buckets = useMemo(
    () => (effective === null ? [] : bucketNights(nights, effective, granularity)),
    [nights, effective, granularity],
  );
  const stats = useMemo(
    () => (effective === null ? null : summarizeNights(nights, countNights(effective))),
    [nights, effective],
  );

  const wantsDetails = granularity === 'night' && effective !== null && countNights(effective) <= MAX_DETAIL_NIGHTS;
  const detailDates = useMemo(
    () => (wantsDetails && !stale ? nights.map((night) => night.date) : NO_DATES),
    [wantsDetails, stale, nights],
  );
  const details = useNightDetails(detailDates, TIMELINE_DETAIL_STEP);

  const linkState = useMemo(() => overviewLinkState(location.search), [location.search]);
  const openNight = useCallback(
    (date: DateKey) => {
      void navigate(`/night/${date}`, { state: linkState });
    },
    [navigate, linkState],
  );
  const { setSelection } = period;
  const selectBucket = useCallback(
    (bucket: Bucket) => {
      if (bucket.granularity === 'night') {
        if (bucket.nights.length > 0) {
          openNight(bucket.key);
        }
        return;
      }
      setSelection({ kind: 'custom', range: bucket.range });
    },
    [openNight, setSelection],
  );

  const controls = (
    <PeriodControls
      bounds={bounds}
      activePreset={activePreset}
      range={range}
      effectiveRange={effective}
      granularity={granularity}
      granularityIsAuto={period.granularity === null}
      previousRange={shiftRange(range, -1, bounds)}
      nextRange={shiftRange(range, 1, bounds)}
      onSelect={period.setSelection}
      onGranularity={period.setGranularity}
    />
  );

  if (effective === null) {
    return (
      <div className={styles.page}>
        {controls}
        <EmptyState title="No recorded nights in this period">
          <span>
            Data is available from {formatNightLong(bounds.firstNight)} to {formatNightLong(bounds.lastNight)}.
          </span>
        </EmptyState>
      </div>
    );
  }

  let content: ReactElement;
  if (nightsQuery.isPending) {
    content = <Loading label="Loading nights…" />;
  } else if (nightsQuery.isError) {
    content = (
      <ErrorState title="Could not load nights" error={nightsQuery.error} onRetry={() => void nightsQuery.refetch()} />
    );
  } else if (stats === null) {
    content = (
      <EmptyState title="No therapy recorded in this period">
        <span>The machine was not used on these nights, or the data has not been copied from the SD card yet.</span>
      </EmptyState>
    );
  } else if (effective.from === effective.to && !stale) {
    content = (
      <>
        <div className={styles.sectionHeader}>
          <h2>Night of {formatNightLong(effective.from)}</h2>
          <Link className={ui.button} to={`/night/${effective.from}`} state={linkState}>
            Open full page
          </Link>
        </div>
        <NightDetailContent key={effective.from} date={effective.from} />
      </>
    );
  } else {
    content = (
      <>
        <KpiTiles stats={stats} single={false} />
        {granularity === 'night' && (
          <Actogram
            nights={nights}
            range={effective}
            details={wantsDetails ? details.byDate : null}
            detailsLoading={wantsDetails && details.isLoading}
            palette={palette}
            stale={stale}
            linkState={linkState}
            onSelectNight={openNight}
          />
        )}
        <div className={styles.chartsGrid}>
          <EventsChart buckets={buckets} palette={palette} stale={stale} onSelectBucket={selectBucket} />
          <SleepChart buckets={buckets} palette={palette} stale={stale} onSelectBucket={selectBucket} />
        </div>
        {countNights(effective) >= HEATMAP_MIN_NIGHTS && (
          <CalendarHeatmap
            nights={nights}
            range={effective}
            palette={palette}
            stale={stale}
            linkState={linkState}
            onSelectNight={openNight}
          />
        )}
      </>
    );
  }

  return (
    <div className={styles.page}>
      {controls}
      {content}
    </div>
  );
}
