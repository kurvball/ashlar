import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { besideModule } from './beside.ts';
import type { Loaded } from './config.ts';
import { tidy } from './layout.ts';
import { featureMap, mapFeature, nameOfFolder, type FeatureMap } from './map.ts';
import type { FileFindings } from './plugin/types.ts';
import { FEATURE_REACH, REACH_FILE, type ReachScript } from './reach.ts';
import { walkFolders } from './workspace.ts';

export type ReachLoad = { ok: true; script: ReachScript } | { ok: false; says: string };

export interface Feature {
  name: string;
  folder: string;
  reach: ReachLoad | null;
}

const READER = besideModule('./reachReader', import.meta.url);

export const READ_MS = 30_000;

const isFolder = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;

function subfolders(config: Loaded, folder: string): string[] {
  if (!isFolder(join(config.root, folder))) return [];
  return readdirSync(join(config.root, folder), { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && !entry.name.startsWith('.') && !config.ignore.includes(entry.name),
    )
    .map((entry) => tidy(`${folder}/${entry.name}`));
}

export function featureFolders(config: Loaded): string[] {
  const folders = new Set<string>();
  for (const app of config.apps) {
    for (const pattern of app.roles.features) {
      if (pattern.endsWith('/*'))
        for (const folder of subfolders(config, pattern.slice(0, -2))) folders.add(folder);
      else if (isFolder(join(config.root, pattern))) folders.add(pattern);
    }
  }
  return [...folders].sort();
}

export function proofsOf(config: Loaded, folder: string): string[] {
  const proofs: string[] = [];
  walkFolders(config.root, [folder], new Set(config.ignore), (file) => {
    if (config.tests.some((suffix) => file.endsWith(suffix))) proofs.push(file);
  });
  return proofs.sort();
}

const READ_SECONDS = READ_MS / 1000;

export const READ_WORDS = {
  timedOut: (file: string, seconds: number = READ_SECONDS) =>
    `Node didn’t load ${file} in ${seconds} s: it may wait on something forever.`,
  noNode: (file: string, why: string) => `Node couldn’t start to load ${file}: ${why}`,
  stopped: (file: string, said: string) =>
    `Node stopped while it loaded ${file}${said ? `: ${said}` : ', and said nothing.'}`,
  sameName: (name: string, folder: string) =>
    `Its name, “${name}”, is already the feature in ${folder}: give each feature a name of its own.`,
} as const;

export function unread(
  run: Pick<ReturnType<typeof spawnSync>, 'error' | 'stderr'>,
  file: string,
  readMs: number = READ_MS,
): string {
  if (run.error) {
    const code = (run.error as NodeJS.ErrnoException).code;
    return code === 'ETIMEDOUT'
      ? READ_WORDS.timedOut(file, readMs / 1000)
      : READ_WORDS.noNode(file, run.error.message.split('\n')[0]!.trim());
  }
  return READ_WORDS.stopped(file, `${run.stderr ?? ''}`.trim().split('\n').at(-1)?.trim() ?? '');
}

function recorded(record: string): ReachLoad[] {
  try {
    return existsSync(record) ? (JSON.parse(readFileSync(record, 'utf8')) as ReachLoad[]) : [];
  } catch {
    return [];
  }
}

export function readReaches(
  config: Loaded,
  folders: readonly string[],
  readMs: number = READ_MS,
): Map<string, ReachLoad | null> {
  const loads = new Map<string, ReachLoad | null>(folders.map((folder) => [folder, null]));
  let left = folders.filter((folder) => existsSync(join(config.root, folder, REACH_FILE)));
  if (left.length === 0) return loads;
  const scratch = mkdtempSync(join(tmpdir(), 'ashlar-reach-'));
  try {
    for (let round = 0; left.length > 0; round += 1) {
      const record = join(scratch, `reaches-${round}.json`);
      const files = left.map((folder) => join(config.root, folder, REACH_FILE));
      const run = spawnSync(process.execPath, [READER, record, ...files], {
        cwd: config.root,
        encoding: 'utf8',
        timeout: readMs,
      });
      const read = recorded(record).slice(0, left.length);
      read.forEach((load, i) => loads.set(left[i]!, load));
      if (read.length === left.length) break;
      const stuck = left[read.length]!;
      loads.set(stuck, { ok: false, says: unread(run, `${stuck}/${REACH_FILE}`, readMs) });
      left = left.slice(read.length + 1);
    }
    return loads;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const nameKey = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();

function shownName(folder: string, load: ReachLoad | null | undefined): string {
  return load?.ok ? load.script.name : nameOfFolder(folder);
}

function withOwnNames(folders: readonly string[], loads: Map<string, ReachLoad | null>): void {
  for (;;) {
    const groups = new Map<string, string[]>();
    for (const folder of folders) {
      const key = nameKey(shownName(folder, loads.get(folder)));
      groups.set(key, [...(groups.get(key) ?? []), folder]);
    }
    let demoted = false;
    for (const holders of groups.values()) {
      if (holders.length < 2) continue;
      const named = holders.filter((folder) => loads.get(folder)?.ok);
      const keeper = named.length === holders.length ? named[0] : undefined;
      for (const folder of named) {
        if (folder === keeper) continue;
        const load = loads.get(folder);
        if (!load?.ok) continue;
        const holder = keeper ?? holders.find((other) => !loads.get(other)?.ok)!;
        loads.set(folder, { ok: false, says: READ_WORDS.sameName(load.script.name, holder) });
        demoted = true;
      }
    }
    if (!demoted) return;
  }
}

export function featuresOf(config: Loaded): Feature[] {
  const folders = featureFolders(config);
  const loads = readReaches(config, folders);
  withOwnNames(folders, loads);
  return folders.map((folder) => {
    const reach = loads.get(folder) ?? null;
    return { name: shownName(folder, reach), folder, reach };
  });
}

export function unreadText(features: readonly Feature[]): string {
  const lines = features.flatMap((f) =>
    f.reach && !f.reach.ok ? [`${f.name}’s reach script doesn’t read. ${f.reach.says}`] : [],
  );
  return lines.length ? `\n${lines.join('\n')}\n` : '';
}

export function buildMap(config: Loaded, features: readonly Feature[] = featuresOf(config)): FeatureMap {
  return featureMap(
    features.map((feature) =>
      mapFeature(
        feature.folder,
        feature.reach?.ok ? feature.reach.script : null,
        proofsOf(config, feature.folder),
      ),
    ),
  );
}

export function withReachBreaks(
  config: Loaded,
  files: Record<string, FileFindings>,
  features?: readonly Feature[],
): Record<string, FileFindings> {
  if (!config.rules.includes('feature-reach')) return files;
  const out = { ...files };
  for (const feature of features ?? featuresOf(config)) {
    if (feature.reach?.ok) continue;
    const file = `${feature.folder}/${REACH_FILE}`;
    const was = out[file] ?? { breaks: [], edges: [] };
    const message = config.messages['feature-reach'] ?? FEATURE_REACH.message;
    const found = { rule: FEATURE_REACH.rule, line: 1, column: 1, size: 1, message };
    out[file] = { ...was, breaks: [...was.breaks, found] };
  }
  return out;
}
