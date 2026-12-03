import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LEDGER_EXPORT, ledgerOf, ledgerText, messageOf, readLedger } from './ledger.ts';
import { RULES } from './plugin/messages.ts';

const PACKAGE = fileURLToPath(new URL('..', import.meta.url));
const DEFAULTS = { apps: [], maxLines: 600, confined: [] };

describe('Ashlar’s ledger', () => {
  it('holds one entry for each rule, then the checks the import graph makes', () => {
    const entries = readLedger().entries;
    expect(entries.filter((entry) => entry.rule).map((entry) => entry.id)).toEqual([
      ...RULES.filter((rule) => rule !== 'feature-reach'),
      'feature-reach',
    ]);
    expect(entries.filter((entry) => !entry.rule).map((entry) => entry.id)).toEqual(['affected', 'builds']);
  });

  it('keeps each entry’s case as a test that is there to run', () => {
    for (const entry of readLedger().entries) {
      const file = join(PACKAGE, entry.case.file);
      expect(existsSync(file), entry.id).toBe(true);
      expect(readFileSync(file, 'utf8'), entry.id).toContain(entry.case.test);
    }
  });

  it('carries the message each rule prints under the default config', () => {
    for (const entry of readLedger().entries) expect(entry.message).toBe(messageOf(entry, DEFAULTS));
  });

  it('says what each entry corrected, and the prose it replaced', () => {
    const affected = readLedger().entries.find((entry) => entry.id === 'affected')!;
    expect(affected.corrected).toContain('Decisions 161 and 163');
    expect(affected.replaces).toContain('Run only the test files you wrote or changed');
    expect(readLedger().entries.find((entry) => entry.id === 'builds')!.corrected).toContain('Decision 167');
    expect(ledgerText(ledgerOf(DEFAULTS))).toContain('  It replaced: “Run only the test files');
  });

  it('is the file the package exports for tools to read as JSON', () => {
    const manifest = JSON.parse(readFileSync(join(PACKAGE, 'package.json'), 'utf8'));
    expect(manifest.exports[LEDGER_EXPORT]).toBe('./ledger.json');
  });

  it('words each message for the project’s own limit and confined names', () => {
    const entries = ledgerOf({
      apps: [],
      maxLines: 400,
      confined: [{ words: ['x'], only: [], within: [], message: 'Read x from its one place.' }],
    });
    expect(entries.find((entry) => entry.id === 'max-lines')!.message).toContain('over 400 lines');
    expect(entries.find((entry) => entry.id === 'named-only-in')!.message).toBe('Read x from its one place.');
  });
});
