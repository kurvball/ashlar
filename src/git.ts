import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AshlarError, type Loaded } from './config.ts';

export type ChangedLines = Map<string, Set<number> | 'all'>;

const MAIN_REFS = ['main', 'origin/main', 'master', 'origin/master'];

function git(root: string, args: string[]): string | null {
  const run = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return run.status === 0 ? run.stdout : null;
}

const pathspecs = (folders: readonly string[]): string[] => folders.map((folder) => folder || '.');

function lines(output: string | null): string[] {
  return (output ?? '').split('\n').filter((line) => line !== '');
}

export function mergeBase(root: string, ref: string): string {
  const base = git(root, ['merge-base', 'HEAD', ref])?.trim();
  if (base) return base;
  knownRef(root, ref);
  return ref;
}

function defaultBase(root: string): string | null {
  let closest: { base: string; distance: number } | null = null;
  for (const ref of MAIN_REFS) {
    const base = git(root, ['merge-base', 'HEAD', ref])?.trim();
    if (!base) continue;
    const distance = Number(git(root, ['rev-list', '--count', `${base}..HEAD`])?.trim() ?? Infinity);
    if (!closest || distance < closest.distance) closest = { base, distance };
  }
  if (closest) return closest.base;
  return git(root, ['rev-parse', '--verify', '--quiet', 'HEAD']) === null ? null : 'HEAD';
}

function baseOf(root: string, since: string | undefined): string | null {
  return since === undefined ? defaultBase(root) : mergeBase(root, since);
}

export function untracked(root: string, folders: string[]): string[] {
  return lines(git(root, ['ls-files', '--others', '--exclude-standard', '--', ...pathspecs(folders)]));
}

export function changedSince(root: string, ref: string, folders: string[] = []): string[] {
  const base = mergeBase(root, ref);
  const changed = lines(
    git(root, ['diff', '--relative', '--name-only', '--no-renames', base, '--', ...pathspecs(folders)]),
  );
  return [...new Set([...changed, ...untracked(root, folders)])].sort();
}

export interface Renamed {
  from: string;
  to: string;
}

export function renamedSince(root: string, folders: string[], since?: string): Renamed[] {
  const base = baseOf(root, since);
  if (base === null) return [];
  const listed = git(root, ['diff', '--relative', '--name-status', '-M', base, '--', ...pathspecs(folders)]);
  return lines(listed).flatMap((line) => {
    const [status = '', from, to] = line.split('\t');
    return status.startsWith('R') && from && to ? [{ from, to }] : [];
  });
}

export function changedLines(root: string, folders: string[], since?: string): ChangedLines {
  const changed: ChangedLines = new Map();
  const base = baseOf(root, since);
  if (base === null) return changed;
  const diff = git(root, [
    'diff',
    '--relative',
    '--unified=0',
    '--src-prefix=a/',
    '--dst-prefix=b/',
    '--no-color',
    '--no-ext-diff',
    '-M',
    base,
    '--',
    ...pathspecs(folders),
  ]);
  let file: string | null = null;
  for (const line of lines(diff)) {
    if (line.startsWith('+++ ')) {
      file = line === '+++ /dev/null' ? null : line.slice(6);
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!hunk || file === null) continue;
    const start = Number(hunk[1]);
    const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
    let known = changed.get(file);
    if (known === undefined) {
      known = new Set();
      changed.set(file, known);
    }
    if (known === 'all') continue;
    for (let at = start; at < start + count; at += 1) known.add(at);
  }
  for (const file of untracked(root, folders)) changed.set(file, 'all');
  return changed;
}

export function repositoryPrefix(root: string): string {
  return git(root, ['rev-parse', '--show-prefix'])?.trim() ?? '';
}

export function hasHead(root: string): boolean {
  return git(root, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']) !== null;
}

export function knownRef(root: string, ref: string): void {
  if (git(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]) === null) {
    throw new AshlarError(`git knows no ${ref} here.`, 'git');
  }
}

export interface Tree {
  config: Loaded;
  holds: (path: string) => boolean;
}

function said(output: string | Buffer | null): string {
  return output?.toString().trim() ?? '';
}

export function atRef<T>(config: Loaded, ref: string, read: (tree: Tree) => T): T | null {
  knownRef(config.root, ref);
  const wanted = [...pathspecs(config.include), 'tsconfig.json'];
  const listing = spawnSync('git', ['ls-tree', '-z', '--name-only', ref, '--', ...wanted], {
    cwd: config.root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (listing.status !== 0) {
    throw new AshlarError(`git couldn't list the files at ${ref}: ${said(listing.stderr)}`, 'git');
  }
  const listed = listing.stdout.split('\0').filter((name) => name !== '');
  if (listed.length === 0) return null;
  const archive = spawnSync('git', ['--literal-pathspecs', 'archive', '--format=tar', ref, '--', ...listed], {
    cwd: config.root,
    maxBuffer: 1024 * 1024 * 1024,
  });
  if (archive.status !== 0) {
    throw new AshlarError(`git couldn't read the files at ${ref}: ${said(archive.stderr)}`, 'git');
  }
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ashlar-at-')));
  try {
    const unpacked = spawnSync('tar', ['-x', '-f', '-', '-C', root], { input: archive.stdout });
    if (unpacked.status !== 0) {
      throw new AshlarError(`Ashlar couldn't unpack the files at ${ref}: ${said(unpacked.stderr)}`, 'git');
    }
    const holds = (path: string) => existsSync(join(root, path));
    return read({ config: { ...config, root }, holds });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
