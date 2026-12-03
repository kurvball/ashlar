import { describe, expect, it } from 'vitest';
import { carried, isPerFolder, risesOf, shrunk, slackOf } from './baseline.ts';

describe('the baseline, file by file', () => {
  it('reads as per folder when any key is not a file Ashlar reads', () => {
    expect(isPerFolder({ 'no-comment': { 'desktop/src/services/store': 1 } })).toBe(true);
    expect(isPerFolder({ 'no-comment': { '': 2 } })).toBe(true);
    expect(isPerFolder({ 'no-comment': { 'desktop/a.ts': 1, desktop: 1 } })).toBe(true);
    expect(isPerFolder({ 'no-comment': { 'desktop/a.ts': 1, 'desktop/B.tsx': 1, 'scripts/c.mjs': 1 } })).toBe(
      false,
    );
    expect(isPerFolder({ 'max-lines': {}, 'no-comment': {} })).toBe(false);
  });

  it('holds a file the baseline does not name at zero, whatever its folder holds', () => {
    const baseline = { 'max-lines': { 'desktop/a.ts': 5 } };
    expect(risesOf({ 'max-lines': { 'desktop/a.ts': 2, 'desktop/b.ts': 1 } }, baseline)).toEqual([
      { rule: 'max-lines', file: 'desktop/b.ts', count: 1, baseline: 0 },
    ]);
    expect(slackOf({ 'max-lines': { 'desktop/a.ts': 2, 'desktop/b.ts': 1 } }, baseline)).toBe(3);
  });

  it('lowers each file on its own when it shrinks, and never raises one', () => {
    const baseline = { 'max-lines': { 'desktop/a.ts': 5, 'desktop/b.ts': 1, 'desktop/gone.ts': 4 } };
    expect(
      shrunk({ 'max-lines': { 'desktop/a.ts': 2, 'desktop/b.ts': 3, 'desktop/new.ts': 1 } }, baseline),
    ).toEqual({
      'max-lines': { 'desktop/a.ts': 2, 'desktop/b.ts': 1 },
    });
  });

  it('carries a renamed file’s counts to its new name, even along a chain of renames', () => {
    const baseline = { 'no-comment': { 'desktop/a.ts': 2, 'desktop/b.ts': 1, 'desktop/kept.ts': 1 } };
    const renamed = [
      { from: 'desktop/a.ts', to: 'desktop/b.ts' },
      { from: 'desktop/b.ts', to: 'desktop/c.ts' },
      { from: 'desktop/unheld.ts', to: 'desktop/d.ts' },
    ];
    expect(
      shrunk(
        { 'no-comment': { 'desktop/b.ts': 9, 'desktop/c.ts': 9, 'desktop/kept.ts': 1 } },
        carried(baseline, renamed),
      ),
    ).toEqual({
      'no-comment': { 'desktop/b.ts': 2, 'desktop/c.ts': 1, 'desktop/kept.ts': 1 },
    });
  });
});
