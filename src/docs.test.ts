import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CONFIG_KEYS } from './configCheck.ts';
import { USAGE } from './usage.ts';

const PAGE = fileURLToPath(new URL('../docs/src/content/docs/reference/config.mdx', import.meta.url));
const SINCE = JSON.parse(readFileSync(new URL('../docs/since.json', import.meta.url), 'utf8')) as Record<
  string,
  Record<string, string>
>;
const VERSION = /^(?:\d+\.\d+\.\d+|unreleased)$/;

describe('the config reference', () => {
  it('names every key Ashlar reads', () => {
    expect(existsSync(PAGE)).toBe(true);
    const page = readFileSync(PAGE, 'utf8');
    expect(CONFIG_KEYS.filter((key) => !page.includes(`\`${key}\``))).toEqual([]);
  });
});

describe('Added in', () => {
  it('gives every command, config key and JSON output the version it arrived in', () => {
    const commands = [
      ...new Set(
        USAGE.split('\n')
          .filter((line) => line.startsWith('  ashlar '))
          .map((line) => line.trim().split(' ')[1]!),
      ),
    ];
    const outputs = readdirSync(fileURLToPath(new URL('../schema/', import.meta.url))).map((file) =>
      file.replace(/\.v\d+\.json$/, ''),
    );
    expect(commands.filter((command) => !SINCE.cli![command])).toEqual([]);
    expect(CONFIG_KEYS.filter((key) => !SINCE.config![key])).toEqual([]);
    expect(outputs.filter((output) => !SINCE.json![output])).toEqual([]);
  });

  it('names, for a flag that came after its command, a flag that command takes', () => {
    const usage = USAGE.split('\n').filter((line) => line.startsWith('  ashlar '));
    const flags = Object.keys(SINCE.cli!).filter((entry) => entry.includes(' --'));
    expect(flags.length).toBeGreaterThan(0);
    expect(
      flags.filter((entry) => {
        const [command, flag] = entry.split(' ');
        return !usage.some((line) => line.startsWith(`  ashlar ${command} `) && line.includes(`[${flag}`));
      }),
    ).toEqual([]);
  });

  it('holds only versions, or unreleased until a release replaces it', () => {
    const values = Object.values(SINCE).flatMap((part) => Object.values(part));
    expect(values.filter((value) => !VERSION.test(value))).toEqual([]);
  });

  it('shows each config key its badge', () => {
    const page = readFileSync(PAGE, 'utf8');
    expect(CONFIG_KEYS.filter((key) => !page.includes(`<Since v={since.config['${key}']} />`))).toEqual([]);
  });
});
