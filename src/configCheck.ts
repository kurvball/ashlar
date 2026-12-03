import { STACKS } from './layout.ts';
import { RULES } from './plugin/messages.ts';

type Shape = 'strings' | 'string' | 'number' | 'list' | 'record';

const TOP: Readonly<Record<string, Shape>> = {
  include: 'strings',
  ignore: 'strings',
  apps: 'list',
  setups: 'list',
  tests: 'strings',
  maxLines: 'number',
  baseline: 'string',
  drive: 'string',
  confined: 'list',
  rules: 'record',
  messages: 'record',
  skills: 'record',
  onboard: 'record',
};

const ONBOARD: Readonly<Record<string, Shape>> = {
  out: 'string',
  decisions: 'string',
  rules: 'string',
  owner: 'string',
  owners: 'record',
  areas: 'strings',
  documents: 'strings',
  dataRules: 'strings',
  guards: 'strings',
};

const HANDLE = /^@[A-Za-z0-9][\w.-]*$/;

function onboardOf(value: unknown, problems: string[]): void {
  if (!isRecord(value)) return;
  keysOf(value, ONBOARD, 'onboard', problems);
  if (typeof value.out === 'string') {
    const out = value.out.trim().replace(/\/+$/, '');
    if (out === '' || out === '.' || out === '..' || out.startsWith('../') || out.startsWith('/')) {
      problems.push('`onboard.out` is a folder inside the project, such as docs/onboarding.');
    }
  }
  if (Array.isArray(value.areas)) {
    for (const area of value.areas) {
      if (typeof area === 'string' && /[*?{[]/.test(area.replace(/\/\*$/, ''))) {
        problems.push(
          `\`onboard.areas\` takes folders, or a folder's subfolders as \`folder/*\`: ${area} is neither.`,
        );
      }
    }
  }
  if (typeof value.owner === 'string' && !HANDLE.test(value.owner.trim())) {
    problems.push('`onboard.owner` is a handle, such as @robin.');
  }
  if (isRecord(value.owners)) {
    for (const [folder, owner] of Object.entries(value.owners)) {
      if (typeof owner !== 'string' || !HANDLE.test(owner.trim())) {
        problems.push(`\`onboard.owners.${folder}\` is a handle, such as @robin.`);
      }
    }
  }
}

const APP: Readonly<Record<string, Shape>> = {
  root: 'string',
  stack: 'string',
  main: 'strings',
  renderer: 'strings',
  shared: 'strings',
  features: 'strings',
  client: 'strings',
  primitives: 'strings',
  areas: 'strings',
  bridge: 'record',
  builds: 'list',
  setups: 'list',
};

const BRIDGE: Readonly<Record<string, Shape>> = { global: 'string', modules: 'strings', packages: 'strings' };
const BUILD: Readonly<Record<string, Shape>> = { tests: 'strings', reach: 'strings' };
const SETUP: Readonly<Record<string, Shape>> = { files: 'strings', tests: 'strings', exclude: 'strings' };
const CONFINED: Readonly<Record<string, Shape>> = {
  words: 'strings',
  only: 'strings',
  within: 'strings',
  message: 'string',
};
const SKILLS: Readonly<Record<string, Shape>> = { verify: 'record' };
const VERIFY: Readonly<Record<string, Shape>> = { attach: 'string' };

const SAYS: Readonly<Record<Shape, string>> = {
  strings: 'a list of strings',
  string: 'a string',
  number: 'a whole number above 0',
  list: 'a list',
  record: 'an object',
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function fits(value: unknown, shape: Shape): boolean {
  switch (shape) {
    case 'strings':
      return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isInteger(value) && value > 0;
    case 'list':
      return Array.isArray(value);
    case 'record':
      return isRecord(value);
  }
}

function keysOf(
  value: Record<string, unknown>,
  shapes: Readonly<Record<string, Shape>>,
  at: string,
  problems: string[],
): void {
  for (const [key, entry] of Object.entries(value)) {
    const shape = shapes[key];
    const path = at ? `${at}.${key}` : key;
    if (shape === undefined) {
      problems.push(`\`${path}\` isn't a key Ashlar reads: ${Object.keys(shapes).join(', ')}.`);
      continue;
    }
    if (entry !== undefined && !fits(entry, shape)) problems.push(`\`${path}\` is ${SAYS[shape]}.`);
  }
}

function listOf(
  value: unknown,
  shapes: Readonly<Record<string, Shape>>,
  at: string,
  problems: string[],
  required: readonly string[] = [],
): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  const records: Record<string, unknown>[] = [];
  value.forEach((entry, i) => {
    if (!isRecord(entry)) {
      problems.push(`\`${at}[${i}]\` is an object.`);
      return;
    }
    keysOf(entry, shapes, `${at}[${i}]`, problems);
    for (const key of required) {
      if (entry[key] === undefined)
        problems.push(`\`${at}[${i}].${key}\` is missing: give it ${SAYS[shapes[key]!]}.`);
    }
    records.push(entry);
  });
  return records;
}

const RULE_NAMES = RULES.join(', ');

function rulesOf(value: unknown, problems: string[]): void {
  if (!isRecord(value)) return;
  for (const [rule, switched] of Object.entries(value)) {
    if (!(RULES as readonly string[]).includes(rule)) {
      problems.push(`\`rules.${rule}\` names no rule: ${RULE_NAMES}.`);
    } else if (switched !== 'on' && switched !== 'off') {
      problems.push(`\`rules.${rule}\` is 'on' or 'off'.`);
    }
  }
}

function messagesOf(value: unknown, problems: string[]): void {
  if (!isRecord(value)) return;
  for (const [rule, message] of Object.entries(value)) {
    if (rule === 'named-only-in') {
      problems.push('`messages.named-only-in` lives in each `confined` entry, as its `message`.');
    } else if (!(RULES as readonly string[]).includes(rule)) {
      problems.push(`\`messages.${rule}\` names no rule: ${RULE_NAMES}.`);
    } else if (typeof message !== 'string' || !message.trim()) {
      problems.push(`\`messages.${rule}\` is the words agents read: a string.`);
    }
  }
}

export function checkConfig(config: unknown): string[] {
  const problems: string[] = [];
  if (!isRecord(config)) return ['Its default export is an object: `export default defineConfig({ ... })`.'];
  keysOf(config, TOP, '', problems);
  if (config.include === undefined || (Array.isArray(config.include) && config.include.length === 0)) {
    problems.push('`include` names the folders to check: give it at least one.');
  }
  const apps = listOf(config.apps, APP, 'apps', problems, ['root']);
  apps.forEach((app, i) => {
    if (typeof app.stack !== 'string' || !Object.hasOwn(STACKS, app.stack)) {
      problems.push(`\`apps[${i}].stack\` is one of ${Object.keys(STACKS).join(', ')}.`);
    }
    if (isRecord(app.bridge)) keysOf(app.bridge, BRIDGE, `apps[${i}].bridge`, problems);
    listOf(app.builds, BUILD, `apps[${i}].builds`, problems, ['tests', 'reach']);
    listOf(app.setups, SETUP, `apps[${i}].setups`, problems, ['files', 'tests']);
  });
  listOf(config.setups, SETUP, 'setups', problems, ['files', 'tests']);
  listOf(config.confined, CONFINED, 'confined', problems, ['words', 'message']);
  rulesOf(config.rules, problems);
  messagesOf(config.messages, problems);
  if (isRecord(config.skills)) {
    keysOf(config.skills, SKILLS, 'skills', problems);
    if (isRecord(config.skills.verify)) keysOf(config.skills.verify, VERIFY, 'skills.verify', problems);
  }
  onboardOf(config.onboard, problems);
  return problems;
}

const keys = (prefix: string, shapes: Readonly<Record<string, Shape>>): string[] =>
  Object.keys(shapes).map((key) => `${prefix}${key}`);

export const CONFIG_KEYS: readonly string[] = [
  ...keys('', TOP),
  ...keys('apps[].', APP),
  ...keys('apps[].bridge.', BRIDGE),
  ...keys('apps[].builds[].', BUILD),
  ...keys('apps[].setups[].', SETUP),
  ...keys('setups[].', SETUP),
  ...keys('confined[].', CONFINED),
  ...keys('skills.verify.', VERIFY),
  ...keys('onboard.', ONBOARD),
];
