export interface SecretAt {
  line: number;
  column: number;
  kind: string;
}

const EDGE = '(?<![A-Za-z0-9])';

const SHAPES: readonly (readonly [string, RegExp])[] = [
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ['an AWS access key', new RegExp(`${EDGE}(?:AKIA|ASIA)[0-9A-Z]{16}(?![0-9A-Z])`, 'g')],
  ['a GitHub token', new RegExp(`${EDGE}(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{22,})`, 'g')],
  ['an npm token', new RegExp(`${EDGE}npm_[A-Za-z0-9]{30,}`, 'g')],
  ['a Slack token', new RegExp(`${EDGE}xox[abprs]-[A-Za-z0-9-]{10,}`, 'g')],
  ['an API key', new RegExp(`${EDGE}sk-[A-Za-z0-9_-]{20,}`, 'g')],
  ['a Google API key', new RegExp(`${EDGE}AIza[0-9A-Za-z_-]{35}`, 'g')],
  ['a Stripe key', new RegExp(`${EDGE}(?:sk|rk)_(?:live|test)_[0-9A-Za-z]{16,}`, 'g')],
  ['a JSON web token', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  ['a password in a URL', /[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:[^\s@/]{3,}@/gi],
  ['a bearer token', /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/g],
  [
    'a password or token',
    /(?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key)['"]?(\s*[:=]\s*)['"]?([^\s'"`]{6,})/gi,
  ],
  ['a long encoded value', /[A-Za-z0-9+/_-]{40,}={0,2}/g],
];

const HEX = /^[0-9a-f]+$/i;

const mixed = (value: string): boolean => /[0-9]/.test(value) || (/[a-z]/.test(value) && /[A-Z]/.test(value));

function isEncoded(value: string): boolean {
  if (HEX.test(value)) return false;
  const segments = value.split('/').filter(Boolean);
  if (segments.length >= 3 && segments.every((segment) => segment.length <= 30)) return false;
  return /[a-z]/.test(value) && /[A-Z]/.test(value) && /[0-9]/.test(value);
}

function counts(kind: string, match: RegExpMatchArray): boolean {
  if (kind === 'a long encoded value') return isEncoded(match[0]);
  if (kind === 'a password or token') {
    const value = match[2] ?? '';
    const assigned = !/\s/.test(match[1] ?? '');
    return !value.startsWith('@') && (assigned || mixed(value));
  }
  return true;
}

function matchesIn(text: string): { index: number; length: number; kind: string }[] {
  const found: { index: number; length: number; kind: string }[] = [];
  for (const [kind, shape] of SHAPES) {
    for (const match of text.matchAll(shape)) {
      if (!counts(kind, match)) continue;
      const index = match.index;
      const overlaps = found.some((at) => index < at.index + at.length && at.index < index + match[0].length);
      if (!overlaps) found.push({ index, length: match[0].length, kind });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

export function secretsIn(text: string): SecretAt[] {
  return text
    .split('\n')
    .flatMap((line, i) =>
      matchesIn(line).map((at) => ({ line: i + 1, column: at.index + 1, kind: at.kind })),
    );
}
