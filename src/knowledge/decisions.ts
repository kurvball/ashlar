import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AshlarError } from '../config.ts';
import { tidy } from '../layout.ts';

export const DECISION_KINDS = ['decision', 'rule', 'trust', 'access', 'owner', 'setup'] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];

export interface Decision {
  line: number;
  date: string;
  owner: string;
  areas: string[];
  kind: DecisionKind;
  text: string;
}

export const EVERYWHERE = '*';

const LINE =
  /^- (\d{4}-\d{2}-\d{2}) (@[A-Za-z0-9][\w.-]*) \[([^\]]+)\] (?:(decision|rule|trust|access|owner|setup): )?(\S.*)$/;

export const DECISION_SHAPE = '- 2026-12-03 @owner [area, another/area] kind: what was decided';

export const HANDLE = /^@[A-Za-z0-9][\w.-]*$/;

export const isDate = (date: string): boolean => {
  const at = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === date;
};

export function parseDecisions(text: string, file: string): Decision[] {
  const decisions: Decision[] = [];
  const problems: string[] = [];
  let fenced = false;
  text.split('\n').forEach((raw, i) => {
    const line = raw.trimEnd();
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    if (fenced || !line.startsWith('- ')) return;
    const match = LINE.exec(line);
    if (!match || !isDate(match[1]!)) {
      problems.push(`${file}:${i + 1} isn't a decision line: ${DECISION_SHAPE}`);
      return;
    }
    const areas = match[3]!
      .split(',')
      .map((area) => area.trim())
      .filter(Boolean)
      .map((area) => (area === EVERYWHERE ? EVERYWHERE : tidy(area)));
    if (areas.length === 0 || areas.includes('')) {
      problems.push(`${file}:${i + 1} names no area: put a folder, a file or * in its brackets.`);
      return;
    }
    decisions.push({
      line: i + 1,
      date: match[1]!,
      owner: match[2]!,
      areas,
      kind: (match[4] ?? 'decision') as DecisionKind,
      text: match[5]!.trim(),
    });
  });
  if (problems.length > 0) throw new AshlarError(problems.join('\n'), 'decisions');
  return decisions;
}

export function readDecisions(root: string, file: string): Decision[] {
  const path = join(root, file);
  return existsSync(path) ? parseDecisions(readFileSync(path, 'utf8'), file) : [];
}
