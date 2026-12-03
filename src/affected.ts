import { existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Loaded } from './config.ts';
import { featureFolders } from './features.ts';
import { atRef, changedSince, hasHead, mergeBase } from './git.ts';
import { anyOf, type Matcher } from './glob.ts';
import { dependents, graphOf, helpersOf, type Graph } from './graph.ts';
import { tidy, within } from './layout.ts';
import { REACH_FILE } from './reach.ts';

export interface AffectedFeature {
  folder: string;
  reach: string | null;
}

export interface AffectedReport {
  changed: string[];
  deleted: string[];
  tests: string[];
  features: AffectedFeature[];
  unreached: string[];
  seconds: number;
}

export interface AffectedOptions {
  files: string[];
  since?: string;
  cwd?: string;
}

interface Build {
  tests: Matcher;
  reach: Matcher;
  names: Set<string>;
}

function buildsOf(config: Loaded): Build[] {
  return config.apps.flatMap((app) =>
    app.builds.map((build) => ({
      tests: anyOf(build.tests),
      reach: anyOf(build.reach),
      names: new Set(build.reach),
    })),
  );
}

function graphAtBase(config: Loaded, since: string | undefined): Graph | null {
  const base = since ? mergeBase(config.root, since) : hasHead(config.root) ? 'HEAD' : null;
  return base === null ? null : atRef(config, base, (tree) => graphOf(tree.config));
}

export function affected(config: Loaded, options: AffectedOptions): AffectedReport {
  const started = performance.now();
  const cwd = options.cwd ?? process.cwd();
  const changed = new Set(options.files.map((file) => tidy(relative(config.root, resolve(cwd, file)))));
  if (options.since) for (const file of changedSince(config.root, options.since)) changed.add(file);
  const sorted = [...changed].sort();
  const isTest = (path: string) => config.tests.some((suffix) => path.endsWith(suffix));
  const exists = (path: string) => existsSync(join(config.root, path));
  const deleted = sorted.filter((file) => !exists(file));
  const checked = (file: string) => config.include.some((folder) => within(file, folder));
  const now = graphOf(config);
  const before = deleted.some(checked) ? graphAtBase(config, options.since) : null;
  const helper = helpersOf(config);
  const builds = buildsOf(config);
  const takesIn = (build: Build, path: string) =>
    !isTest(path) && (helper(path) ? build.names.has(path) : build.reach(path));
  const built = new Map<Build, string[]>();
  const testsOf = (build: Build) => {
    let known = built.get(build);
    if (!known) {
      known = [...now.files].filter((file) => isTest(file) && build.tests(file));
      built.set(build, known);
    }
    return known;
  };
  const tests = new Set<string>();
  const unreached: string[] = [];
  const folders = featureFolders(config);
  const touched = new Set<string>();
  for (const file of sorted) {
    const gone = !exists(file);
    const graph = gone ? before : now;
    const reached = graph ? dependents(file, graph) : new Set([file]);
    for (const folder of folders) if ([...reached].some((path) => within(path, folder))) touched.add(folder);
    const found = [...reached].filter((path) => isTest(path) && exists(path));
    for (const build of builds) {
      if ([...reached].some((path) => takesIn(build, path))) found.push(...testsOf(build));
    }
    if (found.length === 0 && !gone) unreached.push(file);
    for (const test of found) tests.add(test);
  }
  return {
    changed: sorted,
    deleted,
    tests: [...tests].sort(),
    features: [...touched].sort().map((folder) => {
      const reach = `${folder}/${REACH_FILE}`;
      return { folder, reach: exists(reach) ? reach : null };
    }),
    unreached,
    seconds: (performance.now() - started) / 1000,
  };
}
