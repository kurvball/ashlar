#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { affectedAnswer, briefAnswer, checkAnswer, mapAnswer, onboardAnswer } from './answers.ts';
import { AshlarError, loadConfig, type Loaded } from './config.ts';
import { configFor, decide, decideText } from './decide.ts';
import { init, initText } from './init.ts';
import { errorJson, scrubbed } from './errors.ts';
import { gateAnswer } from './gate.ts';
import { serve } from './mcp.ts';
import { featuresOf, unreadText } from './features.ts';
import { ledgerOf, ledgerText } from './ledger.ts';
import { mapText } from './map.ts';
import { move } from './move.ts';
import { driveFeature, driveOf, featureNamed, isScheme, runsText, SCHEMES } from './reachDrive.ts';
import { affectedText, checkText, movedText } from './report.ts';
import { USAGE } from './usage.ts';
import { briefText } from './onboard/brief.ts';
import { onboardText } from './onboard/onboard.ts';
import { snapshot, snapshotText } from './onboard/snapshot.ts';
import { dependentsOf, dependentsText } from './rehearse/dependents.ts';
import { fillText, rehearseFill } from './rehearse/fill.ts';
import { isSkill, SKILL_FILE, SKILL_WRITE_WORDS, SKILLS, skillText, writeSkill } from './skill.ts';

const FLAGS: Readonly<Record<string, readonly string[]>> = {
  check: ['shrink', 'accept-rise', 'since', 'gate', 'json'],
  affected: ['since', 'json'],
  move: ['accept-rise', 'json'],
  ledger: ['json'],
  map: ['json'],
  drive: ['all', 'scheme', 'json'],
  skill: ['write', 'force'],
  onboard: ['check', 'json'],
  brief: ['json'],
  snapshot: ['json'],
  dependents: ['json'],
  rehearse: ['json'],
  mcp: [],
  init: ['dry-run', 'json'],
  decide: ['areas', 'by', 'kind', 'date', 'decisions', 'dry-run', 'json'],
};

const VALUED: ReadonlyMap<string, string> = new Map([
  ['since', 'a ref'],
  ['scheme', `a scheme: ${SCHEMES.join(' or ')}`],
  ['areas', 'its areas, separated by commas'],
  ['by', 'a handle, such as @robin'],
  ['kind', 'a kind, such as rule'],
  ['date', 'a date, such as 2026-12-03'],
  ['decisions', 'the decisions file, such as memory/decisions.md'],
]);

interface Parsed {
  command: string | undefined;
  positional: string[];
  flags: Set<string>;
  values: Map<string, string>;
}

function parse(args: string[]): Parsed {
  const positional: string[] = [];
  const flags = new Set<string>();
  const values = new Map<string, string>();
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]!;
    if (arg === '--') {
      positional.push(...args.slice(i + 1));
      break;
    }
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const equals = arg.indexOf('=');
    const name = arg.slice(2, equals === -1 ? undefined : equals);
    const takes = VALUED.get(name);
    if (takes === undefined) {
      if (equals !== -1) throw new AshlarError(`\`--${name}\` takes no value.`);
      flags.add(name);
      continue;
    }
    let value = arg.slice(equals + 1);
    if (equals === -1) {
      i += 1;
      value = args[i] ?? '';
    }
    if (value === '' || value.startsWith('--')) {
      throw new AshlarError(`Give \`--${name}\` ${takes}.`);
    }
    const before = values.get(name);
    values.set(name, name === 'areas' && before !== undefined ? `${before},${value}` : value);
  }
  return { command: positional.shift(), positional, flags, values };
}

function print(json: boolean, value: unknown, text: string) {
  process.stdout.write(json ? `${JSON.stringify(value, null, 2)}\n` : text);
}

async function main(args: string[]): Promise<number> {
  const { command, positional, flags, values } = parse(args);
  const since = values.get('since');
  const json = flags.has('json');
  if (command === undefined && flags.has('version')) {
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    process.stdout.write(`${manifest.version}\n`);
    return 0;
  }
  if (command === undefined || flags.has('help') || command === 'help') {
    process.stdout.write(USAGE);
    return command === undefined && !flags.has('help') ? 1 : 0;
  }
  const takes = FLAGS[command];
  if (takes) {
    const unknown = [...flags, ...values.keys()].filter((flag) => !takes.includes(flag));
    if (unknown.length > 0) {
      const named = takes.length ? takes.map((flag) => `--${flag}`).join(', ') : 'none';
      throw new AshlarError(
        `\`ashlar ${command}\` takes no ${unknown.map((f) => `--${f}`).join(', ')}: it takes ${named}.`,
      );
    }
  }
  if (command === 'init') {
    if (positional.length > 0)
      throw new AshlarError('`ashlar init` takes no paths: run it at the root of the repository.');
    const { report, warnings } = init(process.cwd(), { dryRun: flags.has('dry-run') });
    print(json, report, initText(report));
    for (const warning of warnings) process.stderr.write(`Warning: ${warning}\n`);
    return 0;
  }
  if (command === 'mcp') {
    if (positional.length > 0) throw new AshlarError('`ashlar mcp` takes no files.');
    await serve();
    return 0;
  }
  if (command === 'decide') {
    if (positional.length !== 1) {
      throw new AshlarError(
        'Give `ashlar decide` what was decided, in quotes: ashlar decide "Prices are whole cents." --areas src/cart --by @robin',
      );
    }
    const areas = values.get('areas');
    const by = values.get('by');
    if (areas === undefined)
      throw new AshlarError('Name the areas it covers with `--areas`, such as `--areas src/cart`.');
    if (by === undefined) throw new AshlarError('Say who decided with `--by`, such as `--by @robin`.');
    const config = await configFor(process.cwd(), values.get('decisions'));
    const report = decide(config, {
      text: positional[0]!,
      areas: areas.split(','),
      by,
      kind: values.get('kind'),
      date: values.get('date'),
      dryRun: flags.has('dry-run'),
    });
    print(json, report, decideText(report));
    return 0;
  }
  const config = await loadConfig();
  if (command === 'check') {
    if (flags.has('gate') && (json || flags.has('shrink') || flags.has('accept-rise'))) {
      throw new AshlarError(
        '`--gate` answers a pull request’s gate, and writes nothing: it takes `--since`, and no `--shrink`, `--accept-rise` or `--json`.',
      );
    }
    const options = { shrink: flags.has('shrink'), acceptRise: flags.has('accept-rise'), since };
    const { checked, warnings, json: answer } = checkAnswer(config, options);
    if (flags.has('gate')) {
      process.stdout.write(`${JSON.stringify(gateAnswer(checked, config), null, 2)}\n`);
      for (const warning of warnings) process.stderr.write(`Warning: ${warning}\n`);
      return answer.ok ? 0 : 1;
    }
    print(json, answer, checkText(checked, relative(process.cwd(), config.baseline), since));
    for (const warning of warnings) process.stderr.write(`Warning: ${warning}\n`);
    return answer.ok ? 0 : 1;
  }
  if (command === 'affected') {
    const { report, json: answer } = affectedAnswer(config, positional, since);
    print(json, answer, affectedText(report));
    if (!json && report.unreached.length > 0) {
      process.stderr.write(`No test reaches ${report.unreached.join(', ')}.\n`);
    }
    return 0;
  }
  if (command === 'move') {
    if (positional.length === 0 || positional.length % 2 !== 0) {
      throw new AshlarError('Give `ashlar move` pairs of paths: <from> <to>.');
    }
    const pairs: [string, string][] = [];
    for (let i = 0; i < positional.length; i += 2) pairs.push([positional[i]!, positional[i + 1]!]);
    const moves = move(config, pairs, process.cwd(), { acceptRise: flags.has('accept-rise') });
    print(json, { version: 1, moves }, movedText(moves));
    return 0;
  }
  if (command === 'ledger') {
    const entries = ledgerOf(config);
    print(json, { version: 1, entries }, ledgerText(entries));
    return 0;
  }
  if (command === 'map') {
    const { features, json: map } = mapAnswer(config);
    const unreadable = new Set(features.filter((f) => f.reach && !f.reach.ok).map((f) => f.folder));
    print(json, map, `${mapText(map, unreadable)}${unreadText(features)}`);
    return 0;
  }
  if (command === 'onboard') {
    const check = flags.has('check');
    const report = onboardAnswer(config, check);
    print(json, report, onboardText(report, check));
    return report.ok ? 0 : 1;
  }
  if (command === 'brief') {
    const said = briefAnswer(config, positional);
    print(json, said, briefText(said));
    return 0;
  }
  if (command === 'snapshot') {
    const said = snapshot(config);
    print(json, said, snapshotText(said));
    return 0;
  }
  if (command === 'dependents') {
    if (positional.length === 0) throw new AshlarError('Name the files whose dependents you want.');
    const found = dependentsOf(config, positional);
    print(json, found, dependentsText(found));
    return 0;
  }
  if (command === 'rehearse') {
    if (positional.length > 0) throw new AshlarError('`ashlar rehearse` takes no files.');
    const fill = rehearseFill(config);
    print(json, fill, fillText(fill));
    return 0;
  }
  if (command === 'drive') return drive(config, positional, flags, values);
  if (command === 'skill') return skill(config, positional, flags);
  throw new AshlarError(`Ashlar has no ${command} command.\n\n${USAGE}`);
}

function drive(
  config: Loaded,
  positional: string[],
  flags: Set<string>,
  values: Map<string, string>,
): number {
  const scheme = values.get('scheme') ?? null;
  if (scheme !== null && !isScheme(scheme)) {
    throw new AshlarError(`Drive has no ${scheme} scheme: ${SCHEMES.join(' or ')}.`);
  }
  const all = flags.has('all');
  if (all ? positional.length > 0 : positional.length !== 1) {
    throw new AshlarError('Name one feature, or give `--all`.');
  }
  driveOf(config);
  const features = featuresOf(config);
  const chosen = all ? features : [featureNamed(features, positional[0]!)];
  const runs = chosen.map((feature) => ({ version: 1, ...driveFeature(config, feature, { scheme }) }));
  print(flags.has('json'), all ? runs : runs[0], runsText(runs, all));
  return runs.every((run) => run.outcome === 'reached') ? 0 : 1;
}

function skill(config: Loaded, positional: string[], flags: Set<string>): number {
  const [name, ...rest] = positional;
  if (!isSkill(name) || rest.length > 0) {
    throw new AshlarError(`Name the skill: ${SKILLS.join(', ')}.`);
  }
  if (!flags.has('write')) {
    process.stdout.write(skillText(name, config));
    return 0;
  }
  const wrote = writeSkill(config, name, { force: flags.has('force') });
  process.stdout.write(`${SKILL_WRITE_WORDS[wrote](SKILL_FILE[name])}\n`);
  return 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  const json = ['--json', '--gate'].some((flag) => process.argv.slice(2).includes(flag));
  if (!(error instanceof AshlarError)) {
    if (!json) throw error;
    process.stderr.write(`${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
    process.stdout.write(`${JSON.stringify(errorJson(error), null, 2)}\n`);
    process.exitCode = 1;
  } else {
    if (json) process.stdout.write(`${JSON.stringify(errorJson(error), null, 2)}\n`);
    else process.stderr.write(`${scrubbed(error.message)}\n`);
    process.exitCode = 2;
  }
}
