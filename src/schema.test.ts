import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { committed, scratch } from './test/scratch.ts';

const CLI = fileURLToPath(new URL('./cli.ts', import.meta.url));
const SCHEMAS = fileURLToPath(new URL('../schema/', import.meta.url));

const FEATURES = 'desktop/electron-renderer/features';

const CONFIG = `export default {
  include: ['desktop'],
  apps: [{ root: 'desktop', stack: 'electron', areas: ['electron-main/*'] }],
  drive: 'node drive.mjs',
  onboard: { owner: '@lead' },
};
`;

const DRIVE = `const args = process.argv.slice(2);
const fails = args.includes('Missing');
console.log(JSON.stringify(fails ? { ok: false, command: args[0], ms: 1, failure: 'not_found', says: 'Nothing is named “Missing”.' } : { ok: true, command: args[0], ms: 1, file: null, tree: null }));
process.exit(fails ? 1 : 0);
`;

function project(): string {
  const root = scratch({
    'package.json': JSON.stringify({ name: 'desk', type: 'module', scripts: { test: 'vitest run' } }),
    'ashlar.config.ts': CONFIG,
    'drive.mjs': DRIVE,
    'DECISIONS.md': '- 2026-12-03 @lead [desktop/electron-main/store] rule: One transaction per write.\n',
    '.claude/rules/store.md':
      "---\npaths: ['desktop/electron-main/store/**']\ngotcha: DB-1\n---\n# Store\n\nWrite once.\n",
    [`${FEATURES}/start/reach.ts`]:
      "export default { name: 'Start', steps: [{ key: 'Meta+n' }, { snapshot: 'Start' }] };\n",
    [`${FEATURES}/start/Start.tsx`]: '// a note\nexport const Start = () => null;\n',
    [`${FEATURES}/start/Start.test.tsx`]:
      'import { Start } from "./Start.tsx";\nexport const seen = Start;\n',
    [`${FEATURES}/work/reach.ts`]:
      "export default { name: 'Work', steps: [{ click: 'Missing' }, { snapshot: 'Work' }] };\n",
    'desktop/electron-main/store/db.ts': 'export const db = 1;\n',
    'desktop/electron-main/store/cutoff.guard.flow.yaml':
      'name: The cutoff holds\nsteps:\n  - snapshot: Orders\n',
  });
  committed(root);
  return root;
}

function answer(root: string, ...args: string[]): unknown {
  const run = spawnSync(process.execPath, [CLI, ...args, '--json'], { cwd: root, encoding: 'utf8' });
  expect(run.stderr, args.join(' ')).toBe('');
  return JSON.parse(run.stdout) as unknown;
}

const ajv = new Ajv2020({ allErrors: true, strict: true });
const schemas = new Map(
  readdirSync(SCHEMAS).map((file) => [
    file.replace('.v1.json', ''),
    JSON.parse(readFileSync(`${SCHEMAS}${file}`, 'utf8')),
  ]),
);

function valid(name: string, value: unknown): void {
  const validate = ajv.getSchema(schemas.get(name).$id) ?? ajv.compile(schemas.get(name));
  expect(validate(value) ? [] : validate.errors, name).toEqual([]);
}

describe("each command's JSON, against its schema", () => {
  it('has a schema for every command that prints JSON', () => {
    expect([...schemas.keys()].sort()).toEqual([
      'affected',
      'brief',
      'check',
      'decide',
      'dependents',
      'drive',
      'error',
      'init',
      'ledger',
      'map',
      'move',
      'onboard',
      'rehearse',
      'snapshot',
    ]);
  });

  it('matches check, affected, move, ledger, map and drive', () => {
    const root = project();
    const first = answer(root, 'check');
    valid('check', first);
    expect(first).toMatchObject({ version: 1, ok: false });
    valid('check', answer(root, 'check', '--shrink'));
    valid('affected', answer(root, 'affected', `${FEATURES}/start/Start.tsx`));
    valid('move', answer(root, 'move', `${FEATURES}/start/Start.tsx`, `${FEATURES}/start/Begin.tsx`));
    valid('ledger', answer(root, 'ledger'));
    valid('map', answer(root, 'map'));
    valid('drive', answer(root, 'drive', 'Start'));
    valid('drive', answer(root, 'drive', '--all'));
  });

  it('matches dependents and rehearse', () => {
    const root = project();
    valid('dependents', answer(root, 'dependents', `${FEATURES}/start/Start.tsx`, 'README.md'));
    valid('rehearse', answer(root, 'rehearse'));
  });

  it('matches error, for a refusal of each kind it can tell apart', () => {
    const root = project();
    expect(answer(root, 'check', '--since', 'release/9.x')).toEqual({
      v: 1,
      ok: false,
      error: { code: 'git', says: 'git knows no release/9.x here.' },
    });
    valid('error', answer(root, 'brief'));
    valid('error', answer(root, 'map', '--all'));
    expect(answer(root, 'decide', 'x', '--areas', 'nowhere', '--by', '@lead')).toMatchObject({
      error: { code: 'usage', says: expect.stringMatching(/^nowhere is no area of the guide/) },
    });
    const bare = scratch({ 'src/a.ts': 'export const a = 1;\n' });
    const missing = answer(bare, 'map');
    valid('error', missing);
    expect(missing).toMatchObject({ error: { code: 'config' } });
    const broken = project();
    writeFileSync(join(broken, '.claude/rules/store.md'), '---\nowner: @lead\nsize: big\n---\n# Store\n');
    const rules = answer(broken, 'brief', 'desktop/electron-main/store/db.ts');
    valid('error', rules);
    expect(rules).toMatchObject({ error: { code: 'rules', file: '.claude/rules/store.md', line: 3 } });
  });

  it('matches decide, with dryRun and without', () => {
    const root = project();
    const said = ['Reads go through the cache.', '--areas', 'desktop/electron-main/store', '--by', '@lead'];
    valid('decide', answer(root, 'decide', ...said, '--date', '2026-12-03', '--dry-run'));
    const wrote = answer(root, 'decide', ...said, '--kind', 'rule');
    valid('decide', wrote);
    expect(wrote).toMatchObject({ file: 'DECISIONS.md', wrote: true, decision: { line: 2, kind: 'rule' } });
  });

  it('matches init, with dryRun and without', () => {
    const root = scratch({
      'package.json': '{ "type": "module" }\n',
      'src/cli.ts': '// the entry\nexport const cli = 1;\n',
      'src/run/run.ts': 'export const run = 1;\n',
    });
    valid('init', answer(root, 'init', '--dry-run'));
    const wrote = answer(root, 'init');
    valid('init', wrote);
    expect(wrote).toMatchObject({ wrote: true, baseline: { file: 'ashlar.baseline.json', breaks: 1 } });
  });

  it('matches onboard, brief and snapshot', () => {
    const root = project();
    valid('onboard', answer(root, 'onboard'));
    valid('onboard', answer(root, 'onboard', '--check'));
    valid('brief', answer(root, 'brief', 'desktop/electron-main/store/db.ts'));
    valid('snapshot', answer(root, 'snapshot'));
  });
});
