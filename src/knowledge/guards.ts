import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import type { Loaded } from '../config.ts';
import { anyOf } from '../glob.ts';
import { byText } from '../order.ts';
import { walkFolders } from '../workspace.ts';
import type { FolderRule } from './rules.ts';

const unquoted = (value: string): string => value.replace(/^(['"])(.*)\1$/, '$2');

export function topField(text: string, key: string): string | null {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((line) => line.startsWith(`${key}:`));
  if (at === -1) return null;
  const value = lines[at]!.slice(key.length + 1)
    .replace(/\s+#.*$/, '')
    .trim();
  if (!/^[>|][-+]?$/.test(value)) return unquoted(value) || null;
  const body: string[] = [];
  for (const line of lines.slice(at + 1)) {
    if (line.trim() && !/^\s/.test(line)) break;
    body.push(line.trim());
  }
  const joined = value.startsWith('>') ? body.filter(Boolean).join(' ') : body.join('\n').trim();
  return joined || null;
}

export function readGuards(config: Loaded): FolderRule[] {
  const patterns = config.onboard.guards;
  if (patterns.length === 0) return [];
  const matches = anyOf(patterns);
  const skip = new Set(config.ignore);
  const files: string[] = [];
  const top = readdirSync(config.root, { withFileTypes: true });
  for (const entry of top) if (entry.isFile() && matches(entry.name)) files.push(entry.name);
  const folders = top
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !skip.has(entry.name))
    .map((entry) => entry.name);
  walkFolders(config.root, folders, skip, (file) => {
    if (matches(file)) files.push(file);
  });
  return files.sort(byText).map((file) => {
    const text = readFileSync(join(config.root, file), 'utf8');
    const name = topField(text, 'name') ?? posix.basename(file);
    const describe = topField(text, 'describe');
    const folder = posix.dirname(file);
    return {
      file,
      title: name,
      paths: [folder === '.' ? '**' : `${folder}/**`],
      gotcha: 'guard',
      owner: null,
      date: null,
      guard: file,
      text: `${describe ? `${describe} ` : ''}Rehearse guards it with the scenario \`${file}\`, on every change that reaches it.`,
    };
  });
}
