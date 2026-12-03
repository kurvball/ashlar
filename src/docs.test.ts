import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CONFIG_KEYS } from './configCheck.ts';

const PAGE = fileURLToPath(new URL('../docs/src/content/docs/reference/config.md', import.meta.url));

describe('the config reference', () => {
  it('names every key Ashlar reads', () => {
    expect(existsSync(PAGE)).toBe(true);
    const page = readFileSync(PAGE, 'utf8');
    expect(CONFIG_KEYS.filter((key) => !page.includes(`\`${key}\``))).toEqual([]);
  });
});
