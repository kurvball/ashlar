import { relative, resolve } from 'node:path';
import type { Loaded } from '../config.ts';
import { featureFolders } from '../features.ts';
import { dependents as reachedFrom, graphOf } from '../graph.ts';
import { tidy, within } from '../layout.ts';
import { byText } from '../order.ts';
import { REACH_FILE } from '../reach.ts';
import { REHEARSE_CONTRACT } from './fill.ts';

export interface Dependents {
  v: typeof REHEARSE_CONTRACT;
  dependents: Record<string, string[]>;
  unknown: string[];
}

export function dependentsOf(
  config: Loaded,
  said: readonly string[],
  cwd: string = process.cwd(),
): Dependents {
  const files = [...new Set(said.map((file) => tidy(relative(config.root, resolve(cwd, file)))))].sort(
    byText,
  );
  const graph = graphOf(config);
  const reaches = featureFolders(config)
    .map((folder) => ({ folder, reach: `${folder}/${REACH_FILE}` }))
    .filter(({ reach }) => graph.files.has(reach));
  const out: Record<string, string[]> = {};
  const unknown: string[] = [];
  for (const file of files) {
    if (!graph.files.has(file)) {
      unknown.push(file);
      continue;
    }
    const reached = reachedFrom(file, graph);
    for (const { folder, reach } of reaches) {
      if ([...reached].some((path) => within(path, folder))) reached.add(reach);
    }
    reached.delete(file);
    out[file] = [...reached].sort(byText);
  }
  return { v: REHEARSE_CONTRACT, dependents: out, unknown };
}

export function dependentsText(found: Dependents): string {
  const lines = Object.entries(found.dependents).map(([file, by]) =>
    by.length === 0
      ? `${file}: nothing reaches it`
      : `${file}: reached by ${by.length}\n${by.map((path) => `  ${path}`).join('\n')}`,
  );
  if (found.unknown.length > 0) lines.push(`Not in the import graph: ${found.unknown.join(', ')}.`);
  return `${lines.join('\n')}\n`;
}
