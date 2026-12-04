import { existsSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkConfig } from './configCheck.ts';
import { appLayout, setupsUnder, tidy, type AppConfig, type AppLayout, type Setup } from './layout.ts';
import { RULES, type RuleName } from './plugin/messages.ts';
import type { Confined } from './plugin/types.ts';

export interface AshlarConfig {
  include: string[];
  ignore?: string[];
  apps?: AppConfig[];
  setups?: Setup[];
  tests?: string[];
  maxLines?: number;
  baseline?: string;
  drive?: string;
  confined?: ConfinedConfig[];
  rules?: Partial<Record<RuleName, RuleSwitch>>;
  messages?: Partial<Record<Exclude<RuleName, 'named-only-in'>, string>>;
  skills?: SkillsConfig;
  onboard?: OnboardConfig;
}

export interface OnboardConfig {
  out?: string;
  decisions?: string;
  rules?: string;
  owner?: string;
  owners?: Record<string, string>;
  areas?: string[];
  documents?: string[];
  dataRules?: string[];
  guards?: string[];
}

export interface OnboardLoaded {
  out: string;
  decisions: string;
  rules: string;
  owner: string | null;
  owners: [string, string][];
  areas: string[] | null;
  documents: string[] | null;
  dataRules: string[];
  guards: string[];
}

export const DATA_RULES = [
  'Real data never enters the repository: not in code, tests, fixtures or documents.',
  'Secrets are never printed, logged or written into the repository.',
];

export const GUARDS = ['**/*.guard.flow.yaml', '**/*.guard.rehearse.yaml'];

export type RuleSwitch = 'on' | 'off';

export interface SkillsConfig {
  verify?: { attach?: string };
}

export interface ConfinedConfig {
  words: string[];
  only: string[];
  within?: string[];
  message: string;
}

export interface Loaded {
  root: string;
  include: string[];
  ignore: string[];
  apps: AppLayout[];
  setups: Setup[];
  tests: string[];
  maxLines: number;
  baseline: string;
  drive: string | null;
  confined: Confined[];
  rules: RuleName[];
  messages: Partial<Record<RuleName, string>>;
  skills: { verify: { attach: string | null } };
  onboard: OnboardLoaded;
}

export const CONFIG_FILE = 'ashlar.config.ts';
export const CONFIG_FILES = [CONFIG_FILE, 'ashlar.config.mts', 'ashlar.config.js', 'ashlar.config.mjs'];
export const DEFAULT_IGNORE = ['node_modules', 'out', 'dist', 'release'];
export const DEFAULT_TESTS = ['.test.ts', '.test.tsx'];

export const ERROR_CODES = [
  'usage',
  'config',
  'baseline',
  'git',
  'lint',
  'rules',
  'decisions',
  'secret',
  'drive',
  'refused',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class AshlarError extends Error {
  readonly code: ErrorCode;
  readonly file: string | undefined;
  readonly line: number | undefined;

  constructor(says: string, code: ErrorCode = 'usage', at: { file?: string; line?: number } = {}) {
    super(says);
    this.code = code;
    this.file = at.file;
    this.line = at.line;
  }
}

export function defineConfig(config: AshlarConfig): AshlarConfig {
  return config;
}

export function findConfig(from: string): string | null {
  let folder = resolve(from);
  for (;;) {
    const candidate = CONFIG_FILES.map((name) => join(folder, name)).find((file) => existsSync(file));
    if (candidate) return candidate;
    const parent = dirname(folder);
    if (parent === folder) return null;
    folder = parent;
  }
}

export function settle(config: AshlarConfig, root: string, file: string = CONFIG_FILE): Loaded {
  const problems = checkConfig(config);
  if (problems.length > 0) {
    throw new AshlarError(
      `${file} doesn't read:\n${problems.map((line) => `  ${line}`).join('\n')}`,
      'config',
      { file },
    );
  }
  return {
    root,
    include: config.include.map(tidy),
    ignore: config.ignore ?? DEFAULT_IGNORE,
    apps: (config.apps ?? []).map(appLayout),
    setups: setupsUnder('', config.setups ?? []),
    tests: config.tests ?? DEFAULT_TESTS,
    maxLines: config.maxLines ?? 600,
    baseline: join(root, config.baseline ?? 'ashlar.baseline.json'),
    drive: typeof config.drive === 'string' && config.drive.trim() ? config.drive.trim() : null,
    confined: (config.confined ?? []).map(confinedOf),
    rules: RULES.filter((rule) => config.rules?.[rule] !== 'off'),
    messages: Object.fromEntries(
      Object.entries(config.messages ?? {}).map(([rule, message]) => [rule, message.trim()]),
    ),
    skills: { verify: { attach: config.skills?.verify?.attach?.trim() || null } },
    onboard: onboardOf(config.onboard ?? {}),
  };
}

function onboardOf(onboard: OnboardConfig): OnboardLoaded {
  return {
    out: tidy(onboard.out ?? 'docs/onboarding'),
    decisions: tidy(onboard.decisions ?? 'DECISIONS.md'),
    rules: tidy(onboard.rules ?? '.claude/rules'),
    owner: onboard.owner?.trim() || null,
    owners: Object.entries(onboard.owners ?? {})
      .map(([folder, owner]): [string, string] => [tidy(folder), owner.trim()])
      .sort((a, b) => b[0].length - a[0].length),
    areas: onboard.areas ? onboard.areas.map(tidy) : null,
    documents: onboard.documents ? onboard.documents.map(tidy) : null,
    dataRules: onboard.dataRules ?? DATA_RULES,
    guards: onboard.guards ?? GUARDS,
  };
}

function confinedOf(entry: ConfinedConfig): Confined {
  const words = (entry.words ?? []).map((word) => word.trim()).filter(Boolean);
  if (words.length === 0 || !entry.message?.trim()) {
    throw new AshlarError(
      `Each of ${CONFIG_FILE}'s confined names needs its words and the message agents read.`,
      'config',
    );
  }
  return {
    words,
    only: (entry.only ?? []).map(tidy),
    within: (entry.within ?? []).map(tidy),
    message: entry.message.trim(),
  };
}

export async function loadConfig(from = process.cwd()): Promise<Loaded> {
  const file = findConfig(from);
  if (!file) throw new AshlarError(`There is no ${CONFIG_FILE} in ${resolve(from)} or above it.`, 'config');
  const fresh = `${pathToFileURL(file).href}?v=${statSync(file).mtimeMs}`;
  const loaded = (await import(fresh)) as { default?: AshlarConfig };
  if (!loaded.default)
    throw new AshlarError(`${file} has no default export: export its config.`, 'config', { file });
  return settle(loaded.default, realpathSync(dirname(file)), basename(file));
}
