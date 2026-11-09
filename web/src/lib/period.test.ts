import { describe, expect, it } from 'vitest';

import {
  type DataBounds,
  clampRange,
  countNights,
  defaultGranularity,
  formatRange,
  matchPreset,
  parsePeriodParams,
  periodToParams,
  resolvePreset,
  shiftRange,
} from './period';

const bounds: DataBounds = {
  firstNight: '2023-09-18',
  // Sunday
  lastNight: '2026-11-08',
  nights: ['2023-09-18', '2023-09-19', '2026-11-05', '2026-11-07', '2026-11-08'],
};

describe('resolvePreset', () => {
  it('anchors "last night" to the most recent night with data', () => {
    expect(resolvePreset('last-night', bounds)).toEqual({ from: '2026-11-08', to: '2026-11-08' });
  });

  it('uses Monday-based weeks', () => {
    expect(resolvePreset('this-week', bounds)).toEqual({ from: '2026-11-02', to: '2026-11-08' });
    expect(resolvePreset('last-week', bounds)).toEqual({ from: '2026-10-26', to: '2026-11-01' });
  });

  it('resolves calendar months and years as whole periods', () => {
    expect(resolvePreset('this-month', bounds)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(resolvePreset('last-month', bounds)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(resolvePreset('this-year', bounds)).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });

  it('resolves rolling ranges ending at the last night', () => {
    expect(resolvePreset('last-30', bounds)).toEqual({ from: '2026-10-10', to: '2026-11-08' });
    expect(countNights(resolvePreset('last-30', bounds))).toBe(30);
    expect(resolvePreset('last-3-months', bounds)).toEqual({ from: '2026-08-09', to: '2026-11-08' });
    expect(resolvePreset('all', bounds)).toEqual({ from: '2023-09-18', to: '2026-11-08' });
  });
});

describe('clampRange', () => {
  it('clips to the data bounds', () => {
    expect(clampRange({ from: '2026-11-01', to: '2026-11-30' }, bounds)).toEqual({
      from: '2026-11-01',
      to: '2026-11-08',
    });
    expect(clampRange({ from: '2023-01-01', to: '2023-09-20' }, bounds)).toEqual({
      from: '2023-09-18',
      to: '2023-09-20',
    });
  });

  it('returns null when there is no overlap', () => {
    expect(clampRange({ from: '2026-12-01', to: '2026-12-31' }, bounds)).toBeNull();
  });
});

describe('shiftRange', () => {
  it('shifts whole months by month, keeping month ends', () => {
    expect(shiftRange({ from: '2026-10-01', to: '2026-10-31' }, -1, bounds)).toEqual({
      from: '2026-09-01',
      to: '2026-09-30',
    });
    expect(shiftRange({ from: '2026-01-01', to: '2026-03-31' }, -1, bounds)).toEqual({
      from: '2025-10-01',
      to: '2025-12-31',
    });
  });

  it('shifts whole years by year', () => {
    expect(shiftRange({ from: '2026-01-01', to: '2026-12-31' }, -1, bounds)).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
    });
  });

  it('shifts arbitrary ranges by their length', () => {
    expect(shiftRange({ from: '2026-10-10', to: '2026-11-08' }, -1, bounds)).toEqual({
      from: '2026-09-10',
      to: '2026-10-09',
    });
    expect(shiftRange({ from: '2026-10-26', to: '2026-11-01' }, 1, bounds)).toEqual({
      from: '2026-11-02',
      to: '2026-11-08',
    });
  });

  it('returns null past the data', () => {
    expect(shiftRange({ from: '2026-11-01', to: '2026-11-30' }, 1, bounds)).toBeNull();
    expect(shiftRange({ from: '2023-09-11', to: '2023-09-17' }, -1, bounds)).toBeNull();
  });

  it('jumps single nights to the adjacent night with data', () => {
    expect(shiftRange({ from: '2026-11-07', to: '2026-11-07' }, -1, bounds)).toEqual({
      from: '2026-11-05',
      to: '2026-11-05',
    });
    expect(shiftRange({ from: '2026-11-08', to: '2026-11-08' }, 1, bounds)).toBeNull();
  });
});

describe('matchPreset / defaultGranularity / formatRange', () => {
  it('recognises preset ranges', () => {
    expect(matchPreset({ from: '2026-11-02', to: '2026-11-08' }, bounds)).toBe('this-week');
    expect(matchPreset({ from: '2026-11-01', to: '2026-11-07' }, bounds)).toBeNull();
  });

  it('picks granularity from range length', () => {
    expect(defaultGranularity({ from: '2026-10-10', to: '2026-11-08' })).toBe('night');
    expect(defaultGranularity({ from: '2026-01-01', to: '2026-12-31' })).toBe('week');
    expect(defaultGranularity({ from: '2023-09-18', to: '2026-11-08' })).toBe('month');
  });

  it('formats ranges compactly', () => {
    expect(formatRange({ from: '2026-11-02', to: '2026-11-08' })).toBe('2–8 Nov 2026');
    expect(formatRange({ from: '2026-10-26', to: '2026-11-01' })).toBe('26 Oct – 1 Nov 2026');
    expect(formatRange({ from: '2025-12-29', to: '2026-01-04' })).toBe('29 Dec 2025 – 4 Jan 2026');
  });
});

describe('URL params', () => {
  it('round-trips presets and custom ranges', () => {
    const preset = parsePeriodParams(new URLSearchParams('p=last-week&g=night'));
    expect(preset).toEqual({ selection: { kind: 'preset', preset: 'last-week' }, granularity: 'night' });
    expect(periodToParams(preset).toString()).toBe('p=last-week&g=night');

    const custom = parsePeriodParams(new URLSearchParams('from=2025-07-01&to=2025-07-31'));
    expect(custom).toEqual({
      selection: { kind: 'custom', range: { from: '2025-07-01', to: '2025-07-31' } },
      granularity: null,
    });
    expect(periodToParams(custom).toString()).toBe('from=2025-07-01&to=2025-07-31');
  });

  it('falls back to defaults on invalid input and orders reversed ranges', () => {
    expect(parsePeriodParams(new URLSearchParams('p=nope&g=hour'))).toEqual({
      selection: { kind: 'preset', preset: 'last-30' },
      granularity: null,
    });
    expect(parsePeriodParams(new URLSearchParams('from=2025-02-30&to=2025-03-01')).selection).toEqual({
      kind: 'preset',
      preset: 'last-30',
    });
    expect(parsePeriodParams(new URLSearchParams('from=2025-03-10&to=2025-03-01')).selection).toEqual({
      kind: 'custom',
      range: { from: '2025-03-01', to: '2025-03-10' },
    });
  });
});
