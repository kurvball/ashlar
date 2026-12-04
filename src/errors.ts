import { isAbsolute, relative } from 'node:path';
import { AshlarError, type ErrorCode } from './config.ts';

export interface ErrorJson {
  v: 1;
  ok: false;
  error: { code: ErrorCode | 'crashed'; says: string; file?: string; line?: number };
}

export function errorJson(error: unknown, cwd = process.cwd()): ErrorJson {
  if (!(error instanceof AshlarError)) {
    const said = error instanceof Error ? error.message.split('\n')[0] || error.name : String(error);
    return { v: 1, ok: false, error: { code: 'crashed', says: `Ashlar stopped: ${said}` } };
  }
  const file =
    error.file === undefined ? undefined : isAbsolute(error.file) ? relative(cwd, error.file) : error.file;
  return {
    v: 1,
    ok: false,
    error: {
      code: error.code,
      says: error.message,
      ...(file !== undefined && { file }),
      ...(error.line !== undefined && { line: error.line }),
    },
  };
}
