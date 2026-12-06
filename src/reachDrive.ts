import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { AshlarError, CONFIG_FILE, type Loaded } from './config.ts';
import {
  DRIVE_FAILURE_WORDS,
  DRIVE_FAILURES,
  driveArgv,
  isDriveVerb,
  SCHEME_VARIABLE,
  stepCommand,
  type DriveCommand,
  type DriveFailure,
  type DriveResult,
} from './drive.ts';
import type { Feature } from './features.ts';
import { REACH_FILE, stepSays, type ReachRun } from './reach.ts';
import { driveCommandOf, rehearseRun } from './runner.ts';

export const SCHEMES = ['light', 'dark'] as const;
export type Scheme = (typeof SCHEMES)[number];

export const isScheme = (v: unknown): v is Scheme =>
  typeof v === 'string' && (SCHEMES as readonly string[]).includes(v);

export { SCHEME_VARIABLE };

export const STEP_MS = 60_000;

export interface DriveOptions {
  scheme: Scheme | null;
  stepMs?: number;
}

const BARE = /^[A-Za-z0-9_./:=@%+,-]+$/;
const BARE_ON_WINDOWS = /^[A-Za-z0-9_./:@+\\-]+$/;
const CMD_META = /([()\][%!^"`<>&|;, *?])/g;

function cmdQuote(arg: string): string {
  let quoted = '"';
  let slashes = 0;
  for (const char of arg) {
    if (char === '\\') {
      slashes += 1;
      continue;
    }
    quoted += char === '"' ? `${'\\'.repeat(slashes * 2 + 1)}"` : `${'\\'.repeat(slashes)}${char}`;
    slashes = 0;
  }
  return `${quoted}${'\\'.repeat(slashes * 2)}"`.replace(CMD_META, '^$1');
}

export const shellQuote = (arg: string, platform: NodeJS.Platform = process.platform): string => {
  if (platform === 'win32') return BARE_ON_WINDOWS.test(arg) ? arg : cmdQuote(arg);
  return BARE.test(arg) ? arg : `'${arg.replaceAll("'", `'\\''`)}'`;
};

export const driveLine = (
  drive: string,
  args: readonly string[],
  platform: NodeJS.Platform = process.platform,
): string => [drive.trim(), ...args.map((arg) => shellQuote(arg, platform))].join(' ');

export function driveOf(config: Loaded): string {
  const drive = driveCommandOf(config);
  if (drive) return drive;
  throw new AshlarError(
    `Nothing drives this project's app: add Rehearse (a rehearse.yaml), and Ashlar walks each reach through \`rehearse drive\`, or name a drive command in ${CONFIG_FILE}, such as \`drive: 'pnpm drive'\`.`,
    'drive',
  );
}

const record = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function printedResult(stdout: string): Record<string, unknown> | null {
  const lines = stdout.split('\n').map((line) => line.trim());
  for (const line of lines.reverse()) {
    if (!line.startsWith('{')) continue;
    try {
      const parsed = record(JSON.parse(line));
      if (parsed && typeof parsed.ok === 'boolean') return parsed;
    } catch {
      continue;
    }
  }
  return null;
}

const failureOf = (v: unknown): DriveFailure =>
  (DRIVE_FAILURES as readonly unknown[]).includes(v) ? (v as DriveFailure) : 'crashed';

const nameIn = (c: DriveCommand): string | null =>
  c.command === 'click' || c.command === 'snapshot' ? c.name : null;

const lastLine = (text: string | null | undefined): string =>
  `${text ?? ''}`.trim().split('\n').at(-1)?.trim() ?? '';

export const OUTPUT_MB = 64;

export const RAN_WORDS = {
  tooMuch: `The drive command printed more than ${OUTPUT_MB} MB, more than Ashlar reads.`,
  couldNotRun: (why: string) => `The drive command couldn’t run: ${why}`,
} as const;

export function resultOf(
  c: DriveCommand,
  run: Pick<SpawnSyncReturns<string>, 'error' | 'signal' | 'stdout' | 'stderr' | 'status'>,
  ms: number,
): DriveResult {
  const code = (run.error as NodeJS.ErrnoException | undefined)?.code;
  if (run.error && code !== 'ETIMEDOUT') {
    return {
      ok: false,
      command: c.command,
      ms,
      failure: 'crashed',
      says:
        code === 'ENOBUFS'
          ? RAN_WORDS.tooMuch
          : RAN_WORDS.couldNotRun(run.error.message.split('\n')[0]!.trim()),
    };
  }
  if (run.error || run.signal) {
    return {
      ok: false,
      command: c.command,
      ms,
      failure: 'timed_out',
      says: DRIVE_FAILURE_WORDS.timed_out(nameIn(c)),
    };
  }
  const printed = printedResult(run.stdout ?? '');
  if (printed?.ok === true || (!printed && run.status === 0)) {
    const text = (v: unknown) => (typeof v === 'string' ? v : null);
    return { ok: true, command: c.command, ms, file: text(printed?.file), tree: text(printed?.tree) };
  }
  const error = record(printed?.error);
  const says =
    typeof printed?.says === 'string' ? printed.says : typeof error?.says === 'string' ? error.says : '';
  const said = says.trim();
  return {
    ok: false,
    command: isDriveVerb(printed?.command) ? printed.command : c.command,
    ms,
    failure: failureOf(printed?.failure),
    says:
      said ||
      lastLine(run.stderr) ||
      lastLine(run.stdout) ||
      `The drive command stopped with code ${run.status ?? 'none'}.`,
  };
}

function spawnDrive(config: Loaded, args: readonly string[], options: DriveOptions) {
  const line = driveLine(driveOf(config), [...args, '--json']);
  const env = options.scheme ? { ...process.env, [SCHEME_VARIABLE]: options.scheme } : process.env;
  const started = performance.now();
  const run = spawnSync(line, {
    shell: true,
    cwd: config.root,
    encoding: 'utf8',
    env,
    timeout: options.stepMs ?? STEP_MS,
    maxBuffer: OUTPUT_MB * 1024 * 1024,
  });
  return { run, ms: Math.round(performance.now() - started) };
}

export function driveCommand(config: Loaded, c: DriveCommand, options: DriveOptions): DriveResult {
  const { run, ms } = spawnDrive(config, driveArgv(c), options);
  return resultOf(c, run, ms);
}

export const START_MS = 180_000;

type Spawned = ReturnType<typeof spawnDrive>['run'];

function saidBy(run: Spawned, verb: string): string {
  const printed = printedResult(run.stdout ?? '');
  const error = record(printed?.error);
  const says =
    typeof printed?.says === 'string' ? printed.says : typeof error?.says === 'string' ? error.says : '';
  const code = (run.error as NodeJS.ErrnoException | undefined)?.code;
  if (code === 'ETIMEDOUT' || (run.signal && !says.trim()))
    return `\`rehearse drive ${verb}\` didn't answer in time.`;
  if (run.error) return RAN_WORDS.couldNotRun(run.error.message.split('\n')[0]!.trim());
  return (
    says.trim() ||
    lastLine(run.stderr) ||
    lastLine(run.stdout) ||
    `\`rehearse drive ${verb}\` stopped with code ${run.status ?? 'none'}.`
  );
}

const answered = (run: Spawned): boolean => {
  const printed = printedResult(run.stdout ?? '');
  return printed !== null && record(printed.error) === null;
};

function startThroughRehearse(config: Loaded, options: DriveOptions): void {
  const stop = spawnDrive(config, ['stop'], options).run;
  if (!answered(stop)) throw rehearseCantDrive(saidBy(stop, 'stop'));
  const start = spawnDrive(config, ['start'], {
    ...options,
    stepMs: Math.max(options.stepMs ?? STEP_MS, START_MS),
  }).run;
  if (!start.error && !start.signal && printedResult(start.stdout ?? '')?.ok === true) return;
  driveCommand(config, { command: 'stop' }, options);
  throw new AshlarError(
    `\`rehearse drive start\` couldn't start this project's app: ${saidBy(start, 'start')}`,
    'drive',
  );
}

const rehearseCantDrive = (said: string): AshlarError =>
  new AshlarError(
    `This project has a rehearse.yaml, so Ashlar walks each reach through \`rehearse drive\`, and it didn't answer: ${said} Rehearse drives from its 0.3.0; until then, name a drive command in ${CONFIG_FILE}, such as \`drive: 'pnpm drive'\`.`,
    'drive',
  );

export function driveFeature(config: Loaded, feature: Feature, options: DriveOptions): ReachRun {
  const head = { feature: feature.name, folder: feature.folder, stoppedAt: null, step: null, ms: 0 };
  if (!feature.reach) return { ...head, outcome: 'no_reach', steps: 0, says: null };
  if (!feature.reach.ok) return { ...head, outcome: 'unreadable', steps: 0, says: feature.reach.says };
  driveOf(config);
  const steps = feature.reach.script.steps;
  if (!config.drive && rehearseRun(config.root)) startThroughRehearse(config, options);
  else driveCommand(config, { command: 'stop' }, options);
  const started = performance.now();
  let stopped: { at: number; says: string } | null = null;
  try {
    for (const [i, step] of steps.entries()) {
      const result = driveCommand(config, stepCommand(step), options);
      if (!result.ok) {
        stopped = { at: i + 1, says: result.says };
        break;
      }
    }
  } finally {
    driveCommand(config, { command: 'stop' }, options);
  }
  const ms = Math.round(performance.now() - started);
  if (!stopped) return { ...head, outcome: 'reached', steps: steps.length, says: null, ms };
  return {
    ...head,
    outcome: 'stopped',
    steps: steps.length,
    stoppedAt: stopped.at,
    step: stepSays(steps[stopped.at - 1]!),
    says: stopped.says,
    ms,
  };
}

const keyOf = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

export function featureNamed(features: readonly Feature[], said: string): Feature {
  const key = keyOf(said);
  const found = features.find(
    (f) =>
      keyOf(f.name) === key || keyOf(f.folder) === key || keyOf(f.folder.split('/').at(-1) ?? '') === key,
  );
  if (found) return found;
  if (features.length === 0) throw new AshlarError('There are no feature folders in the layout.');
  throw new AshlarError(`No feature is named “${said.trim()}”: ${features.map((f) => f.name).join(', ')}.`);
}

const quoted = (s: string): string => `“${s}”`;

export const RUN_WORDS: { readonly [O in ReachRun['outcome']]: (r: ReachRun) => string } = {
  reached: (r) => `${r.feature}: reached in ${r.steps === 1 ? 'one step' : `${r.steps} steps`}.`,
  stopped: (r) =>
    `${r.feature}: its reach stopped at ${quoted(r.step ?? '')}, step ${r.stoppedAt} of ${r.steps}.${r.says ? ` ${r.says}` : ''}`,
  no_reach: (r) => `${r.feature} has no reach script yet: write ${r.folder}/${REACH_FILE}.`,
  unreadable: (r) => `${r.feature}’s reach script doesn’t read. ${r.says ?? ''}`.trim(),
};

export function runsText(runs: readonly ReachRun[], all: boolean): string {
  const lines = runs.map((r) => RUN_WORDS[r.outcome](r));
  if (all) {
    const reached = runs.filter((r) => r.outcome === 'reached').length;
    lines.push(
      runs.length === 0
        ? 'There are no feature folders in the layout.'
        : `${reached} of ${runs.length} ${runs.length === 1 ? 'feature' : 'features'} reached.`,
    );
  }
  return `${lines.join('\n')}\n`;
}
