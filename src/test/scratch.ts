import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { RuleTester } from 'oxlint/plugins-dev';
import { afterAll, describe, it } from 'vitest';
import { settle, type AshlarConfig, type Loaded } from '../config.ts';
import type { AppConfig } from '../layout.ts';
import type { Rule, Settings } from '../plugin/types.ts';
import { readWorkspace } from '../workspace.ts';

export const DESKTOP: AppConfig = {
  root: 'desktop',
  stack: 'electron',
  main: ['electron-main', 'src/main', 'src/services', 'src/preload'],
  renderer: ['electron-renderer', 'src/renderer'],
  features: ['electron-renderer/features/*', 'src/renderer/screens', 'src/renderer/shell'],
  areas: ['electron-main/*', 'src/services/*'],
  bridge: { global: 'api', modules: ['src/renderer/bridge.ts'] },
  builds: [
    {
      tests: [
        'test/ui/**/*.test.ts',
        ...['electron-main', 'src/main', 'src/services', 'src/preload'].map(
          (main) => `${main}/**/*.electron.test.ts`,
        ),
      ],
      reach: [
        'electron-main',
        'src/main',
        'src/services',
        'src/preload',
        'electron-renderer',
        'src/renderer',
      ],
    },
  ],
};

export const DESKTOP_CONFIG: AshlarConfig = { include: ['desktop', 'packages'], apps: [DESKTOP] };

const roots: string[] = [];

afterAll(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
});

export function write(root: string, files: Record<string, string>) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

export function scratch(files: Record<string, string> = {}): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ashlar-test-')));
  roots.push(root);
  write(root, files);
  return root;
}

export function project(files: Record<string, string>, config: AshlarConfig = DESKTOP_CONFIG): Loaded {
  return settle(config, scratch(files));
}

export function git(root: string, ...args: string[]): string {
  const run = spawnSync(
    'git',
    [
      '-c',
      'user.name=Ashlar',
      '-c',
      'user.email=ashlar@example.com',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'core.hooksPath=/dev/null',
      ...args,
    ],
    { cwd: root, encoding: 'utf8' },
  );
  if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.stderr}`);
  return run.stdout;
}

export function commit(root: string, message: string): void {
  git(root, 'add', '--all');
  git(root, 'commit', '--quiet', `--message=${message}`);
}

export function committed(root: string): void {
  git(root, 'init', '--quiet', '--initial-branch=main');
  commit(root, 'Start');
}

export function settingsOf(loaded: Loaded): { ashlar: Settings } {
  return {
    ashlar: {
      root: loaded.root,
      apps: loaded.apps,
      maxLines: loaded.maxLines,
      tests: loaded.tests,
      confined: loaded.confined,
      messages: loaded.messages,
      workspace: readWorkspace(loaded.root, loaded.include, new Set(loaded.ignore)),
      record: null,
    },
  };
}

RuleTester.describe = describe;
RuleTester.it = it;

export interface Case {
  name: string;
  file: string;
  code: string;
  errors?: number;
}

export function testRule(
  name: string,
  rule: Rule,
  loaded: Loaded,
  cases: { valid: Case[]; invalid: Case[] },
) {
  const settings = settingsOf(loaded);
  const of = (test: Case) => ({
    name: test.name,
    filename: join(loaded.root, test.file),
    code: test.code,
    settings: settings as never,
  });
  new RuleTester().run(name, rule as never, {
    valid: cases.valid.map(of),
    invalid: cases.invalid.map((test) => ({ ...of(test), errors: test.errors ?? 1 })),
  });
}
