import { describe, expect, it } from 'vitest';
import { settle } from './config.ts';
import { checkConfig } from './configCheck.ts';
import { appLayout } from './layout.ts';

describe('a config that says what is wrong', () => {
  it('takes a config with every key Ashlar reads', () => {
    expect(
      checkConfig({
        include: ['src'],
        ignore: ['dist'],
        tests: ['.test.ts'],
        maxLines: 400,
        baseline: 'ashlar.baseline.json',
        drive: 'pnpm drive',
        rules: { 'no-comment': 'off' },
        messages: { 'no-effect': 'Use useNow.' },
        skills: { verify: { attach: 'docs/attach.md' } },
        confined: [{ words: ['x'], only: ['a'], within: ['b'], message: 'Only in a.' }],
        setups: [{ files: ['setup.ts'], tests: ['**/*.test.ts'] }],
        apps: [
          {
            root: 'app',
            stack: 'tauri',
            bridge: { global: 'app', modules: [], packages: ['@tauri-apps/api'] },
            builds: [{ tests: ['e2e/*.test.ts'], reach: ['src'] }],
          },
        ],
      }),
    ).toEqual([]);
  });

  it('names each key it does not read, and each value of the wrong kind', () => {
    expect(checkConfig({ include: ['src'], incldue: ['x'], maxLines: '600' })).toEqual([
      "`incldue` isn't a key Ashlar reads: include, ignore, apps, setups, tests, maxLines, baseline, drive, confined, rules, messages, skills, onboard.",
      '`maxLines` is a whole number above 0.',
    ]);
  });

  it('names the app, the build and the key inside it', () => {
    expect(
      checkConfig({
        include: ['src'],
        apps: [{ root: 'app', stack: 'svelte', builds: [{ tests: 'e2e', reach: [] }] }],
      }),
    ).toEqual([
      '`apps[0].stack` is one of electron, tauri, web.',
      '`apps[0].builds[0].tests` is a list of strings.',
    ]);
  });

  it('wants folders to include, rules it knows, and switches that are on or off', () => {
    expect(checkConfig({ include: [], rules: { 'no-comments': 'off', 'no-timer': false } })).toEqual([
      '`include` names the folders to check: give it at least one.',
      expect.stringContaining('`rules.no-comments` names no rule'),
      "`rules.no-timer` is 'on' or 'off'.",
    ]);
  });

  it('names each key a build, a setup, an app or a confined entry needs and lacks', () => {
    expect(
      checkConfig({
        include: ['src'],
        apps: [{ stack: 'tauri', builds: [{ tests: ['e2e/*.test.ts'] }] }],
        setups: [{ files: ['setup.ts'] }],
        confined: [{ only: ['a'] }],
      }),
    ).toEqual([
      '`apps[0].root` is missing: give it a string.',
      '`apps[0].builds[0].reach` is missing: give it a list of strings.',
      '`setups[0].tests` is missing: give it a list of strings.',
      '`confined[0].words` is missing: give it a list of strings.',
      '`confined[0].message` is missing: give it a string.',
    ]);
    expect(checkConfig({ include: ['src'], apps: [{ root: 'a', stack: 'constructor' }] })).toEqual([
      '`apps[0].stack` is one of electron, tauri, web.',
    ]);
  });

  it('says one line for a key of the wrong kind', () => {
    expect(checkConfig({ include: 'src' })).toEqual(['`include` is a list of strings.']);
  });

  it('keeps the guide inside the project, and areas to folders or their subfolders', () => {
    expect(
      checkConfig({ include: ['src'], onboard: { out: '..', areas: ['src/*', 'apps/*/src', 'lib/**'] } }),
    ).toEqual([
      '`onboard.out` is a folder inside the project, such as docs/onboarding.',
      "`onboard.areas` takes folders, or a folder's subfolders as `folder/*`: apps/*/src is neither.",
      "`onboard.areas` takes folders, or a folder's subfolders as `folder/*`: lib/** is neither.",
    ]);
  });

  it("keeps a confined name's message in its confined entry", () => {
    expect(checkConfig({ include: ['src'], messages: { 'named-only-in': 'x' } })).toEqual([
      '`messages.named-only-in` lives in each `confined` entry, as its `message`.',
    ]);
  });

  it('refuses a config that does not read, saying every problem at once', () => {
    expect(() =>
      settle({ include: ['src'], maxLines: 0, extra: 1 } as never, '/', 'ashlar.config.mjs'),
    ).toThrow(
      /ashlar\.config\.mjs doesn't read:\n {2}`maxLines` is a whole number above 0\.\n {2}`extra` isn't a key/,
    );
  });

  it('turns a rule off for the whole project, and keeps the replaced messages', () => {
    const loaded = settle(
      { include: ['src'], rules: { 'no-comment': 'off' }, messages: { 'no-timer': ' Use useNow. ' } },
      '/',
    );
    expect(loaded.rules).not.toContain('no-comment');
    expect(loaded.rules).toContain('feature-reach');
    expect(loaded.messages).toEqual({ 'no-timer': 'Use useNow.' });
  });

  it('gives an app with no renderer no features, client or primitives', () => {
    const api = appLayout({ root: 'api', stack: 'web', main: ['src'], renderer: [] });
    expect(api.roles).toEqual({ features: [], client: [], primitives: [] });
    expect(api.bridge.packages).toEqual([]);
    expect(appLayout({ root: 'app', stack: 'tauri' }).bridge.packages).toEqual([
      '@tauri-apps/api',
      '@tauri-apps/plugin-*',
    ]);
  });
});
