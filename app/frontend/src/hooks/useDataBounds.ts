import { useMemo } from 'react';

import type { Meta } from '../api/types';
import type { DataBounds } from '../lib/period';

/** Data bounds from Meta; null when the card has no nights yet. */
export function useDataBounds(meta: Meta | undefined): DataBounds | null {
  return useMemo(() => {
    if (meta === undefined || meta.firstNight === null || meta.lastNight === null) {
      return null;
    }
    return { firstNight: meta.firstNight, lastNight: meta.lastNight, nights: meta.nights };
  }, [meta]);
}
