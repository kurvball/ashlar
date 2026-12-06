import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { parseJsonc } from './jsonc.ts';
import { tidy } from './layout.ts';

export interface TsPaths {
  dir: string;
  base: string;
  paths: Record<string, string[]>;
}

export interface WorkspacePackage {
  name: string;
  dir: string;
  exports: Record<string, string>;
}

export interface Workspace {
  tsconfigs: TsPaths[];
  packages: WorkspacePackage[];
}

const CONDITIONS = ['import', 'node', 'default', 'require', 'types'];

export function walkFolders(
  root: string,
  include: string[],
  skip: Set<string>,
  onFile?: (file: string) => void,
): string[] {
  const found: string[] = [];
  const visit = (folder: string) => {
    found.push(folder);
    let entries;
    try {
      entries = readdirSync(join(root, folder), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      if (entry.isFile()) onFile?.(path);
      if (!entry.isDirectory() || entry.name.startsWith('.') || skip.has(entry.name)) continue;
      visit(path);
    }
  };
  for (const folder of include) if (existsSync(join(root, folder))) visit(tidy(folder));
  return found;
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    const value = parseJsonc(readFileSync(file, 'utf8'));
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

interface TsOptions {
  base: string | null;
  paths: Record<string, string[]> | null;
}

function tsOptions(file: string, seen: Set<string>): TsOptions {
  if (seen.has(file)) return { base: null, paths: null };
  seen.add(file);
  const json = readJson(file);
  if (!json) return { base: null, paths: null };
  let inherited: TsOptions = { base: null, paths: null };
  const parents = [json.extends ?? []].flat().filter((entry): entry is string => typeof entry === 'string');
  for (const parent of parents) {
    if (!parent.startsWith('.')) continue;
    const path = join(dirname(file), parent);
    const options = tsOptions(path.endsWith('.json') ? path : `${path}.json`, seen);
    inherited = { base: options.base ?? inherited.base, paths: options.paths ?? inherited.paths };
  }
  const compiler = (json.compilerOptions ?? {}) as Record<string, unknown>;
  const baseUrl = typeof compiler.baseUrl === 'string' ? join(dirname(file), compiler.baseUrl) : null;
  const paths = compiler.paths as Record<string, string[]> | undefined;
  if (paths) return { paths, base: baseUrl ?? dirname(file) };
  return { paths: inherited.paths, base: baseUrl ?? inherited.base };
}

function pick(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = pick(entry);
      if (found) return found;
    }
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  for (const key of [...CONDITIONS, ...Object.keys(record)]) {
    if (!(key in record)) continue;
    const found = pick(record[key]);
    if (found) return found;
  }
  return null;
}

function flatExports(json: Record<string, unknown>): Record<string, string> {
  const exported = json.exports;
  const out: Record<string, string> = {};
  if (exported && typeof exported === 'object' && !Array.isArray(exported)) {
    const record = exported as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length > 0 && keys.every((key) => key.startsWith('.'))) {
      for (const key of keys) {
        const target = pick(record[key]);
        if (target) out[key] = target;
      }
      return out;
    }
  }
  const main = pick(exported) ?? (typeof json.main === 'string' ? json.main : null);
  if (main) out['.'] = main;
  return out;
}

export function readWorkspace(root: string, include: string[], skip: Set<string>): Workspace {
  const tsconfigs: TsPaths[] = [];
  const packages: WorkspacePackage[] = [];
  for (const folder of new Set(['', ...walkFolders(root, include, skip)])) {
    const tsconfig = join(root, folder, 'tsconfig.json');
    if (existsSync(tsconfig)) {
      const options = tsOptions(tsconfig, new Set());
      tsconfigs.push({
        dir: folder,
        base: options.base ? tidy(relative(root, options.base)) : folder,
        paths: options.paths ?? {},
      });
    }
    const manifest = folder === '' ? null : readJson(join(root, folder, 'package.json'));
    if (manifest && typeof manifest.name === 'string') {
      packages.push({ name: manifest.name, dir: folder, exports: flatExports(manifest) });
    }
  }
  tsconfigs.sort((a, b) => b.dir.length - a.dir.length);
  return { tsconfigs, packages };
}
