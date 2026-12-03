import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { matcherOf, type Matcher } from './glob.ts';
import { tidy } from './layout.ts';
import type { Resolve } from './resolve.ts';
import { walkFolders } from './workspace.ts';

export interface Source {
  css: string;
  holds: Matcher;
}

export interface CssGraph {
  files: string[];
  edges: Map<string, string[]>;
  sources: Source[];
}

const TOKEN = /\/\*[\s\S]*?(?:\*\/|$)|'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"/g;
const AT_RULE = /@(import|reference|plugin|config|source)\s+([^;]+);/g;
const QUOTED = /^(['"])(.*?)\1/;
const URL = /^url\(\s*(?:(['"])(.*?)\1|([^)'"\s]+))\s*\)/;

function uncommented(text: string): string {
  return text.replace(TOKEN, (token) => (token.startsWith('/*') ? ' ' : token));
}

function target(argument: string): string | null {
  const url = URL.exec(argument);
  if (url) return url[2] ?? url[3] ?? null;
  return QUOTED.exec(argument)?.[2] ?? null;
}

export function cssFiles(root: string, include: string[], ignore: string[]): string[] {
  const found: string[] = [];
  walkFolders(root, include, new Set(ignore), (file) => {
    if (file.endsWith('.css')) found.push(file);
  });
  return found.sort();
}

function sourceOf(css: string, argument: string): Source | null {
  if (/^(?:not|inline)\b/.test(argument)) return null;
  const path = target(argument);
  if (path === null) return null;
  const at = tidy(posix.join(posix.dirname(css), path));
  return at.startsWith('..') ? null : { css, holds: matcherOf(at) };
}

function importOf(css: string, argument: string, resolve: Resolve): string | null {
  const specifier = target(argument);
  if (specifier === null || /^[a-z]+:/i.test(specifier)) return null;
  const found = resolve(css, specifier);
  if (found || /^[./]/.test(specifier)) return found;
  return resolve(css, `./${specifier}`);
}

export function cssGraph(root: string, files: string[], resolve: Resolve): CssGraph {
  const edges = new Map<string, string[]>();
  const sources: Source[] = [];
  for (const css of files) {
    const text = uncommented(readFileSync(join(root, css), 'utf8'));
    const out: string[] = [];
    for (const [, rule, raw] of text.matchAll(AT_RULE)) {
      const argument = raw!.trim();
      if (rule === 'source') {
        const source = sourceOf(css, argument);
        if (source) sources.push(source);
        continue;
      }
      const found = importOf(css, argument, resolve);
      if (found && found !== css) out.push(found);
    }
    edges.set(css, out);
  }
  return { files, edges, sources };
}
