import { driveArgv, stepCommand } from './drive.ts';
import { REACH_SEPARATOR, stepSays, type ReachScript, type ReachStep } from './reach.ts';

export const MAP_VERSION = 1;

export interface MapStep {
  says: string;
  run: string[];
}

export interface MapProof {
  file: string;
}

export interface MapFeature {
  name: string;
  folder: string;
  reach: MapStep[];
  proofs: MapProof[];
}

export interface FeatureMap {
  version: typeof MAP_VERSION;
  features: MapFeature[];
}

export function mapStep(step: ReachStep): MapStep {
  return { says: stepSays(step), run: driveArgv(stepCommand(step)) };
}

export function nameOfFolder(folder: string): string {
  const last = folder.split('/').filter(Boolean).at(-1) ?? folder;
  const spaced = last.replace(/[-_]+/g, ' ').trim();
  return spaced ? spaced[0]!.toUpperCase() + spaced.slice(1) : folder;
}

export function mapFeature(
  folder: string,
  script: ReachScript | null,
  proofs: readonly string[],
): MapFeature {
  return {
    name: script?.name ?? nameOfFolder(folder),
    folder,
    reach: (script?.steps ?? []).map(mapStep),
    proofs: [...proofs].sort().map((file) => ({ file })),
  };
}

export function featureMap(features: readonly MapFeature[]): FeatureMap {
  return {
    version: MAP_VERSION,
    features: [...features].sort((a, b) => a.folder.localeCompare(b.folder)),
  };
}

const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

export const UNREAD_REACH = 'its reach script doesn’t read: see below';

export function mapText(map: FeatureMap, unreadable: ReadonlySet<string> = new Set()): string {
  if (map.features.length === 0) return 'No feature folders in the layout.\n';
  const lines = map.features.map((f) => {
    const missing = unreadable.has(f.folder) ? UNREAD_REACH : 'no reach script yet';
    const reach = f.reach.length ? f.reach.map((s) => s.says).join(REACH_SEPARATOR) : missing;
    return `${f.name}  ${f.folder}\n  ${reach}\n  ${plural(f.proofs.length, 'proof')}`;
  });
  return `${lines.join('\n')}\n`;
}
