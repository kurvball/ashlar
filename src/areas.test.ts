import { describe, expect, it } from 'vitest';
import { areaWarnings } from './areas.ts';
import { appLayout } from './layout.ts';

const CLI_FILES = ['src/cli.ts', 'src/run/run.ts', 'src/run/index.ts', 'src/git/git.ts'];

describe('an app whose main side sits in no area', () => {
  it('warns when its main side is its root and its areas are left to the default', () => {
    const warnings = areaWarnings(
      [appLayout({ root: 'src', stack: 'web', main: ['.'], renderer: [] })],
      CLI_FILES,
    );
    expect(warnings).toEqual([
      "apps[0] (src): none of its 4 main-side files is in a service area, so public-api-only counts nothing there. Its areas, `src/server/*`, match none of them. Name them in `areas`, such as `areas: ['*']` for each folder of the app's root, or give `areas: []` to say it has none.",
    ]);
  });

  it('says nothing once each folder of the root is an area', () => {
    const apps = [appLayout({ root: 'src', stack: 'web', main: ['.'], renderer: [], areas: ['*'] })];
    expect(areaWarnings(apps, CLI_FILES)).toEqual([]);
  });

  it('says nothing when the config says the app has no areas', () => {
    const apps = [appLayout({ root: 'src', stack: 'web', main: ['.'], renderer: [], areas: [] })];
    expect(areaWarnings(apps, CLI_FILES)).toEqual([]);
  });

  it('says nothing for an app with no main-side code, such as a Rust host', () => {
    const apps = [appLayout({ root: 'desktop', stack: 'tauri' })];
    expect(areaWarnings(apps, ['desktop/src/features/cart/Cart.tsx'])).toEqual([]);
  });
});
