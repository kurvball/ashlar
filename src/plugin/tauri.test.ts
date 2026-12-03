import { project, testRule } from '../test/scratch.ts';
import { placeOf } from '../layout.ts';
import { clientOnly, noCrossProcessImport, sharedIsPure } from './boundaries.ts';
import { describe, expect, it } from 'vitest';

const tauri = project(
  {
    'app/src/client/ideas.ts':
      "import { invoke } from '@tauri-apps/api/core';\nexport const ideas = () => invoke('ideas');\n",
    'app/src/features/ideas/List.tsx': 'export const List = () => null;\n',
    'app/shared/idea.ts': 'export type Idea = { id: string };\n',
  },
  { include: ['app'], apps: [{ root: 'app', stack: 'tauri', main: [], shared: ['shared'] }] },
);

testRule('client-only', clientOnly, tauri, {
  valid: [
    {
      name: 'a feature reads ideas through the client',
      file: 'app/src/features/ideas/Board.tsx',
      code: "import { ideas } from '../../client/ideas.ts';\nexport const Board = () => ideas;\n",
    },
    {
      name: 'the client calls the Rust side',
      file: 'app/src/client/store.ts',
      code: "import { invoke } from '@tauri-apps/api/core';\nexport const store = () => invoke('store');\n",
    },
  ],
  invalid: [
    {
      name: 'a feature called the Rust side itself through @tauri-apps/api',
      file: 'app/src/features/ideas/Board.tsx',
      code: "import { invoke } from '@tauri-apps/api/core';\nexport const Board = () => invoke('ideas');\n",
    },
    {
      name: 'a feature opened a file through a Tauri plugin',
      file: 'app/src/features/ideas/Open.tsx',
      code: "import { open } from '@tauri-apps/plugin-dialog';\nexport const Open = () => open();\n",
    },
  ],
});

testRule('shared-is-pure', sharedIsPure, tauri, {
  valid: [
    {
      name: 'shared/ holds a type',
      file: 'app/shared/row.ts',
      code: 'export type Row = { id: string };\n',
    },
  ],
  invalid: [
    {
      name: 'shared/ reached the Rust side through @tauri-apps/api',
      file: 'app/shared/ideas.ts',
      code: "import { invoke } from '@tauri-apps/api/core';\nexport const ideas = () => invoke('ideas');\n",
    },
  ],
});

const api = project(
  {
    'api/src/routes/ideas/index.ts': 'export const ideas = 1;\n',
    'api/src/routes/ideas/list.ts': 'export const list = 1;\n',
  },
  {
    include: ['api'],
    apps: [{ root: 'api', stack: 'web', main: ['src'], renderer: [], areas: ['src/routes/*'] }],
  },
);

describe('an API with no renderer', () => {
  it('places its files in the main process, in no role, in their route area', () => {
    expect(placeOf('api/src/routes/ideas/list.ts', api.apps)).toMatchObject({
      process: 'main',
      role: null,
      unit: 'api/src/routes/ideas',
    });
  });
});

testRule('no-cross-process-import', noCrossProcessImport, api, {
  valid: [
    {
      name: 'a route imports another area of the same process',
      file: 'api/src/routes/health/index.ts',
      code: "import { ideas } from '../ideas/index.ts';\nexport const health = ideas;\n",
    },
  ],
  invalid: [],
});
