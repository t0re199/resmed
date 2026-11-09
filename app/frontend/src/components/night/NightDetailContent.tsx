import { type ReactElement, useCallback, useState } from 'react';

import { isNotFound } from '../../api/client';
import { useNightDetail } from '../../api/queries';
import type { NightEvent } from '../../api/types';
import { useChartPalette } from '../../hooks/useChartPalette';
import { ChartCard } from '../ChartCard';
import { InfoTip } from '../InfoTip';
import { EmptyState, ErrorState, Loading } from '../Status';
import { EventTable } from './EventTable';
import { eventKey } from './eventKey';
import { FlowWaveform } from './FlowWaveform';
import { NightCharts } from './NightCharts';
import styles from './NightDetailContent.module.css';
import { NightSummaryPanel } from './NightSummaryPanel';
import { type ZoomWindow, stepForZoom } from './zoom';

interface NightDetailContentProps {
  readonly date: string;
  /** Hide the summary tiles when the caller already shows them. */
  readonly showSummary?: boolean;
}

/**
 * Everything about one night. Mount with `key={date}` so zoom and the selected
 * event reset when the night changes.
 */
export function NightDetailContent({ date, showSummary = true }: NightDetailContentProps): ReactElement {
  const palette = useChartPalette();
  const [zoom, setZoom] = useState<ZoomWindow | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const query = useNightDetail(date, stepForZoom(zoom));
  const selectEvent = useCallback((event: NightEvent) => setSelectedKey(eventKey(event)), []);

  if (query.isPending) {
    return <Loading label="Loading night…" />;
  }
  if (query.isError) {
    if (isNotFound(query.error)) {
      return <EmptyState title="No therapy recorded this night">The machine has no data for this date.</EmptyState>;
    }
    return <ErrorState title="Could not load this night" error={query.error} onRetry={() => void query.refetch()} />;
  }

  const detail = query.data;
  const selectedEvent = detail.events.find((event) => eventKey(event) === selectedKey) ?? null;

  return (
    <div className={styles.stack}>
      {showSummary && <NightSummaryPanel summary={detail.summary} />}
      <NightCharts
        detail={detail}
        palette={palette}
        zoom={zoom}
        onZoomChange={setZoom}
        selectedEvent={selectedEvent}
        onSelectEvent={selectEvent}
        loadingFiner={query.isPlaceholderData}
      />
      <ChartCard
        title={
          <>
            Events ({detail.events.length})
            <InfoTip topic="ahi" label="What are these events?" />
          </>
        }
        subtitle="Pick an event to see the raw breathing waveform 90 seconds before and after it."
      >
        {detail.events.length === 0 ? (
          <EmptyState title="No breathing events this night" />
        ) : (
          <div className={styles.eventsLayout}>
            <EventTable events={detail.events} palette={palette} selectedKey={selectedKey} onSelect={selectEvent} />
            {selectedEvent === null ? (
              <div className={styles.hint}>
                Select an event in the list (or a marker on the chart above) to see the breathing around it.
              </div>
            ) : (
              <FlowWaveform event={selectedEvent} palette={palette} />
            )}
          </div>
        )}
      </ChartCard>
    </div>
  );
}
