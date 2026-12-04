import type { AffectedReport } from './affected.ts';
import type { Rise } from './baseline.ts';
import type { BreakAt, CheckReport, RiseReport } from './check.ts';
import type { Moved } from './move.ts';

const SHOWN = 20;
const number = new Intl.NumberFormat('en');

function plural(count: number, one: string, many: string): string {
  return `${number.format(count)} ${count === 1 ? one : many}`;
}

function seconds(value: number): string {
  return `${value.toFixed(1)} s`;
}

function place(found: BreakAt, rule: string): string {
  const at = `${found.file}:${found.line}:${found.column}`;
  if (rule === 'max-lines') return `${at}, ${plural(found.size, 'line', 'lines')} over`;
  return found.size > 1 ? `${at}, ${plural(found.size, 'line', 'lines')}` : at;
}

function rise(report: RiseReport, since: string): string[] {
  const fresh = report.breaks.filter((found) => found.fresh);
  const shown = fresh.length > 0 ? fresh : report.breaks;
  const where = `${report.rule} in ${report.file}`;
  const head =
    report.count > report.baseline
      ? `${where}: ${number.format(report.count)}, up from ${number.format(report.baseline)}`
      : `${where}: ${plural(report.added, 'new one', 'new ones')} on lines changed since ${since}. None may be added, even where others went.`;
  const lines = [head, ...shown.slice(0, SHOWN).map((found) => `  ${place(found, report.rule)}`)];
  if (shown.length > SHOWN) lines.push(`  and ${number.format(shown.length - SHOWN)} more`);
  if (fresh.length > 0 && fresh.length < report.breaks.length) {
    lines.push(`  (${plural(report.breaks.length - fresh.length, 'other was', 'others were')} there before)`);
  }
  lines.push(`  ${report.message}`);
  return lines;
}

const ACCEPTED = 'taken in with --accept-rise.';

function takenIn(taken: readonly Rise[]): string[] {
  const rules = new Map<string, Rise[]>();
  for (const rise of taken) rules.set(rise.rule, [...(rules.get(rise.rule) ?? []), rise]);
  return [...rules].map(([rule, rises]) => {
    const count = rises.reduce((sum, rise) => sum + rise.count, 0);
    const was = rises.reduce((sum, rise) => sum + rise.baseline, 0);
    const where = rises.length === 1 ? rises[0]!.file : plural(rises.length, 'file', 'files');
    return `  ${rule} rose to ${number.format(count)}, up from ${number.format(was)}, in ${where}: ${ACCEPTED}`;
  });
}

function held(report: CheckReport): number {
  return report.rules.reduce((total, rule) => total + rule.baseline, 0);
}

export function checkText(report: CheckReport, baselineFile: string, since = 'main'): string {
  const head = `Ashlar checked ${plural(report.files, 'file', 'files')} in ${seconds(report.seconds)}`;
  const lines: string[] = [];
  if (report.baseline === 'taken') {
    lines.push(
      `${head} and took the baseline: ${plural(held(report), 'break', 'breaks')} in ${baselineFile}.`,
    );
  } else if (report.baseline === 'risen') {
    lines.push(
      `${head}: ${plural(report.taken.length, 'count rose', 'counts rose')}.`,
      ...takenIn(report.taken),
    );
  } else if (report.ok) {
    lines.push(`${head}: no count rose.`);
  } else {
    lines.push(`${head}: ${plural(report.rises.length, 'count rose', 'counts rose')}.`);
  }
  if (report.baseline === 'shrunk' || report.baseline === 'risen') {
    lines.push(`The baseline now holds ${plural(held(report), 'break', 'breaks')}.`);
  } else if (report.baseline === 'held' && report.slack > 0 && report.moves.length === 0) {
    lines.push(
      `${plural(report.slack, 'break', 'breaks')} in the baseline ${report.slack === 1 ? 'is' : 'are'} gone: \`ashlar check --shrink\` lowers it.`,
    );
  } else if (report.baseline === 'none' && report.ok) {
    lines.push('There is no baseline, so every count must stay at zero.');
  }
  for (const moved of report.moves) {
    lines.push(
      `${moved.to} moved from ${moved.from}: \`ashlar move ${moved.from} ${moved.to}\` takes its counts with it.`,
    );
  }
  for (const found of report.rises) lines.push('', ...rise(found, since));
  return `${lines.join('\n')}\n`;
}

export function affectedText(report: AffectedReport): string {
  return report.tests.map((test) => `${test}\n`).join('');
}

export function movedText(moves: Moved[]): string {
  return moves
    .map((moved) => {
      const head = `${moved.from} → ${moved.to}: ${plural(moved.breaks, 'break', 'breaks')} moved.\n`;
      const rises = moved.rises.map((rise) => {
        const where = moved.kind === 'folder' ? `, in ${rise.file}` : '';
        return `  ${rise.rule} rose to ${number.format(rise.count)}, up from ${number.format(rise.held)}${where}: ${ACCEPTED}\n`;
      });
      return head + rises.join('');
    })
    .join('');
}
