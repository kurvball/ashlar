import { describe, expect, it } from 'vitest';
import { AshlarError } from './config.ts';
import { errorJson } from './errors.ts';

describe('the error object', () => {
  it('carries the code, what it says, and the file from the folder Ashlar runs in', () => {
    const error = new AshlarError('It never closes.', 'rules', { file: '/repo/.claude/rules/x.md', line: 2 });
    expect(errorJson(error, '/repo')).toEqual({
      v: 1,
      ok: false,
      error: { code: 'rules', says: 'It never closes.', file: '.claude/rules/x.md', line: 2 },
    });
    expect(errorJson(new AshlarError('Name the files.'))).toEqual({
      v: 1,
      ok: false,
      error: { code: 'usage', says: 'Name the files.' },
    });
  });

  it('says Ashlar crashed on anything that is no refusal, with its first line', () => {
    expect(errorJson(new TypeError('x is undefined\n  at y'))).toEqual({
      v: 1,
      ok: false,
      error: { code: 'crashed', says: 'Ashlar stopped: x is undefined' },
    });
  });
});
