import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { commit, committed, scratch, write } from './test/scratch.ts';

const CLI = fileURLToPath(new URL('./cli.ts', import.meta.url));

const CONFIG = `export default {
  include: ['desktop'],
  apps: [{ root: 'desktop', stack: 'electron', features: ['src/renderer/shell'], main: ['src/services'], renderer: ['src/renderer'] }],
};
`;

function ashlar(root: string, ...args: string[]) {
  const run = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8' });
  return { code: run.status, out: run.stdout, err: run.stderr };
}

function app() {
  return scratch({
    'ashlar.config.ts': CONFIG,
    'desktop/src/services/store/db.ts': '// the store\nexport const db = 1;\n',
    'desktop/src/services/store/db.test.ts': 'import { db } from "./db.ts";\nexport const seen = db;\n',
  });
}

const PAIR = ['desktop/src/services/store/db.ts', 'desktop/electron-main/store/db.ts'];

function movedWithARise() {
  const root = app();
  expect(ashlar(root, 'check', '--shrink').code).toBe(0);
  committed(root);
  mkdirSync(join(root, 'desktop/electron-main/store'), { recursive: true });
  renameSync(join(root, PAIR[0]!), join(root, PAIR[1]!));
  writeFileSync(join(root, PAIR[1]!), '// the store\n// and its rows\nexport const db = 1;\n');
  return root;
}

describe('the ashlar command', () => {
  it('fails a check without a baseline, then takes it with --shrink', () => {
    const root = app();
    const strict = ashlar(root, 'check', '--json');
    expect(strict.code).toBe(1);
    expect(JSON.parse(strict.out)).toMatchObject({ ok: false, baseline: 'none', files: 2 });

    const taken = ashlar(root, 'check', '--shrink');
    expect(taken.code).toBe(0);
    expect(taken.out).toMatch(
      /^Ashlar checked 2 files in \d+\.\d s and took the baseline: 1 break in ashlar\.baseline\.json\.\n$/,
    );
    expect(existsSync(join(root, 'ashlar.baseline.json'))).toBe(true);
  });

  it("lists a change's tests as lines, and as JSON", () => {
    const root = app();
    expect(ashlar(root, 'affected', 'desktop/src/services/store/db.ts').out).toBe(
      'desktop/src/services/store/db.test.ts\n',
    );
    expect(
      JSON.parse(ashlar(root, 'affected', 'desktop/src/services/store/db.ts', '--json').out),
    ).toMatchObject({
      changed: ['desktop/src/services/store/db.ts'],
      deleted: [],
      tests: ['desktop/src/services/store/db.test.ts'],
      unreached: [],
    });
  });

  it('says what it needs when a command is missing its paths', () => {
    const root = app();
    const run = ashlar(root, 'affected');
    expect(run.code).toBe(2);
    expect(run.err).toBe('Name the changed files, or give `--since <ref>`.\n');
    expect(ashlar(root, 'move', 'desktop/src').code).toBe(2);
  });

  it('checks from the ref --since names, and refuses a ref git doesn’t know', () => {
    const root = app();
    expect(ashlar(root, 'check', '--shrink').code).toBe(0);
    committed(root);
    expect(ashlar(root, 'check', '--since', 'main').code).toBe(0);
    const run = ashlar(root, 'check', '--since', 'release/9.x');
    expect(run.code).toBe(2);
    expect(run.err).toBe('git knows no release/9.x here.\n');
  });

  it('refuses a move that takes in a new break, and names it', () => {
    const root = movedWithARise();
    const before = readFileSync(join(root, 'ashlar.baseline.json'), 'utf8');
    const run = ashlar(root, 'move', ...PAIR);
    expect(run.code).toBe(2);
    expect(run.out).toBe('');
    expect(run.err).toBe(
      [
        'Ashlar moved no counts: the move would take in new breaks.',
        '  desktop/src/services/store/db.ts → desktop/electron-main/store/db.ts: no-comment rose to 2, up from 1',
        'Fix the moved code, or give `--accept-rise` to take the rise into the baseline.',
        '',
      ].join('\n'),
    );
    expect(readFileSync(join(root, 'ashlar.baseline.json'), 'utf8')).toBe(before);
  });

  it('records a move already committed, from what the baseline held for the file', () => {
    const root = app();
    expect(ashlar(root, 'check', '--shrink').code).toBe(0);
    committed(root);
    mkdirSync(join(root, 'desktop/electron-main/store'), { recursive: true });
    renameSync(join(root, PAIR[0]!), join(root, PAIR[1]!));
    commit(root, 'Move the store');
    const run = ashlar(root, 'move', ...PAIR);
    expect(run.code).toBe(0);
    expect(run.out).toBe(
      'desktop/src/services/store/db.ts → desktop/electron-main/store/db.ts: 1 break moved.\n',
    );
    expect(ashlar(root, 'check').code).toBe(0);
  });

  it('refuses a baseline that holds its counts per folder, and says to take it again', () => {
    const root = app();
    writeFileSync(
      join(root, 'ashlar.baseline.json'),
      `${JSON.stringify({ 'no-comment': { 'desktop/src/services/store': 1 } })}\n`,
    );
    const words = `ashlar.baseline.json holds its counts per folder, and Ashlar now holds them per file. Take it again: delete it and run \`ashlar check --shrink\`.\n`;
    for (const args of [['check'], ['check', '--shrink'], ['move', ...PAIR]]) {
      const run = ashlar(root, ...args);
      expect(run.code).toBe(2);
      expect(run.out).toBe('');
      expect(run.err).toBe(words);
    }
  });

  it('refuses a value on a flag that takes none, so --accept-rise=false takes nothing in', () => {
    const root = movedWithARise();
    const before = readFileSync(join(root, 'ashlar.baseline.json'), 'utf8');
    const run = ashlar(root, 'move', ...PAIR, '--accept-rise=false');
    expect(run.code).toBe(2);
    expect(run.err).toBe('`--accept-rise` takes no value.\n');
    expect(readFileSync(join(root, 'ashlar.baseline.json'), 'utf8')).toBe(before);
    expect(ashlar(root, 'check', '--json=false').err).toBe('`--json` takes no value.\n');
  });

  it('takes the rise into the baseline with --accept-rise, and says so', () => {
    const root = movedWithARise();
    const run = ashlar(root, 'move', ...PAIR, '--accept-rise');
    expect(run.code).toBe(0);
    expect(run.out).toBe(
      [
        'desktop/src/services/store/db.ts → desktop/electron-main/store/db.ts: 2 breaks moved.',
        '  no-comment rose to 2, up from 1: taken in with --accept-rise.',
        '',
      ].join('\n'),
    );
    expect(JSON.parse(readFileSync(join(root, 'ashlar.baseline.json'), 'utf8'))).toEqual({
      'no-comment': { 'desktop/electron-main/store/db.ts': 2 },
    });
    const after = ashlar(root, 'check');
    expect(after.code).toBe(1);
    expect(after.out).toContain(
      'no-comment in desktop/electron-main/store/db.ts: 2 new ones on lines changed since main.',
    );
  });

  it('takes a check’s rises into the baseline with --accept-rise, and says what it took in', () => {
    const root = app();
    expect(ashlar(root, 'check', '--shrink').code).toBe(0);
    writeFileSync(
      join(root, 'desktop/src/services/store/db.ts'),
      '// the store\n// and its rows\nexport const db = 1;\n',
    );
    writeFileSync(join(root, 'desktop/src/services/store/rows.ts'), '// the rows\nexport const rows = 1;\n');
    writeFileSync(join(root, 'desktop/src/services/rows.ts'), '// the rows\nexport const rows = 2;\n');
    expect(ashlar(root, 'check').code).toBe(1);
    const run = ashlar(root, 'check', '--accept-rise');
    expect(run.code).toBe(0);
    expect(run.out).toMatch(
      new RegExp(
        [
          '^Ashlar checked 4 files in \\d+\\.\\d s: 3 counts rose\\.',
          '  no-comment rose to 4, up from 1, in 3 files: taken in with --accept-rise\\.',
          'The baseline now holds 4 breaks\\.',
          '$',
        ].join('\\n'),
      ),
    );
    expect(JSON.parse(readFileSync(join(root, 'ashlar.baseline.json'), 'utf8'))).toEqual({
      'no-comment': {
        'desktop/src/services/rows.ts': 1,
        'desktop/src/services/store/db.ts': 2,
        'desktop/src/services/store/rows.ts': 1,
      },
    });
    expect(ashlar(root, 'check').code).toBe(0);
    expect(JSON.parse(ashlar(root, 'check', '--accept-rise', '--json').out)).toMatchObject({
      ok: true,
      baseline: 'held',
      taken: [],
    });
  });

  it('records a decision, taking --areas more than once and a text that starts with -- after --', () => {
    const root = app();
    const run = ashlar(
      root,
      'decide',
      '--areas',
      'desktop/src/services',
      '--areas',
      '*',
      '--by',
      '@robin',
      '--date',
      '2026-12-03',
      '--',
      '--no-verify is never used.',
    );
    expect(run).toMatchObject({ code: 0, err: '' });
    expect(readFileSync(join(root, 'DECISIONS.md'), 'utf8')).toBe(
      '# Decisions\n\n- 2026-12-03 @robin [desktop/src/services, *] decision: --no-verify is never used.\n',
    );
  });

  it('records a decision with --decisions in a folder with no config, and asks for a config without it', () => {
    const root = scratch({ 'src/cart/cart.ts': 'export const cart = 1;\n' });
    const args = [
      'decide',
      'Prices are whole cents.',
      '--areas',
      'src/cart',
      '--by',
      '@robin',
      '--date',
      '2026-12-03',
    ];
    expect(ashlar(root, ...args)).toMatchObject({
      code: 2,
      err: expect.stringContaining('There is no ashlar.config.ts'),
    });
    const run = ashlar(root, ...args, '--decisions', 'memory/decisions.md', '--json');
    expect(run).toMatchObject({ code: 0, err: '' });
    expect(JSON.parse(run.out)).toMatchObject({ file: 'memory/decisions.md', wrote: true });
    expect(readFileSync(join(root, 'memory/decisions.md'), 'utf8')).toBe(
      '# Decisions\n\n- 2026-12-03 @robin [src/cart] decision: Prices are whole cents.\n',
    );
  });

  it('prints its own version with --version', () => {
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const run = ashlar(app(), '--version');
    expect(run).toEqual({ code: 0, out: `${manifest.version}\n`, err: '' });
  });

  it('warns on stderr when no main-side file is in an area, and keeps the JSON and the exit code', () => {
    const root = scratch({
      'ashlar.config.ts':
        "export default { include: ['src'], apps: [{ root: 'src', stack: 'web', main: ['.'], renderer: [] }] };\n",
      'src/cli.ts': "import { run } from './run/run.ts';\nexport const main = run;\n",
      'src/run/run.ts': 'export const run = 1;\n',
    });
    const text = ashlar(root, 'check');
    expect(text.code).toBe(0);
    expect(text.err).toContain('Warning: apps[0] (src): none of its 2 main-side files is in a service area');
    const json = ashlar(root, 'check', '--json');
    expect(json.code).toBe(0);
    expect(JSON.parse(json.out)).not.toHaveProperty('warnings');
    expect(json.err).toContain('public-api-only counts nothing there');
    write(root, {
      'ashlar.config.ts':
        "export default { include: ['src'], apps: [{ root: 'src', stack: 'web', main: ['.'], renderer: [], areas: ['*'] }] };\n",
    });
    const placed = ashlar(root, 'check');
    expect(placed.err).toBe('');
    expect(placed.out).toContain('1 count rose');
  });

  it('names every command in its usage', () => {
    const run = ashlar(app(), '--help');
    expect(run.code).toBe(0);
    for (const command of [
      'check',
      'affected',
      'move',
      'map',
      'drive <feature>',
      'drive --all',
      'skill verify',
    ])
      expect(run.out).toContain(`ashlar ${command}`);
  });
});

const FEATURES = 'desktop/electron-renderer/features';

const MAPPED = `export default {
  include: ['desktop'],
  apps: [{ root: 'desktop', stack: 'electron' }],
  drive: 'node drive.mjs',
};
`;

const DRIVE = `import { appendFileSync } from 'node:fs';
const args = process.argv.slice(2);
appendFileSync('drive.log', args.join(' ') + ' ' + (process.env.DRIVE_SCHEME ?? 'light') + '\\n');
const fails = args.includes('Missing');
console.log(JSON.stringify(fails ? { ok: false, command: args[0], ms: 1, failure: 'not_found', says: 'Nothing on screen is named “Missing”.' } : { ok: true, command: args[0], ms: 1, file: null, tree: null }));
process.exit(fails ? 1 : 0);
`;

function mapped() {
  return scratch({
    'ashlar.config.ts': MAPPED,
    'drive.mjs': DRIVE,
    [`${FEATURES}/start/reach.ts`]:
      "export default { name: 'Start', steps: [{ key: 'Meta+n' }, { snapshot: 'Start' }] };\n",
    [`${FEATURES}/start/Start.test.tsx`]: 'export const seen = 1;\n',
    [`${FEATURES}/work/reach.ts`]:
      "export default { name: 'Work', steps: [{ click: 'Missing' }, { snapshot: 'Work' }] };\n",
    [`${FEATURES}/the-fix/TheFix.tsx`]: 'export const TheFix = 1;\n',
  });
}

describe('flags', () => {
  it('refuses a flag the command does not take, naming the ones it does', () => {
    const run = ashlar(app(), 'check', '--chekc');
    expect(run.code).toBe(2);
    expect(run.err).toBe(
      '`ashlar check` takes no --chekc: it takes --shrink, --accept-rise, --since, --gate, --json.\n',
    );
  });
});

describe('the ashlar command on features', () => {
  it('maps each feature folder as text, and in its schema with --json', () => {
    const root = mapped();
    const text = ashlar(root, 'map');
    expect(text.code).toBe(0);
    expect(text.out).toBe(
      [
        `Start  ${FEATURES}/start`,
        '  Meta+n › Start',
        '  1 proof',
        `The fix  ${FEATURES}/the-fix`,
        '  no reach script yet',
        '  0 proofs',
        `Work  ${FEATURES}/work`,
        '  Missing › Work',
        '  0 proofs',
        '',
      ].join('\n'),
    );
    const json = JSON.parse(ashlar(root, 'map', '--json').out);
    expect(json.version).toBe(1);
    expect(json.features[0]).toEqual({
      name: 'Start',
      folder: `${FEATURES}/start`,
      reach: [
        { says: 'Meta+n', run: ['key', 'Meta+n'] },
        { says: 'Start', run: ['snapshot', '--name', 'Start'] },
      ],
      proofs: [{ file: `${FEATURES}/start/Start.test.tsx` }],
    });
  });

  it('says under the map why a reach script doesn’t read', () => {
    const root = mapped();
    writeFileSync(join(root, FEATURES, 'the-fix/reach.ts'), "export default { name: 'Start', steps: [] };\n");
    writeFileSync(
      join(root, FEATURES, 'work/reach.ts'),
      "export default { name: 'Start', steps: [{ snapshot: 'Work' }] };\n",
    );
    const text = ashlar(root, 'map');
    expect(text.code).toBe(0);
    expect(text.out).toContain(`Work  ${FEATURES}/work\n  its reach script doesn’t read: see below\n`);
    expect(text.out).toContain(
      [
        '  0 proofs',
        '',
        'The fix’s reach script doesn’t read. Give the reach script its steps, ending on a snapshot of what it reaches.',
        `Work’s reach script doesn’t read. Its name, “Start”, is already the feature in ${FEATURES}/start: give each feature a name of its own.`,
        '',
      ].join('\n'),
    );
  });

  it('drives one feature’s reach in the scheme asked, and fails when it stops', () => {
    const root = mapped();
    const start = ashlar(root, 'drive', 'start', '--scheme', 'dark');
    expect(start).toMatchObject({ code: 0, out: 'Start: reached in 2 steps.\n' });
    expect(readFileSync(join(root, 'drive.log'), 'utf8')).toBe(
      [
        'stop --json dark',
        'key Meta+n --json dark',
        'snapshot --name Start --json dark',
        'stop --json dark',
        '',
      ].join('\n'),
    );
    const work = ashlar(root, 'drive', 'Work', '--json');
    expect(work.code).toBe(1);
    expect(JSON.parse(work.out)).toMatchObject({ outcome: 'stopped', stoppedAt: 1, step: 'Missing' });
  });

  it('drives every feature’s reach with --all, and counts those reached', () => {
    const run = ashlar(mapped(), 'drive', '--all');
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      [
        'Start: reached in 2 steps.',
        `The fix has no reach script yet: write ${FEATURES}/the-fix/reach.ts.`,
        'Work: its reach stopped at “Missing”, step 1 of 2. Nothing on screen is named “Missing”.',
        '1 of 3 features reached.',
        '',
      ].join('\n'),
    );
  });

  it('says what drive needs when it is asked wrongly', () => {
    const root = mapped();
    expect(ashlar(root, 'drive').err).toBe('Name one feature, or give `--all`.\n');
    expect(ashlar(root, 'drive', 'start', '--scheme', 'sepia').err).toBe(
      'Drive has no sepia scheme: light or dark.\n',
    );
    expect(ashlar(root, 'drive', 'start', '--scheme').err).toBe('Give `--scheme` a scheme: light or dark.\n');
    expect(ashlar(root, 'drive', 'board')).toMatchObject({
      code: 2,
      err: 'No feature is named “board”: Start, The fix, Work.\n',
    });
    expect(ashlar(app(), 'drive', 'start').err).toBe(
      "Nothing drives this project's app: add Rehearse (a rehearse.yaml), and Ashlar walks each reach through `rehearse drive`, or name a drive command in ashlar.config.ts, such as `drive: 'pnpm drive'`.\n",
    );
  });

  it('prints the verify skill, and writes it into the project only once it is asked', () => {
    const root = mapped();
    const printed = ashlar(root, 'skill', 'verify');
    expect(printed.code).toBe(0);
    expect(printed.out).toContain('`node drive.mjs click --name "Save"`');
    expect(existsSync(join(root, '.claude/skills/verify/SKILL.md'))).toBe(false);
    expect(ashlar(root, 'skill', 'verify', '--write').out).toBe('Wrote .claude/skills/verify/SKILL.md.\n');
    expect(readFileSync(join(root, '.claude/skills/verify/SKILL.md'), 'utf8')).toBe(printed.out);
    writeFileSync(join(root, '.claude/skills/verify/SKILL.md'), 'Ours.\n');
    expect(ashlar(root, 'skill', 'verify', '--write').code).toBe(2);
    expect(ashlar(root, 'skill', 'verify', '--write', '--force').out).toBe(
      "Replaced .claude/skills/verify/SKILL.md with Ashlar's skill.\n",
    );
    expect(ashlar(root, 'skill', 'review').err).toBe('Name the skill: verify, onboard.\n');
  });
});
