import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PACKAGE } from './identity.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

describe('Ashlar on its own', () => {
  it('is the package its skills name', () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    expect(manifest.name).toBe(PACKAGE);
    expect(manifest.private).toBe(true);
    expect(manifest.bin).toEqual({ ashlar: './dist/cli.js' });
  });
});
