import { setDisplayTimeZone } from '../lib/dates';
import type { z } from 'zod';

import {
  flowWindowSchema,
  metaSchema,
  nightDetailSchema,
  nightSummariesSchema,
  reloadResultSchema,
} from './schemas';
import type { FlowWindow, Meta, NightDetail, NightSummary } from './types';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

async function readErrorDetail(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body === 'object' && body !== null && 'detail' in body && typeof body.detail === 'string') {
      return body.detail;
    }
  } catch {
    // Body was not JSON; fall through to the status text.
  }
  return response.statusText || `HTTP ${response.status}`;
}

async function requestJson<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  init: RequestInit = {},
): Promise<z.infer<Schema>> {
  const response = await fetch(path, { ...init, headers: { Accept: 'application/json', ...init.headers } });
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorDetail(response));
  }
  const body: unknown = await response.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(response.status, `Unexpected response from ${path}: ${parsed.error.message}`);
  }
  return parsed.data;
}

function withQuery(path: string, params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return query === '' ? path : `${path}?${query}`;
}

export async function fetchMeta(signal?: AbortSignal): Promise<Meta> {
  const meta = await requestJson('/api/meta', metaSchema, { signal: signal ?? null });
  // Every displayed time is rendered in the machine's time zone.
  setDisplayTimeZone(meta.timeZone);
  return meta;
}

export function fetchNights(from: string, to: string, signal?: AbortSignal): Promise<NightSummary[]> {
  return requestJson(withQuery('/api/nights', { from, to }), nightSummariesSchema, { signal: signal ?? null });
}

export function fetchNightDetail(date: string, stepSec: number, signal?: AbortSignal): Promise<NightDetail> {
  return requestJson(withQuery(`/api/nights/${encodeURIComponent(date)}`, { step: stepSec }), nightDetailSchema, {
    signal: signal ?? null,
  });
}

export function fetchFlow(start: string, end: string, signal?: AbortSignal): Promise<FlowWindow> {
  return requestJson(withQuery('/api/flow', { start, end }), flowWindowSchema, { signal: signal ?? null });
}

export async function reloadData(): Promise<void> {
  await requestJson('/api/reload', reloadResultSchema, { method: 'POST' });
}
