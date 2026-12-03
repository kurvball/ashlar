import { project, testRule } from '../test/scratch.ts';
import { namedOnlyIn } from './names.ts';

const message = 'Only electron-main/projects/detect/ names a framework: read the project contract instead.';

const app = project(
  {},
  {
    include: ['desktop'],
    apps: [{ root: 'desktop', stack: 'electron' }],
    confined: [
      {
        words: ['ashlar'],
        only: ['desktop/electron-main/projects/detect', 'desktop/shared/reads/stones.ts'],
        within: ['desktop/electron-main', 'desktop/electron-renderer', 'desktop/shared'],
        message,
      },
    ],
  },
);

testRule('named-only-in', namedOnlyIn, app, {
  valid: [
    {
      name: 'detection names the framework by its config',
      file: 'desktop/electron-main/projects/detect/parts.ts',
      code: "export const FRAMEWORK_CONFIGS = ['ashlar.config.ts'];\n",
    },
    {
      name: 'a feature imports the framework’s types for its own build',
      file: 'desktop/electron-renderer/features/sidebar/reach.ts',
      code: "import type { ReachScript } from '@kurvball/ashlar/reach';\nexport default { name: 'Sidebar', steps: [] } satisfies ReachScript;\n",
    },
    {
      name: 'a stone the config lets keep its name',
      file: 'desktop/shared/reads/stones.ts',
      code: "export const STONES = ['marble', 'ashlar'];\n",
    },
    {
      name: 'a test names the framework of its fixture',
      file: 'desktop/electron-main/projects/land.test.ts',
      code: "export const config = 'ashlar.config.ts';\n",
    },
    {
      name: 'a test helper names it too',
      file: 'desktop/electron-renderer/client/test/notes.ts',
      code: "export const said = 'An app on Ashlar';\n",
    },
    {
      name: 'code outside the folders the config confines',
      file: 'desktop/drive/cli.ts',
      code: "export const map = 'ashlar map --json';\n",
    },
    {
      name: 'a word that only holds the name',
      file: 'desktop/shared/projects/words.ts',
      code: "export const stone = 'ashlars';\n",
    },
  ],
  invalid: [
    {
      name: 'the project words named the framework outside detection',
      file: 'desktop/shared/projects/words.ts',
      code: "export const FRAMEWORK_RULES_WORD = 'Ashlar';\n",
    },
    {
      name: 'a framework id kept in shared/',
      file: 'desktop/shared/projects/detect.ts',
      code: "export const FRAMEWORKS = ['ashlar'] as const;\n",
    },
    {
      name: 'its command in a template',
      file: 'desktop/electron-main/gates/itemGate.ts',
      code: 'export const run = (pm: string) => `${pm} exec ashlar affected`;\n',
    },
    {
      name: 'its words in a component',
      file: 'desktop/electron-renderer/features/add-project/Doc.tsx',
      code: 'export const Doc = () => <p>Ashlar’s rules stay off.</p>;\n',
    },
    {
      name: 'its command in a pattern',
      file: 'desktop/electron-renderer/features/add-project/parts.tsx',
      code: 'export const CODE = /ashlar (?:map --json|affected)/g;\n',
    },
  ],
});
