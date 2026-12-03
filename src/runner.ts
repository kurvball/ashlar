import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Loaded } from './config.ts';

const RUNNERS: readonly [string, string][] = [
  ['pnpm-lock.yaml', 'pnpm exec'],
  ['yarn.lock', 'yarn'],
  ['bun.lock', 'bun run'],
  ['bun.lockb', 'bun run'],
];

export function binRun(root: string, bin: string): string {
  for (let folder = root; ; folder = dirname(folder)) {
    const runner = RUNNERS.find(([lock]) => existsSync(join(folder, lock)))?.[1];
    if (runner) return `${runner} ${bin}`;
    const last = existsSync(join(folder, 'package-lock.json')) || existsSync(join(folder, '.git'));
    if (last || dirname(folder) === folder) return `npx --no-install ${bin}`;
  }
}

export const ashlarRun = (root: string): string => binRun(root, 'ashlar');

export const REHEARSE_MANIFESTS = ['rehearse.yaml'];

export function rehearseRun(root: string): string | null {
  return REHEARSE_MANIFESTS.some((file) => existsSync(join(root, file))) ? binRun(root, 'rehearse') : null;
}

export function driveCommandOf(config: Pick<Loaded, 'drive' | 'root'>): string | null {
  if (config.drive) return config.drive;
  const rehearse = rehearseRun(config.root);
  return rehearse ? `${rehearse} drive` : null;
}
