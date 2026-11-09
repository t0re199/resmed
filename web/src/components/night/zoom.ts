export interface ZoomWindow {
  readonly startMs: number;
  readonly endMs: number;
}

/** Series resolution (seconds) for a visible time span: finer when zoomed in. */
export function stepForZoom(zoom: ZoomWindow | null): number {
  if (zoom === null) {
    return 10;
  }
  const hours = (zoom.endMs - zoom.startMs) / 3_600_000;
  if (hours > 3) {
    return 10;
  }
  if (hours > 1) {
    return 5;
  }
  if (hours > 0.33) {
    return 3;
  }
  return 2;
}
