import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { settle, type AshlarConfig } from './config.ts';
import { decide, decideText, today } from './decide.ts';
import { parseDecisions } from './knowledge/decisions.ts';
import { DESKTOP_CONFIG, project, scratch } from './test/scratch.ts';

const files = {
  'desktop/electron-renderer/features/board/Board.tsx': 'export const Board = () => null;\n',
  'desktop/electron-main/store/db.ts': 'export const db = 1;\n',
  'desktop/electron-main/store/README.md': '# Store\n',
  'DECISIONS.md':
    '# Decisions\n\n- 2026-12-01 @lead [desktop/electron-main/store] rule: One transaction per write.\n',
};

const CONFIG: AshlarConfig = { ...DESKTOP_CONFIG, onboard: { owner: '@lead' } };

const read = (root: string, file = 'DECISIONS.md') => readFileSync(join(root, file), 'utf8');

const robin = { by: '@robin', date: '2026-12-03' };

describe('ashlar decide', () => {
  it('adds one line below the last decision, and prints it as the file reads it back', () => {
    const config = project(files, CONFIG);
    const report = decide(config, {
      ...robin,
      text: '  Boards load their cards in one query. ',
      areas: ['desktop/electron-renderer/features/board'],
    });
    expect(report).toEqual({
      version: 1,
      file: 'DECISIONS.md',
      wrote: true,
      line: '- 2026-12-03 @robin [desktop/electron-renderer/features/board] decision: Boards load their cards in one query.',
      decision: {
        line: 4,
        date: '2026-12-03',
        owner: '@robin',
        areas: ['desktop/electron-renderer/features/board'],
        kind: 'decision',
        text: 'Boards load their cards in one query.',
      },
    });
    expect(read(config.root)).toBe(`${files['DECISIONS.md']}${report.line}\n`);
    expect(decideText(report)).toBe(`Wrote a decision to DECISIONS.md, at line 4:\n${report.line}\n`);
  });

  it('writes nothing with dryRun, and says so', () => {
    const config = project(files, CONFIG);
    const report = decide(config, { ...robin, text: 'Use the store.', areas: ['*'], dryRun: true });
    expect(report).toMatchObject({ wrote: false, decision: { line: 4, areas: ['*'] } });
    expect(read(config.root)).toBe(files['DECISIONS.md']);
    expect(decideText(report)).toMatch(
      /^Would write a decision to DECISIONS\.md, at line 4, and wrote nothing:\n/,
    );
  });

  it('takes a guide area, a folder or a file, tidied, and a kind and today by default', () => {
    const config = project(files, CONFIG);
    const report = decide(config, {
      by: '@robin',
      text: 'The store’s readme is current.',
      kind: 'trust',
      areas: ['./desktop\\electron-main\\store/README.md', 'desktop/electron-main/store/'],
    });
    expect(report.decision).toMatchObject({
      date: today(),
      kind: 'trust',
      areas: ['desktop/electron-main/store/README.md', 'desktop/electron-main/store'],
    });
  });

  it('starts the decisions file where the config puts it, folder and all', () => {
    const config = project(files, {
      ...CONFIG,
      onboard: { owner: '@lead', decisions: 'memory/decisions.md' },
    });
    const report = decide(config, { ...robin, text: 'Keep memory here.', areas: ['*'] });
    expect(report).toMatchObject({ file: 'memory/decisions.md', decision: { line: 3 } });
    expect(read(config.root, 'memory/decisions.md')).toBe(`# Decisions\n\n${report.line}\n`);
  });

  it('keeps a file’s line endings, and a blank line after prose', () => {
    const config = project(files, CONFIG);
    writeFileSync(join(config.root, 'DECISIONS.md'), '# Decisions\r\n\r\nWhat people decided.');
    const report = decide(config, { ...robin, text: 'One line.', areas: ['*'] });
    expect(read(config.root)).toBe(`# Decisions\r\n\r\nWhat people decided.\r\n\r\n${report.line}\r\n`);
    expect(parseDecisions(read(config.root), 'DECISIONS.md')).toEqual([report.decision]);
    writeFileSync(join(config.root, 'DECISIONS.md'), '# Decisions\n\n\n');
    const below = decide(config, { ...robin, text: 'One line.', areas: ['*'] });
    expect(read(config.root)).toBe(`# Decisions\n\n\n${below.line}\n`);
  });

  it('refuses an area that is neither the guide’s nor in the repository, and names the guide’s', () => {
    const config = project(files, CONFIG);
    expect(() => decide(config, { ...robin, text: 'x', areas: ['desktop/payments'] })).toThrow(
      'desktop/payments is no area of the guide, and no folder or file in this repository. Name one of the guide’s areas'.replace(
        '’',
        "'",
      ),
    );
    expect(() => decide(config, { ...robin, text: 'x', areas: ['../elsewhere'] })).toThrow(
      /outside the repository/,
    );
    expect(() => decide(config, { ...robin, text: 'x', areas: ['/etc'] })).toThrow(/outside the repository/);
    expect(() => decide(config, { ...robin, text: 'x', areas: ['\\desktop'] })).toThrow(
      /outside the repository/,
    );
    expect(() => decide(config, { ...robin, text: 'x', areas: ['Desktop/electron-main'] })).toThrow(
      /Desktop\/electron-main is no area of the guide/,
    );
    expect(() =>
      decide(config, { ...robin, text: 'x', areas: ['desktop/electron-main/store/db.ts/x'] }),
    ).toThrow(/no folder or file in this repository/);
    expect(() => decide(config, { ...robin, text: 'x', areas: ['a]b'] })).toThrow(/no brackets or commas/);
    expect(() => decide(config, { ...robin, text: 'x', areas: [] })).toThrow(/Name the areas/);
    expect(read(config.root)).toBe(files['DECISIONS.md']);
  });

  it('refuses malformed input, with what is wrong', () => {
    const config = project(files, CONFIG);
    const at = { areas: ['*'] };
    expect(() => decide(config, { ...robin, ...at, text: ' ' })).toThrow(
      'Say what was decided, in one line.',
    );
    expect(() => decide(config, { ...robin, ...at, text: 'one\ntwo' })).toThrow(/A decision is one line/);
    expect(() => decide(config, { ...robin, ...at, text: 'one\u2028two' })).toThrow(/A decision is one line/);
    expect(() => decide(config, { ...robin, ...at, text: 'x', kind: '' })).toThrow(/: not nothing\./);
    expect(() => decide(config, { ...at, by: '@robin', text: 'x', date: ' ' })).toThrow(
      /2026-12-03: nothing isn't one/,
    );
    expect(() => decide(config, { ...at, text: 'x', by: 'robin' })).toThrow(
      /as a handle, such as @robin: robin/,
    );
    expect(() => decide(config, { ...robin, ...at, text: 'x', kind: 'whim' })).toThrow(
      "A decision's kind is one of decision, rule, trust, access, owner, setup: not whim.",
    );
    expect(() => decide(config, { ...at, by: '@robin', text: 'x', date: '2026-02-30' })).toThrow(
      'Give the date as 2026-12-03: 2026-02-30 isn’t one.'.replace('’', "'"),
    );
    expect(() =>
      decide(config, {
        ...robin,
        ...at,
        kind: 'access',
        text: 'The key is ghp_abcdefghijklmnopqrstuvwxyz0123456789',
      }),
    ).toThrow(expect.objectContaining({ code: 'secret' }));
    expect(read(config.root)).toBe(files['DECISIONS.md']);
  });

  it('records to a decisions file given with the project root, with no config', () => {
    const root = scratch({
      'src/cart/cart.ts': 'export const cart = 1;\n',
      'memory/README.md': '# Memory\n',
    });
    const report = decide(
      { root, decisions: 'memory/decisions.md' },
      { ...robin, text: 'Prices are whole cents.', areas: ['src/cart'], kind: 'rule' },
    );
    expect(report).toMatchObject({ file: 'memory/decisions.md', wrote: true });
    expect(read(root, 'memory/decisions.md')).toBe(
      '# Decisions\n\n- 2026-12-03 @robin [src/cart] rule: Prices are whole cents.\n',
    );
    expect(
      decide(
        { root, decisions: join(root, 'memory/decisions.md') },
        { ...robin, text: 'x', areas: ['*'], dryRun: true },
      ).file,
    ).toBe('memory/decisions.md');
    expect(() =>
      decide({ root, decisions: '../decisions.md' }, { ...robin, text: 'x', areas: ['*'] }),
    ).toThrow(
      '../decisions.md lies outside the project: name a decisions file inside it, such as memory/decisions.md.',
    );
    expect(() => decide({ root, decisions: 'memory' }, { ...robin, text: 'x', areas: ['*'] })).toThrow(
      expect.objectContaining({
        code: 'decisions',
        message: 'memory is a folder: name the decisions file in it.',
      }),
    );
    expect(() =>
      decide({ root, decisions: 'memory/decisions.md' }, { ...robin, text: 'x', areas: ['src/till'] }),
    ).toThrow(
      /src\/till is no area of the guide, and no folder or file in this repository\. Name a folder or a file/,
    );
  });

  it('refuses a decisions file a link leads out of the project, a file in its path, and no file at all', () => {
    const away = scratch({ 'kept.md': '# Kept\n' });
    const root = scratch({ 'src/cart/cart.ts': 'export const cart = 1;\n', 'notes.md': '# Notes\n' });
    symlinkSync(away, join(root, 'away'), 'junction');
    const one = { ...robin, text: 'x', areas: ['*'] };
    expect(() => decide({ root, decisions: 'away/decisions.md' }, one)).toThrow(
      'away/decisions.md lies outside the project: name a decisions file inside it, such as memory/decisions.md.',
    );
    const configured = settle({ include: ['src'], onboard: { decisions: 'away/decisions.md' } }, root);
    expect(() => decide(configured, one)).toThrow(
      'away/decisions.md leads outside the project through a link: name a decisions file inside it.',
    );
    expect(existsSync(join(away, 'decisions.md'))).toBe(false);
    expect(() => decide({ root, decisions: 'notes.md/decisions.md' }, one)).toThrow(
      "notes.md is a file, so notes.md/decisions.md can't go in it.",
    );
    expect(() => decide({ root, decisions: '' }, one)).toThrow(
      'Name the decisions file, such as memory/decisions.md.',
    );
    expect(() => decide({ root, decisions: '.' }, one)).toThrow(
      'Name the decisions file, such as memory/decisions.md.',
    );
    expect(() => decide({ include: ['src'] } as never, one)).toThrow(/Give decide the config settle builds/);
    const linked = join(scratch({}), 'project');
    symlinkSync(root, linked, 'junction');
    expect(decide({ root: linked, decisions: 'memory/decisions.md' }, { ...one, dryRun: true }).file).toBe(
      'memory/decisions.md',
    );
    expect(
      decide({ root: linked, decisions: join(linked, 'memory/decisions.md') }, { ...one, dryRun: true }).file,
    ).toBe('memory/decisions.md');
    expect(() => decide({ root, onboard: {} } as never, one)).toThrow(/Give decide the config settle builds/);
    expect(() => decide({ root, decisions: 'memory/decisions.md' }, undefined as never)).toThrow(
      /Give decide \{ text, areas, by \}/,
    );
    expect(() =>
      decide({ root, decisions: 'memory/decisions.md' }, { ...one, areas: 'src' } as never),
    ).toThrow(/areas is a list of strings/);
  });

  it('refuses a decision the file already holds, and a file it cannot read', () => {
    const config = project(files, CONFIG);
    expect(() =>
      decide(config, {
        by: '@sam',
        date: '2026-12-05',
        kind: 'rule',
        text: 'One transaction per write.',
        areas: ['desktop/electron-main/store'],
      }),
    ).toThrow(
      expect.objectContaining({ code: 'decisions', message: 'DECISIONS.md:3 already records this rule.' }),
    );
    writeFileSync(join(config.root, 'DECISIONS.md'), '- not a decision\n');
    expect(() => decide(config, { ...robin, text: 'x', areas: ['*'] })).toThrow(
      /DECISIONS\.md:1 isn't a decision line/,
    );
    writeFileSync(join(config.root, 'DECISIONS.md'), '```markdown\n- 2026-12-01 @lead [*] An example.\n');
    expect(() => decide(config, { ...robin, text: 'x', areas: ['*'] })).toThrow(/end inside a code block/);
    expect(existsSync(join(config.root, 'memory'))).toBe(false);
  });
});
