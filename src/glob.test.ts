import { describe, expect, it } from 'vitest';
import { anyOf, matcherOf } from './glob.ts';

describe('a path pattern', () => {
  it('takes a plain path as the file or the folder it names', () => {
    const named = matcherOf('desktop/electron-main');
    expect(named('desktop/electron-main')).toBe(true);
    expect(named('desktop/electron-main/store/db.ts')).toBe(true);
    expect(named('desktop/electron-main-old/db.ts')).toBe(false);
  });

  it('reads ** as any folders, none included, and * and ? within one name', () => {
    const tests = matcherOf('desktop/test/ui/**/*.test.ts');
    expect(tests('desktop/test/ui/frame.test.ts')).toBe(true);
    expect(tests('desktop/test/ui/screens/deep/frame.test.ts')).toBe(true);
    expect(tests('desktop/test/ui/frame.test.tsx')).toBe(false);
    expect(tests('desktop/test/uix/frame.test.ts')).toBe(false);
    expect(matcherOf('a/?.ts')('a/b.ts')).toBe(true);
    expect(matcherOf('a/?.ts')('a/bc.ts')).toBe(false);
    expect(matcherOf('a/**')('a/b/c.ts')).toBe(true);
  });

  it('reads {a,b} as either, and takes a path any of several patterns match', () => {
    const sources = matcherOf('packages/ui/**/*.{ts,tsx}');
    expect(sources('packages/ui/src/button.tsx')).toBe(true);
    expect(sources('packages/ui/src/button.css')).toBe(false);
    const either = anyOf(['desktop/test/ui/*.test.ts', 'desktop/vite.config.ts']);
    expect(either('desktop/vite.config.ts')).toBe(true);
    expect(either('desktop/test/ui/frame.test.ts')).toBe(true);
    expect(either('desktop/vite.config.mts')).toBe(false);
  });
});
