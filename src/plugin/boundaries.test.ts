import { project, testRule } from '../test/scratch.ts';
import { clientOnly, noCrossProcessImport, publicApiOnly, sharedIsPure } from './boundaries.ts';

const app = project({
  'desktop/src/services/reads/taskWords.ts': 'export const taskWholeTitle = () => "";\n',
  'desktop/src/services/reads/index.ts': 'export * from "./taskWords.ts";\n',
  'desktop/src/services/core/index.ts': 'export type CommandResult = { ok: boolean };\n',
  'desktop/src/services/git/host.ts': 'export const DEFAULT_MARKER = "m";\n',
  'desktop/src/services/git/index.ts': 'export * from "./host.ts";\n',
  'desktop/src/renderer/documentKey.ts': 'export const documentKey = () => "";\n',
  'desktop/src/renderer/bridge.ts': 'export interface BridgeClient { command(): void }\n',
  'desktop/src/renderer/shell/keys.ts': 'export const keys = [];\n',
  'desktop/shared/rows.ts': 'export type Row = { id: string };\n',
  'desktop/electron-main/store/index.ts': 'export type TaskKind = "fix";\n',
  'desktop/electron-renderer/main.tsx': 'export const start = () => {};\n',
  'desktop/electron-renderer/features/session/Head.tsx': 'export const Head = () => null;\n',
  'desktop/electron-renderer/features/session/index.ts': 'export * from "./Head.tsx";\n',
});

testRule('no-cross-process-import', noCrossProcessImport, app, {
  valid: [
    {
      name: 'the renderer reads the contract from shared/',
      file: 'desktop/electron-renderer/features/session/Thread.tsx',
      code: "import type { Row } from '../../../shared/rows.ts';\n",
    },
    {
      name: 'the main process reads the contract from shared/',
      file: 'desktop/electron-main/store/rows.ts',
      code: "export type { Row } from '../../shared/rows.ts';\n",
    },
  ],
  invalid: [
    {
      name: "the renderer's subjects.tsx imported taskWords from the services at runtime",
      file: 'desktop/src/renderer/shell/subjects.tsx',
      code: "import { taskWholeTitle } from '../../services/reads/taskWords.js';\n",
    },
    {
      name: "the renderer's bridge.ts imported the services' types: not even types cross",
      file: 'desktop/src/renderer/bridge.ts',
      code: "import type { CommandResult } from '../services/core/index.js';\n",
    },
    {
      name: "the services' documents test imported the renderer's documentKey",
      file: 'desktop/src/services/sync/documents.test.ts',
      code: "import { documentKey } from '../../renderer/documentKey.ts';\n",
    },
    {
      name: 'the main process loading the renderer after the move',
      file: 'desktop/electron-main/window/load.ts',
      code: "const page = import('../../electron-renderer/main.tsx');\n",
    },
  ],
});

testRule('shared-is-pure', sharedIsPure, app, {
  valid: [
    {
      name: 'types and pure functions',
      file: 'desktop/shared/words.ts',
      code: "import type { Row } from './rows.ts';\nexport const title = (row: Row, document: { name: string }) => `${row.id} ${document.name}`;\n",
    },
    {
      name: 'a constant computed from pure functions',
      file: 'desktop/shared/kinds.ts',
      code: "export const KINDS = new Set(['path', 'fix', 'spike']);\n",
    },
    {
      name: "taskWords' test moved beside it, reading the services' fixtures",
      file: 'desktop/shared/reads/taskWords.test.ts',
      code: "import { describe, it } from 'vitest';\nimport { tempDataDir } from '../../test/support/index.js';\nimport type { Task } from '../../electron-main/reads/index.js';\ndescribe('words', () => it('reads', () => void tempDataDir));\nexport type { Task };\n",
    },
  ],
  invalid: [
    {
      name: "taskWords moved to shared/ while it still imported the store's types",
      file: 'desktop/shared/taskWords.ts',
      code: "import type { TaskKind } from '../electron-main/store/index.ts';\nexport const word = (kind: TaskKind) => kind;\n",
    },
    {
      name: 'a word that reads a path through node:',
      file: 'desktop/shared/paths.ts',
      code: "import { basename } from 'node:path';\nexport const name = (path: string) => basename(path);\n",
    },
    {
      name: 'a hook in shared/',
      file: 'desktop/shared/useRow.ts',
      code: "import { useState } from 'react';\nexport const useRow = () => useState(0);\n",
    },
    {
      name: 'a theme read from the window',
      file: 'desktop/shared/theme.ts',
      code: "export const dark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;\n",
    },
    {
      name: 'a registration that runs on import',
      file: 'desktop/shared/register.ts',
      code: 'const kinds: string[] = [];\nkinds.push("path");\nexport { kinds };\n',
    },
  ],
});

testRule('public-api-only', publicApiOnly, app, {
  valid: [
    {
      name: 'another area through its index',
      file: 'desktop/src/services/gates/phaseGate.ts',
      code: "import { DEFAULT_MARKER } from '../git/index.js';\n",
    },
    {
      name: 'another area through its folder',
      file: 'desktop/src/services/gates/view.ts',
      code: "import { DEFAULT_MARKER } from '../git';\n",
    },
    {
      name: "an area's own files",
      file: 'desktop/src/services/git/remote.ts',
      code: "import { DEFAULT_MARKER } from './host.ts';\n",
    },
    {
      name: 'another feature through its index',
      file: 'desktop/electron-renderer/features/sidebar/Row.tsx',
      code: "import { Head } from '../session/index.ts';\n",
    },
  ],
  invalid: [
    {
      name: "the phase gate reached past git's index for its host",
      file: 'desktop/src/services/gates/phaseGate.ts',
      code: "import { DEFAULT_MARKER, type GitHost } from '../git/host.js';\n",
    },
    {
      name: "a screen reached into the shell's keys",
      file: 'desktop/src/renderer/screens/PathScreen.tsx',
      code: "import { keys } from '../shell/keys.ts';\n",
    },
    {
      name: "a feature reached into another feature's file",
      file: 'desktop/electron-renderer/features/sidebar/Row.tsx',
      code: "import { Head } from '../session/Head.tsx';\n",
    },
    {
      name: 'a test outside the area reached into it',
      file: 'desktop/test/support/fakes.ts',
      code: "export { taskWholeTitle } from '../../src/services/reads/taskWords.ts';\n",
    },
  ],
});

testRule('client-only', clientOnly, app, {
  valid: [
    {
      name: 'the client talks to the bridge',
      file: 'desktop/electron-renderer/client/bridge.ts',
      code: 'export const command = (name: string) => window.api.command(name);\n',
    },
    {
      name: "a feature's test fakes the bridge",
      file: 'desktop/electron-renderer/features/session/Head.test.tsx',
      code: 'window.api = { command: () => {} };\n',
    },
    {
      name: 'a feature with its own value named api',
      file: 'desktop/electron-renderer/features/session/Header.tsx',
      code: "const api = { name: 'Notes' };\nexport const title = api.name;\n",
    },
  ],
  invalid: [
    {
      name: "the shell's keys listened to the bridge's menu",
      file: 'desktop/src/renderer/shell/keys.ts',
      code: "const stop = window.api?.onMenu?.((command: string) => command === 'close-document');\n",
    },
    {
      name: "the shell's workspace took the bridge's client",
      file: 'desktop/src/renderer/shell/workspace.tsx',
      code: "import type { BridgeClient } from '../bridge.ts';\n",
    },
    {
      name: 'a primitive reaching for Electron',
      file: 'desktop/electron-renderer/primitives/useMenu.ts',
      code: "import { ipcRenderer } from 'electron';\n",
    },
    {
      name: 'a feature reached the bridge through a cast of the window',
      file: 'desktop/electron-renderer/features/session/Header.tsx',
      code: 'export const bridge = (window as unknown as { api: unknown }).api;\n',
    },
    {
      name: 'a feature reached the bridge through a non-null window',
      file: 'desktop/electron-renderer/features/session/Header.tsx',
      code: 'export const bridge = (window!).api;\n',
    },
    {
      name: 'a feature reached the bridge by its key',
      file: 'desktop/electron-renderer/features/session/Header.tsx',
      code: "export const bridge = window['api'];\n",
    },
  ],
});

const FETCH_IN_A_FEATURE = {
  file: 'web/client/features/cart/Cart.tsx',
  code: "export const load = () => fetch('/api/cart');\n",
};

testRule(
  'client-only',
  clientOnly,
  project({}, { include: ['web'], apps: [{ root: 'web', stack: 'web' }] }),
  {
    valid: [{ name: 'a web app names no bridge, so its fetch is not watched', ...FETCH_IN_A_FEATURE }],
    invalid: [],
  },
);

testRule(
  'client-only',
  clientOnly,
  project({}, { include: ['web'], apps: [{ root: 'web', stack: 'web', bridge: { global: 'fetch' } }] }),
  {
    valid: [
      {
        name: 'the client calls its server with fetch',
        file: 'web/client/client/api.ts',
        code: "export const cart = () => fetch('/api/cart');\n",
      },
    ],
    invalid: [{ name: 'a feature called its server with fetch', ...FETCH_IN_A_FEATURE }],
  },
);
