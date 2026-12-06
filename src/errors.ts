import { realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, relative } from 'node:path';
import { AshlarError, type ErrorCode } from './config.ts';
import { tidy } from './layout.ts';

export interface ErrorJson {
  v: 1;
  ok: false;
  error: { code: ErrorCode | 'crashed'; says: string; file?: string; line?: number };
}

export interface Places {
  cwd: string;
  home: string;
}

const here = (): Places => ({ cwd: process.cwd(), home: homedir() });

function spellings(folder: string): string[] {
  let real = folder;
  try {
    real = realpathSync(folder);
  } catch {
    real = folder;
  }
  return [...new Set([folder, real])]
    .filter((path) => path !== '' && path !== '/' && !/^[A-Za-z]:\\?$/.test(path))
    .sort((a, b) => b.length - a.length);
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function replaced(text: string, folder: string, inside: string, whole: string): string {
  const name = escaped(folder);
  return text
    .replace(new RegExp(`${name}[/\\\\]`, 'g'), inside)
    .replace(new RegExp(`${name}(?![\\w./\\\\-])`, 'g'), whole);
}

export function scrubbed(text: string, places: Places = here()): string {
  let out = text;
  for (const folder of spellings(places.cwd)) out = replaced(out, folder, '', 'this folder');
  for (const folder of spellings(places.home)) out = replaced(out, folder, '~/', '~');
  return out;
}

function shownFile(file: string, places: Places): string {
  if (!isAbsolute(file)) return file;
  const inside = relative(places.cwd, file);
  return inside && !inside.startsWith('..') && !isAbsolute(inside) ? tidy(inside) : scrubbed(file, places);
}

export function errorJson(error: unknown, places: Places = here()): ErrorJson {
  if (!(error instanceof AshlarError)) {
    const said = error instanceof Error ? error.message.split('\n')[0] || error.name : String(error);
    return { v: 1, ok: false, error: { code: 'crashed', says: scrubbed(`Ashlar stopped: ${said}`, places) } };
  }
  const file = error.file === undefined ? undefined : shownFile(error.file, places);
  return {
    v: 1,
    ok: false,
    error: {
      code: error.code,
      says: scrubbed(error.message, places),
      ...(file !== undefined && { file }),
      ...(error.line !== undefined && { line: error.line }),
    },
  };
}
