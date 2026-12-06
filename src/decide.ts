import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { AshlarError, CONFIG_FILE, findConfig, loadConfig, settle, type Loaded } from './config.ts';
import { areasOf } from './knowledge/areas.ts';
import {
  DECISION_KINDS,
  EVERYWHERE,
  HANDLE,
  isDate,
  parseDecisions,
  type Decision,
  type DecisionKind,
} from './knowledge/decisions.ts';
import { secretsIn } from './knowledge/secrets.ts';
import { tidy } from './layout.ts';

export const DECIDE_VERSION = 1;

export interface DecideInput {
  text: string;
  areas: readonly string[];
  by: string;
  kind?: string;
  date?: string;
  dryRun?: boolean;
}

export interface DecisionsAt {
  root: string;
  decisions: string;
}

export interface DecideReport {
  version: typeof DECIDE_VERSION;
  file: string;
  wrote: boolean;
  line: string;
  decision: Decision;
}

const pad = (n: number): string => String(n).padStart(2, '0');

export const today = (now: Date = new Date()): string =>
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

const isKind = (kind: string): kind is DecisionKind => (DECISION_KINDS as readonly string[]).includes(kind);

function textOf(given: string): string {
  const text = given.trim();
  if (text === '') throw new AshlarError('Say what was decided, in one line.');
  if (/[\r\n\u2028\u2029]/.test(text)) {
    throw new AshlarError(
      'A decision is one line: say it without line breaks, or record each part on its own.',
    );
  }
  const secret = secretsIn(text)[0];
  if (secret) {
    throw new AshlarError(
      `What was decided holds what looks like ${secret.kind}. Secrets never enter the decisions file: say who grants access instead, as an \`access\` line, never the credential.`,
      'secret',
    );
  }
  return text;
}

function areaOf(given: string): string {
  const area = given.trim();
  if (area === EVERYWHERE) return EVERYWHERE;
  if (/[[\],]/.test(area)) {
    throw new AshlarError(`An area is a folder, a file or *, with no brackets or commas: ${area} isn't one.`);
  }
  const path = tidy(area);
  if (path.startsWith('/') || /^[A-Za-z]:/.test(path) || path === '..' || path.startsWith('../')) {
    throw new AshlarError(`${area} lies outside the repository: name it from the repository's root.`);
  }
  if (path === '') throw new AshlarError('Name the area as a folder or a file, or * for everywhere.');
  return path;
}

function namedAs(root: string, path: string): boolean {
  let folder = root;
  for (const part of path.split('/')) {
    if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) return false;
    if (!readdirSync(folder).includes(part)) return false;
    folder = join(folder, part);
  }
  return true;
}

function areasFor(config: Loaded, given: readonly string[]): string[] {
  const areas = [...new Set(given.map(areaOf))];
  if (areas.length === 0) {
    throw new AshlarError('Name the areas it covers: folders, files, or * for everywhere.');
  }
  const guide = areasOf(config).map((area) => area.path);
  const unknown = areas.filter(
    (area) => area !== EVERYWHERE && !guide.includes(area) && !namedAs(config.root, area),
  );
  if (unknown.length > 0) {
    const named = guide.length > 0 ? `one of the guide's areas (${guide.join(', ')}), ` : '';
    throw new AshlarError(
      `${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} no area of the guide, and no folder or file in this repository. Name ${named}a folder or a file, or * for everywhere.`,
    );
  }
  return areas;
}

function byOf(given: string): string {
  const by = given.trim();
  if (!HANDLE.test(by)) {
    throw new AshlarError(`Say who decided as a handle, such as @robin: ${by || 'nothing'} isn't one.`);
  }
  return by;
}

function kindOf(given: string | undefined): DecisionKind {
  const kind = given === undefined ? 'decision' : given.trim();
  if (!isKind(kind))
    throw new AshlarError(
      `A decision's kind is one of ${DECISION_KINDS.join(', ')}: not ${kind || 'nothing'}.`,
    );
  return kind;
}

function dateOf(given: string | undefined): string {
  const date = given === undefined ? today() : given.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isDate(date)) {
    throw new AshlarError(`Give the date as 2026-12-03: ${date || 'nothing'} isn't one.`);
  }
  return date;
}

const sameAreas = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');

function appended(existing: string | null, line: string): string {
  if (existing === null) return `# Decisions\n\n${line}\n`;
  if (existing === '') return `${line}\n`;
  const eol = existing.includes('\r\n') ? '\r\n' : '\n';
  const ended = existing.endsWith('\n') ? existing : `${existing}${eol}`;
  const last = ended.split(/\r?\n/).at(-2)?.trimEnd() ?? '';
  const gap = last === '' || last.startsWith('- ') ? '' : eol;
  return `${ended}${gap}${line}${eol}`;
}

const outside = (path: string): boolean =>
  path === '..' || path.startsWith('../') || path.startsWith('/') || /^[A-Za-z]:/.test(path);

function there(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

function nearest(path: string): string | null {
  let found = path;
  while (!there(found)) {
    const up = dirname(found);
    if (up === found) return null;
    found = up;
  }
  return found;
}

function realFolder(folder: string): string {
  const found = nearest(folder);
  if (found === null || !existsSync(found)) return folder;
  return join(realpathSync(found), relative(found, folder));
}

function withDecisions(config: Loaded, given: string, from: string): Loaded {
  const target = resolve(from, given);
  const file = tidy(relative(config.root, join(realFolder(dirname(target)), basename(target))));
  if (file === '') throw new AshlarError('Name the decisions file, such as memory/decisions.md.');
  if (outside(file)) {
    throw new AshlarError(
      `${given} lies outside the project: name a decisions file inside it, such as memory/decisions.md.`,
    );
  }
  return { ...config, onboard: { ...config.onboard, decisions: file } };
}

function bare(root: string): Loaded {
  if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
    throw new AshlarError(`${root} isn't a folder: give decide the project's root.`);
  }
  return settle({ include: ['.'], onboard: { areas: [] } }, realpathSync(root));
}

function placed(config: Loaded, file: string): string {
  const path = join(config.root, file);
  const found = nearest(path);
  const at = found !== null && existsSync(found) ? realpathSync(found) : null;
  if (found === null || at === null) {
    throw new AshlarError(
      `${file} goes through a broken link: name a decisions file inside the project.`,
      'decisions',
      {
        file,
      },
    );
  }
  if (outside(tidy(relative(realpathSync(config.root), at)))) {
    throw new AshlarError(
      `${file} leads outside the project through a link: name a decisions file inside it.`,
      'decisions',
      { file },
    );
  }
  if (found === path && statSync(at).isDirectory()) {
    throw new AshlarError(`${file} is a folder: name the decisions file in it.`, 'decisions', { file });
  }
  if (found !== path && !statSync(at).isDirectory()) {
    throw new AshlarError(
      `${tidy(relative(config.root, found))} is a file, so ${file} can't go in it.`,
      'decisions',
      { file },
    );
  }
  return path;
}

export async function configFor(cwd: string, decisions: string | undefined): Promise<Loaded> {
  if (decisions === undefined) {
    if (findConfig(cwd)) return loadConfig(cwd);
    throw new AshlarError(
      `There is no ${CONFIG_FILE} in ${resolve(cwd)} or above it: name the decisions file instead, with --decisions (decisions for the MCP tool), such as memory/decisions.md.`,
      'config',
    );
  }
  const config = findConfig(cwd) ? await loadConfig(cwd) : bare(cwd);
  return withDecisions(config, decisions, cwd);
}

function configOf(given: Loaded | DecisionsAt): Loaded {
  const loaded = given as Partial<Loaded> | null;
  if (
    typeof loaded?.root === 'string' &&
    Array.isArray(loaded.apps) &&
    typeof loaded.onboard?.decisions === 'string'
  )
    return given as Loaded;
  const { root, decisions } = (given ?? {}) as Partial<DecisionsAt>;
  if (typeof root !== 'string' || typeof decisions !== 'string') {
    throw new AshlarError(
      'Give decide the config settle builds, or { root, decisions }: the project’s root and its decisions file.',
    );
  }
  return withDecisions(bare(root), decisions, root);
}

function inputOf(input: DecideInput): DecideInput {
  const given = input as Partial<DecideInput> | null;
  const strings = [given?.kind, given?.date].every(
    (value) => value === undefined || typeof value === 'string',
  );
  if (
    typeof given?.text !== 'string' ||
    typeof given.by !== 'string' ||
    !Array.isArray(given.areas) ||
    !given.areas.every((area) => typeof area === 'string') ||
    !strings
  ) {
    throw new AshlarError(
      'Give decide { text, areas, by }, and kind, date or dryRun as you need them: areas is a list of strings, and text, by, kind and date are strings.',
    );
  }
  return input;
}

export function decide(given: Loaded | DecisionsAt, asked: DecideInput): DecideReport {
  const config = configOf(given);
  const input = inputOf(asked);
  const text = textOf(input.text);
  const by = byOf(input.by);
  const kind = kindOf(input.kind);
  const date = dateOf(input.date);
  const areas = areasFor(config, input.areas);
  const file = config.onboard.decisions;
  const path = placed(config, file);
  const existing = existsSync(path) ? readFileSync(path, 'utf8') : null;
  const before = existing === null ? [] : parseDecisions(existing, file);
  const same = before.find(
    (decision) => decision.kind === kind && decision.text === text && sameAreas(decision.areas, areas),
  );
  if (same)
    throw new AshlarError(`${file}:${same.line} already records this ${kind}.`, 'decisions', {
      file,
      line: same.line,
    });
  const line = `- ${date} ${by} [${areas.join(', ')}] ${kind}: ${text}`;
  const next = appended(existing, line);
  const at = next.split('\n').length - 1;
  const decision = parseDecisions(next, file).find((read) => read.line === at);
  if (!decision || decision.text !== text || decision.kind !== kind || !sameAreas(decision.areas, areas)) {
    throw new AshlarError(
      `${file} wouldn't read the new line back as a decision: does it end inside a code block?`,
      'decisions',
      { file },
    );
  }
  if (!input.dryRun) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, next);
  }
  return { version: DECIDE_VERSION, file, wrote: !input.dryRun, line, decision };
}

export function decideText(report: DecideReport): string {
  const where = `${report.file}, at line ${report.decision.line}`;
  const said = report.wrote
    ? `Wrote a decision to ${where}:`
    : `Would write a decision to ${where}, and wrote nothing:`;
  return `${said}\n${report.line}\n`;
}
