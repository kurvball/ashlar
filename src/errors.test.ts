import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AshlarError } from './config.ts';
import { errorJson, scrubbed } from './errors.ts';
import { scratch } from './test/scratch.ts';

const CLI = fileURLToPath(new URL('./cli.ts', import.meta.url));
const places = { cwd: '/home/robin/work/shop', home: '/home/robin' };

describe('the error object', () => {
  it('carries the code, what it says, and the file from the folder Ashlar runs in', () => {
    const error = new AshlarError('It never closes.', 'rules', {
      file: '/home/robin/work/shop/.claude/rules/x.md',
      line: 2,
    });
    expect(errorJson(error, places)).toEqual({
      v: 1,
      ok: false,
      error: { code: 'rules', says: 'It never closes.', file: '.claude/rules/x.md', line: 2 },
    });
    expect(errorJson(new AshlarError('Name the files.'), places)).toEqual({
      v: 1,
      ok: false,
      error: { code: 'usage', says: 'Name the files.' },
    });
  });

  it('says Ashlar crashed on anything that is no refusal, with its first line', () => {
    expect(errorJson(new TypeError('x is undefined\n  at y'), places)).toEqual({
      v: 1,
      ok: false,
      error: { code: 'crashed', says: 'Ashlar stopped: x is undefined' },
    });
  });
});

describe('paths in what Ashlar says', () => {
  it('shows a path in the folder it runs in from there, one in the home folder from ~, and others whole', () => {
    expect(scrubbed('There is no ashlar.config.ts in /home/robin/work/shop or above it.', places)).toBe(
      'There is no ashlar.config.ts in this folder or above it.',
    );
    expect(scrubbed('/home/robin/work/shop/ashlar.config.ts has no default export.', places)).toBe(
      'ashlar.config.ts has no default export.',
    );
    expect(scrubbed('There is no ashlar.config.ts in /home/robin/notes or above it.', places)).toBe(
      'There is no ashlar.config.ts in ~/notes or above it.',
    );
    expect(scrubbed('Nothing in /home/robin or /home/robinson.', places)).toBe(
      'Nothing in ~ or /home/robinson.',
    );
    expect(scrubbed('Ashlar found no TypeScript in /srv/build.', places)).toBe(
      'Ashlar found no TypeScript in /srv/build.',
    );
  });

  it('does the same with Windows paths', () => {
    const windows = { cwd: 'C:\\Users\\robin\\work\\shop', home: 'C:\\Users\\robin' };
    expect(scrubbed('C:\\Users\\robin\\work\\shop\\ashlar.config.ts has no default export.', windows)).toBe(
      'ashlar.config.ts has no default export.',
    );
    expect(
      scrubbed('There is no ashlar.config.ts in C:\\Users\\robin\\work\\shop or above it.', windows),
    ).toBe('There is no ashlar.config.ts in this folder or above it.');
    expect(scrubbed('There is no ashlar.config.ts in C:\\Users\\robin\\notes or above it.', windows)).toBe(
      'There is no ashlar.config.ts in ~/notes or above it.',
    );
  });

  it('keeps the home folder out of a file outside the folder Ashlar runs in', () => {
    const error = new AshlarError('It never closes.', 'rules', { file: '/home/robin/notes/x.md' });
    expect(errorJson(error, places).error).toMatchObject({ file: '~/notes/x.md' });
  });

  it('says the same on stderr as in the error object, with no absolute folder in either', () => {
    const root = scratch({ 'src/a.ts': 'export const a = 1;\n' });
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8' });
    const said = run('map').stderr;
    expect(said).toBe('There is no ashlar.config.ts in this folder or above it.\n');
    const json = JSON.parse(run('map', '--json').stdout) as { error: { says: string } };
    expect(`${json.error.says}\n`).toBe(said);
  });
});
