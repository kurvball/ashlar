import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { settle, type AshlarConfig } from './config.ts';
import { configOf, configSource, detect, init, initText } from './init.ts';
import { scratch } from './test/scratch.ts';

const MODULE = '{ "name": "shop", "private": true, "type": "module" }\n';
const code = 'export const one = 1;\n';

function evaluated(source: string): AshlarConfig {
  const body = source.replace(/^import .*\n\nexport default defineConfig\(/, 'return (');
  return new Function(body)() as AshlarConfig;
}

describe('ashlar init, finding the apps', () => {
  it('finds a Tauri app, a service with areas, and leaves a one-file package to the rules every file keeps', () => {
    const root = scratch({
      'package.json': MODULE,
      'apps/desktop/package.json': '{ "dependencies": { "react": "19.0.0" } }\n',
      'apps/desktop/src-tauri/tauri.conf.json': '{}\n',
      'apps/desktop/src/features/cart/Cart.tsx': code,
      'apps/desktop/src/features/search/Search.tsx': code,
      'apps/api/package.json': '{}\n',
      'apps/api/src/orders/index.ts': code,
      'apps/api/src/billing/index.ts': code,
      'packages/money/package.json': '{}\n',
      'packages/money/src/total.ts': code,
    });
    const found = detect(root);
    expect(configOf(found)).toEqual({
      include: ['apps', 'packages'],
      apps: [
        { root: 'apps/api/src', stack: 'web', main: ['.'], renderer: [], shared: [], areas: ['*'] },
        { root: 'apps/desktop', stack: 'tauri', features: ['src/features/*'] },
      ],
    });
    expect(found.apps.map((app) => app.found.features)).toEqual([0, 2]);
  });

  it('finds the screens inside a package whose code is a server and a CLI, with their client and primitives', () => {
    const root = scratch({
      'package.json': '{ "type": "module", "devDependencies": { "react": "19.0.0" } }\n',
      '.github/CODEOWNERS': '*  @robin\n',
      'src/cli.ts': code,
      'src/commands/run.ts': code,
      'src/stage/client/features/list/List.tsx': code,
      'src/stage/client/features/try/Try.tsx': code,
      'src/stage/client/client/index.ts': code,
      'src/stage/client/primitives/index.ts': code,
      'test/cli.test.ts': code,
      'test/fixtures/app/package.json': '{}\n',
      'test/fixtures/app/src/main.ts': code,
      'docs/astro.config.ts': code,
    });
    const found = detect(root);
    expect(configOf(found)).toEqual({
      include: ['src', 'test'],
      apps: [
        {
          root: 'src',
          stack: 'web',
          main: ['.'],
          renderer: ['stage/client'],
          features: ['stage/client/features/*'],
          client: ['stage/client/client'],
          primitives: ['stage/client/primitives'],
          areas: ['*', 'stage/client/client', 'stage/client/primitives'],
          bridge: { global: 'fetch' },
        },
      ],
      onboard: { owner: '@robin' },
    });
    expect(found.apps[0]!.found).toEqual({
      root: 'src',
      stack: 'web',
      features: 2,
      why: 'a web app: its code in src, its screens in src/stage/client',
    });
  });

  it('finds a front end by its packages, and Electron by its folders or by electron-vite’s', () => {
    const front = scratch({
      'package.json': '{ "dependencies": { "react": "19.0.0" } }\n',
      'src/App.tsx': code,
    });
    expect(configOf(detect(front)).apps).toEqual([
      { root: 'src', stack: 'web', main: [], renderer: ['.'], shared: [] },
    ]);
    const electron = scratch({
      'package.json': MODULE,
      'src/electron-main/store/db.ts': code,
      'src/electron-renderer/features/board/Board.tsx': code,
    });
    expect(configOf(detect(electron)).apps).toEqual([
      { root: 'src', stack: 'electron', features: ['electron-renderer/features/*'] },
    ]);
    const vite = scratch({
      'package.json': '{ "devDependencies": { "electron": "39.0.0" } }\n',
      'src/main/index.ts': code,
      'src/preload/index.ts': code,
      'src/renderer/src/features/notes/Notes.tsx': code,
      'src/renderer/src/client/index.ts': code,
    });
    expect(configOf(detect(vite)).apps).toEqual([
      {
        root: '.',
        stack: 'electron',
        main: ['src/main', 'src/preload'],
        renderer: ['src/renderer'],
        shared: [],
        features: ['src/renderer/src/features/*'],
        client: ['src/renderer/src/client'],
      },
    ]);
  });

  it('makes a CLI one app whose folders are areas, and a one-file library no app', () => {
    const cli = scratch({ 'package.json': MODULE, 'src/cli.ts': code, 'src/run/run.ts': code });
    expect(configOf(detect(cli))).toEqual({
      include: ['src'],
      apps: [{ root: 'src', stack: 'web', main: ['.'], renderer: [], shared: [], areas: ['*'] }],
    });
    expect(configOf(detect(scratch({ 'package.json': MODULE, 'src/total.ts': code })))).toEqual({
      include: ['src'],
    });
  });
});

describe('ashlar init, writing', () => {
  it('writes a config that reads as what it found, and takes the baseline of what is already there', () => {
    const root = scratch({
      'package.json': MODULE,
      'src/cli.ts': '// the entry\nexport const cli = 1;\n',
      'src/run/run.ts': code,
    });
    const { report } = init(root);
    const written = readFileSync(join(root, 'ashlar.config.ts'), 'utf8');
    expect(written).toBe(
      [
        "import { defineConfig } from '@kurvball/ashlar';",
        '',
        'export default defineConfig({',
        "  include: ['src'],",
        '  apps: [',
        "    { root: 'src', stack: 'web', main: ['.'], renderer: [], shared: [], areas: ['*'] },",
        '  ],',
        '});',
        '',
      ].join('\n'),
    );
    expect(report).toMatchObject({ config: 'ashlar.config.ts', wrote: true, owner: null, source: written });
    expect(report.baseline).toEqual({ file: 'ashlar.baseline.json', breaks: 1 });
    expect(existsSync(join(root, 'ashlar.baseline.json'))).toBe(true);
    expect(initText(report)).toContain(
      'Wrote ashlar.config.ts, and took the baseline: 1 break in ashlar.baseline.json.',
    );
  });

  it('writes a config every app of which settles, nested objects and all', () => {
    const root = scratch({
      'package.json': MODULE,
      'src/cli.ts': code,
      'src/stage/client/features/list/List.tsx': code,
      'src/stage/client/client/index.ts': code,
    });
    const found = detect(root);
    const config = evaluated(configSource(configOf(found)));
    expect(config).toEqual(configOf(found));
    expect(() => settle(config, root)).not.toThrow();
  });

  it('names the config .mts in a package that isn’t a module, and writes nothing with dryRun', () => {
    const root = scratch({
      'package.json': '{ "name": "shop" }\n',
      'src/cli.ts': code,
      'src/run/run.ts': code,
    });
    const { report } = init(root, { dryRun: true });
    expect(report).toMatchObject({ config: 'ashlar.config.mts', wrote: false, baseline: null });
    expect(existsSync(join(root, 'ashlar.config.mts'))).toBe(false);
    expect(initText(report)).toContain('It would write ashlar.config.mts, and take the baseline:');
  });

  it('refuses where a config is already read, and where there is no TypeScript', () => {
    const configured = scratch({
      'ashlar.config.ts': 'export default { include: ["src"] };\n',
      'src/a.ts': code,
    });
    expect(() => init(configured)).toThrow(
      'Ashlar already reads ashlar.config.ts: init writes a config only where there is none.',
    );
    expect(() => init(scratch({ 'README.md': '# Shop\n' }))).toThrow(/Ashlar found no TypeScript in/);
  });
});
