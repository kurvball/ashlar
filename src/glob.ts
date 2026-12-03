import { within } from './layout.ts';

export type Matcher = (path: string) => boolean;

const GLOB = /[*?{]/;
const SPECIAL = /[.+^$()|[\]\\]/g;

export function isGlob(pattern: string): boolean {
  return GLOB.test(pattern);
}

export function globOf(pattern: string): RegExp {
  let out = '';
  let depth = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i]!;
    if (char === '*' && pattern[i + 1] === '*') {
      i += 1;
      if (pattern[i + 1] === '/') {
        i += 1;
        out += '(?:.*/)?';
      } else out += '.*';
    } else if (char === '*') out += '[^/]*';
    else if (char === '?') out += '[^/]';
    else if (char === '{') {
      depth += 1;
      out += '(?:';
    } else if (char === '}' && depth > 0) {
      depth -= 1;
      out += ')';
    } else if (char === ',' && depth > 0) out += '|';
    else out += char.replace(SPECIAL, '\\$&');
  }
  return new RegExp(`^${out}$`);
}

export function matcherOf(pattern: string): Matcher {
  if (!isGlob(pattern)) return (path) => within(path, pattern);
  const glob = globOf(pattern);
  return (path) => glob.test(path);
}

export function anyOf(patterns: string[]): Matcher {
  const matchers = patterns.map(matcherOf);
  return (path) => matchers.some((matches) => matches(path));
}
