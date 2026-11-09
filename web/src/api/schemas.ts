import { z } from 'zod';

/**
 * Runtime schemas mirroring docs/api.md. Every API response is parsed through
 * these, so the rest of the app can trust the inferred types.
 */

export const EVENT_TYPES = ['obstructive', 'central', 'hypopnea', 'unclassified'] as const;
export const SLEEP_STATES = ['asleep', 'awake', 'mask_off'] as const;

export const eventTypeSchema = z.enum(EVENT_TYPES);
export const sleepStateSchema = z.enum(SLEEP_STATES);

const nullableNumber = z.number().nullable();

export const percentilesSchema = z.object({
  p50: nullableNumber,
  p95: nullableNumber,
  max: nullableNumber,
});

export const eventCountsSchema = z.object({
  obstructive: z.number(),
  central: z.number(),
  hypopnea: z.number(),
  unclassified: z.number(),
});

export const settingsSchema = z.object({
  mode: z.string().nullable(),
  minPressure: nullableNumber,
  maxPressure: nullableNumber,
  eprLevel: nullableNumber,
});

export const nightSummarySchema = z.object({
  date: z.string(),
  start: z.string(),
  end: z.string(),
  usageMinutes: z.number(),
  inBedMinutes: z.number(),
  sleepMinutes: z.number(),
  awakeMinutes: z.number(),
  maskOffMinutes: z.number(),
  sleepEfficiency: nullableNumber,
  awakenings: z.number(),
  maskOffCount: z.number(),
  sessions: z.number(),
  events: eventCountsSchema,
  csrMinutes: z.number(),
  ahi: z.number(),
  oai: z.number(),
  cai: z.number(),
  hi: z.number(),
  uai: z.number(),
  deviceAhi: nullableNumber,
  leak: percentilesSchema,
  pressure: percentilesSchema,
  respRate: percentilesSchema,
  tidalVolume: percentilesSchema,
  minuteVent: percentilesSchema,
  flowLimitation: percentilesSchema,
  snore: percentilesSchema,
  settings: settingsSchema.nullable(),
});

export const nightSummariesSchema = z.array(nightSummarySchema);

export const metaSchema = z.object({
  device: z.object({
    model: z.string(),
    serial: z.string(),
    firmware: z.string().nullable(),
  }),
  firstNight: z.string().nullable(),
  lastNight: z.string().nullable(),
  nights: z.array(z.string()),
  timeZone: z.string(),
  clockOffsetMinutes: z.number(),
});

const intervalSchema = z.object({ start: z.string(), end: z.string() });
const sampleArraySchema = z.array(nullableNumber);

export const nightDetailSchema = z.object({
  summary: nightSummarySchema,
  segments: z.array(intervalSchema),
  hypnogram: z.array(intervalSchema.extend({ state: sleepStateSchema })),
  events: z.array(
    z.object({
      time: z.string(),
      type: eventTypeSchema,
      durationSec: nullableNumber,
    }),
  ),
  csr: z.array(intervalSchema),
  series: z.object({
    start: z.string(),
    stepSec: z.number(),
    pressure: sampleArraySchema,
    maskPressure: sampleArraySchema,
    leak: sampleArraySchema,
    respRate: sampleArraySchema,
    tidalVolume: sampleArraySchema,
    minuteVent: sampleArraySchema,
    flowLimitation: sampleArraySchema,
    snore: sampleArraySchema,
  }),
});

export const flowWindowSchema = z.object({
  start: z.string(),
  sampleRate: z.number(),
  flow: sampleArraySchema,
  pressure: sampleArraySchema,
});

export const reloadResultSchema = z.unknown();
