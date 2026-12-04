import { statSync, type Stats } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { add, countsOf, readBaseline, writeBaseline, type Counts } from './baseline.ts';
import { AshlarError, type Loaded } from './config.ts';
import { withReachBreaks } from './features.ts';
import { tidy, within } from './layout.ts';
import { lint } from './lint.ts';
import { lintRulesOf } from './plugin/messages.ts';

export interface MoveRise {
  rule: string;
  file: string;
  held: number;
  count: number;
}

export interface Moved {
  from: string;
  to: string;
  kind: 'file' | 'folder';
  breaks: number;
  rises: MoveRise[];
}

export interface MoveOptions {
  acceptRise?: boolean;
}

interface Planned {
  kind: 'file' | 'folder';
  from: string;
  to: string;
  side: string | null;
}

function statOf(path: string): Stats | undefined {
  return statSync(path, { throwIfNoEntry: false });
}

function takeUnder(counts: Counts, path: string): Counts {
  const taken: Counts = {};
  for (const [rule, files] of Object.entries(counts)) {
    for (const file of Object.keys(files)) {
      if (!within(file, path)) continue;
      add(taken, rule, file, files[file]!);
      delete files[file];
    }
  }
  return taken;
}

function rebased(counts: Counts, from: string, to: string): Counts {
  const out: Counts = {};
  for (const [rule, files] of Object.entries(counts)) {
    for (const [file, count] of Object.entries(files)) {
      if (within(file, from)) add(out, rule, `${to}${file.slice(from.length)}`, count);
    }
  }
  return out;
}

function moveCounts(counts: Counts, plan: Planned, actual: () => Counts, accept: boolean): Moved {
  const held = rebased(takeUnder(counts, plan.from), plan.from, plan.to);
  for (const [rule, files] of Object.entries(takeUnder(counts, plan.to))) {
    for (const [file, count] of Object.entries(files)) add(held, rule, file, count);
  }
  const now = plan.side === null ? held : rebased(actual(), plan.side, plan.to);
  let breaks = 0;
  const rises: MoveRise[] = [];
  for (const rule of [...new Set([...Object.keys(held), ...Object.keys(now)])].sort()) {
    const files = new Set([...Object.keys(held[rule] ?? {}), ...Object.keys(now[rule] ?? {})]);
    for (const file of [...files].sort()) {
      const was = held[rule]?.[file] ?? 0;
      const is = now[rule]?.[file] ?? 0;
      const kept = accept ? is : Math.min(is, was);
      add(counts, rule, file, kept);
      breaks += kept;
      if (is > was) rises.push({ rule, file, held: was, count: is });
    }
  }
  return { from: plan.from, to: plan.to, kind: plan.kind, breaks, rises };
}

function planOf(config: Loaded, counts: Counts, from: string, to: string): Planned {
  const source = statOf(join(config.root, from));
  const target = statOf(join(config.root, to));
  const side = target && !source ? to : source && !target ? from : null;
  const listed = Object.values(counts).some((files) =>
    Object.keys(files).some((file) => file !== from && within(file, from)),
  );
  if (source?.isDirectory() || target?.isDirectory() || (!source && !target && listed)) {
    return { kind: 'folder', from, to, side };
  }
  if (!side) {
    throw new AshlarError(
      `Ashlar can't tell where ${from}'s counts go: exactly one of ${from} and ${to} must exist.`,
      'refused',
    );
  }
  return { kind: 'file', from, to, side };
}

function riseLines(moves: Moved[]): string[] {
  return moves.flatMap((moved) =>
    moved.rises.map(
      (rise) =>
        `${moved.from} → ${moved.to}: ${rise.rule} rose to ${rise.count}, up from ${rise.held}${moved.kind === 'folder' ? `, in ${rise.file}` : ''}`,
    ),
  );
}

export function move(
  config: Loaded,
  pairs: [string, string][],
  cwd = process.cwd(),
  options: MoveOptions = {},
): Moved[] {
  const baseline = readBaseline(config.baseline);
  if (!baseline) {
    throw new AshlarError(
      'There is no baseline to move counts in yet: take it first with `ashlar check --shrink`.',
      'refused',
    );
  }
  const accept = options.acceptRise === true;
  const counts = structuredClone(baseline);
  let actual: Counts | null = null;
  const actualCounts = () =>
    (actual ??= countsOf(withReachBreaks(config, lint(config, lintRulesOf(config)).files)));
  const at = (path: string) => tidy(relative(config.root, resolve(cwd, path)));
  const planned = pairs.map(([from, to]) => planOf(config, counts, at(from), at(to)));
  const moves = planned.map((plan) => moveCounts(counts, plan, actualCounts, accept));
  if (!accept && moves.some((moved) => moved.rises.length > 0)) {
    throw new AshlarError(
      [
        'Ashlar moved no counts: the move would take in new breaks.',
        ...riseLines(moves).map((line) => `  ${line}`),
        'Fix the moved code, or give `--accept-rise` to take the rise into the baseline.',
      ].join('\n'),
      'refused',
    );
  }
  writeBaseline(config.baseline, counts);
  return moves;
}
