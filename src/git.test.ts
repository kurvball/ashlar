import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AshlarError } from './config.ts';
import { atRef, changedLines } from './git.ts';
import { commit, committed, git, project } from './test/scratch.ts';

describe('the files at a ref', () => {
  it('reads the files a ref holds into a tree of their own', () => {
    const config = project({ 'desktop/src/main/window.ts': 'export const window = 1;\n' });
    committed(config.root);
    rmSync(join(config.root, 'desktop/src/main/window.ts'));
    expect(atRef(config, 'HEAD', (tree) => tree.holds('desktop/src/main/window.ts'))).toBe(true);
  });

  it("says what git said when it can't read them, rather than reading an empty tree", () => {
    const config = project({ 'desktop/src/main/window.ts': 'export const window = 1;\n' });
    committed(config.root);
    const blob = git(config.root, 'rev-parse', 'HEAD:desktop/src/main/window.ts').trim();
    rmSync(join(config.root, '.git', 'objects', blob.slice(0, 2), blob.slice(2)));
    const read = () => atRef(config, 'HEAD', () => 'read');
    expect(read).toThrow(AshlarError);
    expect(read).toThrow(`git couldn't read the files at HEAD: `);
    expect(read).toThrow(blob);
  });

  it("refuses a ref git doesn't know", () => {
    const config = project({ 'desktop/src/main/window.ts': 'export const window = 1;\n' });
    committed(config.root);
    expect(() => atRef(config, 'nowhere', () => 'read')).toThrow('git knows no nowhere here.');
  });
});

describe('the lines a change wrote', () => {
  it("compares with origin/main when there is no local main, as in a pull request's checkout", () => {
    const config = project({ 'desktop/src/main/window.ts': 'export const window = 1;\n' });
    committed(config.root);
    git(config.root, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    git(config.root, 'switch', '--quiet', '--create', 'work');
    git(config.root, 'branch', '--quiet', '--delete', 'main');
    writeFileSync(
      join(config.root, 'desktop/src/main/window.ts'),
      'export const window = 1;\nexport const door = 2;\n',
    );
    commit(config.root, 'Add a door');
    expect(changedLines(config.root, ['desktop'])).toEqual(
      new Map([['desktop/src/main/window.ts', new Set([2])]]),
    );
  });
});
