import { describe, expect, it } from 'vitest';
import { affected } from './affected.ts';
import { project } from './test/scratch.ts';

const at = 'desktop/src/services';
const files = {
  [`${at}/store/db.ts`]: 'export const db = 1;\nexport type Row = { id: string };\n',
  [`${at}/store/cache.ts`]: 'export const cache = new Map();\nexport default cache;\n',
  [`${at}/store/old.ts`]: 'module.exports = { old: 1 };\n',
  [`${at}/store/inner.ts`]: 'export { cache as kept } from "./cache.ts";\nexport * from "./db.ts";\n',
  [`${at}/store/index.ts`]:
    'export * from "./inner.ts";\nexport * from "./cache.ts";\nexport * as old from "./old.ts";\nexport type { Row as Line } from "./db.ts";\n',
  [`${at}/paths/db.test.ts`]: 'import { db } from "../store/index.ts";\nexport const seen = db;\n',
  [`${at}/paths/kept.test.ts`]: 'import { kept } from "../store/index.ts";\nexport const seen = kept;\n',
  [`${at}/paths/old.test.ts`]: 'import { old } from "../store/index.ts";\nexport const seen = old;\n',
  [`${at}/paths/types.test.ts`]:
    'import type { Line } from "../store/index.ts";\nimport { type Row } from "../store/db.ts";\nexport const seen: Line | Row | null = null;\n',
  [`${at}/paths/all.test.ts`]: 'import * as store from "../store/index.ts";\nexport const seen = store;\n',
  [`${at}/paths/loaded.test.ts`]: 'import "../store/index.ts";\nexport const seen = 1;\n',
  [`${at}/paths/lazy.test.ts`]: 'export const seen = () => import("../store/index.ts");\n',
  [`${at}/paths/unknown.test.ts`]: 'import { gone } from "../store/index.ts";\nexport const seen = gone;\n',
};

const of = (file: string) => {
  const config = project(files);
  return affected(config, { files: [file], cwd: config.root }).tests.map((test) => test.slice(at.length + 7));
};
const WHOLE = ['all.test.ts', 'lazy.test.ts', 'loaded.test.ts', 'unknown.test.ts'];

describe('ashlar affected, through modules that pass names on', () => {
  it('lists the tests that take a name from where it is declared, through each module that passes it on', () => {
    expect(of(`${at}/store/db.ts`)).toEqual([...WHOLE, 'db.test.ts'].sort());
    expect(of(`${at}/store/cache.ts`)).toEqual([...WHOLE, 'kept.test.ts'].sort());
  });

  it('takes the whole module behind a namespace passed on, and the whole module a name it cannot find comes through', () => {
    expect(of(`${at}/store/old.ts`)).toEqual([...WHOLE, 'old.test.ts'].sort());
  });

  it('lists every test that imports a module passing names on, for a change to that module', () => {
    expect(of(`${at}/store/index.ts`)).toEqual(
      ['all', 'db', 'kept', 'lazy', 'loaded', 'old', 'unknown'].map((name) => `${name}.test.ts`),
    );
    expect(of(`${at}/store/inner.ts`)).toEqual([...WHOLE, 'db.test.ts', 'kept.test.ts'].sort());
  });

  it('leaves out a test that takes only types, which are gone at run time', () => {
    expect(of(`${at}/store/db.ts`)).not.toContain('types.test.ts');
  });
});
