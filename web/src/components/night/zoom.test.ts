import { describe, expect, it } from 'vitest';

import { stepForZoom } from './zoom';

const HOUR = 3_600_000;

describe('stepForZoom', () => {
  it('uses the default 10 s resolution for the whole night or wide windows', () => {
    expect(stepForZoom(null)).toBe(10);
    expect(stepForZoom({ startMs: 0, endMs: 5 * HOUR })).toBe(10);
  });

  it('gets finer as the window narrows', () => {
    expect(stepForZoom({ startMs: 0, endMs: 2 * HOUR })).toBe(5);
    expect(stepForZoom({ startMs: 0, endMs: 0.5 * HOUR })).toBe(3);
    expect(stepForZoom({ startMs: 0, endMs: 0.1 * HOUR })).toBe(2);
  });
});
