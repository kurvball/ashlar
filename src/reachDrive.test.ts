import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AshlarConfig, Loaded } from './config.ts';
import type { Feature } from './features.ts';
import type { ReachRun, ReachScript } from './reach.ts';
import {
  driveFeature,
  driveLine,
  driveOf,
  featureNamed,
  RAN_WORDS,
  resultOf,
  runsText,
  SCHEME_VARIABLE,
  shellQuote,
} from './reachDrive.ts';
import { FEATURES, SIDEBAR, START } from './test/featureMap.ts';
import { project, scratch, write } from './test/scratch.ts';

const FAKE_DRIVE = `import { appendFileSync, existsSync, rmSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
appendFileSync('drive.log', JSON.stringify({ args, scheme: process.env.${SCHEME_VARIABLE} ?? null }) + '\\n');
const say = (r) => console.log(JSON.stringify({ command: args[0], ms: 1, ...r }));
if (args[0] === 'stop') {
  const up = existsSync('app.up');
  rmSync('app.up', { force: true });
  say(up ? { ok: true, file: null, tree: null } : { ok: false, failure: 'not_running', says: 'The app isn’t running.' });
  process.exit(up ? 0 : 1);
}
writeFileSync('app.up', '');
const at = args.indexOf('--name');
const name = at === -1 ? null : args[at + 1];
if (name === 'Missing') {
  say({ ok: false, failure: 'not_found', says: 'Nothing on screen is named “Missing”.' });
  process.exit(1);
}
if (name === 'Broken') {
  process.stderr.write('The window closed.\\n');
  process.exit(3);
}
if (name === 'Slow') await new Promise((done) => setTimeout(done, 5000));
console.log('> app drive');
say({ ok: true, file: null, tree: name ? '- dialog "' + name + '"' : null });
`;

const BARE: AshlarConfig = { include: ['desktop'], apps: [{ root: 'desktop', stack: 'electron' }] };

const CONFIG: AshlarConfig = { ...BARE, drive: 'node drive.mjs' };

const driving = (): Loaded => project({ 'drive.mjs': FAKE_DRIVE }, CONFIG);

const logOf = (config: Loaded): { args: string[]; scheme: string | null }[] => {
  const file = join(config.root, 'drive.log');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as { args: string[]; scheme: string | null });
};

const feature = (folder: string, script: ReachScript | null): Feature => ({
  name: script?.name ?? folder,
  folder: `${FEATURES}/${folder}`,
  reach: script ? { ok: true, script } : null,
});

const sidebar = feature('sidebar', SIDEBAR);

const withStep = (at: number, click: string): ReachScript => ({
  name: 'Sidebar',
  steps: SIDEBAR.steps.map((step, i) => (i === at - 1 ? { click } : step)) as unknown as ReachScript['steps'],
});

describe('a reach run through the drive command', () => {
  it('stops the app first, runs each step with --json, then stops it again, and says it reached', () => {
    const config = driving();
    const run = driveFeature(config, sidebar, { scheme: null });
    expect(run).toMatchObject({
      feature: 'Sidebar',
      folder: `${FEATURES}/sidebar`,
      outcome: 'reached',
      steps: 4,
      stoppedAt: null,
      step: null,
      says: null,
    });
    expect(existsSync(join(config.root, 'app.up'))).toBe(false);
    expect(logOf(config).map((entry) => entry.args)).toEqual([
      ['stop', '--json'],
      ['click', '--name', 'Atlas', '--role', 'treeitem', '--json'],
      ['click', '--name', 'More', '--json'],
      ['click', '--name', 'Rename…', '--json'],
      ['snapshot', '--name', 'Rename project', '--role', 'dialog', '--json'],
      ['stop', '--json'],
    ]);
  });

  it('stops at the first step that fails, says which and why, and still stops the app', () => {
    const config = driving();
    const run = driveFeature(config, feature('sidebar', withStep(2, 'Missing')), { scheme: null });
    expect(run).toMatchObject({
      outcome: 'stopped',
      steps: 4,
      stoppedAt: 2,
      step: 'Missing',
      says: 'Nothing on screen is named “Missing”.',
    });
    expect(logOf(config).map((entry) => entry.args[0])).toEqual(['stop', 'click', 'click', 'stop']);
  });

  it('says what the drive command said when it prints no result', () => {
    const run = driveFeature(driving(), feature('sidebar', withStep(3, 'Broken')), { scheme: null });
    expect(run).toMatchObject({ outcome: 'stopped', stoppedAt: 3, says: 'The window closed.' });
  });

  it('starts each reach from a fresh app, whatever an earlier drive left running', () => {
    const config = driving();
    writeFileSync(join(config.root, 'app.up'), '');
    expect(driveFeature(config, sidebar, { scheme: 'dark' })).toMatchObject({ outcome: 'reached' });
    expect(logOf(config)[0]).toEqual({ args: ['stop', '--json'], scheme: 'dark' });
  });

  it('stops a step that doesn’t answer in time', () => {
    const run = driveFeature(driving(), feature('sidebar', withStep(1, 'Slow')), {
      scheme: null,
      stepMs: 300,
    });
    expect(run).toMatchObject({ outcome: 'stopped', stoppedAt: 1, says: '“Slow” didn’t answer in time.' });
  });

  it('gives the drive command the colour scheme to start the app in', () => {
    const config = driving();
    driveFeature(config, feature('start', START), { scheme: 'dark' });
    expect(logOf(config)[0]).toEqual({ args: ['stop', '--json'], scheme: 'dark' });
    expect(new Set(logOf(config).map((entry) => entry.scheme))).toEqual(new Set(['dark']));
    expect(logOf(config).map((entry) => entry.args)).toContainEqual([
      'type',
      'A fix for the board',
      '--json',
    ]);
  });

  it('runs nothing for a feature with no reach script, or one that doesn’t read', () => {
    const config = driving();
    expect(driveFeature(config, feature('the-fix', null), { scheme: null })).toMatchObject({
      outcome: 'no_reach',
      steps: 0,
    });
    const unreadable: Feature = { ...feature('work', null), reach: { ok: false, says: 'Step 1 is odd.' } };
    expect(driveFeature(config, unreadable, { scheme: null })).toMatchObject({
      outcome: 'unreadable',
      says: 'Step 1 is odd.',
    });
    expect(logOf(config)).toEqual([]);
  });

  it('asks for a drive command when the config names none', () => {
    const config = project({}, BARE);
    expect(() => driveOf(config)).toThrow(
      "Nothing drives this project's app: add Rehearse (a rehearse.yaml), and Ashlar walks each reach through `rehearse drive`, or name a drive command in ashlar.config.ts, such as `drive: 'pnpm drive'`.",
    );
    expect(() => driveFeature(config, sidebar, { scheme: null })).toThrow('Nothing drives this project');
  });

  it('drives through rehearse drive when the project has a rehearse.yaml and names no drive', () => {
    expect(driveOf(project({ 'rehearse.yaml': 'base: main\n', 'pnpm-lock.yaml': '' }, BARE))).toBe(
      'pnpm exec rehearse drive',
    );
    expect(driveOf(project({ 'rehearse.yaml': 'base: main\n' }, { ...BARE, drive: 'pnpm drive' }))).toBe(
      'pnpm drive',
    );
  });
});

describe('a drive command that couldn’t give its result', () => {
  const run = (code: string) => ({
    error: Object.assign(new Error(`spawnSync /bin/sh ${code}`), { code }),
    signal: null,
    stdout: '',
    stderr: '',
    status: null,
  });

  it('says it couldn’t run when it couldn’t start', () => {
    expect(resultOf({ command: 'stop' }, run('E2BIG'), 3)).toEqual({
      ok: false,
      command: 'stop',
      ms: 3,
      failure: 'crashed',
      says: RAN_WORDS.couldNotRun('spawnSync /bin/sh E2BIG'),
    });
  });

  it('says it printed too much when it ran past what Ashlar reads', () => {
    expect(resultOf({ command: 'stop' }, run('ENOBUFS'), 3)).toMatchObject({
      ok: false,
      failure: 'crashed',
      says: RAN_WORDS.tooMuch,
    });
  });
});

describe('the drive line', () => {
  it('quotes each argument for the shell only when it needs it', () => {
    expect(shellQuote('Meta+k', 'linux')).toBe('Meta+k');
    expect(shellQuote('Rename…', 'linux')).toBe("'Rename…'");
    expect(shellQuote("it's", 'linux')).toBe(`'it'\\''s'`);
    expect(shellQuote('C:\\tools\\node.exe', 'win32')).toBe('C:\\tools\\node.exe');
    expect(shellQuote('Save draft', 'win32')).toBe('^"Save^ draft^"');
    expect(shellQuote('say "hi"', 'win32')).toBe('^"say^ \\^"hi\\^"^"');
    expect(shellQuote('50%', 'win32')).toBe('^"50^%^"');
    expect(driveLine(' pnpm drive ', ['click', '--name', 'Delete path…'], 'linux')).toBe(
      "pnpm drive click --name 'Delete path…'",
    );
    expect(driveLine('pnpm drive', ['click', '--name', 'Delete path…'], 'win32')).toBe(
      'pnpm drive click --name ^"Delete^ path…^"',
    );
  });

  it('passes each argument through the platform’s shell as it was', () => {
    const root = scratch({ 'echo.mjs': 'console.log(JSON.stringify(process.argv.slice(2)));\n' });
    const args = [
      'Save draft',
      'Delete path…',
      "it's",
      'say "hi"',
      '50% & more',
      'a\\b\\',
      '%PATH%',
      'x,y',
      '(one) | two',
    ];
    const line = driveLine(`${shellQuote(process.execPath)} echo.mjs`, args);
    const run = spawnSync(line, { shell: true, cwd: root, encoding: 'utf8' });
    expect(run.stderr).toBe('');
    expect(JSON.parse(run.stdout)).toEqual(args);
  });
});

describe('a feature by name', () => {
  const features = [sidebar, feature('the-fix', null), { ...feature('try-it', null), name: 'Try it' }];

  it('is found by its name, its folder or its folder’s last part, in any case', () => {
    expect(featureNamed(features, 'sidebar')).toBe(sidebar);
    expect(featureNamed(features, `${FEATURES}/sidebar`)).toBe(sidebar);
    expect(featureNamed(features, '  try   IT ').name).toBe('Try it');
    expect(featureNamed(features, 'the-fix').folder).toBe(`${FEATURES}/the-fix`);
  });

  it('names the features there are when none has that name', () => {
    expect(() => featureNamed(features, 'Board')).toThrow(
      'No feature is named “Board”: Sidebar, the-fix, Try it.',
    );
    expect(() => featureNamed([], 'Board')).toThrow('There are no feature folders in the layout.');
  });
});

describe('what a reach run says', () => {
  const head = { feature: 'Sidebar', folder: `${FEATURES}/sidebar`, ms: 5 };
  const runs: ReachRun[] = [
    { ...head, outcome: 'reached', steps: 4, stoppedAt: null, step: null, says: null },
    {
      ...head,
      outcome: 'stopped',
      steps: 4,
      stoppedAt: 2,
      step: 'More',
      says: 'Nothing on screen is named “More”.',
    },
    { ...head, outcome: 'no_reach', steps: 0, stoppedAt: null, step: null, says: null },
    { ...head, outcome: 'unreadable', steps: 0, stoppedAt: null, step: null, says: 'Step 1 is odd.' },
  ];

  it('is a line a run, and a count of those reached for --all', () => {
    expect(runsText(runs, true)).toBe(
      [
        'Sidebar: reached in 4 steps.',
        'Sidebar: its reach stopped at “More”, step 2 of 4. Nothing on screen is named “More”.',
        `Sidebar has no reach script yet: write ${FEATURES}/sidebar/reach.ts.`,
        'Sidebar’s reach script doesn’t read. Step 1 is odd.',
        '1 of 4 features reached.',
        '',
      ].join('\n'),
    );
    expect(runsText([{ ...runs[0]!, steps: 1 }], false)).toBe('Sidebar: reached in one step.\n');
  });
});

const FAKE_REHEARSE = `#!/usr/bin/env node
import { appendFileSync, existsSync, rmSync, writeFileSync } from 'node:fs';
const [, verb, ...rest] = process.argv.slice(2);
appendFileSync('drive.log', JSON.stringify({ args: [verb, ...rest], scheme: process.env.DRIVE_SCHEME ?? null }) + '\\n');
const say = (r) => console.log(JSON.stringify({ v: 1, driver: 'browser', command: verb, ms: 1, ...r }));
const refuse = (says) => {
  console.log(JSON.stringify({ v: 1, ok: false, error: { code: 'usage', says } }));
  process.exit(2);
};
if (existsSync('no-drive')) refuse('Rehearse has no command "drive".');
if (existsSync('no-start') && verb === 'start') refuse('No service to open.');
if (verb === 'start') {
  writeFileSync('app.up', '');
  say({ ok: true, file: null, tree: null });
  process.exit(0);
}
if (!existsSync('app.up')) {
  say({ ok: false, failure: 'not_running', says: 'Nothing is being driven: start with rehearse drive start.' });
  process.exit(1);
}
if (verb === 'stop') rmSync('app.up');
if (rest.includes('Missing')) {
  say({ ok: false, failure: 'not_found', says: 'Nothing on screen is named “Missing”.' });
  process.exit(1);
}
say({ ok: true, file: null, tree: null });
`;

function rehearsing(files: Record<string, string> = {}): Loaded {
  const config = project({ 'rehearse.yaml': 'base: main\n', ...files }, BARE);
  write(config.root, {
    'node_modules/.bin/rehearse': FAKE_REHEARSE,
    'node_modules/.bin/rehearse.cmd': '@node "%~dp0rehearse" %*\r\n',
  });
  chmodSync(join(config.root, 'node_modules/.bin/rehearse'), 0o755);
  return config;
}

const verbs = (config: Loaded): string[] => logOf(config).map((entry) => entry.args[0]!);

describe('a reach run through rehearse drive', () => {
  it('stops what was driven, starts Rehearse’s drive, walks the reach in the scheme asked, and stops it', () => {
    const config = rehearsing();
    expect(driveFeature(config, sidebar, { scheme: 'dark' })).toMatchObject({ outcome: 'reached', steps: 4 });
    expect(verbs(config)).toEqual(['stop', 'start', 'click', 'click', 'click', 'snapshot', 'stop']);
    expect(logOf(config)[1]!.args).toEqual(['start', '--json']);
    expect(logOf(config).every((entry) => entry.scheme === 'dark')).toBe(true);
    expect(existsSync(join(config.root, 'app.up'))).toBe(false);
  });

  it('starts after a first stop that found something driven', () => {
    const config = rehearsing({ 'app.up': '' });
    expect(driveFeature(config, sidebar, { scheme: null }).outcome).toBe('reached');
    expect(verbs(config).slice(0, 2)).toEqual(['stop', 'start']);
  });

  it('stops Rehearse’s drive after a step that fails', () => {
    const config = rehearsing();
    expect(driveFeature(config, feature('sidebar', withStep(2, 'Missing')), { scheme: null })).toMatchObject({
      outcome: 'stopped',
      stoppedAt: 2,
    });
    expect(verbs(config)).toEqual(['stop', 'start', 'click', 'click', 'stop']);
    expect(existsSync(join(config.root, 'app.up'))).toBe(false);
  });

  it('says Rehearse can’t drive when its first stop is refused, and starts nothing', () => {
    const config = rehearsing({ 'no-drive': '' });
    expect(() => driveFeature(config, sidebar, { scheme: null })).toThrow(
      "This project has a rehearse.yaml, so Ashlar walks each reach through `rehearse drive`, and it didn't answer: Rehearse has no command \"drive\". Rehearse drives from its 0.3.0; until then, name a drive command in ashlar.config.ts, such as `drive: 'pnpm drive'`.",
    );
    expect(verbs(config)).toEqual(['stop']);
  });

  it('says why Rehearse couldn’t start the app, and stops anything it left', () => {
    const config = rehearsing({ 'no-start': '' });
    expect(() => driveFeature(config, sidebar, { scheme: null })).toThrow(
      "`rehearse drive start` couldn't start this project's app: No service to open.",
    );
    expect(verbs(config)).toEqual(['stop', 'start', 'stop']);
  });
});
