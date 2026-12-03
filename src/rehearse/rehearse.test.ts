import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { project } from '../test/scratch.ts';
import { affected } from '../affected.ts';
import { dependentsOf } from './dependents.ts';
import { rehearseFill } from './fill.ts';

const CONTRACT = fileURLToPath(new URL('../../test/fixtures/rehearse/v1/', import.meta.url));
const ajv = new Ajv2020({ allErrors: true, strict: false });
for (const file of readdirSync(CONTRACT))
  ajv.addSchema(JSON.parse(readFileSync(`${CONTRACT}${file}`, 'utf8')));
const BASE = 'https://raw.githubusercontent.com/daguenette/rehearse/main/schema/v1/';

function valid(schema: string, value: unknown): void {
  const validate = ajv.getSchema(`${BASE}${schema}.schema.json`)!;
  expect(validate(value) ? [] : validate.errors, schema).toEqual([]);
}

const FEATURES = 'desktop/electron-renderer/features';

const files = {
  'desktop/electron-renderer/client/ideas.ts': 'export const ideas = (): string[] => [];\n',
  [`${FEATURES}/board/Board.tsx`]:
    "import { ideas } from '../../client/ideas.ts';\nexport const Board = () => ideas();\n",
  [`${FEATURES}/board/Board.test.tsx`]: "import { Board } from './Board.tsx';\nexport const seen = Board;\n",
  [`${FEATURES}/board/reach.ts`]:
    "export default { name: 'Board', steps: [{ click: 'Board', role: 'link' }, { key: 'ControlOrMeta+j' }, { snapshot: 'Cards', role: 'list' }] };\n",
  [`${FEATURES}/inbox/Inbox.tsx`]: 'export const Inbox = () => null;\n',
  'desktop/electron-main/store/db.ts': 'export const db = 1;\n',
  'README.md': '# Desk\n',
};

const CONFIG = { include: ['desktop'], apps: [{ root: 'desktop', stack: 'electron' as const }] };

describe('ashlar dependents, for rehearse list --affected', () => {
  it('lists every file that reaches each file, and the reach script of each feature it touches', () => {
    const config = project(files, CONFIG);
    const found = dependentsOf(
      config,
      [
        'desktop/electron-renderer/client/ideas.ts',
        `${FEATURES}/board/Board.tsx`,
        'desktop/electron-main/store/db.ts',
        'README.md',
      ],
      config.root,
    );
    expect(found).toEqual({
      v: 1,
      dependents: {
        'desktop/electron-main/store/db.ts': [],
        'desktop/electron-renderer/client/ideas.ts': [
          `${FEATURES}/board/Board.test.tsx`,
          `${FEATURES}/board/Board.tsx`,
          `${FEATURES}/board/reach.ts`,
        ],
        [`${FEATURES}/board/Board.tsx`]: [`${FEATURES}/board/Board.test.tsx`, `${FEATURES}/board/reach.ts`],
      },
      unknown: ['README.md'],
    });
    valid('dependents', found);
  });

  it('lists a reach script as reached by nothing but itself', () => {
    const config = project(files, CONFIG);
    expect(dependentsOf(config, [`${FEATURES}/board/reach.ts`], config.root).dependents).toEqual({
      [`${FEATURES}/board/reach.ts`]: [],
    });
  });
});

describe('ashlar affected, for the flows a change reaches', () => {
  it('names each feature a change reaches, with the reach script Rehearse runs as its flow', () => {
    const config = project(files, CONFIG);
    const of = (file: string) => affected(config, { files: [file], cwd: config.root }).features;
    expect(of('desktop/electron-renderer/client/ideas.ts')).toEqual([
      { folder: `${FEATURES}/board`, reach: `${FEATURES}/board/reach.ts` },
    ]);
    expect(of(`${FEATURES}/inbox/Inbox.tsx`)).toEqual([{ folder: `${FEATURES}/inbox`, reach: null }]);
    expect(of('desktop/electron-main/store/db.ts')).toEqual([]);
  });
});

describe('ashlar rehearse, the blocks Ashlar fills', () => {
  it('makes each reach script a flow covering its feature, in Rehearse’s manifest and flow schemas', () => {
    const config = project(files, CONFIG);
    const fill = rehearseFill(config);
    expect(fill.manifest).toEqual({
      version: 1,
      scenarios: { flows: [{ path: `${FEATURES}/board/reach.ts`, covers: [`${FEATURES}/board/**`] }] },
    });
    expect(fill.missing).toEqual([`${FEATURES}/inbox`]);
    valid('manifest', fill.manifest);
    for (const { flow } of fill.flows) valid('flow', flow);
    expect(fill.flows.map(({ flow }) => flow.steps.length)).toEqual([3]);
  });

  it('leaves out a feature whose folder name Rehearse would read as a glob', () => {
    const config = project(
      {
        ...files,
        [`${FEATURES}/[draft]/reach.ts`]:
          "export default { name: 'Draft', steps: [{ snapshot: 'Draft' }] };\n",
      },
      CONFIG,
    );
    const fill = rehearseFill(config);
    expect(fill.missing).toEqual([`${FEATURES}/[draft]`, `${FEATURES}/inbox`]);
    expect(fill.flows.map(({ file }) => file)).toEqual([`${FEATURES}/board/reach.ts`]);
  });
});
