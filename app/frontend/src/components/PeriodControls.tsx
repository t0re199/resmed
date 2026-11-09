import { type FormEvent, type ReactElement, useId, useState } from 'react';

import { isDateKey } from '../lib/dates';
import {
  type DataBounds,
  type DateRange,
  GRANULARITIES,
  type Granularity,
  PRESETS,
  type PeriodSelection,
  type PresetId,
  countNights,
  formatRange,
} from '../lib/period';
import styles from './PeriodControls.module.css';
import ui from './ui.module.css';

const GRANULARITY_LABELS: Readonly<Record<Granularity, string>> = {
  night: 'Night',
  week: 'Week',
  month: 'Month',
};

interface PeriodControlsProps {
  readonly bounds: DataBounds;
  /** Preset matching the current range, if any. */
  readonly activePreset: PresetId | null;
  /** The selected range (may extend past the data). */
  readonly range: DateRange;
  /** The selected range clipped to the data; null if nothing overlaps. */
  readonly effectiveRange: DateRange | null;
  readonly granularity: Granularity;
  readonly granularityIsAuto: boolean;
  readonly previousRange: DateRange | null;
  readonly nextRange: DateRange | null;
  readonly onSelect: (selection: PeriodSelection, options?: { keepGranularity?: boolean }) => void;
  readonly onGranularity: (granularity: Granularity | null) => void;
}

export function PeriodControls({
  bounds,
  activePreset,
  range,
  effectiveRange,
  granularity,
  granularityIsAuto,
  previousRange,
  nextRange,
  onSelect,
  onGranularity,
}: PeriodControlsProps): ReactElement {
  const granularityLabelId = useId();
  const shownRange = effectiveRange ?? range;
  const clipped =
    effectiveRange !== null && (effectiveRange.from !== range.from || effectiveRange.to !== range.to);

  return (
    <section className={styles.controls} aria-label="Period">
      <div className={styles.row}>
        <div className={styles.presets} role="group" aria-label="Quick periods">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={preset.id === activePreset ? styles.presetActive : styles.preset}
              aria-pressed={preset.id === activePreset}
              onClick={() => onSelect({ kind: 'preset', preset: preset.id })}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.row}>
        <div className={styles.navigator}>
          <button
            type="button"
            className={ui.iconButton}
            disabled={previousRange === null}
            aria-label="Previous period"
            onClick={() => {
              if (previousRange !== null) {
                onSelect({ kind: 'custom', range: previousRange }, { keepGranularity: true });
              }
            }}
          >
            ‹
          </button>
          <div className={styles.rangeLabel} aria-live="polite">
            <div>{formatRange(shownRange)}</div>
            <div className={styles.rangeNote}>
              {countNights(shownRange)} {countNights(shownRange) === 1 ? 'night' : 'nights'}
              {clipped && ' · limited to recorded data'}
            </div>
          </div>
          <button
            type="button"
            className={ui.iconButton}
            disabled={nextRange === null}
            aria-label="Next period"
            onClick={() => {
              if (nextRange !== null) {
                onSelect({ kind: 'custom', range: nextRange }, { keepGranularity: true });
              }
            }}
          >
            ›
          </button>
        </div>
        <CustomRangeForm
          key={`${shownRange.from}:${shownRange.to}`}
          initial={shownRange}
          bounds={bounds}
          onApply={(custom) => onSelect({ kind: 'custom', range: custom })}
        />
        <div className={styles.spacer} />
        <div className={styles.navigator}>
          <span className={styles.label} id={granularityLabelId}>
            Group by{granularityIsAuto ? ' (auto)' : ''}
          </span>
          <div className={ui.segmented} role="radiogroup" aria-labelledby={granularityLabelId}>
            {GRANULARITIES.map((option) => (
              <label key={option} className={ui.segment}>
                <input
                  type="radio"
                  name={granularityLabelId}
                  className="visually-hidden"
                  value={option}
                  checked={option === granularity}
                  onChange={() => onGranularity(option)}
                />
                {GRANULARITY_LABELS[option]}
              </label>
            ))}
          </div>
          {!granularityIsAuto && (
            <button type="button" className={ui.linkButton} onClick={() => onGranularity(null)}>
              Auto
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

interface CustomRangeFormProps {
  readonly initial: DateRange;
  readonly bounds: DataBounds;
  readonly onApply: (range: DateRange) => void;
}

/** Draft from/to inputs, applied on submit so half-typed dates never hit the URL. */
function CustomRangeForm({ initial, bounds, onApply }: CustomRangeFormProps): ReactElement {
  const fromId = useId();
  const toId = useId();
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const valid = isDateKey(from) && isDateKey(to) && from <= to;
  const changed = from !== initial.from || to !== initial.to;

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (valid) {
      onApply({ from, to });
    }
  }

  return (
    <form className={styles.custom} onSubmit={handleSubmit} aria-label="Custom date range">
      <label htmlFor={fromId}>From</label>
      <input
        id={fromId}
        className={styles.dateInput}
        type="date"
        value={from}
        min={bounds.firstNight}
        max={bounds.lastNight}
        onChange={(event) => setFrom(event.target.value)}
      />
      <label htmlFor={toId}>to</label>
      <input
        id={toId}
        className={styles.dateInput}
        type="date"
        value={to}
        min={bounds.firstNight}
        max={bounds.lastNight}
        onChange={(event) => setTo(event.target.value)}
      />
      <button type="submit" className={ui.button} disabled={!valid || !changed}>
        Apply
      </button>
    </form>
  );
}
