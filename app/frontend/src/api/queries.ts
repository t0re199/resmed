import {
  type UseQueryResult,
  keepPreviousData,
  skipToken,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from '@tanstack/react-query';

import type { DateRange } from '../lib/period';
import { fetchFlow, fetchMeta, fetchNightDetail, fetchNights, isNotFound, reloadData } from './client';
import type { FlowWindow, Meta, NightDetail, NightSummary } from './types';

export const queryKeys = {
  meta: ['meta'] as const,
  nights: (from: string, to: string) => ['nights', from, to] as const,
  night: (date: string, step: number) => ['night', date, step] as const,
  flow: (start: string, end: string) => ['flow', start, end] as const,
};

export function useMeta(): UseQueryResult<Meta> {
  return useQuery({
    queryKey: queryKeys.meta,
    queryFn: ({ signal }) => fetchMeta(signal),
    staleTime: 5 * 60_000,
  });
}

export function useNights(range: DateRange | null): UseQueryResult<NightSummary[]> {
  return useQuery({
    queryKey: queryKeys.nights(range?.from ?? '', range?.to ?? ''),
    queryFn: range === null ? skipToken : ({ signal }) => fetchNights(range.from, range.to, signal),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
  });
}

function retryUnlessNotFound(failureCount: number, error: Error): boolean {
  return !isNotFound(error) && failureCount < 2;
}

export function useNightDetail(date: string, stepSec: number): UseQueryResult<NightDetail> {
  return useQuery({
    queryKey: queryKeys.night(date, stepSec),
    queryFn: ({ signal }) => fetchNightDetail(date, stepSec, signal),
    // Keep the previous resolution on screen while a finer one loads (same night only).
    placeholderData: (previous) => (previous?.summary.date === date ? previous : undefined),
    retry: retryUnlessNotFound,
    staleTime: 10 * 60_000,
  });
}

export interface NightDetailsResult {
  /** Loaded details keyed by night date. */
  readonly byDate: ReadonlyMap<string, NightDetail>;
  readonly isLoading: boolean;
  readonly isError: boolean;
}

/** Low-resolution details for several nights (used by the night timeline). */
export function useNightDetails(dates: readonly string[], stepSec: number): NightDetailsResult {
  return useQueries({
    queries: dates.map((date) => ({
      queryKey: queryKeys.night(date, stepSec),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchNightDetail(date, stepSec, signal),
      retry: retryUnlessNotFound,
      staleTime: 10 * 60_000,
    })),
    combine: (results) => {
      const byDate = new Map<string, NightDetail>();
      for (const result of results) {
        if (result.data !== undefined) {
          byDate.set(result.data.summary.date, result.data);
        }
      }
      return {
        byDate,
        isLoading: results.some((result) => result.isPending),
        isError: results.some((result) => result.isError),
      };
    },
  });
}

export interface FlowRequest {
  readonly start: string;
  readonly end: string;
}

export function useFlow(request: FlowRequest | null): UseQueryResult<FlowWindow> {
  return useQuery({
    queryKey: queryKeys.flow(request?.start ?? '', request?.end ?? ''),
    queryFn: request === null ? skipToken : ({ signal }) => fetchFlow(request.start, request.end, signal),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useReloadData(): UseMutationResult<void, Error, void> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: reloadData,
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
