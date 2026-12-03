import { project, testRule } from '../test/scratch.ts';
import { maxLines, noComment, noDisable } from './text.ts';

const app = project({});

const lines = (count: number) =>
  Array.from({ length: count }, (_, at) => `export const line${at} = ${at};\n`).join('');

testRule('no-comment', noComment, app, {
  valid: [
    {
      name: "a test's name says what it proves",
      file: 'desktop/src/services/paths/planning.test.ts',
      code: "it('the Lead plans the path and says what it finds', () => {});\n",
    },
    {
      name: 'a triple-slash reference is a directive',
      file: 'desktop/src/renderer/env.d.ts',
      code: '/// <reference types="vite/client" />\n',
    },
    {
      name: 'a URL in a string',
      file: 'packages/ui/src/link.ts',
      code: "export const home = 'https://example.com';\n",
    },
  ],
  invalid: [
    {
      name: "a test's comment citing its decision",
      file: 'desktop/src/services/paths/planning.test.ts',
      code: "// The path's Lead plans it (Path 2, decision 131), and says what it finds in its conversation.\nit('plans', () => {});\n",
    },
    {
      name: 'a block of comment',
      file: 'desktop/src/services/machine/versions.ts',
      code: '/*\n * The versions the app knows.\n */\nexport const versions = [];\n',
    },
    {
      name: 'a comment in JSX',
      file: 'desktop/src/renderer/shell/Round.tsx',
      code: 'export const Round = () => <div>{/* the round */}</div>;\n',
    },
  ],
});

testRule('no-disable', noDisable, app, {
  valid: [
    {
      name: 'a comment that only mentions a rule',
      file: 'desktop/src/services/sessions/prompts.ts',
      code: '// The app never writes an eslint-disable for this.\nexport const x = 1;\n',
    },
  ],
  invalid: [
    {
      name: "the prompts' control characters let through by eslint-disable-next-line",
      file: 'desktop/src/services/sessions/prompts.ts',
      code: '// eslint-disable-next-line no-control-regex\nconst ESCAPES = /\\u001b\\[[0-9;?]*m/g;\n',
    },
    {
      name: "the tokens' test calling past the type with @ts-expect-error",
      file: 'packages/tokens/src/compile.test.ts',
      code: "// @ts-expect-error: not a token of the suite\ncompile('nope');\n",
    },
    { name: '@ts-ignore', file: 'desktop/src/main/start.ts', code: '// @ts-ignore\nstart();\n' },
    { name: '@ts-nocheck', file: 'desktop/src/main/start.ts', code: '// @ts-nocheck\nstart();\n' },
    {
      name: 'oxlint-disable-line',
      file: 'desktop/src/main/start.ts',
      code: 'start(); // oxlint-disable-line\n',
    },
  ],
});

testRule('max-lines', maxLines, app, {
  valid: [{ name: 'a file of 600 lines', file: 'desktop/src/services/cards/short.ts', code: lines(600) }],
  invalid: [
    {
      name: 'WaitCard grew to 2,265 lines: one line over is already too long',
      file: 'desktop/src/renderer/shell/WaitCard.tsx',
      code: lines(601),
    },
  ],
});
