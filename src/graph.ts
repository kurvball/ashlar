import type { Loaded } from './config.ts';
import { cssFiles, cssGraph, type Source } from './css.ts';
import { anyOf, type Matcher } from './glob.ts';
import { edgesOf, lint, workspaceOf } from './lint.ts';
import { originsOf } from './origins.ts';
import { makeResolver } from './resolve.ts';

export interface SetupReach {
  files: Matcher;
  tests: string[];
}

export interface Graph {
  files: Set<string>;
  importers: Map<string, string[]>;
  sources: Source[];
  setups: SetupReach[];
}

const TEST_FOLDER = /(?:^|\/)test\//;

export function helpersOf(config: Loaded): Matcher {
  const setups = anyOf(
    [...config.setups, ...config.apps.flatMap((app) => app.setups)].flatMap((setup) => setup.files),
  );
  return (path) => TEST_FOLDER.test(path) || setups(path);
}

function link(importers: Map<string, string[]>, from: string, to: string) {
  const known = importers.get(to);
  if (known) known.push(from);
  else importers.set(to, [from]);
}

function setupsOf(config: Loaded, tests: string[]): SetupReach[] {
  return [...config.setups, ...config.apps.flatMap((app) => app.setups)].map((setup) => {
    const included = anyOf(setup.tests);
    const excluded = anyOf(setup.exclude ?? []);
    return { files: anyOf(setup.files), tests: tests.filter((test) => included(test) && !excluded(test)) };
  });
}

export function graphOf(config: Loaded): Graph {
  const workspace = workspaceOf(config);
  const linted = lint(config, ['graph'], workspace).files;
  const styles = cssGraph(
    config.root,
    cssFiles(config.root, config.include, config.ignore),
    makeResolver(config.root, workspace),
  );
  const importers = new Map<string, string[]>();
  const edges = edgesOf(linted);
  const origins = originsOf(linted, edges);
  for (const [file, out] of edges)
    for (const edge of out) {
      if (edge.type || edge.takes === undefined) continue;
      const takes = edge.takes;
      const reached =
        takes === null ? origins.whole(edge.to) : takes.flatMap((name) => origins.of(edge.to, name));
      for (const to of new Set([edge.to, ...reached])) if (to !== file) link(importers, file, to);
    }
  for (const [file, out] of styles.edges) for (const to of out) link(importers, file, to);
  const isTest = (path: string) => config.tests.some((suffix) => path.endsWith(suffix));
  const helper = helpersOf(config);
  const read = (path: string) => !path.endsWith('.css') && !isTest(path) && !helper(path);
  const files = new Set([...Object.keys(linted), ...styles.files]);
  return {
    files,
    importers,
    sources: styles.sources.map(({ css, holds }) => ({ css, holds: (path) => read(path) && holds(path) })),
    setups: setupsOf(config, [...files].filter(isTest)),
  };
}

export function dependents(start: string, graph: Graph): Set<string> {
  const plain = new Set([start]);
  const sourced = new Set<string>();
  const queue: [string, boolean][] = [[start, false]];
  const visit = (file: string, viaSource: boolean) => {
    if (plain.has(file) || (viaSource && sourced.has(file))) return;
    (viaSource ? sourced : plain).add(file);
    queue.push([file, viaSource]);
  };
  while (queue.length > 0) {
    const [file, viaSource] = queue.pop()!;
    if (viaSource && plain.has(file)) continue;
    for (const importer of graph.importers.get(file) ?? []) visit(importer, viaSource);
    for (const source of graph.sources) if (source.holds(file)) visit(source.css, true);
    if (viaSource) continue;
    for (const setup of graph.setups)
      if (setup.files(file)) for (const test of setup.tests) visit(test, false);
  }
  return new Set([...plain, ...sourced]);
}
