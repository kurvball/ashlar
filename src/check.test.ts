import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readBaseline } from './baseline.ts';
import { check } from './check.ts';
import { FEATURE_REACH } from './reach.ts';
import { checkText } from './report.ts';
import { commit, committed, git, DESKTOP_CONFIG, project, write } from './test/scratch.ts';

const clock = `import { useEffect, useState } from 'react';
export function useClock() {
  const [at, setAt] = useState(0);
  useEffect(() => setAt(Date.now()), []);
  return at;
}
`;

const effect = 'import { useEffect } from "react";\nexport const useSeen = () => useEffect(() => {}, []);\n';

const commented = '// the store\nexport const db = 1;\n';

const lines = (count: number) =>
  Array.from({ length: count }, (_, at) => `export const line${at} = ${at};\n`).join('');

const totalOf = (report: ReturnType<typeof check>, rule: string) =>
  report.rules.find((total) => total.rule === rule)?.count;

describe('the ratchet', () => {
  it('holds every count at zero until the first shrink takes the baseline', () => {
    const config = project({
      'desktop/src/renderer/shell/Ongoing.tsx': clock,
      'desktop/src/services/store/db.ts': commented,
    });
    const strict = check(config);
    expect(strict.ok).toBe(false);
    expect(strict.baseline).toBe('none');

    const taken = check(config, { shrink: true });
    expect(taken).toMatchObject({ ok: true, baseline: 'taken' });
    expect(readBaseline(config.baseline)).toEqual({
      'feature-reach': { 'desktop/src/renderer/shell/reach.ts': 1 },
      'no-comment': { 'desktop/src/services/store/db.ts': 1 },
      'no-effect': { 'desktop/src/renderer/shell/Ongoing.tsx': 1 },
    });
    expect(check(config)).toMatchObject({ ok: true, baseline: 'held', slack: 0 });
  });

  it('fails when a count rises, and names the break that raised it', () => {
    const config = project({ 'desktop/src/renderer/shell/Ongoing.tsx': clock });
    check(config, { shrink: true });
    write(config.root, { 'desktop/src/renderer/shell/Seen.tsx': effect });
    const report = check(config);
    expect(report.ok).toBe(false);
    expect(report.rises).toHaveLength(1);
    expect(report.rises[0]).toMatchObject({
      rule: 'no-effect',
      file: 'desktop/src/renderer/shell/Seen.tsx',
      count: 1,
      baseline: 0,
    });
    expect(report.rises[0]!.message).toMatch(/^`useEffect` belongs to `client\/` and `primitives\/`/);
    expect(report.rises[0]!.breaks.map((found) => found.file)).toEqual([
      'desktop/src/renderer/shell/Seen.tsx',
    ]);
  });

  it('marks the breaks on lines changed since main as new', () => {
    const config = project({ 'desktop/src/renderer/shell/Ongoing.tsx': clock });
    committed(config.root);
    check(config, { shrink: true });
    write(config.root, { 'desktop/src/renderer/shell/Ongoing.tsx': `${clock}${effect.split('\n')[1]}\n` });
    const [rise] = check(config).rises;
    expect(rise?.breaks.map((found) => [found.line, found.fresh])).toEqual([
      [4, false],
      [7, true],
    ]);
  });

  it('marks the breaks on changed lines as new when include names the root', () => {
    const config = project({ 'src/db.ts': 'export const db = 1;\n// a note\n' }, { include: ['.'] });
    committed(config.root);
    check(config, { shrink: true });
    write(config.root, { 'src/db.ts': 'export const db = 1;\n// a note\n// and another\n' });
    const [rise] = check(config).rises;
    expect(rise?.breaks.map((found) => [found.line, found.fresh])).toEqual([
      [2, false],
      [3, true],
    ]);
  });

  it('fails on a new comment even where another one in its file went', () => {
    const config = project({ 'desktop/src/services/store/db.ts': commented });
    committed(config.root);
    check(config, { shrink: true });
    write(config.root, {
      'desktop/src/services/store/db.ts': 'export const db = 1;\n// decision 191: the rows\n',
    });
    const report = check(config);
    expect(report.ok).toBe(false);
    expect(report.rises).toEqual([
      expect.objectContaining({
        rule: 'no-comment',
        file: 'desktop/src/services/store/db.ts',
        count: 1,
        baseline: 1,
        added: 1,
      }),
    ]);
    expect(report.rises[0]!.breaks).toEqual([
      { file: 'desktop/src/services/store/db.ts', line: 2, column: 1, size: 1, fresh: true },
    ]);
    expect(checkText(report, 'ashlar.baseline.json')).toContain(
      'no-comment in desktop/src/services/store/db.ts: 1 new one on lines changed since main. None may be added, even where others went.\n  desktop/src/services/store/db.ts:2:1\n',
    );
  });

  it('measures the lines a change touched from the release line --since names, rather than from main', () => {
    const config = project({ 'desktop/src/services/store/db.ts': commented });
    committed(config.root);
    check(config, { shrink: true });
    git(config.root, 'checkout', '--quiet', '-b', 'release/1.x');
    write(config.root, { 'desktop/src/services/store/db.ts': '// the stores\nexport const db = 1;\n' });
    commit(config.root, 'Fix the line');
    git(config.root, 'checkout', '--quiet', '-b', 'fix');
    write(config.root, { 'desktop/src/services/store/db.ts': '// the stores\nexport const db = 2;\n' });
    expect(check(config).ok).toBe(false);
    expect(check(config, { since: 'release/1.x' }).ok).toBe(true);
    write(config.root, { 'desktop/src/services/store/db.ts': '// the stores, kept\nexport const db = 2;\n' });
    const report = check(config, { since: 'release/1.x' });
    expect(report.rises).toEqual([
      expect.objectContaining({ rule: 'no-comment', count: 1, baseline: 1, added: 1 }),
    ]);
    expect(checkText(report, 'ashlar.baseline.json', 'release/1.x')).toContain(
      'no-comment in desktop/src/services/store/db.ts: 1 new one on lines changed since release/1.x. None may be added, even where others went.\n',
    );
  });

  it('counts an edited comment line as a new comment, so a comment goes rather than being kept current', () => {
    const config = project({
      'desktop/src/services/store/db.ts': '// rows live in store/db\nexport const db = 1;\n',
    });
    committed(config.root);
    check(config, { shrink: true });
    write(config.root, {
      'desktop/src/services/store/db.ts': '// rows live in store/rows\nexport const db = 1;\n',
    });
    const report = check(config);
    expect(report.ok).toBe(false);
    expect(report.rises).toEqual([
      expect.objectContaining({ rule: 'no-comment', count: 1, baseline: 1, added: 1 }),
    ]);
    write(config.root, { 'desktop/src/services/store/db.ts': 'export const db = 1;\n' });
    expect(check(config).ok).toBe(true);
  });

  it('fails when a file grows past its own count, though another file in its folder shrank more', () => {
    const config = project(
      {
        'desktop/electron-main/environments/adding.ts': lines(5),
        'desktop/electron-main/environments/ground.ts': lines(6),
      },
      { ...DESKTOP_CONFIG, maxLines: 3 },
    );
    check(config, { shrink: true });
    expect(readBaseline(config.baseline)).toEqual({
      'max-lines': {
        'desktop/electron-main/environments/adding.ts': 2,
        'desktop/electron-main/environments/ground.ts': 3,
      },
    });
    write(config.root, {
      'desktop/electron-main/environments/adding.ts': lines(6),
      'desktop/electron-main/environments/ground.ts': lines(3),
    });
    const report = check(config);
    expect(report).toMatchObject({ ok: false, slack: 3 });
    expect(report.rises).toEqual([
      expect.objectContaining({
        rule: 'max-lines',
        file: 'desktop/electron-main/environments/adding.ts',
        count: 3,
        baseline: 2,
      }),
    ]);
    expect(checkText(report, 'ashlar.baseline.json')).toContain(
      'max-lines in desktop/electron-main/environments/adding.ts: 3, up from 2\n  desktop/electron-main/environments/adding.ts:4:1, 3 lines over\n',
    );
  });

  it('lets a moved file keep its comments, and says how to move its counts', () => {
    const config = project({
      'desktop/src/services/store/db.ts': commented,
    });
    committed(config.root);
    check(config, { shrink: true });
    mkdirSync(join(config.root, 'desktop/src/services/cards'), { recursive: true });
    git(config.root, 'mv', 'desktop/src/services/store/db.ts', 'desktop/src/services/cards/db.ts');
    const report = check(config);
    expect(report.rises).toEqual([
      expect.objectContaining({ rule: 'no-comment', file: 'desktop/src/services/cards/db.ts', added: 0 }),
    ]);
    expect(report.moves).toEqual([
      { from: 'desktop/src/services/store/db.ts', to: 'desktop/src/services/cards/db.ts' },
    ]);
    const text = checkText(report, 'ashlar.baseline.json');
    expect(text).toContain(
      'desktop/src/services/cards/db.ts moved from desktop/src/services/store/db.ts: `ashlar move desktop/src/services/store/db.ts desktop/src/services/cards/db.ts` takes its counts with it.',
    );
    expect(text).not.toContain('--shrink');
  });

  it('counts the breaks a disable comment hides from oxlint', () => {
    const config = project({ 'desktop/src/renderer/shell/Ongoing.tsx': `/* eslint-disable */\n${clock}` });
    const report = check(config);
    expect(totalOf(report, 'no-effect')).toBe(1);
    expect(totalOf(report, 'no-disable')).toBe(1);
  });

  it('only ever lowers the baseline when it shrinks', () => {
    const config = project({
      'desktop/src/renderer/shell/One.tsx': effect,
      'desktop/src/renderer/shell/Two.tsx': effect,
    });
    check(config, { shrink: true });
    rmSync(join(config.root, 'desktop/src/renderer/shell/Two.tsx'));
    write(config.root, { 'desktop/src/renderer/screens/Three.tsx': effect });
    const report = check(config, { shrink: true });
    expect(report).toMatchObject({ ok: false, baseline: 'shrunk' });
    expect(report.rises.map((found) => [found.file, found.rule])).toEqual([
      ['desktop/src/renderer/screens/reach.ts', 'feature-reach'],
      ['desktop/src/renderer/screens/Three.tsx', 'no-effect'],
    ]);
    expect(readBaseline(config.baseline)).toEqual({
      'feature-reach': { 'desktop/src/renderer/shell/reach.ts': 1 },
      'no-effect': { 'desktop/src/renderer/shell/One.tsx': 1 },
    });
  });

  it('takes a rise into the baseline only when it is accepted, and says what it took in', () => {
    const config = project({ 'desktop/src/renderer/shell/One.tsx': effect });
    check(config, { shrink: true });
    write(config.root, {
      'desktop/src/renderer/shell/Two.tsx': effect,
      'desktop/src/renderer/screens/Three.tsx': effect,
    });
    expect(check(config, { shrink: true }).ok).toBe(false);
    const report = check(config, { acceptRise: true });
    expect(report).toMatchObject({ ok: true, baseline: 'risen', rises: [] });
    expect(report.taken).toEqual([
      { rule: 'feature-reach', file: 'desktop/src/renderer/screens/reach.ts', count: 1, baseline: 0 },
      { rule: 'no-effect', file: 'desktop/src/renderer/screens/Three.tsx', count: 1, baseline: 0 },
      { rule: 'no-effect', file: 'desktop/src/renderer/shell/Two.tsx', count: 1, baseline: 0 },
    ]);
    expect(readBaseline(config.baseline)).toEqual({
      'feature-reach': {
        'desktop/src/renderer/screens/reach.ts': 1,
        'desktop/src/renderer/shell/reach.ts': 1,
      },
      'no-effect': {
        'desktop/src/renderer/screens/Three.tsx': 1,
        'desktop/src/renderer/shell/One.tsx': 1,
        'desktop/src/renderer/shell/Two.tsx': 1,
      },
    });
    expect(check(config)).toMatchObject({ ok: true, baseline: 'held', taken: [] });
  });

  it('still only lowers the rest when a rise is accepted while it shrinks', () => {
    const config = project({
      'desktop/src/renderer/shell/One.tsx': effect,
      'desktop/src/services/store/db.ts': commented,
    });
    check(config, { shrink: true });
    write(config.root, {
      'desktop/src/renderer/shell/Two.tsx': effect,
      'desktop/src/services/store/db.ts': 'export const db = 1;\n',
    });
    const report = check(config, { shrink: true, acceptRise: true });
    expect(report).toMatchObject({ ok: true, baseline: 'risen', slack: 0 });
    expect(readBaseline(config.baseline)).toEqual({
      'feature-reach': { 'desktop/src/renderer/shell/reach.ts': 1 },
      'no-effect': { 'desktop/src/renderer/shell/One.tsx': 1, 'desktop/src/renderer/shell/Two.tsx': 1 },
    });
  });

  it('drops the baseline file once its last count reaches zero', () => {
    const config = project({ 'desktop/src/services/store/db.ts': commented });
    check(config, { shrink: true });
    expect(existsSync(config.baseline)).toBe(true);
    write(config.root, { 'desktop/src/services/store/db.ts': 'export const db = 1;\n' });
    expect(check(config, { shrink: true }).ok).toBe(true);
    expect(existsSync(config.baseline)).toBe(false);
  });

  it('counts each feature folder without a reach script that reads, and says what to write', () => {
    const config = project({
      'desktop/electron-renderer/features/start/Start.tsx': 'export const Start = 1;\n',
      'desktop/electron-renderer/features/the-fix/TheFix.tsx': 'export const TheFix = 1;\n',
    });
    check(config, { shrink: true });
    expect(totalOf(check(config), 'feature-reach')).toBe(2);
    write(config.root, {
      'desktop/electron-renderer/features/start/reach.ts':
        "export default { name: 'Start', steps: [{ key: 'Meta+n' }, { snapshot: 'Start' }] };\n",
      'desktop/electron-renderer/features/sidebar/Sidebar.tsx': 'export const Sidebar = 1;\n',
    });
    const report = check(config);
    expect(totalOf(report, 'feature-reach')).toBe(2);
    expect(report.slack).toBe(1);
    expect(report.rises).toHaveLength(1);
    expect(report.rises[0]).toMatchObject({
      rule: 'feature-reach',
      file: 'desktop/electron-renderer/features/sidebar/reach.ts',
      count: 1,
      baseline: 0,
      message: FEATURE_REACH.message,
    });
    expect(report.rises[0]!.breaks.map((found) => found.file)).toEqual([
      'desktop/electron-renderer/features/sidebar/reach.ts',
    ]);
  });

  it("refuses to pass a file oxlint can't read, whose breaks it would not count", () => {
    const config = project({
      'desktop/src/services/store/db.ts': 'export const db = ;\n',
      'desktop/src/services/store/rows.ts': 'export const rows = [];\n',
    });
    expect(() => check(config)).toThrow(
      /^oxlint couldn't read these files, so Ashlar can't count them:\n  desktop\/src\/services\/store\/db\.ts:1:/,
    );
  });
});

describe('each file’s own counts', () => {
  it('drops a deleted file from the baseline when it shrinks, and lends its counts to no other file', () => {
    const config = project({
      'desktop/src/services/store/db.ts': commented,
      'desktop/src/services/store/rows.ts': 'export const rows = 1;\n',
    });
    check(config, { shrink: true });
    rmSync(join(config.root, 'desktop/src/services/store/db.ts'));
    write(config.root, { 'desktop/src/services/store/rows.ts': '// the rows\nexport const rows = 1;\n' });
    const report = check(config, { shrink: true });
    expect(report).toMatchObject({ ok: false, baseline: 'shrunk', slack: 0 });
    expect(report.rises).toEqual([
      expect.objectContaining({
        rule: 'no-comment',
        file: 'desktop/src/services/store/rows.ts',
        count: 1,
        baseline: 0,
      }),
    ]);
    expect(readBaseline(config.baseline)).toBeNull();
  });

  it('lowers a split file’s max-lines when it shrinks, and starts the file split off at zero', () => {
    const config = project(
      { 'desktop/electron-main/environments/adding.ts': `// the adding\n${lines(7)}` },
      { ...DESKTOP_CONFIG, maxLines: 4 },
    );
    check(config, { shrink: true });
    expect(readBaseline(config.baseline)).toEqual({
      'max-lines': { 'desktop/electron-main/environments/adding.ts': 4 },
      'no-comment': { 'desktop/electron-main/environments/adding.ts': 1 },
    });
    write(config.root, {
      'desktop/electron-main/environments/adding.ts': lines(5),
      'desktop/electron-main/environments/addingTalk.ts': `// the adding\n${lines(2)}`,
    });
    const report = check(config, { shrink: true });
    expect(report.ok).toBe(false);
    expect(report.rises).toEqual([
      expect.objectContaining({
        rule: 'no-comment',
        file: 'desktop/electron-main/environments/addingTalk.ts',
        count: 1,
        baseline: 0,
      }),
    ]);
    expect(readBaseline(config.baseline)).toEqual({
      'max-lines': { 'desktop/electron-main/environments/adding.ts': 1 },
    });
  });

  it('takes a renamed file’s counts to its new name when it shrinks', () => {
    const config = project({ 'desktop/src/services/store/db.ts': commented });
    committed(config.root);
    check(config, { shrink: true });
    git(config.root, 'mv', 'desktop/src/services/store/db.ts', 'desktop/src/services/store/database.ts');
    const held = check(config);
    expect(held.ok).toBe(false);
    expect(held.rises).toEqual([
      expect.objectContaining({
        rule: 'no-comment',
        file: 'desktop/src/services/store/database.ts',
        count: 1,
        baseline: 0,
        added: 0,
      }),
    ]);
    expect(held.moves).toEqual([
      { from: 'desktop/src/services/store/db.ts', to: 'desktop/src/services/store/database.ts' },
    ]);
    expect(check(config, { shrink: true })).toMatchObject({ ok: true, baseline: 'shrunk', moves: [] });
    expect(readBaseline(config.baseline)).toEqual({
      'no-comment': { 'desktop/src/services/store/database.ts': 1 },
    });
    expect(check(config)).toMatchObject({ ok: true, baseline: 'held', slack: 0 });
  });

  it('takes no more to a renamed file than its old name held', () => {
    const config = project({ 'desktop/src/services/store/db.ts': commented });
    committed(config.root);
    check(config, { shrink: true });
    git(config.root, 'mv', 'desktop/src/services/store/db.ts', 'desktop/src/services/store/database.ts');
    write(config.root, { 'desktop/src/services/store/database.ts': `${commented}// and its rows\n` });
    const report = check(config, { shrink: true });
    expect(report.ok).toBe(false);
    expect(report.rises).toEqual([
      expect.objectContaining({ file: 'desktop/src/services/store/database.ts', count: 2, baseline: 1 }),
    ]);
    expect(readBaseline(config.baseline)).toEqual({
      'no-comment': { 'desktop/src/services/store/database.ts': 1 },
    });
  });

  it('refuses a baseline that holds its counts per folder, and says to take it again', () => {
    const config = project({ 'desktop/src/services/store/db.ts': commented });
    const old = `${JSON.stringify({ 'no-comment': { 'desktop/src/services/store': 1 } })}\n`;
    writeFileSync(config.baseline, old);
    const words = `${config.baseline} holds its counts per folder, and Ashlar now holds them per file. Take it again: delete it and run \`ashlar check --shrink\`.`;
    expect(() => check(config)).toThrow(words);
    expect(() => check(config, { shrink: true })).toThrow(words);
    expect(() => check(config, { acceptRise: true })).toThrow(words);
    expect(readFileSync(config.baseline, 'utf8')).toBe(old);
    rmSync(config.baseline);
    expect(check(config, { shrink: true })).toMatchObject({ ok: true, baseline: 'taken' });
    expect(readBaseline(config.baseline)).toEqual({
      'no-comment': { 'desktop/src/services/store/db.ts': 1 },
    });
  });
});

describe("a project's own rules and words", () => {
  it('counts nothing for a rule the config turns off, and leaves it out of the totals', () => {
    const config = project(
      { 'desktop/src/services/store/db.ts': commented },
      { ...DESKTOP_CONFIG, rules: { 'no-comment': 'off' } },
    );
    const report = check(config);
    expect(report.ok).toBe(true);
    expect(report.rules.map((total) => total.rule)).not.toContain('no-comment');
  });

  it('prints the message the config gives a rule, in the check and its rises', () => {
    const config = project(
      { 'desktop/src/services/store/db.ts': commented },
      { ...DESKTOP_CONFIG, messages: { 'no-comment': 'Say it in a name, as we agreed.' } },
    );
    const report = check(config);
    expect(report.rises.map((rise) => rise.message)).toEqual(['Say it in a name, as we agreed.']);
  });

  it('words a missing reach script as the config says', () => {
    const config = project(
      { 'desktop/electron-renderer/features/board/Board.tsx': 'export const Board = () => null;\n' },
      { ...DESKTOP_CONFIG, messages: { 'feature-reach': 'Write the reach.' } },
    );
    const rise = check(config).rises.find((found) => found.rule === FEATURE_REACH.rule);
    expect(rise?.message).toBe('Write the reach.');
  });
});
