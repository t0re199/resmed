import type { z } from 'zod';

import type {
  eventCountsSchema,
  eventTypeSchema,
  flowWindowSchema,
  metaSchema,
  nightDetailSchema,
  nightSummarySchema,
  percentilesSchema,
  sleepStateSchema,
} from './schemas';

export type EventType = z.infer<typeof eventTypeSchema>;
export type SleepState = z.infer<typeof sleepStateSchema>;
export type Percentiles = z.infer<typeof percentilesSchema>;
export type EventCounts = z.infer<typeof eventCountsSchema>;
export type NightSummary = z.infer<typeof nightSummarySchema>;
export type Meta = z.infer<typeof metaSchema>;
export type NightDetail = z.infer<typeof nightDetailSchema>;
export type NightEvent = NightDetail['events'][number];
export type HypnogramSegment = NightDetail['hypnogram'][number];
export type NightSeries = NightDetail['series'];
export type SeriesKey = Exclude<keyof NightSeries, 'start' | 'stepSec'>;
export type FlowWindow = z.infer<typeof flowWindowSchema>;
