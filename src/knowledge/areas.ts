import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Loaded } from '../config.ts';
import { isGlob } from '../glob.ts';
import { tidy, within } from '../layout.ts';
import { nameOfFolder } from '../map.ts';
import { byText } from '../order.ts';
import { EVERYWHERE, HANDLE, type Decision } from './decisions.ts';

export type AreaKind = 'feature' | 'area' | 'folder';

export interface Area {
  path: string;
  name: string;
  kind: AreaKind;
  app: string | null;
}

export type OwnerSource = 'config' | 'decision' | 'default';

export interface Owner {
  handle: string;
  from: OwnerSource;
}

const isFolder = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;

function foldersOf(config: Loaded, pattern: string): string[] {
  if (pattern !== '*' && !pattern.endsWith('/*'))
    return isFolder(join(config.root, pattern)) ? [pattern] : [];
  const parent = pattern === '*' ? '' : pattern.slice(0, -2);
  if (!isFolder(join(config.root, parent))) return [];
  return readdirSync(join(config.root, parent), { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && !entry.name.startsWith('.') && !config.ignore.includes(entry.name),
    )
    .map((entry) => (parent ? `${parent}/${entry.name}` : entry.name));
}

export function areasOf(config: Loaded, names: ReadonlyMap<string, string> = new Map()): Area[] {
  const areas = new Map<string, Area>();
  const add = (path: string, kind: AreaKind, app: string | null) => {
    if (!areas.has(path)) areas.set(path, { path, name: names.get(path) ?? nameOfFolder(path), kind, app });
  };
  for (const app of config.apps) {
    for (const pattern of app.roles.features)
      for (const path of foldersOf(config, pattern)) add(path, 'feature', app.root);
    for (const pattern of app.areas)
      for (const path of foldersOf(config, pattern)) add(path, 'area', app.root);
  }
  const named =
    config.onboard.areas ??
    (config.apps.length === 0 ? config.include.map((folder) => (folder ? `${folder}/*` : '*')) : []);
  for (const pattern of named) for (const path of foldersOf(config, pattern)) add(path, 'folder', null);
  return [...areas.values()].sort((a, b) => byText(a.path, b.path));
}

export function overlaps(a: string, b: string): boolean {
  return a === EVERYWHERE || b === EVERYWHERE || within(a, b) || within(b, a);
}

export function staticPart(pattern: string): string {
  if (!isGlob(pattern)) return pattern;
  const parts = pattern.split('/');
  const fixed = parts.slice(
    0,
    parts.findIndex((part) => isGlob(part)),
  );
  return fixed.join('/');
}

export function ruleCoversArea(rule: { paths: string[] | null }, area: string): boolean {
  return (
    rule.paths !== null &&
    rule.paths.some((pattern) => {
      const fixed = staticPart(pattern);
      return fixed !== '' && overlaps(fixed, area);
    })
  );
}

export function isCrossCutting(rule: { paths: string[] | null }): boolean {
  return rule.paths === null || rule.paths.some((pattern) => staticPart(pattern) === '');
}

export function decisionCovers(decision: Pick<Decision, 'areas'>, path: string): boolean {
  return decision.areas.some((area) => overlaps(area, path));
}

export function ownerOf(config: Loaded, decisions: readonly Decision[], path: string): Owner | null {
  for (const [folder, handle] of config.onboard.owners) {
    if (within(path, folder)) return { handle, from: 'config' };
  }
  let best: { decision: Decision; depth: number } | null = null;
  for (const decision of decisions) {
    if (decision.kind !== 'owner') continue;
    for (const area of decision.areas) {
      if (area !== EVERYWHERE && !within(path, area)) continue;
      const depth = area === EVERYWHERE ? -1 : area.length;
      const later = best !== null && depth === best.depth && decision.date >= best.decision.date;
      if (best === null || depth > best.depth || later) best = { decision, depth };
    }
  }
  if (best) {
    const named = best.decision.text.split(/\s+/)[0] ?? '';
    return { handle: HANDLE.test(named) ? named : best.decision.owner, from: 'decision' };
  }
  return config.onboard.owner ? { handle: config.onboard.owner, from: 'default' } : null;
}
