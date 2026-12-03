import { existsSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { AshlarError, type Loaded } from '../config.ts';
import { matcherOf } from '../glob.ts';
import { decisionCovers, overlaps, ownerOf, staticPart, type Area } from '../knowledge/areas.ts';
import { EVERYWHERE, type Decision } from '../knowledge/decisions.ts';
import type { FolderRule } from '../knowledge/rules.ts';
import { tidy, within } from '../layout.ts';
import { byText } from '../order.ts';
import { reachLine } from '../reach.ts';
import { rulesAt } from './applies.ts';
import { knowledgeOf } from './model.ts';
import { questionsOf, type Question } from './questions.ts';

export const BRIEF_VERSION = 1;

export interface BriefRule {
  id: string;
  message: string;
}

export interface BriefFeature {
  name: string;
  folder: string;
  reach: string | null;
}

export interface Brief {
  version: typeof BRIEF_VERSION;
  paths: string[];
  areas: { path: string; name: string; owner: string | null }[];
  owners: { path: string; owner: string | null }[];
  dataRules: string[];
  rules: BriefRule[];
  folderRules: { file: string; title: string; gotcha: string | null; guard: string | null; text: string }[];
  decisions: Omit<Decision, 'line'>[];
  features: BriefFeature[];
  questions: Question[];
}

function isFolder(root: string, path: string): boolean {
  return statSync(join(root, path), { throwIfNoEntry: false })?.isDirectory() ?? false;
}

function ruleTouches(rule: FolderRule, path: string, folder: boolean): boolean {
  if (rule.paths === null) return true;
  return rule.paths.some((pattern) => {
    if (matcherOf(pattern)(path)) return true;
    const fixed = staticPart(pattern);
    return folder && fixed !== '' && overlaps(fixed, path);
  });
}

function areasTouched(areas: readonly Area[], paths: readonly string[]): Area[] {
  return areas.filter((area) => paths.some((path) => within(path, area.path) || within(area.path, path)));
}

function pathsOf(config: Loaded, said: readonly string[], cwd: string): string[] {
  const paths = [...new Set(said.map((path) => tidy(relative(config.root, resolve(cwd, path)))))].sort(
    byText,
  );
  const outside = paths.filter((path) => path === '..' || path.startsWith('../') || isAbsolute(path));
  if (outside.length > 0) {
    throw new AshlarError(
      `A brief covers files in this project only: ${outside.join(', ')} lies outside it.`,
    );
  }
  const missing = paths.filter((path) => !existsSync(join(config.root, path)));
  if (missing.length === paths.length) {
    throw new AshlarError(`None of these is in the project: ${missing.join(', ')}.`);
  }
  return paths;
}

export function brief(config: Loaded, said: readonly string[], cwd: string = process.cwd()): Brief {
  const paths = pathsOf(config, said, cwd);
  const knowledge = knowledgeOf(config);
  const folders = new Set(paths.filter((path) => path === '' || isFolder(config.root, path)));
  const rules = rulesAt(config, paths).map(({ id, message }) => ({ id, message }));
  const folderRules = knowledge.rules
    .filter((rule) => paths.some((path) => ruleTouches(rule, path, folders.has(path))))
    .map((rule) => ({
      file: rule.file,
      title: rule.title,
      gotcha: rule.gotcha,
      guard: rule.guard,
      text: rule.text,
    }));
  const decisions = knowledge.decisions
    .filter((decision) => decision.kind !== 'access' && decision.kind !== 'owner')
    .filter(
      (decision) =>
        decision.areas.includes(EVERYWHERE) || paths.some((path) => decisionCovers(decision, path)),
    )
    .map(({ line: _line, ...decision }) => decision);
  const touched = areasTouched(knowledge.areas, paths);
  const features = knowledge.features
    .filter((feature) => touched.some((area) => area.path === feature.folder))
    .map((feature) => ({
      name: feature.name,
      folder: feature.folder,
      reach: feature.reach?.ok ? reachLine(feature.reach.script.steps) : null,
    }));
  const questions = config.onboard.owner
    ? questionsOf(config, knowledge).filter(
        (q) =>
          touched.some((area) => area.path === q.area) ||
          (q.area !== EVERYWHERE && paths.some((path) => within(q.area, path) || within(path, q.area))),
      )
    : [];
  const owners = new Map<string, string | null>();
  for (const path of [...touched.map((area) => area.path), ...paths]) {
    if (!owners.has(path)) owners.set(path, ownerOf(config, knowledge.decisions, path)?.handle ?? null);
  }
  return {
    version: BRIEF_VERSION,
    paths,
    areas: touched.map((area) => ({
      path: area.path,
      name: area.name,
      owner: owners.get(area.path) ?? null,
    })),
    owners: paths.map((path) => ({ path, owner: owners.get(path) ?? null })),
    dataRules: config.onboard.dataRules,
    rules,
    folderRules,
    decisions,
    features,
    questions,
  };
}

export function briefText(b: Brief): string {
  const lines = [`# Brief for ${b.paths.map((p) => `\`${p}\``).join(', ')}`, ''];
  if (b.areas.length > 0) {
    lines.push(
      '## Areas',
      '',
      ...b.areas.map((a) => `- ${a.name} (\`${a.path}\`), owned by ${a.owner ?? 'nobody yet'}`),
      '',
    );
  }
  const unowned = b.owners.filter((o) => !b.areas.some((a) => within(o.path, a.path)));
  if (unowned.length > 0) {
    lines.push('## Owners', '', ...unowned.map((o) => `- \`${o.path}\`: ${o.owner ?? 'nobody yet'}`), '');
  }
  lines.push('## Data rules', '', ...b.dataRules.map((rule) => `- ${rule}`), '');
  lines.push('## Ashlar’s rules here', '', ...b.rules.map((rule) => `- **${rule.id}**: ${rule.message}`), '');
  if (b.folderRules.length > 0) {
    lines.push('## Folder rules', '');
    for (const rule of b.folderRules) {
      const guarded = rule.guard && rule.guard !== rule.file ? ['', `Guarded by \`${rule.guard}\`.`] : [];
      lines.push(
        `### ${rule.title}${rule.gotcha ? ` (gotcha: ${rule.gotcha})` : ''}`,
        '',
        rule.text,
        ...guarded,
        '',
      );
    }
  }
  if (b.decisions.length > 0) {
    lines.push('## Decisions', '');
    for (const d of b.decisions) {
      lines.push(
        `- ${d.date} ${d.owner} [${d.areas.join(', ')}] ${d.kind === 'decision' ? '' : `${d.kind}: `}${d.text}`,
      );
    }
    lines.push('');
  }
  if (b.features.length > 0) {
    lines.push(
      '## Features',
      '',
      ...b.features.map((f) => `- ${f.name}: ${f.reach ?? 'no reach script yet'}`),
      '',
    );
  }
  if (b.questions.length > 0) {
    lines.push('## Open questions here', '', ...b.questions.map((q) => `- ${q.asks} Ask ${q.owner}.`), '');
  }
  return lines.join('\n');
}
