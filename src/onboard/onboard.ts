import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { AshlarError, type Loaded } from '../config.ts';
import { ownerOf, type Area } from '../knowledge/areas.ts';
import type { Decision } from '../knowledge/decisions.ts';
import type { FolderRule } from '../knowledge/rules.ts';
import { areaPage, GENERATED, guideOf } from './guide.ts';
import { knowledgeOf } from './model.ts';
import { questionsOf, type Question } from './questions.ts';

export const ONBOARD_VERSION = 1;

export interface OnboardArea extends Area {
  owner: string | null;
  page: string;
}

export interface OnboardReport {
  version: typeof ONBOARD_VERSION;
  project: string;
  out: string;
  ok: boolean;
  written: string[];
  stale: string[];
  removed: string[];
  areas: OnboardArea[];
  decisions: Decision[];
  rules: FolderRule[];
  questions: Question[];
}

function generatedIn(root: string, out: string): string[] {
  const found: string[] = [];
  const visit = (folder: string) => {
    if (!existsSync(join(root, out, folder))) return;
    for (const entry of readdirSync(join(root, out, folder), { withFileTypes: true })) {
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      if (entry.isDirectory()) visit(path);
      else if (entry.name.endsWith('.md') && readFileSync(join(root, out, path), 'utf8').includes(GENERATED))
        found.push(path);
    }
  };
  visit('');
  return found.sort();
}

export function onboard(config: Loaded, options: { check?: boolean; json?: boolean } = {}): OnboardReport {
  const knowledge = knowledgeOf(config);
  const questions = questionsOf(config, knowledge);
  const files = guideOf(config, knowledge, questions);
  const out = config.onboard.out;
  const ours = generatedIn(config.root, out);
  const theirs = [...files.keys()].filter((path) => {
    const file = join(config.root, out, path);
    return existsSync(file) && !readFileSync(file, 'utf8').includes(GENERATED);
  });
  const present = [...files.keys()].some((path) => ours.includes(path));
  if (!options.check && !present && theirs.length > 0) {
    const named = theirs.map((path) => `${out}/${path}`);
    throw new AshlarError(
      `${named.join(', ')} ${named.length === 1 ? "isn't" : "aren't"} part of the guide, and \`ashlar onboard\` would write over ${named.length === 1 ? 'it' : 'them'}. Move ${named.length === 1 ? 'it' : 'them'}, or point \`onboard.out\` at a folder of the guide's own.`,
      'refused',
      { file: named[0] },
    );
  }
  const stale: string[] = [];
  const written: string[] = [];
  for (const [path, text] of files) {
    const file = join(config.root, out, path);
    if (existsSync(file) && readFileSync(file, 'utf8') === text) continue;
    stale.push(path);
    if (options.check) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    written.push(path);
  }
  const removed = ours.filter((path) => !files.has(path));
  if (!options.check) for (const path of removed) rmSync(join(config.root, out, path));
  return {
    version: ONBOARD_VERSION,
    project: knowledge.project,
    out,
    ok: !options.check || (stale.length === 0 && removed.length === 0),
    written,
    stale: options.check ? stale : [],
    removed,
    areas: knowledge.areas.map((area) => ({
      ...area,
      owner: ownerOf(config, knowledge.decisions, area.path)?.handle ?? null,
      page: `${out}/${areaPage(area)}`,
    })),
    decisions: knowledge.decisions.filter((decision) => decision.kind !== 'access'),
    rules: knowledge.rules,
    questions,
  };
}

const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

export function onboardText(report: OnboardReport, check: boolean): string {
  const asked = `${report.questions.length} open ${report.questions.length === 1 ? 'question' : 'questions'}`;
  if (check) {
    if (report.ok) return `The guide in ${report.out} is current: ${asked}.\n`;
    const lines = [
      ...report.stale.map((path) => `  ${report.out}/${path} is stale or was edited by hand.`),
      ...report.removed.map((path) => `  ${report.out}/${path} is no longer generated.`),
    ];
    return `The guide in ${report.out} is out of date:\n${lines.join('\n')}\nRun \`ashlar onboard\` to write it again.\n`;
  }
  const changed = report.written.length + report.removed.length;
  const owners = [...new Set(report.questions.map((q) => q.owner))];
  const routed = owners.map(
    (owner) => `${owner} ${report.questions.filter((q) => q.owner === owner).length}`,
  );
  return [
    changed === 0
      ? `The guide in ${report.out} was already current.`
      : `Wrote the guide in ${report.out}: ${report.written.length} written, ${report.removed.length} removed.`,
    `${count(report.areas.length, 'area')}, ${count(report.decisions.length, 'decision')}, ${count(report.rules.length, 'rule')}, ${asked}${routed.length ? `: ${routed.join(', ')}` : ''}.`,
    '',
  ].join('\n');
}
