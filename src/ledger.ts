import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Loaded } from './config.ts';
import { crossProcess, maxLines, MESSAGES, type RuleName } from './plugin/messages.ts';
import { FEATURE_REACH } from './reach.ts';

export const LEDGER_FILE = fileURLToPath(new URL('../ledger.json', import.meta.url));

export const LEDGER_EXPORT = './ledger.json';

export const CONFINED_MESSAGE =
  'A name the config confines appears only where it allows: read what you need from there instead.';

export interface LedgerCase {
  file: string;
  test: string;
}

export interface LedgerEntry {
  id: string;
  rule: boolean;
  says: string;
  applies: string;
  corrected: string;
  by: 'developer' | 'lead' | 'gate';
  replaces: string | null;
  case: LedgerCase;
  message: string;
}

export interface Ledger {
  version: 1;
  entries: LedgerEntry[];
}

export function readLedger(file: string = LEDGER_FILE): Ledger {
  return JSON.parse(readFileSync(file, 'utf8')) as Ledger;
}

export type LedgerConfig = Pick<Loaded, 'apps' | 'maxLines' | 'confined'> & Partial<Pick<Loaded, 'messages'>>;

export function messageOf(entry: Pick<LedgerEntry, 'id' | 'rule' | 'says'>, config: LedgerConfig): string {
  if (!entry.rule) return `${entry.says}.`;
  const said = config.messages?.[entry.id as RuleName];
  if (said) return said;
  switch (entry.id) {
    case 'no-cross-process-import':
      return crossProcess(config.apps[0] ?? null);
    case 'max-lines':
      return maxLines(config.maxLines);
    case 'feature-reach':
      return FEATURE_REACH.message;
    case 'named-only-in':
      return config.confined[0]?.message ?? CONFINED_MESSAGE;
    default:
      return MESSAGES[entry.id as keyof typeof MESSAGES];
  }
}

export function ledgerOf(config: LedgerConfig): LedgerEntry[] {
  return readLedger().entries.map((entry) => ({ ...entry, message: messageOf(entry, config) }));
}

export function ledgerText(entries: readonly LedgerEntry[]): string {
  return entries
    .map((entry) =>
      [
        `${entry.id}: ${entry.says}, in ${entry.applies}.`,
        `  It corrected: ${entry.corrected}.`,
        `  Its case: ${entry.case.file}, “${entry.case.test}”.`,
        ...(entry.replaces ? [`  It replaced: “${entry.replaces}.”`] : []),
        `  ${entry.message}`,
      ].join('\n'),
    )
    .map((block) => `${block}\n`)
    .join('\n');
}
