import { describe, expect, it } from 'vitest';
import { parseDecisions } from './decisions.ts';
import { parseRule } from './rules.ts';
import { secretsIn } from './secrets.ts';

describe('decision lines', () => {
  it('reads each line’s date, owner, areas, kind and text, and leaves other text alone', () => {
    const text = [
      '# Decisions',
      '',
      'People wrote these.',
      '',
      '- 2026-12-03 @sam [*] No LICENSE file until a licence is chosen.',
      '- 2026-12-02 @robin [apps/api, packages/database] rule: Migrations run forward only | never back.',
      '  An indented line is not a decision.',
    ].join('\n');
    expect(parseDecisions(text, 'DECISIONS.md')).toEqual([
      {
        line: 5,
        date: '2026-12-03',
        owner: '@sam',
        areas: ['*'],
        kind: 'decision',
        text: 'No LICENSE file until a licence is chosen.',
      },
      {
        line: 6,
        date: '2026-12-02',
        owner: '@robin',
        areas: ['apps/api', 'packages/database'],
        kind: 'rule',
        text: 'Migrations run forward only | never back.',
      },
    ]);
  });

  it('names every line that is not a decision, so a typo never hides one', () => {
    const text = [
      '- 2026-12-03 sam [*] No owner handle.',
      '- 2026-13-40 @sam [*] No such date.',
      '- 2026-12-03 @sam No area.',
      '- 2026-12-03 @sam [src] fine.',
    ].join('\n');
    expect(() => parseDecisions(text, 'DECISIONS.md')).toThrow(
      /DECISIONS\.md:1 isn't a decision line[^\n]*\nDECISIONS\.md:2 isn't[^\n]*\nDECISIONS\.md:3 isn't/,
    );
  });

  it('skips example lines inside a code fence, and refuses a line with no area', () => {
    const text = [
      '```markdown',
      '- 2026-12-03 @a [src] an example, not a decision',
      '```',
      '- 2026-12-03 @a [ , ] none',
    ];
    expect(() => parseDecisions(text.join('\n'), 'D.md')).toThrow('D.md:4 names no area');
    expect(parseDecisions(text.slice(0, 3).join('\n'), 'D.md')).toEqual([]);
  });

  it('takes an unknown kind as part of a plain decision', () => {
    const [decision] = parseDecisions('- 2026-12-03 @a [src] note: keep it short.', 'D.md');
    expect(decision).toMatchObject({ kind: 'decision', text: 'note: keep it short.' });
  });
});

describe('folder rules', () => {
  it('reads paths, a gotcha, an owner and a date from the frontmatter, and the text without its title', () => {
    const rule = parseRule(
      [
        '---',
        'paths:',
        "  - 'billing-api/src/ledger/**'",
        '  - "packages/jobs/**"',
        'gotcha: PRE-891',
        'owner: "@robin"',
        'date: 2026-12-03',
        '---',
        '',
        '# -21 means one half',
        '',
        'Never round-trip an invoice amount through a float.',
      ].join('\n'),
      '.claude/rules/invoices.md',
    );
    expect(rule).toEqual({
      file: '.claude/rules/invoices.md',
      title: '-21 means one half',
      paths: ['billing-api/src/ledger/**', 'packages/jobs/**'],
      gotcha: 'PRE-891',
      owner: '@robin',
      date: '2026-12-03',
      guard: null,
      text: 'Never round-trip an invoice amount through a float.',
    });
  });

  it('applies a rule without paths everywhere, and takes a flow list of paths', () => {
    expect(parseRule('Be kind to the next reader.\n', '.claude/rules/all.md')).toMatchObject({
      title: 'all',
      paths: null,
    });
    expect(parseRule("---\npaths: ['src/a/**', src/b]\n---\n# A\n", 'r.md').paths).toEqual([
      'src/a/**',
      'src/b',
    ]);
  });

  it('keeps a brace glob whole in a flow list, and reads an unindented list and comments', () => {
    expect(parseRule('---\npaths: ["src/**/*.{ts,tsx}", "lib/**"]\n---\n', 'r.md').paths).toEqual([
      'src/**/*.{ts,tsx}',
      'lib/**',
    ]);
    expect(parseRule('---\n# scoped to the API\npaths:\n- apps/api/**\n---\n', 'r.md').paths).toEqual([
      'apps/api/**',
    ]);
  });

  it('reads a rule saved with Windows line endings', () => {
    const rule = parseRule(
      "---\r\npaths: ['src/a/**']\r\ngotcha: DB-1\r\n---\r\n# A\r\n\r\nWrite once.\r\n",
      'r.md',
    );
    expect(rule).toMatchObject({ title: 'A', paths: ['src/a/**'], gotcha: 'DB-1' });
  });

  it('refuses frontmatter keys it does not read, and frontmatter that never closes', () => {
    expect(() => parseRule('---\nglobs: src/**\n---\n', '.claude/rules/x.md')).toThrow(
      '.claude/rules/x.md:2: Ashlar reads only these frontmatter keys',
    );
    expect(() => parseRule('---\npaths: src\n', 'r.md')).toThrow('never closes');
  });
});

describe('secret-shaped values', () => {
  it('finds keys, tokens, private keys and password assignments, by line and column', () => {
    const text = [
      'Ask @robin for access to AWS.',
      'aws: AKIAABCDEFGHIJKLMNOP',
      'token = ghp_abcdefghijklmnopqrstuvwxyz0123456789',
      '-----BEGIN OPENSSH PRIVATE KEY-----',
      'password: hunter2hunter2',
    ].join('\n');
    expect(secretsIn(text).map((at) => [at.line, at.column, at.kind])).toEqual([
      [2, 6, 'an AWS access key'],
      [3, 9, 'a GitHub token'],
      [4, 1, 'a private key'],
      [5, 1, 'a password or token'],
    ]);
  });

  it('finds secrets in environment lines, connection strings and headers', () => {
    const text = [
      'DB_PASSWORD=correcthorsebattery',
      'GITHUB_TOKEN=abcdefabcdef1234',
      'client_secret: 9f8e7d6c5b4a',
      'postgres://admin:hunter2pass@db.internal:5432/app',
      'Authorization: Bearer abcdef123456abcdef',
      'npm_abcdefghijklmnopqrstuvwxyz0123456789',
    ].join('\n');
    expect(secretsIn(text).map((at) => [at.line, at.kind])).toEqual([
      [1, 'a password or token'],
      [2, 'a password or token'],
      [3, 'a password or token'],
      [4, 'a password in a URL'],
      [5, 'a bearer token'],
      [6, 'an npm token'],
    ]);
  });

  it('leaves commit hashes, paths and plain words alone', () => {
    const text = [
      'apps/desktop/src/renderer/features/billingV2/components/InvoiceList',
      'packages/modules/authV2/src/handlers/OAuth2CallbackHandler',
      'https://github.com/acme/app/blob/main/apps/desktop/src/features/Ideas2/index.ts',
      'The token: rotate it quarterly.',
      'secret: @sam keeps it in the team vault.',
      'Run 3f2c1e9a-8b7d-4c6e-9f1a-2b3c4d5e6f70 again.',
      'Fixed in 9b7dc4b2a1c3e5f7d9b1a3c5e7f9d1b3a5c7e9f1.',
      'See packages/modules/definition/src/domain/discovery-conversation.ts for the six parts.',
      'The token budget is ten thousand.',
    ].join('\n');
    expect(secretsIn(text)).toEqual([]);
  });
});
