import { describe, expect, it } from 'vitest';
import type { AshlarConfig } from './config.ts';
import {
  buildMap,
  featureFolders,
  featuresOf,
  proofsOf,
  readReaches,
  READ_WORDS,
  unread,
  withReachBreaks,
} from './features.ts';
import { FEATURE_REACH, REACH_WORDS } from './reach.ts';
import { FEATURES, printedMap, SIDEBAR, START } from './test/featureMap.ts';
import { project } from './test/scratch.ts';

const CONFIG: AshlarConfig = { include: ['desktop'], apps: [{ root: 'desktop', stack: 'electron' }] };

const typed = (script: object) =>
  `import type { ReachScript } from '@kurvball/ashlar/reach';\n\nexport default ${JSON.stringify(script)} satisfies ReachScript;\n`;

const plain = (script: object) => `export default ${JSON.stringify(script)};\n`;

function app(extra: Record<string, string> = {}) {
  return project(
    {
      [`${FEATURES}/sidebar/reach.ts`]: typed(SIDEBAR),
      [`${FEATURES}/sidebar/Sidebar.tsx`]: 'export const Sidebar = 1;\n',
      [`${FEATURES}/sidebar/Sidebar.test.tsx`]: 'export const seen = 1;\n',
      [`${FEATURES}/sidebar/rows.test.ts`]: 'export const seen = 1;\n',
      [`${FEATURES}/start/reach.ts`]: plain(START),
      [`${FEATURES}/start/Start.test.tsx`]: 'export const seen = 1;\n',
      [`${FEATURES}/the-fix/TheFix.tsx`]: 'export const TheFix = 1;\n',
      'desktop/electron-renderer/features/README.txt': 'not a folder\n',
      ...extra,
    },
    CONFIG,
  );
}

describe('the feature folders', () => {
  it('are each folder the layout names as features, and never a file beside them', () => {
    expect(featureFolders(app())).toEqual([
      `${FEATURES}/sidebar`,
      `${FEATURES}/start`,
      `${FEATURES}/the-fix`,
    ]);
  });

  it('take a plain folder as one feature, and pass over one that isn’t there', () => {
    const config = project(
      { 'desktop/src/renderer/shell/Shell.tsx': 'export const Shell = 1;\n' },
      {
        include: ['desktop'],
        apps: [
          { root: 'desktop', stack: 'electron', features: ['src/renderer/shell', 'src/renderer/screens'] },
        ],
      },
    );
    expect(featureFolders(config)).toEqual(['desktop/src/renderer/shell']);
  });

  it('hold their tests as proofs, at any depth, by the project’s test suffixes', () => {
    const config = app({ [`${FEATURES}/the-fix/test/steps.test.ts`]: 'export const seen = 1;\n' });
    expect(proofsOf(config, `${FEATURES}/sidebar`)).toEqual([
      `${FEATURES}/sidebar/Sidebar.test.tsx`,
      `${FEATURES}/sidebar/rows.test.ts`,
    ]);
    expect(proofsOf(config, `${FEATURES}/the-fix`)).toEqual([`${FEATURES}/the-fix/test/steps.test.ts`]);
  });
});

describe('the map Ashlar builds', () => {
  it('is the printed map its schema describes, from the reach scripts and the tests', () => {
    expect(buildMap(app())).toEqual(printedMap());
  });

  it('names a feature by its reach script, and by its folder when it has none', () => {
    expect(featuresOf(app()).map((f) => [f.name, f.reach?.ok ?? null])).toEqual([
      ['Sidebar', true],
      ['Start', true],
      ['The fix', null],
    ]);
  });

  it('says why a reach script doesn’t read, and maps it with no reach', () => {
    const config = app({
      [`${FEATURES}/the-fix/reach.ts`]: plain({ name: 'The fix', steps: [{ click: 'Fix' }] }),
      [`${FEATURES}/start/reach.ts`]: 'throw new Error("no start");\nexport default {};\n',
    });
    const [, start, fix] = featuresOf(config);
    expect(fix!.reach).toEqual({ ok: false, says: REACH_WORDS.not_ending_on_snapshot(1) });
    expect(start!.reach).toEqual({ ok: false, says: 'Node couldn’t load it: no start' });
    expect(start!.name).toBe('Start');
    expect(buildMap(config).features.map((f) => f.reach.length)).toEqual([4, 0, 0]);
  });
});

describe('a reach script that doesn’t read', () => {
  it('stops only itself when it ends Node partway, and says which', () => {
    const config = app({
      [`${FEATURES}/sidebar/reach.ts`]: 'process.exit(3);\n',
      [`${FEATURES}/the-fix/reach.ts`]: plain({ name: 'The fix', steps: [{ snapshot: 'The fix' }] }),
    });
    const [sidebar, start, fix] = featuresOf(config);
    expect(sidebar!.reach).toEqual({
      ok: false,
      says: READ_WORDS.stopped(`${FEATURES}/sidebar/reach.ts`, ''),
    });
    expect(start!.reach?.ok).toBe(true);
    expect(fix!.reach?.ok).toBe(true);
  });

  it('words a load that runs out of time apart from one Node couldn’t start', () => {
    expect(READ_WORDS.timedOut('a/reach.ts')).toBe(
      'Node didn’t load a/reach.ts in 30 s: it may wait on something forever.',
    );
    expect(READ_WORDS.noNode('a/reach.ts', 'spawn E2BIG')).toBe(
      'Node couldn’t start to load a/reach.ts: spawn E2BIG',
    );
    const failed = (code: string) => Object.assign(new Error(`spawnSync node ${code}`), { code });
    expect(unread({ error: failed('ETIMEDOUT'), stderr: '' }, 'a/reach.ts')).toBe(
      READ_WORDS.timedOut('a/reach.ts'),
    );
    expect(unread({ error: failed('E2BIG'), stderr: '' }, 'a/reach.ts')).toBe(
      READ_WORDS.noNode('a/reach.ts', 'spawnSync node E2BIG'),
    );
  });

  it('marks a reach script that hangs as one that ran out of its time', () => {
    const config = app({
      [`${FEATURES}/sidebar/reach.ts`]: 'await new Promise(() => setInterval(() => {}, 1000));\n',
    });
    const loads = readReaches(config, [`${FEATURES}/sidebar`], 1_000);
    expect(loads.get(`${FEATURES}/sidebar`)).toEqual({
      ok: false,
      says: READ_WORDS.timedOut(`${FEATURES}/sidebar/reach.ts`, 1),
    });
  });

  it('is one whose name another feature already has, as a reader of the map would refuse it', () => {
    const config = app({
      [`${FEATURES}/the-fix/reach.ts`]: plain({ name: ' sidebar', steps: [{ snapshot: 'The fix' }] }),
      [`${FEATURES}/work/reach.ts`]: plain({ name: 'The fix', steps: [{ snapshot: 'Work' }] }),
    });
    const features = featuresOf(config);
    expect(features.map((f) => [f.name, f.reach?.ok])).toEqual([
      ['Sidebar', true],
      ['Start', true],
      ['The fix', false],
      ['Work', false],
    ]);
    expect(features[2]!.reach).toEqual({
      ok: false,
      says: READ_WORDS.sameName('sidebar', `${FEATURES}/sidebar`),
    });
    expect(features[3]!.reach).toEqual({
      ok: false,
      says: READ_WORDS.sameName('The fix', `${FEATURES}/the-fix`),
    });
  });
});

describe('the names on the map', () => {
  it('stay each a feature’s own when a demoted feature’s folder name takes another’s', () => {
    const config = app({
      [`${FEATURES}/aaa/reach.ts`]: plain({ name: 'Beta', steps: [{ snapshot: 'Aaa' }] }),
      [`${FEATURES}/alpha/reach.ts`]: plain({ name: 'Zed', steps: [{ snapshot: 'Alpha' }] }),
      [`${FEATURES}/beta/reach.ts`]: plain({ name: 'Zed', steps: [{ snapshot: 'Beta' }] }),
    });
    const features = featuresOf(config);
    const names = features.map((f) => f.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(features.map((f) => [f.folder.split('/').at(-1), f.name, f.reach?.ok])).toEqual([
      ['aaa', 'Aaa', false],
      ['alpha', 'Zed', true],
      ['beta', 'Beta', false],
      ['sidebar', SIDEBAR.name, true],
      ['start', 'Start', true],
      ['the-fix', 'The fix', undefined],
    ]);
  });
});

describe('the feature-reach rule', () => {
  it('breaks once in each feature folder whose reach script is missing or doesn’t read', () => {
    const config = app({ [`${FEATURES}/start/reach.ts`]: plain({ name: 'Start' }) });
    const files = withReachBreaks(config, {
      [`${FEATURES}/start/reach.ts`]: { breaks: [], edges: [{ to: 'x.ts', type: true }] },
    });
    expect(Object.keys(files).sort()).toEqual([`${FEATURES}/start/reach.ts`, `${FEATURES}/the-fix/reach.ts`]);
    expect(files[`${FEATURES}/start/reach.ts`]).toEqual({
      breaks: [{ rule: 'feature-reach', line: 1, column: 1, size: 1, message: FEATURE_REACH.message }],
      edges: [{ to: 'x.ts', type: true }],
    });
  });
});
