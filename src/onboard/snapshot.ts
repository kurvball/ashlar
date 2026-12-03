import { spawnSync } from 'node:child_process';
import type { Loaded } from '../config.ts';
import { readBaseline, totalOf } from '../baseline.ts';
import { byText } from '../order.ts';
import { questionsOf } from './questions.ts';
import { knowledgeOf } from './model.ts';

export const SNAPSHOT_VERSION = 1;

export interface SnapshotArea {
  path: string;
  name: string;
  lastChange: string | null;
  commits30: number;
}

export interface Snapshot {
  version: typeof SNAPSHOT_VERSION;
  date: string;
  branch: string | null;
  commit: string | null;
  ratchet: { rule: string; baseline: number }[];
  map: { features: number; withReach: number };
  decisions: number;
  rules: number;
  questions: number | null;
  areas: SnapshotArea[];
}

function git(root: string, ...args: string[]): string | null {
  const run = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  return run.status === 0 ? run.stdout.trim() : null;
}

export function snapshot(config: Loaded, today: Date = new Date()): Snapshot {
  const knowledge = knowledgeOf(config);
  const baseline = readBaseline(config.baseline) ?? {};
  const head = git(config.root, 'rev-parse', '--short', 'HEAD');
  return {
    version: SNAPSHOT_VERSION,
    date: today.toISOString().slice(0, 10),
    branch: head ? (git(config.root, 'symbolic-ref', '--short', '-q', 'HEAD') ?? null) : null,
    commit: head,
    ratchet: config.rules.map((rule) => ({ rule, baseline: totalOf(baseline, rule) })),
    map: {
      features: knowledge.features.length,
      withReach: knowledge.features.filter((feature) => feature.reach?.ok).length,
    },
    decisions: knowledge.decisions.length,
    rules: knowledge.rules.length,
    questions: config.onboard.owner ? questionsOf(config, knowledge).length : null,
    areas: knowledge.areas.map((area) => ({
      path: area.path,
      name: area.name,
      lastChange: head ? git(config.root, 'log', '-1', '--format=%cs', '--', area.path) || null : null,
      commits30: head
        ? Number(git(config.root, 'rev-list', '--count', '--since=30.days', 'HEAD', '--', area.path) ?? 0)
        : 0,
    })),
  };
}

const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

export function snapshotText(s: Snapshot): string {
  const lines = [
    `Where things stand on ${s.date}${s.commit ? `, at ${s.commit}${s.branch ? ` on ${s.branch}` : ''}` : ''}.`,
    '',
    `The ratchet holds ${s.ratchet.reduce((sum, rule) => sum + rule.baseline, 0)} breaks in its baseline.`,
    ...s.ratchet.filter((rule) => rule.baseline > 0).map((rule) => `  ${rule.rule}: ${rule.baseline}`),
    `The map has ${s.map.features} features, ${s.map.withReach} with a reach script.`,
    `${count(s.decisions, 'decision')} and ${count(s.rules, 'folder rule')} are kept${s.questions === null ? '.' : `; ${count(s.questions, 'question')} ${s.questions === 1 ? 'is' : 'are'} open.`}`,
  ];
  const busy = [...s.areas].sort((a, b) => b.commits30 - a.commits30 || byText(a.path, b.path));
  if (busy.length > 0) {
    lines.push('', 'Areas, busiest in the last 30 days first:');
    for (const area of busy) {
      const commits = `${area.commits30} ${area.commits30 === 1 ? 'commit' : 'commits'}`;
      lines.push(`  ${area.path}: ${commits}, last ${area.lastChange ?? 'never'}`);
    }
  }
  lines.push('', 'This is printed for today and never kept: run it again when you need it.', '');
  return lines.join('\n');
}
