import { renameSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { ReachLoad } from './features.ts';
import { reachScriptOf } from './reach.ts';

const firstLine = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).split('\n')[0]!.trim();

async function loadOne(file: string): Promise<ReachLoad> {
  try {
    const module = (await import(pathToFileURL(file).href)) as { default?: unknown };
    const read = reachScriptOf(module.default);
    return read.ok ? { ok: true, script: read.script } : { ok: false, says: read.says };
  } catch (error) {
    return { ok: false, says: `Node couldn’t load it: ${firstLine(error)}` };
  }
}

const [out, ...files] = process.argv.slice(2);
if (out) {
  const loaded: ReachLoad[] = [];
  for (const file of files) {
    loaded.push(await loadOne(file));
    writeFileSync(`${out}.part`, JSON.stringify(loaded));
    renameSync(`${out}.part`, out);
  }
}
