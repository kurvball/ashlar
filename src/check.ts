import {
  carried,
  countsOf,
  holdsAny,
  readBaseline,
  risesOf,
  shrunk,
  slackOf,
  totalOf,
  writeBaseline,
  type Counts,
  type Rise,
} from './baseline.ts';
import { areaWarnings } from './areas.ts';
import type { Loaded } from './config.ts';
import { withReachBreaks } from './features.ts';
import { changedLines, renamedSince, type ChangedLines, type Renamed } from './git.ts';
import { lint } from './lint.ts';
import { lintRulesOf } from './plugin/messages.ts';
import type { FileFindings } from './plugin/types.ts';

export interface BreakAt {
  file: string;
  line: number;
  column: number;
  size: number;
  fresh: boolean;
}

export interface RiseReport extends Rise {
  message: string;
  breaks: BreakAt[];
  added: number;
}

export const NONE_NEW: readonly string[] = ['no-comment', 'no-disable'];

export interface RuleTotal {
  rule: string;
  count: number;
  baseline: number;
}

export type BaselineState = 'held' | 'taken' | 'shrunk' | 'risen' | 'none';

export interface CheckReport {
  ok: boolean;
  seconds: number;
  files: number;
  baseline: BaselineState;
  rules: RuleTotal[];
  rises: RiseReport[];
  taken: Rise[];
  slack: number;
  moves: Renamed[];
  warnings: string[];
}

export interface CheckOptions {
  shrink?: boolean;
  acceptRise?: boolean;
  since?: string;
}

function raised(baseline: Counts, rises: readonly Rise[]): Counts {
  const out: Counts = {};
  for (const [rule, files] of Object.entries(baseline)) out[rule] = { ...files };
  for (const rise of rises) (out[rise.rule] ??= {})[rise.file] = rise.count;
  return out;
}

function stateOf(before: Counts | null, options: CheckOptions, taken: readonly Rise[]): BaselineState {
  if (!before) return options.shrink || taken.length > 0 ? 'taken' : 'none';
  if (taken.length > 0) return 'risen';
  return options.shrink ? 'shrunk' : 'held';
}

function isFresh(changed: ChangedLines, file: string, rule: string, line: number, size: number): boolean {
  const lines = changed.get(file);
  if (!lines) return false;
  if (lines === 'all') return true;
  if (rule === 'max-lines') return lines.size > 0;
  for (let at = line; at < line + size; at += 1) if (lines.has(at)) return true;
  return false;
}

function describe(
  files: Record<string, FileFindings>,
  rises: readonly Rise[],
  changed: ChangedLines,
): RiseReport[] {
  return rises.map((rise) => {
    let message = '';
    const breaks: BreakAt[] = [];
    for (const found of files[rise.file]?.breaks ?? []) {
      if (found.rule !== rise.rule) continue;
      message = found.message;
      const fresh = isFresh(changed, rise.file, found.rule, found.line, found.size);
      breaks.push({ file: rise.file, line: found.line, column: found.column, size: found.size, fresh });
    }
    breaks.sort((a, b) => a.line - b.line || a.column - b.column);
    const added = breaks.filter((found) => found.fresh).reduce((sum, found) => sum + found.size, 0);
    return { ...rise, message, breaks, added };
  });
}

function newBreaks(
  files: Record<string, FileFindings>,
  changed: ChangedLines,
  counts: Counts,
  baseline: Counts,
  rises: readonly Rise[],
): Rise[] {
  const risen = new Set(rises.map((rise) => `${rise.rule}\0${rise.file}`));
  const found = new Map<string, Rise>();
  for (const [file, findings] of Object.entries(files)) {
    if (!changed.has(file)) continue;
    for (const at of findings.breaks) {
      const key = `${at.rule}\0${file}`;
      if (!NONE_NEW.includes(at.rule) || risen.has(key)) continue;
      if (!isFresh(changed, file, at.rule, at.line, at.size)) continue;
      const count = counts[at.rule]?.[file] ?? 0;
      found.set(key, { rule: at.rule, file, count, baseline: baseline[at.rule]?.[file] ?? 0 });
    }
  }
  return [...found.values()];
}

function movesInto(rises: readonly Rise[], renamed: readonly Renamed[], baseline: Counts): Renamed[] {
  const risen = new Set(rises.map((rise) => rise.file));
  return renamed.filter((move) => risen.has(move.to) && holdsAny(baseline, move.from));
}

export function check(config: Loaded, options: CheckOptions = {}): CheckReport {
  const started = performance.now();
  const linted = lint(config, [...lintRulesOf(config), 'graph']);
  const files = withReachBreaks(config, linted.files);
  const counts = countsOf(files);
  const before = readBaseline(config.baseline);
  let renamed: Renamed[] | null = null;
  const renames = () => (renamed ??= renamedSince(config.root, config.include, options.since));
  let baseline: Counts = options.shrink
    ? shrunk(counts, before && carried(before, renames()))
    : (before ?? {});
  const taken = options.acceptRise ? risesOf(counts, baseline) : [];
  if (taken.length > 0) baseline = raised(baseline, taken);
  if (options.shrink || taken.length > 0) writeBaseline(config.baseline, baseline);
  const risen = risesOf(counts, baseline);
  const changed = changedLines(config.root, config.include, options.since);
  const rises = [...risen, ...newBreaks(files, changed, counts, baseline, risen)];
  return {
    ok: rises.length === 0,
    seconds: (performance.now() - started) / 1000,
    files: Object.keys(linted.files).length,
    baseline: stateOf(before, options, taken),
    rules: config.rules.map((rule) => ({
      rule,
      count: totalOf(counts, rule),
      baseline: totalOf(baseline, rule),
    })),
    rises: rises.length > 0 ? describe(files, rises, changed) : [],
    taken,
    slack: slackOf(counts, baseline),
    moves: risen.length > 0 ? movesInto(risen, renames(), baseline) : [],
    warnings: areaWarnings(config.apps, Object.keys(linted.files)),
  };
}
