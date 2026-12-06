import assert from 'node:assert/strict';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const KEEP = process.argv.includes('--keep');

function run(command: string, args: string[], cwd: string): SpawnSyncReturns<string> {
  return spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    shell: process.platform === 'win32' && command !== process.execPath,
  });
}

function must(command: string, args: string[], cwd: string): string {
  const done = run(command, args, cwd);
  assert.equal(done.status, 0, `${command} ${args.join(' ')} failed:\n${done.stderr}${done.stdout}`);
  return done.stdout;
}

function write(root: string, files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

const PROJECT: Record<string, string> = {
  'package.json': JSON.stringify({ name: 'smoke', private: true, type: 'module' }, null, 2),
  'ashlar.config.ts': [
    "import { defineConfig } from '@kurvball/ashlar';",
    '',
    'export default defineConfig({',
    "  include: ['app'],",
    "  apps: [{ root: 'app', stack: 'web' }],",
    "  onboard: { owner: '@smoke' },",
    '});',
    '',
  ].join('\n'),
  'app/client/ideas.ts': 'export const ideas = (): string[] => [];\n',
  'app/client/ideas.test.ts': "import { ideas } from './ideas.ts';\nexport const seen = ideas;\n",
  'app/client/features/board/Board.ts':
    "import { ideas } from '../../ideas.ts';\nexport const Board = () => ideas();\n",
  'app/client/features/board/reach.ts': [
    "import type { ReachScript } from '@kurvball/ashlar/reach';",
    '',
    'export default {',
    "  name: 'Board',",
    "  steps: [{ click: 'Board', role: 'link' }, { snapshot: 'Ideas', role: 'list' }],",
    '} satisfies ReachScript;',
    '',
  ].join('\n'),
  'app/shared/idea.ts': 'export type Idea = { id: string };\n',
};

const ashlar = (project: string, ...args: string[]) =>
  run(
    process.execPath,
    [join(project, 'node_modules', '@kurvball/ashlar', 'dist', 'cli.js'), ...args],
    project,
  );

const json = (done: SpawnSyncReturns<string>): Record<string, unknown> =>
  JSON.parse(done.stdout) as Record<string, unknown>;

function smoke(): void {
  const work = mkdtempSync(join(tmpdir(), 'ashlar-smoke-'));
  try {
    must('pnpm', ['pack', '--pack-destination', work], ROOT);
    const tarball = readdirSync(work).find((name) => name.endsWith('.tgz'));
    assert.ok(tarball, 'pnpm pack wrote no tarball');
    const project = join(work, 'project');
    write(project, PROJECT);
    must('npm', ['install', '--no-audit', '--no-fund', '--no-package-lock', join(work, tarball)], project);
    for (const file of ['cli.js', 'index.js', 'index.d.ts', 'reach.d.ts', 'plugin/index.js']) {
      assert.ok(
        existsSync(join(project, 'node_modules/@kurvball/ashlar/dist', file)),
        `the package has no dist/${file}`,
      );
    }
    assert.ok(
      existsSync(join(project, 'node_modules/@kurvball/ashlar/ledger.json')),
      'the package has no ledger',
    );

    write(project, { 'app/client/features/board/Board.ts': '// a note\nexport const Board = () => 1;\n' });
    const broke = ashlar(project, 'check', '--json');
    assert.equal(broke.status, 1, `a comment should fail the check:\n${broke.stderr}`);
    const rise = (json(broke).rises as { rule: string; file: string; message: string }[])[0];
    assert.equal(rise?.rule, 'no-comment');
    assert.equal(rise?.file, 'app/client/features/board/Board.ts');
    assert.match(rise?.message ?? '', /Comments go stale/);

    write(project, PROJECT);
    const viaBin = run('npx', ['--no-install', 'ashlar', 'check', '--json'], project);
    assert.equal(
      viaBin.status,
      0,
      `the ashlar bin should run through npx:\n${viaBin.stderr}${viaBin.stdout}`,
    );
    const imports = [
      '@kurvball/ashlar',
      '@kurvball/ashlar/reach',
      '@kurvball/ashlar/drive',
      '@kurvball/ashlar/map',
      '@kurvball/ashlar/plugin',
    ];
    const loaded = run(
      process.execPath,
      ['--input-type=module', '-e', `for (const name of ${JSON.stringify(imports)}) await import(name);`],
      project,
    );
    assert.equal(loaded.status, 0, `every export should import:\n${loaded.stderr}`);
    const clean = ashlar(project, 'check', '--json');
    assert.equal(clean.status, 0, `the clean project should pass:\n${clean.stderr}${clean.stdout}`);
    assert.equal(json(clean).ok, true);

    const reached = json(ashlar(project, 'affected', 'app/client/ideas.ts', '--json'));
    assert.deepEqual(reached.tests, ['app/client/ideas.test.ts']);

    const map = json(ashlar(project, 'map', '--json'));
    const features = map.features as { name: string; folder: string; reach: unknown[] }[];
    assert.deepEqual(
      features.map((feature) => [feature.name, feature.folder, feature.reach.length]),
      [['Board', 'app/client/features/board', 2]],
    );

    const ledger = json(ashlar(project, 'ledger', '--json'));
    assert.equal(ledger.version, 1);
    assert.ok((ledger.entries as unknown[]).length >= 12, 'the ledger lists every rule');

    const skill = ashlar(project, 'skill', 'verify');
    assert.equal(skill.status, 0);
    assert.match(skill.stdout, /from '@kurvball\/ashlar\/reach'/);
    assert.match(skill.stdout, /npx --no-install ashlar map/);

    const guide = json(ashlar(project, 'onboard', '--json'));
    assert.ok((guide.questions as unknown[]).length > 0, 'onboard routes its questions');
    assert.ok(existsSync(join(project, 'docs/onboarding/README.md')), 'onboard writes the guide');
    assert.equal(ashlar(project, 'onboard', '--check').status, 0, 'the guide it wrote is current');
    const said = json(ashlar(project, 'brief', 'app/client/features/board/Board.ts', '--json'));
    assert.deepEqual(said.paths, ['app/client/features/board/Board.ts']);
    assert.equal(json(ashlar(project, 'snapshot', '--json')).version, 1);

    assert.ok(
      existsSync(join(project, 'node_modules/@kurvball/ashlar/skill/ashlar/SKILL.md')),
      'the package has no skill/ashlar/SKILL.md',
    );
    const asked = [
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-11-25', capabilities: {} },
      },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'map', arguments: {} } },
    ];
    const served = spawnSync(
      process.execPath,
      [join(project, 'node_modules/@kurvball/ashlar/dist/cli.js'), 'mcp'],
      { cwd: project, encoding: 'utf8', input: `${asked.map((m) => JSON.stringify(m)).join('\n')}\n` },
    );
    const replies = served.stdout
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as { result: Record<string, unknown> });
    const tools = (replies[1]?.result.tools as { name: string; outputSchema: { $id: string } }[]) ?? [];
    assert.deepEqual(
      tools.map((tool) => tool.name),
      ['init', 'brief', 'check', 'affected', 'map', 'onboard', 'decide'],
    );
    assert.ok(tools.every((tool) => tool.outputSchema.$id.endsWith(`/${tool.name}.v1.json`)));
    assert.deepEqual(replies[2]?.result.structuredContent, map, 'the map tool answers as map --json does');

    process.stdout.write(
      `Ashlar ran from ${tarball}: check, affected, map, ledger, skill, onboard, brief, snapshot and mcp answered.\n`,
    );
  } finally {
    if (KEEP) process.stdout.write(`Kept ${work}.\n`);
    else rmSync(work, { recursive: true, force: true });
  }
}

smoke();
