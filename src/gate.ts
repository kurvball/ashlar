import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CheckReport, RiseReport } from './check.ts';
import type { Loaded } from './config.ts';
import { repositoryPrefix } from './git.ts';

export const GATE_ANSWER = 'https://marquee.kurvball.ca/schema/v1/check.schema.json#/$defs/answer';
export const RULES_PAGE = 'https://ashlar.kurvball.ca/concepts/rules/';

const SUMMARY_MOST = 200;
const DETAILS_MOST = 10_000;
const ANNOTATIONS_MOST = 1000;

export interface GateAnnotation {
  file: string;
  line?: number;
  endLine?: number;
  column?: number;
  level: 'error' | 'warning' | 'notice';
  title: string;
  message: string;
  id: string;
}

export interface GateAnswer {
  v: 1;
  ok: boolean;
  summary: string;
  details?: string;
  annotations?: GateAnnotation[];
  links: { title: string; url: string; kind: string }[];
  tool: { name: string; version: string };
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function summaryOf(report: CheckReport): string {
  const fell = report.slack > 0 ? `${plural(report.slack, 'break', 'breaks')} fell` : '';
  if (!report.ok) {
    return [plural(report.rises.length, 'count rose', 'counts rose'), fell].filter(Boolean).join(', ');
  }
  if (fell) return `No count rose, and ${fell}`;
  return report.baseline === 'none' ? 'No count rose: nothing breaks a rule' : 'No count rose';
}

function detailsOf(report: CheckReport): string | undefined {
  const moved = report.rules.filter((rule) => rule.count !== rule.baseline);
  const parts: string[] = [];
  if (moved.length > 0) {
    parts.push(
      [
        '| Rule | Baseline | Now |',
        '| --- | ---: | ---: |',
        ...moved.map((rule) => `| \`${rule.rule}\` | ${rule.baseline} | ${rule.count} |`),
      ].join('\n'),
    );
  }
  if (!report.ok) {
    parts.push(
      'The counts that rose are on the lines below, each with what to do instead. A count may only fall: fix the break, or ask a person before `ashlar check --accept-rise` takes it in.',
    );
  }
  if (report.slack > 0) {
    parts.push(
      `\`ashlar check --shrink\` lowers the baseline to what the code holds now: ${plural(report.slack, 'break', 'breaks')} fewer.`,
    );
  }
  if (report.warnings.length > 0) parts.push(report.warnings.map((warning) => `- ${warning}`).join('\n'));
  if (parts.length === 0) return undefined;
  const details = parts.join('\n\n');
  return details.length <= DETAILS_MOST ? details : `${details.slice(0, DETAILS_MOST - 1)}…`;
}

function lineKey(root: string, file: string, line: number, cache: Map<string, string[]>): string {
  let lines = cache.get(file);
  if (!lines) {
    const path = join(root, file);
    lines = existsSync(path) ? readFileSync(path, 'utf8').split('\n') : [];
    cache.set(file, lines);
  }
  const text = (lines[line - 1] ?? '').trim();
  return createHash('sha256').update(text).digest('hex').slice(0, 12);
}

function annotationsOf(
  rise: RiseReport,
  root: string,
  prefix: string,
  cache: Map<string, string[]>,
): GateAnnotation[] {
  const file = `${prefix}${rise.file}`;
  const fresh = rise.breaks.filter((found) => found.fresh);
  if (fresh.length === 0 || rise.rule === 'max-lines') {
    const at = rise.rule === 'max-lines' && rise.breaks[0] ? { line: rise.breaks[0].line } : {};
    return [
      {
        file,
        ...at,
        level: 'error',
        title: rise.rule,
        message: `${rise.rule}: ${rise.count}, up from ${rise.baseline}. ${rise.message}`,
        id: `${rise.rule}:${file}`,
      },
    ];
  }
  return fresh.map((found) => ({
    file,
    line: found.line,
    ...(found.size > 1 ? { endLine: found.line + found.size - 1 } : { column: found.column }),
    level: 'error' as const,
    title: rise.rule,
    message: rise.message,
    id: `${rise.rule}:${file}:${lineKey(root, rise.file, found.line, cache)}`,
  }));
}

const VERSION = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
).version;

function distinct(annotations: GateAnnotation[]): GateAnnotation[] {
  const seen = new Map<string, number>();
  return annotations.map((annotation) => {
    const times = (seen.get(annotation.id) ?? 0) + 1;
    seen.set(annotation.id, times);
    return times === 1 ? annotation : { ...annotation, id: `${annotation.id}#${times}` };
  });
}

export function gateAnswer(report: CheckReport, config: Loaded): GateAnswer {
  const prefix = repositoryPrefix(config.root);
  const cache = new Map<string, string[]>();
  const annotations = distinct(
    report.rises.flatMap((rise) => annotationsOf(rise, config.root, prefix, cache)),
  ).slice(0, ANNOTATIONS_MOST);
  const summary = summaryOf(report);
  const details = detailsOf(report);
  return {
    v: 1,
    ok: report.ok,
    summary: summary.length <= SUMMARY_MOST ? summary : `${summary.slice(0, SUMMARY_MOST - 1)}…`,
    ...(details ? { details } : {}),
    ...(annotations.length > 0 ? { annotations } : {}),
    links: [{ title: 'The rules', url: RULES_PAGE, kind: 'docs' }],
    tool: { name: 'ashlar', version: VERSION },
  };
}
