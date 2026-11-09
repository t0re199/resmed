/** Router state carried to the night page so "Back to overview" restores the period. */
export interface OverviewLinkState {
  readonly overviewSearch: string;
}

export function overviewLinkState(search: string): OverviewLinkState {
  return { overviewSearch: search };
}

export function readOverviewSearch(state: unknown): string | null {
  if (
    typeof state === 'object' &&
    state !== null &&
    'overviewSearch' in state &&
    typeof state.overviewSearch === 'string'
  ) {
    return state.overviewSearch;
  }
  return null;
}
