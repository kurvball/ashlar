import { statSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import { tidy, within } from './layout.ts';
import type { TsPaths, Workspace, WorkspacePackage } from './workspace.ts';

export type Resolve = (from: string, specifier: string) => string | null;

const EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.d.ts', '.js', '.jsx', '.mjs', '.cjs', '.json'];
const SWAPS: Record<string, string[]> = {
  '.js': ['.ts', '.tsx'],
  '.jsx': ['.tsx'],
  '.mjs': ['.mts'],
  '.cjs': ['.cts'],
};

function matchStar(pattern: string, specifier: string): string | null {
  const star = pattern.indexOf('*');
  if (star === -1) return pattern === specifier ? '' : null;
  const head = pattern.slice(0, star);
  const tail = pattern.slice(star + 1);
  if (!specifier.startsWith(head) || !specifier.endsWith(tail)) return null;
  if (specifier.length < head.length + tail.length) return null;
  return specifier.slice(head.length, specifier.length - tail.length);
}

export function makeResolver(root: string, workspace: Workspace): Resolve {
  const files = new Map<string, boolean>();
  const answers = new Map<string, string | null>();

  const isFile = (path: string): boolean => {
    let known = files.get(path);
    if (known === undefined) {
      known =
        !path.startsWith('..') && statSync(join(root, path), { throwIfNoEntry: false })?.isFile() === true;
      files.set(path, known);
    }
    return known;
  };

  const fileAt = (path: string): string | null => {
    if (path.startsWith('..')) return null;
    if (path !== '' && isFile(path)) return path;
    const extension = posix.extname(path);
    for (const swap of SWAPS[extension] ?? []) {
      const candidate = `${path.slice(0, -extension.length)}${swap}`;
      if (isFile(candidate)) return candidate;
    }
    for (const candidate of EXTENSIONS) if (isFile(`${path}${candidate}`)) return `${path}${candidate}`;
    const folder = path === '' ? 'index' : `${path}/index`;
    for (const candidate of EXTENSIONS) if (isFile(`${folder}${candidate}`)) return `${folder}${candidate}`;
    return null;
  };

  const viaPaths = (config: TsPaths, specifier: string): string | null => {
    let best: { key: string; capture: string } | null = null;
    for (const key of Object.keys(config.paths)) {
      const capture = matchStar(key, specifier);
      if (capture === null) continue;
      if (!best || key.indexOf('*') > best.key.indexOf('*')) best = { key, capture };
    }
    if (!best) return null;
    for (const target of config.paths[best.key] ?? []) {
      const found = fileAt(tidy(posix.join(config.base, target.replace('*', best.capture))));
      if (found) return found;
    }
    return null;
  };

  const viaPackage = (pkg: WorkspacePackage, subpath: string): string | null => {
    const exact = pkg.exports[subpath];
    if (exact) return fileAt(tidy(posix.join(pkg.dir, exact)));
    for (const [key, target] of Object.entries(pkg.exports)) {
      const capture = matchStar(key, subpath);
      if (capture !== null && key.includes('*')) {
        return fileAt(tidy(posix.join(pkg.dir, target.replace('*', capture))));
      }
    }
    return null;
  };

  const bare = (from: string, specifier: string): string | null => {
    const config = workspace.tsconfigs.find((candidate) => within(from, candidate.dir));
    const aliased = config ? viaPaths(config, specifier) : null;
    if (aliased) return aliased;
    for (const pkg of workspace.packages) {
      if (specifier === pkg.name) return viaPackage(pkg, '.');
      if (specifier.startsWith(`${pkg.name}/`))
        return viaPackage(pkg, `./${specifier.slice(pkg.name.length + 1)}`);
    }
    return null;
  };

  return (from, raw) => {
    const specifier = raw.split('?')[0]!;
    const folder = posix.dirname(from);
    const key = specifier.startsWith('.') ? `${folder}\0${specifier}` : `${from}\0${specifier}`;
    if (answers.has(key)) return answers.get(key)!;
    let found: string | null = null;
    if (specifier.startsWith('.')) found = fileAt(tidy(posix.join(folder, specifier)));
    else if (specifier.startsWith('/')) found = fileAt(tidy(relative(root, specifier)));
    else if (!specifier.startsWith('node:') && specifier !== '') found = bare(from, specifier);
    answers.set(key, found);
    return found;
  };
}
