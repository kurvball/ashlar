import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import { check } from './check.ts';
import { AshlarError, CONFIG_FILE, findConfig, settle, type AshlarConfig } from './config.ts';
import type { AppConfig, Stack } from './layout.ts';

export interface InitApp {
  root: string;
  stack: Stack;
  features: number;
  why: string;
}

export interface InitReport {
  version: 1;
  config: string;
  wrote: boolean;
  include: string[];
  apps: InitApp[];
  owner: string | null;
  baseline: { file: string | null; breaks: number } | null;
  source: string;
  seconds: number;
}

export interface Found {
  include: string[];
  apps: { config: AppConfig; found: InitApp }[];
  owner: string | null;
}

const SKIPPED = new Set([
  'node_modules',
  'dist',
  'out',
  'release',
  'build',
  'coverage',
  '.git',
  'target',
  'vendor',
]);
const BESIDE = new Set(['docs', 'doc', 'examples', 'example', 'fixtures', '__fixtures__']);
const NOT_APPS = new Set([...BESIDE, 'test', 'tests', '__tests__', 'e2e', 'scripts']);
const UI_PACKAGES = ['react', 'react-dom', 'vue', 'svelte', 'solid-js', 'preact', '@angular/core', 'lit'];
const SOURCE = /\.(?:ts|tsx|mts|cts)$/;
const DECLARATION = /\.d\.[mc]?ts$/;
const DEEPEST_FEATURES = 4;

function filesOf(root: string): string[] {
  const listed = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  const files =
    listed.status === 0 ? listed.stdout.split('\n').filter((line) => line !== '') : walk(root, '');
  return files.filter((file) => !file.split('/').some((part) => SKIPPED.has(part)));
}

function walk(root: string, folder: string): string[] {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = folder ? `${folder}/${entry.name}` : entry.name;
    if (SKIPPED.has(entry.name) || entry.name.startsWith('.')) return [];
    return entry.isDirectory() ? walk(root, path) : [path];
  });
}

const isSource = (file: string) => SOURCE.test(file) && !DECLARATION.test(file);

function foldersOf(files: readonly string[]): Set<string> {
  const folders = new Set<string>();
  for (const file of files) {
    const parts = file.split('/');
    for (let depth = 1; depth < parts.length; depth += 1) folders.add(parts.slice(0, depth).join('/'));
  }
  return folders;
}

const joined = (...parts: string[]) => posix.join(...parts.filter((part) => part !== '')) || '';
const inside = (path: string, folder: string) => folder === '' || path.startsWith(`${folder}/`);
const childrenOf = (folders: Set<string>, folder: string) =>
  [...folders].filter(
    (path) => inside(path, folder) && !path.slice(folder ? folder.length + 1 : 0).includes('/'),
  );

function dependenciesOf(root: string, folder: string): Set<string> {
  const file = join(root, folder, 'package.json');
  if (!existsSync(file)) return new Set();
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as Record<
    string,
    Record<string, string> | undefined
  >;
  return new Set([
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
    ...Object.keys(manifest.peerDependencies ?? {}),
  ]);
}

function includeOf(sources: readonly string[]): string[] {
  const counts = new Map<string, number>();
  for (const file of sources) {
    const [top, ...rest] = file.split('/');
    if (rest.length === 0 || !top || BESIDE.has(top)) continue;
    counts.set(top, (counts.get(top) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([top]) => top);
}

function candidatesOf(files: readonly string[], sources: readonly string[]): string[] {
  const packages = files
    .filter((file) => file.endsWith('/package.json'))
    .map((file) => posix.dirname(file))
    .filter((folder) => !folder.split('/').some((part) => NOT_APPS.has(part)))
    .filter((folder) => sources.some((file) => inside(file, folder)))
    .sort();
  if (packages.length === 0) return [''];
  const loose = sources.some(
    (file) => file.startsWith('src/') && !packages.some((folder) => inside(file, folder)),
  );
  return loose ? ['', ...packages] : packages;
}

function featuresFolder(folders: Set<string>, source: string): string | null {
  const found = [...folders]
    .filter((path) => inside(path, source) && posix.basename(path) === 'features')
    .filter((path) => {
      const rest = path.slice(source ? source.length + 1 : 0).split('/');
      return rest.length <= DEEPEST_FEATURES && !rest.some((part) => NOT_APPS.has(part));
    })
    .filter((path) => childrenOf(folders, path).length > 0)
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
  return found[0] ?? null;
}

const local = (path: string, root: string) => (root === '' ? path : path.slice(root.length + 1)) || '.';

function roles(folders: Set<string>, root: string, renderer: string) {
  const at = (name: string) => joined(root, renderer === '.' ? '' : renderer, name);
  const role = (name: string) => (folders.has(at(name)) ? [local(at(name), root)] : undefined);
  return { client: role('client'), primitives: role('primitives') };
}

function counted(folders: Set<string>, pattern: string): number {
  return pattern.endsWith('/*') ? childrenOf(folders, pattern.slice(0, -2)).length : 0;
}

function app(given: AppConfig, why: string, folders: Set<string>): { config: AppConfig; found: InitApp } {
  const config = Object.fromEntries(
    Object.entries({ ...given, root: given.root || '.' }).filter(([, value]) => value !== undefined),
  ) as unknown as AppConfig;
  const features = (config.features ?? [])
    .map((pattern) => counted(folders, joined(config.root, pattern)))
    .reduce((sum, count) => sum + count, 0);
  return { config, found: { root: config.root, stack: config.stack, features, why } };
}

function classify(
  root: string,
  folder: string,
  folders: Set<string>,
  sources: readonly string[],
): { config: AppConfig; found: InitApp } | null {
  const has = (path: string) => folders.has(path);
  const src = joined(folder, 'src');
  if (has(joined(folder, 'src-tauri'))) {
    const features = has(joined(src, 'features')) ? { features: ['src/features/*'] } : {};
    return app(
      { root: folder, stack: 'tauri', ...features },
      'a Tauri app: its host in src-tauri/, its screens in src/',
      folders,
    );
  }
  for (const at of [folder, src]) {
    if (has(joined(at, 'electron-main')) || has(joined(at, 'electron-renderer'))) {
      const features = has(joined(at, 'electron-renderer/features'))
        ? { features: ['electron-renderer/features/*'] }
        : {};
      return app(
        { root: at, stack: 'electron', ...features },
        'an Electron app: electron-main/ and electron-renderer/',
        folders,
      );
    }
  }
  for (const at of [folder, src]) {
    if (has(joined(at, 'server')) && has(joined(at, 'client'))) {
      const features = has(joined(at, 'client/features')) ? { features: ['client/features/*'] } : {};
      return app(
        { root: at, stack: 'web', ...features },
        'a web app: its server in server/, its screens in client/',
        folders,
      );
    }
  }
  const dependencies = dependenciesOf(root, folder);
  if (dependencies.has('electron') && has(joined(src, 'main')) && has(joined(src, 'renderer'))) {
    const feature = featuresFolder(folders, joined(src, 'renderer'));
    return app(
      {
        root: folder,
        stack: 'electron',
        main: ['src/main', ...(has(joined(src, 'preload')) ? ['src/preload'] : [])],
        renderer: ['src/renderer'],
        shared: has(joined(src, 'shared')) ? ['src/shared'] : [],
        ...(feature ? { features: [`${local(feature, folder)}/*`] } : {}),
        ...roles(folders, folder, feature ? local(posix.dirname(feature), folder) : 'src/renderer'),
      },
      'an Electron app: its main process in src/main, its screens in src/renderer',
      folders,
    );
  }
  const base = has(src) ? src : folder;
  const feature = featuresFolder(folders, base);
  const ui = UI_PACKAGES.some((name) => dependencies.has(name));
  const shown = (path: string) => path || '.';
  if (feature && posix.dirname(feature) !== base) {
    const renderer = local(posix.dirname(feature), base);
    const { client, primitives } = roles(folders, base, renderer);
    return app(
      {
        root: base,
        stack: 'web',
        main: ['.'],
        renderer: [renderer],
        features: [`${renderer}/features/*`],
        ...(client ? { client } : {}),
        ...(primitives ? { primitives } : {}),
        areas: ['*', ...(client ?? []), ...(primitives ?? [])],
        ...(client ? { bridge: { global: 'fetch' } } : {}),
      },
      `a web app: its code in ${shown(base)}, its screens in ${joined(base, renderer)}`,
      folders,
    );
  }
  if (feature || ui) {
    const { client, primitives } = roles(folders, base, '.');
    return app(
      {
        root: base,
        stack: 'web',
        main: [],
        renderer: ['.'],
        shared: [],
        ...(feature ? { features: ['features/*'] } : {}),
        ...(client ? { client } : {}),
        ...(primitives ? { primitives } : {}),
        ...(client ? { bridge: { global: 'fetch' } } : {}),
      },
      `a web front end in ${shown(base)}`,
      folders,
    );
  }
  const subfolders = childrenOf(folders, base).filter((path) => sources.some((file) => inside(file, path)));
  if (subfolders.length === 0) return null;
  return app(
    { root: base, stack: 'web', main: ['.'], renderer: [], shared: [], areas: ['*'] },
    `no screens: each folder of ${shown(base)} is an area`,
    folders,
  );
}

function ownerOf(root: string): string | null {
  for (const file of ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS']) {
    const path = join(root, file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      const [pattern, owner] = line.trim().split(/\s+/);
      if ((pattern === '*' || pattern === '/*') && owner?.startsWith('@')) return owner;
    }
  }
  return null;
}

export function detect(root: string): Found {
  const files = filesOf(root);
  const sources = files.filter(isSource);
  if (sources.length === 0)
    throw new AshlarError(
      `Ashlar found no TypeScript in ${root}: run it in a TypeScript repository.`,
      'refused',
    );
  const folders = foldersOf(files);
  const apps = candidatesOf(files, sources)
    .map((folder) => classify(root, folder, folders, sources))
    .filter((found) => found !== null);
  const include = includeOf(sources);
  return { include: include.length > 0 ? include : ['.'], apps, owner: ownerOf(root) };
}

const quoted = (value: string) => `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;

function literal(value: unknown, indent: string): string {
  if (typeof value === 'string') return quoted(value);
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return `[${value.map((entry) => literal(entry, indent)).join(', ')}]`;
  const entries = Object.entries(value as Record<string, unknown>).filter(([, entry]) => entry !== undefined);
  const inner = `${indent}  `;
  const short = `{ ${entries.map(([key, entry]) => `${key}: ${literal(entry, inner)}`).join(', ')} }`;
  if (short.length + indent.length <= 100) return short;
  return `{\n${entries.map(([key, entry]) => `${inner}${key}: ${literal(entry, inner)},`).join('\n')}\n${indent}}`;
}

export function configOf(found: Found): AshlarConfig {
  return {
    include: found.include,
    ...(found.apps.length > 0 ? { apps: found.apps.map((entry) => entry.config) } : {}),
    ...(found.owner ? { onboard: { owner: found.owner } } : {}),
  };
}

export function configSource(config: AshlarConfig): string {
  const body = Object.entries(config)
    .map(([key, value]) => {
      if (key !== 'apps') return `  ${key}: ${literal(value, '  ')},`;
      const apps = (value as AppConfig[]).map((entry) => `    ${literal(entry, '    ')},`).join('\n');
      return `  apps: [\n${apps}\n  ],`;
    })
    .join('\n');
  return `import { defineConfig } from '@kurvball/ashlar';\n\nexport default defineConfig({\n${body}\n});\n`;
}

function configFileFor(root: string): string {
  const manifest = join(root, 'package.json');
  if (!existsSync(manifest)) return 'ashlar.config.mts';
  const type = (JSON.parse(readFileSync(manifest, 'utf8')) as { type?: string }).type;
  return type === 'module' ? CONFIG_FILE : 'ashlar.config.mts';
}

export function init(
  root: string,
  options: { dryRun?: boolean } = {},
): { report: InitReport; warnings: string[] } {
  const started = performance.now();
  const existing = findConfig(root);
  if (existing) {
    throw new AshlarError(
      `Ashlar already reads ${relative(root, existing) || existing}: init writes a config only where there is none.`,
      'refused',
    );
  }
  const found = detect(root);
  const config = configOf(found);
  const file = configFileFor(root);
  const settled = settle(config, root, file);
  const source = configSource(config);
  let baseline: InitReport['baseline'] = null;
  let warnings: string[] = [];
  if (!options.dryRun) {
    writeFileSync(join(root, file), source);
    const checked = check(settled, { shrink: true });
    const breaks = checked.rules.reduce((total, rule) => total + rule.baseline, 0);
    baseline = { file: breaks > 0 ? relative(root, settled.baseline) : null, breaks };
    warnings = checked.warnings;
  }
  const report: InitReport = {
    version: 1,
    config: file,
    wrote: !options.dryRun,
    include: found.include,
    apps: found.apps.map((entry) => entry.found),
    owner: found.owner,
    baseline,
    source,
    seconds: (performance.now() - started) / 1000,
  };
  return { report, warnings };
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function listed(names: readonly string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export function initText(report: InitReport): string {
  const lines =
    report.apps.length === 0
      ? ['Ashlar found no app, so only the rules that hold in every file apply.']
      : [
          `Ashlar found ${plural(report.apps.length, 'app', 'apps')} in ${report.seconds.toFixed(1)} s:`,
          ...report.apps.map(
            (app) =>
              `  ${app.root}: ${app.why}${app.features > 0 ? `, ${plural(app.features, 'feature', 'features')}` : ''}.`,
          ),
        ];
  lines.push(`It checks ${listed(report.include)}.`);
  if (report.baseline?.file) {
    lines.push(
      `Wrote ${report.config}, and took the baseline: ${plural(report.baseline.breaks, 'break', 'breaks')} in ${report.baseline.file}.`,
      'Commit both. From now on `ashlar check` fails when a file gets worse: run it on every pull request,',
      'as https://ashlar.kurvball.ca/recipes/run-in-github-actions/ shows.',
    );
  } else if (report.baseline) {
    lines.push(
      `Wrote ${report.config}. Nothing breaks a rule, so there is no baseline: every count must stay at zero.`,
      'Commit it, and run `ashlar check` on every pull request,',
      'as https://ashlar.kurvball.ca/recipes/run-in-github-actions/ shows.',
    );
  } else {
    lines.push(`It would write ${report.config}, and take the baseline:`, '', report.source.trimEnd());
  }
  if (!report.owner) {
    lines.push(
      `Before \`ashlar onboard\`, name who answers its questions: \`onboard: { owner: '@handle' }\`.`,
    );
  }
  return `${lines.join('\n')}\n`;
}
