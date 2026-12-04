import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { AshlarError } from './config.ts';
import type { FileFindings } from './plugin/types.ts';

export type Counts = Record<string, Record<string, number>>;

export interface Rise {
  rule: string;
  file: string;
  count: number;
  baseline: number;
}

const READ = /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/;

export const BASELINE_WORDS = {
  unreadable: (file: string, why: string) => `${file} isn't readable JSON: ${why}`,
  perFolder: (file: string) =>
    `${file} holds its counts per folder, and Ashlar now holds them per file. Take it again: delete it and run \`ashlar check --shrink\`.`,
} as const;

export function add(counts: Counts, rule: string, file: string, size: number) {
  const files = (counts[rule] ??= {});
  files[file] = (files[file] ?? 0) + size;
}

export function countsOf(files: Record<string, FileFindings>): Counts {
  const counts: Counts = {};
  for (const [file, findings] of Object.entries(files)) {
    for (const found of findings.breaks) add(counts, found.rule, file, found.size);
  }
  return counts;
}

export function totalOf(counts: Counts, rule: string): number {
  return Object.values(counts[rule] ?? {}).reduce((sum, count) => sum + count, 0);
}

export function isPerFolder(counts: Counts): boolean {
  return Object.values(counts).some((files) => Object.keys(files).some((key) => !READ.test(key)));
}

export function readBaseline(file: string): Counts | null {
  if (!existsSync(file)) return null;
  let counts: Counts;
  try {
    counts = JSON.parse(readFileSync(file, 'utf8')) as Counts;
  } catch (error) {
    throw new AshlarError(BASELINE_WORDS.unreadable(file, (error as Error).message), 'baseline', { file });
  }
  if (isPerFolder(counts)) throw new AshlarError(BASELINE_WORDS.perFolder(file), 'baseline', { file });
  return counts;
}

export function tidyCounts(counts: Counts): Counts {
  const out: Counts = {};
  for (const rule of Object.keys(counts).sort()) {
    const files: Record<string, number> = {};
    for (const file of Object.keys(counts[rule]!).sort()) {
      const count = counts[rule]![file]!;
      if (count > 0) files[file] = count;
    }
    if (Object.keys(files).length > 0) out[rule] = files;
  }
  return out;
}

export function writeBaseline(file: string, counts: Counts): boolean {
  const tidy = tidyCounts(counts);
  if (Object.keys(tidy).length === 0) {
    rmSync(file, { force: true });
    return false;
  }
  writeFileSync(file, `${JSON.stringify(tidy, null, 2)}\n`);
  return true;
}

export function risesOf(counts: Counts, baseline: Counts): Rise[] {
  const rises: Rise[] = [];
  for (const [rule, files] of Object.entries(counts)) {
    for (const [file, count] of Object.entries(files)) {
      const held = baseline[rule]?.[file] ?? 0;
      if (count > held) rises.push({ rule, file, count, baseline: held });
    }
  }
  return rises.sort((a, b) => a.file.localeCompare(b.file) || a.rule.localeCompare(b.rule));
}

export function slackOf(counts: Counts, baseline: Counts): number {
  let slack = 0;
  for (const [rule, files] of Object.entries(baseline)) {
    for (const [file, held] of Object.entries(files)) {
      slack += Math.max(0, held - (counts[rule]?.[file] ?? 0));
    }
  }
  return slack;
}

export function shrunk(counts: Counts, baseline: Counts | null): Counts {
  if (!baseline) return tidyCounts(counts);
  const out: Counts = {};
  for (const [rule, files] of Object.entries(baseline)) {
    for (const [file, held] of Object.entries(files)) {
      add(out, rule, file, Math.min(held, counts[rule]?.[file] ?? 0));
    }
  }
  return tidyCounts(out);
}

export function carried(baseline: Counts, renamed: readonly { from: string; to: string }[]): Counts {
  const out = structuredClone(baseline);
  for (const { from, to } of renamed) {
    for (const [rule, files] of Object.entries(baseline)) {
      const held = files[from] ?? 0;
      if (held === 0) continue;
      add(out, rule, from, -held);
      add(out, rule, to, held);
    }
  }
  return out;
}

export function holdsAny(baseline: Counts, file: string): boolean {
  return Object.values(baseline).some((files) => (files[file] ?? 0) > 0);
}
