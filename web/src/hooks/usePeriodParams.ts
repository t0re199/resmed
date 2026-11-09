import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

import {
  type Granularity,
  type PeriodParams,
  type PeriodSelection,
  parsePeriodParams,
  periodToParams,
} from '../lib/period';

export interface PeriodParamsState extends PeriodParams {
  /** Select a new period. Granularity goes back to automatic unless kept. */
  readonly setSelection: (selection: PeriodSelection, options?: { keepGranularity?: boolean }) => void;
  /** Explicit granularity, or null for automatic. */
  readonly setGranularity: (granularity: Granularity | null) => void;
}

/** Period selection persisted in the URL query string so views are linkable. */
export function usePeriodParams(): PeriodParamsState {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = useMemo(() => parsePeriodParams(searchParams), [searchParams]);

  const setSelection = useCallback(
    (selection: PeriodSelection, options?: { keepGranularity?: boolean }) => {
      setSearchParams((previous) => {
        const current = parsePeriodParams(previous);
        const granularity = options?.keepGranularity === true ? current.granularity : null;
        return periodToParams({ selection, granularity });
      });
    },
    [setSearchParams],
  );

  const setGranularity = useCallback(
    (granularity: Granularity | null) => {
      setSearchParams((previous) => periodToParams({ ...parsePeriodParams(previous), granularity }));
    },
    [setSearchParams],
  );

  return { ...params, setSelection, setGranularity };
}
