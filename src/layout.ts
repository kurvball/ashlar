import { posix } from 'node:path';

export type Stack = 'electron' | 'tauri' | 'web';
export type Process = 'main' | 'renderer' | 'shared';
export type Role = 'features' | 'client' | 'primitives';

export const STACKS: Readonly<Record<Stack, Readonly<Record<Process, string>>>> = {
  electron: { main: 'electron-main', renderer: 'electron-renderer', shared: 'shared' },
  tauri: { main: 'src-tauri', renderer: 'src', shared: 'shared' },
  web: { main: 'server', renderer: 'client', shared: 'shared' },
};

export const SERVICE_PACKAGES: Readonly<Record<Stack, readonly string[]>> = {
  electron: ['electron'],
  tauri: ['@tauri-apps/api', '@tauri-apps/plugin-*'],
  web: [],
};

export function isPackageIn(specifier: string, packages: readonly string[]): boolean {
  return packages.some((name) =>
    name.endsWith('*')
      ? specifier.startsWith(name.slice(0, -1))
      : specifier === name || specifier.startsWith(`${name}/`),
  );
}

export interface Build {
  tests: string[];
  reach: string[];
}

export interface Setup {
  files: string[];
  tests: string[];
  exclude?: string[];
}

export interface AppConfig {
  root: string;
  stack: Stack;
  main?: string[];
  renderer?: string[];
  shared?: string[];
  features?: string[];
  client?: string[];
  primitives?: string[];
  areas?: string[];
  bridge?: { global?: string; modules?: string[]; packages?: string[] };
  builds?: Build[];
  setups?: Setup[];
}

export interface AppLayout {
  root: string;
  stack: Stack;
  processes: Record<Process, string[]>;
  roles: Record<Role, string[]>;
  areas: string[];
  bridge: { global: string | null; modules: string[]; packages: string[] };
  builds: Build[];
  setups: Setup[];
}

export interface Place {
  app: AppLayout | null;
  process: Process | null;
  role: Role | null;
  unit: string | null;
}

const NOWHERE: Place = { app: null, process: null, role: null, unit: null };
const PROCESSES: Process[] = ['main', 'renderer', 'shared'];
const ROLES: Role[] = ['features', 'client', 'primitives'];
const INDEX = /^index\.(?:ts|tsx|mts|js|jsx|mjs)$/;

export function tidy(path: string): string {
  const normal = posix.normalize(path.replaceAll('\\', '/'));
  return normal === '.' ? '' : normal.replace(/^\.\//, '').replace(/\/$/, '');
}

function under(root: string, paths: string[]): string[] {
  return paths.map((path) => tidy(posix.join(root, path)));
}

export function setupsUnder(root: string, setups: Setup[]): Setup[] {
  return setups.map((setup) => ({
    files: under(root, setup.files),
    tests: under(root, setup.tests),
    exclude: under(root, setup.exclude ?? []),
  }));
}

export function appLayout(app: AppConfig): AppLayout {
  const names = STACKS[app.stack];
  const at = (paths: string[]) => under(app.root, paths);
  const main = app.main ?? [names.main];
  const renderer = app.renderer ?? [names.renderer];
  const roleDefault = (role: string): string[] =>
    renderer.length === 0 ? [] : [`${names.renderer}/${role}`];
  const builds = app.builds ?? [];
  return {
    root: tidy(app.root),
    stack: app.stack,
    processes: {
      main: at(main),
      renderer: at(renderer),
      shared: at(app.shared ?? [names.shared]),
    },
    roles: {
      features: at(app.features ?? roleDefault('features/*')),
      client: at(app.client ?? roleDefault('client')),
      primitives: at(app.primitives ?? roleDefault('primitives')),
    },
    areas: at(app.areas ?? [`${names.main}/*`]),
    bridge: {
      global: app.bridge?.global ?? null,
      modules: at(app.bridge?.modules ?? []),
      packages: app.bridge?.packages ?? [...SERVICE_PACKAGES[app.stack]],
    },
    builds: builds.map((build) => ({ tests: at(build.tests), reach: at(build.reach) })),
    setups: setupsUnder(app.root, app.setups ?? []),
  };
}

export function within(path: string, folder: string): boolean {
  return folder === '' || path === folder || path.startsWith(`${folder}/`);
}

function base(pattern: string): string {
  return pattern.endsWith('/*') ? pattern.slice(0, -2) : pattern;
}

function unitIn(path: string, pattern: string): string | null {
  if (!pattern.endsWith('/*')) return within(path, pattern) ? pattern : null;
  const parent = base(pattern);
  if (!path.startsWith(`${parent}/`)) return null;
  const rest = path.slice(parent.length + 1);
  const slash = rest.indexOf('/');
  return slash === -1 ? null : `${parent}/${rest.slice(0, slash)}`;
}

function longest<K extends string>(path: string, groups: Record<K, string[]>, keys: K[]): K | null {
  let best: K | null = null;
  let length = -1;
  for (const key of keys) {
    for (const pattern of groups[key]) {
      const folder = base(pattern);
      if (within(path, folder) && folder.length > length) {
        best = key;
        length = folder.length;
      }
    }
  }
  return best;
}

export function unitOf(path: string, patterns: string[]): string | null {
  let best: string | null = null;
  for (const pattern of patterns) {
    const unit = unitIn(path, pattern);
    if (unit !== null && (best === null || unit.length > best.length)) best = unit;
  }
  return best;
}

export function placeOf(path: string, apps: AppLayout[]): Place {
  const app = apps.find((candidate) => within(path, candidate.root));
  if (!app) return NOWHERE;
  return {
    app,
    process: longest(path, app.processes, PROCESSES),
    role: longest(path, app.roles, ROLES),
    unit: unitOf(path, [...app.roles.features, ...app.areas]),
  };
}

export function isIndexOf(path: string, unit: string): boolean {
  return path.startsWith(`${unit}/`) && INDEX.test(path.slice(unit.length + 1));
}

export function names(app: AppLayout): Readonly<Record<Process, string>> {
  return STACKS[app.stack];
}
