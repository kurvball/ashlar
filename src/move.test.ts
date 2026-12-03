import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readBaseline } from './baseline.ts';
import { check } from './check.ts';
import { AshlarError } from './config.ts';
import { move } from './move.ts';
import { commit, committed, project } from './test/scratch.ts';

const commented = '// the store\nexport const db = 1;\n';
const effect = 'import { useEffect } from "react";\nexport const useSeen = () => useEffect(() => {}, []);\n';

function moveOnDisk(root: string, from: string, to: string) {
  mkdirSync(dirname(join(root, to)), { recursive: true });
  renameSync(join(root, from), join(root, to));
}

describe('ashlar move', () => {
  it("takes a folder's counts to the folder it is about to move to", () => {
    const config = project({
      'desktop/src/services/store/db.ts': commented,
      'desktop/src/services/store/migrations/one.ts': commented,
    });
    check(config, { shrink: true });
    const moves = move(config, [['desktop/src/services/store', 'desktop/electron-main/store']], config.root);
    expect(moves).toEqual([
      {
        from: 'desktop/src/services/store',
        to: 'desktop/electron-main/store',
        kind: 'folder',
        breaks: 2,
        rises: [],
      },
    ]);
    expect(readBaseline(config.baseline)).toEqual({
      'no-comment': {
        'desktop/electron-main/store/db.ts': 1,
        'desktop/electron-main/store/migrations/one.ts': 1,
      },
    });
    moveOnDisk(config.root, 'desktop/src/services/store', 'desktop/electron-main/store');
    expect(check(config).ok).toBe(true);
  });

  it('refuses a folder move that takes in new breaks, and names each rise', () => {
    const config = project({
      'desktop/src/renderer/App.tsx': effect,
      'desktop/src/renderer/db.ts': commented,
    });
    check(config, { shrink: true });
    const before = readBaseline(config.baseline);
    expect(before).toEqual({ 'no-comment': { 'desktop/src/renderer/db.ts': 1 } });
    moveOnDisk(config.root, 'desktop/src/renderer', 'desktop/electron-renderer/features/app');
    expect(() =>
      move(config, [['desktop/src/renderer', 'desktop/electron-renderer/features/app']], config.root),
    ).toThrow(
      'desktop/src/renderer → desktop/electron-renderer/features/app: no-effect rose to 1, up from 0, in desktop/electron-renderer/features/app/App.tsx',
    );
    expect(readBaseline(config.baseline)).toEqual(before);
  });

  it('takes a rise into the baseline only when it is accepted, and names it', () => {
    const config = project({
      'desktop/src/renderer/App.tsx': effect,
      'desktop/src/renderer/db.ts': commented,
    });
    check(config, { shrink: true });
    moveOnDisk(config.root, 'desktop/src/renderer', 'desktop/electron-renderer/features/app');
    const moves = move(
      config,
      [['desktop/src/renderer', 'desktop/electron-renderer/features/app']],
      config.root,
      { acceptRise: true },
    );
    expect(moves[0]!.rises).toEqual([
      { rule: 'feature-reach', file: 'desktop/electron-renderer/features/app/reach.ts', held: 0, count: 1 },
      { rule: 'no-effect', file: 'desktop/electron-renderer/features/app/App.tsx', held: 0, count: 1 },
    ]);
    expect(readBaseline(config.baseline)).toEqual({
      'feature-reach': { 'desktop/electron-renderer/features/app/reach.ts': 1 },
      'no-comment': { 'desktop/electron-renderer/features/app/db.ts': 1 },
      'no-effect': { 'desktop/electron-renderer/features/app/App.tsx': 1 },
    });
    expect(check(config).ok).toBe(true);
  });

  it('takes only the breaks a moved folder still has, so a break fixed in the move stays fixed', () => {
    const config = project({ 'desktop/src/services/store/db.ts': `${commented}// the end\n` });
    check(config, { shrink: true });
    expect(readBaseline(config.baseline)).toEqual({
      'no-comment': { 'desktop/src/services/store/db.ts': 2 },
    });
    moveOnDisk(config.root, 'desktop/src/services/store', 'desktop/electron-main/store');
    writeFileSync(join(config.root, 'desktop/electron-main/store/db.ts'), commented);
    const moves = move(config, [['desktop/src/services/store', 'desktop/electron-main/store']], config.root);
    expect(moves[0]).toMatchObject({ breaks: 1, rises: [] });
    expect(readBaseline(config.baseline)).toEqual({
      'no-comment': { 'desktop/electron-main/store/db.ts': 1 },
    });
  });

  it('caps a moved folder at what its source held, and refuses a rise in a rule it already broke', () => {
    const config = project({ 'desktop/src/services/store/db.ts': commented });
    check(config, { shrink: true });
    const before = readBaseline(config.baseline);
    moveOnDisk(config.root, 'desktop/src/services/store', 'desktop/electron-main/store');
    writeFileSync(join(config.root, 'desktop/electron-main/store/db.ts'), `${commented}// the end\n`);
    expect(() =>
      move(config, [['desktop/src/services/store', 'desktop/electron-main/store']], config.root),
    ).toThrow(
      'desktop/src/services/store → desktop/electron-main/store: no-comment rose to 2, up from 1, in desktop/electron-main/store/db.ts',
    );
    expect(readBaseline(config.baseline)).toEqual(before);
  });

  it('refuses a rise in one file of a moved folder even when another file drops as much', () => {
    const config = project({
      'desktop/src/services/store/events/append.ts': commented,
      'desktop/src/services/store/views/read.ts': commented,
    });
    check(config, { shrink: true });
    const before = readBaseline(config.baseline);
    moveOnDisk(config.root, 'desktop/src/services/store', 'desktop/electron-main/store');
    writeFileSync(
      join(config.root, 'desktop/electron-main/store/events/append.ts'),
      `${commented}// again\n`,
    );
    writeFileSync(join(config.root, 'desktop/electron-main/store/views/read.ts'), 'export const read = 1;\n');
    expect(() =>
      move(config, [['desktop/src/services/store', 'desktop/electron-main/store']], config.root),
    ).toThrow(
      'desktop/src/services/store → desktop/electron-main/store: no-comment rose to 2, up from 1, in desktop/electron-main/store/events/append.ts',
    );
    expect(readBaseline(config.baseline)).toEqual(before);
  });

  it('caps each moved file at what the baseline held for it, and refuses the rest', () => {
    const config = project({
      'desktop/src/main/window.ts': commented,
      'desktop/src/main/quit.ts': 'export const quit = 1;\n',
    });
    check(config, { shrink: true });
    moveOnDisk(config.root, 'desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts');
    moveOnDisk(config.root, 'desktop/src/main/quit.ts', 'desktop/electron-main/quit/quit.ts');
    writeFileSync(join(config.root, 'desktop/electron-main/quit/quit.ts'), commented);
    const pairs: [string, string][] = [
      ['desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts'],
      ['desktop/src/main/quit.ts', 'desktop/electron-main/quit/quit.ts'],
    ];
    const rise =
      'desktop/src/main/quit.ts → desktop/electron-main/quit/quit.ts: no-comment rose to 1, up from 0';
    expect(() => move(config, pairs, config.root)).toThrow(rise);
    expect(() => move(config, [...pairs].reverse(), config.root)).toThrow(rise);
    const moves = move(config, pairs, config.root, { acceptRise: true });
    expect(moves.map((moved) => moved.rises)).toEqual([
      [],
      [{ rule: 'no-comment', file: 'desktop/electron-main/quit/quit.ts', held: 0, count: 1 }],
    ]);
  });

  it("never lets one moved file's drop pay for another's rise, when they move to two folders", () => {
    const config = project({
      'desktop/src/main/window.ts': commented,
      'desktop/src/main/quit.ts': commented,
    });
    check(config, { shrink: true });
    const before = readBaseline(config.baseline);
    moveOnDisk(config.root, 'desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts');
    moveOnDisk(config.root, 'desktop/src/main/quit.ts', 'desktop/electron-main/quit/quit.ts');
    writeFileSync(join(config.root, 'desktop/electron-main/window/window.ts'), 'export const window = 1;\n');
    writeFileSync(join(config.root, 'desktop/electron-main/quit/quit.ts'), `${commented}// again\n`);
    const pairs: [string, string][] = [
      ['desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts'],
      ['desktop/src/main/quit.ts', 'desktop/electron-main/quit/quit.ts'],
    ];
    const rise =
      'desktop/src/main/quit.ts → desktop/electron-main/quit/quit.ts: no-comment rose to 2, up from 1';
    expect(() => move(config, pairs, config.root)).toThrow(rise);
    expect(() => move(config, [...pairs].reverse(), config.root)).toThrow(rise);
    expect(readBaseline(config.baseline)).toEqual(before);
    const moves = move(config, pairs, config.root, { acceptRise: true });
    expect(moves.map((moved) => moved.rises)).toEqual([
      [],
      [{ rule: 'no-comment', file: 'desktop/electron-main/quit/quit.ts', held: 1, count: 2 }],
    ]);
    expect(readBaseline(config.baseline)).toEqual({
      'no-comment': { 'desktop/electron-main/quit/quit.ts': 2 },
    });
  });

  it("never lets one moved file's drop pay for another's rise, when they move to one folder", () => {
    const config = project({
      'desktop/src/main/window.ts': commented,
      'desktop/src/main/quit.ts': commented,
    });
    check(config, { shrink: true });
    moveOnDisk(config.root, 'desktop/src/main/window.ts', 'desktop/electron-main/app/window.ts');
    moveOnDisk(config.root, 'desktop/src/main/quit.ts', 'desktop/electron-main/app/quit.ts');
    writeFileSync(join(config.root, 'desktop/electron-main/app/window.ts'), 'export const window = 1;\n');
    writeFileSync(join(config.root, 'desktop/electron-main/app/quit.ts'), `${commented}// again\n`);
    expect(() =>
      move(
        config,
        [
          ['desktop/src/main/window.ts', 'desktop/electron-main/app/window.ts'],
          ['desktop/src/main/quit.ts', 'desktop/electron-main/app/quit.ts'],
        ],
        config.root,
      ),
    ).toThrow(
      'desktop/src/main/quit.ts → desktop/electron-main/app/quit.ts: no-comment rose to 2, up from 1',
    );
  });

  it("never lets a deleted file's counts pay for a moved file's rise", () => {
    const config = project({
      'desktop/src/main/window.ts': commented,
      'desktop/src/main/gone.ts': commented,
    });
    check(config, { shrink: true });
    expect(readBaseline(config.baseline)).toEqual({
      'no-comment': { 'desktop/src/main/gone.ts': 1, 'desktop/src/main/window.ts': 1 },
    });
    const before = readBaseline(config.baseline);
    rmSync(join(config.root, 'desktop/src/main/gone.ts'));
    moveOnDisk(config.root, 'desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts');
    writeFileSync(join(config.root, 'desktop/electron-main/window/window.ts'), `${commented}// again\n`);
    const pairs: [string, string][] = [
      ['desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts'],
    ];
    expect(() => move(config, pairs, config.root)).toThrow(
      'desktop/src/main/window.ts → desktop/electron-main/window/window.ts: no-comment rose to 2, up from 1',
    );
    expect(readBaseline(config.baseline)).toEqual(before);
  });

  it('keeps a break fixed in a moved file fixed, in both folders', () => {
    const config = project({
      'desktop/src/main/window.ts': commented,
      'desktop/src/main/quit.ts': commented,
    });
    check(config, { shrink: true });
    moveOnDisk(config.root, 'desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts');
    writeFileSync(join(config.root, 'desktop/electron-main/window/window.ts'), 'export const window = 1;\n');
    const moves = move(
      config,
      [['desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts']],
      config.root,
    );
    expect(moves[0]).toMatchObject({ breaks: 0, rises: [] });
    expect(readBaseline(config.baseline)).toEqual({ 'no-comment': { 'desktop/src/main/quit.ts': 1 } });
    expect(check(config).ok).toBe(true);
  });

  it('refuses a break of a moved file that the baseline never held for it', () => {
    const config = project({ 'desktop/src/main/window.ts': commented });
    writeFileSync(
      config.baseline,
      `${JSON.stringify({ 'max-lines': { 'desktop/src/main/window.ts': 1 } })}\n`,
    );
    moveOnDisk(config.root, 'desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts');
    expect(() =>
      move(config, [['desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts']], config.root),
    ).toThrow(
      'desktop/src/main/window.ts → desktop/electron-main/window/window.ts: no-comment rose to 1, up from 0',
    );
  });

  it('records a move already committed from what the baseline held for the file', () => {
    const config = project({
      'desktop/src/main/window.ts': commented,
      'desktop/src/main/quit.ts': commented,
    });
    check(config, { shrink: true });
    committed(config.root);
    moveOnDisk(config.root, 'desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts');
    commit(config.root, 'Move the window');
    const moves = move(
      config,
      [['desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts']],
      config.root,
    );
    expect(moves[0]).toMatchObject({ breaks: 1, rises: [] });
    expect(readBaseline(config.baseline)).toEqual({
      'no-comment': { 'desktop/electron-main/window/window.ts': 1, 'desktop/src/main/quit.ts': 1 },
    });
    expect(check(config).ok).toBe(true);
  });

  it('renames a file in its own folder, and its counts go with it', () => {
    const config = project({ 'desktop/src/main/window.ts': commented });
    check(config, { shrink: true });
    moveOnDisk(config.root, 'desktop/src/main/window.ts', 'desktop/src/main/windows.ts');
    expect(check(config).ok).toBe(false);
    const moves = move(config, [['desktop/src/main/window.ts', 'desktop/src/main/windows.ts']], config.root);
    expect(moves).toEqual([
      {
        from: 'desktop/src/main/window.ts',
        to: 'desktop/src/main/windows.ts',
        kind: 'file',
        breaks: 1,
        rises: [],
      },
    ]);
    expect(readBaseline(config.baseline)).toEqual({ 'no-comment': { 'desktop/src/main/windows.ts': 1 } });
    expect(check(config)).toMatchObject({ ok: true, slack: 0 });
  });

  it('refuses to move counts in a baseline that holds them per folder', () => {
    const config = project({ 'desktop/src/main/window.ts': commented });
    writeFileSync(config.baseline, `${JSON.stringify({ 'no-comment': { 'desktop/src/main': 1 } })}\n`);
    expect(() =>
      move(config, [['desktop/src/main/window.ts', 'desktop/electron-main/window.ts']], config.root),
    ).toThrow('holds its counts per folder, and Ashlar now holds them per file.');
  });

  it("takes a file's counts out of its folder and into the new one", () => {
    const config = project({
      'desktop/src/main/window.ts': commented,
      'desktop/src/main/quit.ts': commented,
    });
    check(config, { shrink: true });
    move(config, [['desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts']], config.root);
    expect(readBaseline(config.baseline)).toEqual({
      'no-comment': { 'desktop/src/main/quit.ts': 1, 'desktop/electron-main/window/window.ts': 1 },
    });
    moveOnDisk(config.root, 'desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts');
    expect(check(config).ok).toBe(true);
  });

  it('moves many pairs in one run, after the files moved', () => {
    const config = project({
      'desktop/src/main/window.ts': commented,
      'desktop/src/main/quit.ts': commented,
    });
    check(config, { shrink: true });
    moveOnDisk(config.root, 'desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts');
    moveOnDisk(config.root, 'desktop/src/main/quit.ts', 'desktop/electron-main/quit/quit.ts');
    const moves = move(
      config,
      [
        ['desktop/src/main/window.ts', 'desktop/electron-main/window/window.ts'],
        ['desktop/src/main/quit.ts', 'desktop/electron-main/quit/quit.ts'],
      ],
      config.root,
    );
    expect(moves.map((moved) => moved.breaks)).toEqual([1, 1]);
    expect(readBaseline(config.baseline)).toEqual({
      'no-comment': {
        'desktop/electron-main/quit/quit.ts': 1,
        'desktop/electron-main/window/window.ts': 1,
      },
    });
  });

  it('refuses a file move when it cannot tell which side holds the file', () => {
    const config = project({ 'desktop/src/main/window.ts': commented });
    check(config, { shrink: true });
    expect(() =>
      move(config, [['desktop/src/main/gone.ts', 'desktop/electron-main/gone.ts']], config.root),
    ).toThrow(AshlarError);
  });
});
