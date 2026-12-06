import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AshlarError } from '../config.ts';
import { tidy } from '../layout.ts';
import { walkFolders } from '../workspace.ts';

export interface FolderRule {
  file: string;
  title: string;
  paths: string[] | null;
  gotcha: string | null;
  owner: string | null;
  date: string | null;
  guard: string | null;
  text: string;
}

const FENCE = '---';
const KEYS = new Set(['paths', 'gotcha', 'guard', 'owner', 'date', 'description']);

const unquoted = (value: string): string => value.trim().replace(/^(['"])(.*)\1$/, '$2');

function splitOutside(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let part = '';
  for (const char of text) {
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '{') depth += 1;
    else if (char === '}') depth = Math.max(0, depth - 1);
    else if (char === ',' && depth === 0) {
      parts.push(part);
      part = '';
      continue;
    }
    part += char;
  }
  return [...parts, part];
}

function listOf(value: string): string[] {
  const inner = value.trim();
  if (inner.startsWith('[') && inner.endsWith(']')) {
    return splitOutside(inner.slice(1, -1)).map(unquoted).filter(Boolean);
  }
  return inner ? [unquoted(inner)] : [];
}

interface Front {
  values: Map<string, string>;
  paths: string[] | null;
  body: string;
}

function frontOf(text: string, file: string): Front {
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== FENCE) return { values: new Map(), paths: null, body: text };
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === FENCE);
  if (end === -1)
    throw new AshlarError(`${file}: its frontmatter opens with --- and never closes.`, 'rules', { file });
  const values = new Map<string, string>();
  let paths: string[] | null = null;
  let inPaths = false;
  for (let i = 1; i < end; i += 1) {
    const line = lines[i]!;
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && inPaths) {
      paths!.push(unquoted(item[1]!));
      continue;
    }
    const pair = /^([A-Za-z]+):\s*(.*)$/.exec(line);
    if (!pair || !KEYS.has(pair[1]!)) {
      throw new AshlarError(
        `${file}:${i + 1}: Ashlar reads only these frontmatter keys: ${[...KEYS].join(', ')}.`,
        'rules',
        { file, line: i + 1 },
      );
    }
    inPaths = pair[1] === 'paths';
    if (inPaths) paths = listOf(pair[2]!);
    else values.set(pair[1]!, unquoted(pair[2]!));
  }
  return { values, paths, body: lines.slice(end + 1).join('\n') };
}

function titleOf(body: string, file: string): string {
  const heading = /^#\s+(.+)$/m.exec(body);
  return heading ? heading[1]!.trim() : (file.split('/').at(-1) ?? file).replace(/\.md$/, '');
}

const withoutTitle = (body: string): string => body.replace(/^\s*#\s+.+\n?/, '');

export function parseRule(text: string, file: string): FolderRule {
  const front = frontOf(text, file);
  const value = (key: string): string | null => front.values.get(key) || null;
  return {
    file,
    title: titleOf(front.body, file),
    paths: front.paths && front.paths.length > 0 ? front.paths.map(tidy) : null,
    gotcha: value('gotcha'),
    owner: value('owner'),
    date: value('date'),
    guard: value('guard'),
    text: withoutTitle(front.body).trim(),
  };
}

export function readRules(root: string, folder: string): FolderRule[] {
  if (!existsSync(join(root, folder))) return [];
  const files: string[] = [];
  walkFolders(root, [folder], new Set(), (file) => {
    if (file.endsWith('.md')) files.push(file);
  });
  return files.sort().map((file) => parseRule(readFileSync(join(root, file), 'utf8'), file));
}
