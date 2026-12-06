import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { affected } from './affected.ts';
import type { AppConfig } from './layout.ts';
import { committed, git, project, write } from './test/scratch.ts';

const files = {
  'desktop/tsconfig.json':
    '{\n  // the services by their alias\n  "compilerOptions": { "paths": { "@services/*": ["src/services/*"] } },\n}\n',
  'desktop/src/services/store/db.ts': 'export const db = 1;\n',
  'desktop/src/services/store/index.ts': 'export * from "./db.ts";\n',
  'desktop/src/services/store/db.test.ts': 'import { db } from "./db.js";\nexport const seen = db;\n',
  'desktop/src/services/paths/plan.ts': 'import { db } from "../store/index.ts";\nexport const plan = db;\n',
  'desktop/src/services/paths/plan.test.ts': 'import { plan } from "./plan.ts";\nexport const seen = plan;\n',
  'desktop/src/services/tasks/task.test.ts': 'export const seen = 1;\n',
  'desktop/test/ui/flow.test.ts':
    'import { plan } from "@services/paths/plan.ts";\nexport const seen = plan;\n',
  'packages/ui/package.json': JSON.stringify({
    name: '@acme/ui',
    exports: { './button': './src/button.tsx' },
  }),
  'packages/ui/src/button.tsx': 'export const Button = () => null;\n',
  'desktop/src/renderer/shell/Bar.tsx':
    'import { Button } from "@acme/ui/button";\nexport const Bar = Button;\n',
  'desktop/src/renderer/shell/Bar.test.tsx': 'import { Bar } from "./Bar.tsx";\nexport const seen = Bar;\n',
};

describe('ashlar affected', () => {
  it('lists every test that reaches a changed file through the graph', () => {
    const config = project(files);
    const report = affected(config, { files: ['desktop/src/services/store/db.ts'], cwd: config.root });
    expect(report.tests).toEqual([
      'desktop/src/services/paths/plan.test.ts',
      'desktop/src/services/store/db.test.ts',
      'desktop/test/ui/flow.test.ts',
    ]);
    expect(report.unreached).toEqual([]);
  });

  it("follows a workspace package's exports into the app, and the app's build to its screens", () => {
    const config = project(files);
    expect(affected(config, { files: ['packages/ui/src/button.tsx'], cwd: config.root }).tests).toEqual([
      'desktop/src/renderer/shell/Bar.test.tsx',
      'desktop/test/ui/flow.test.ts',
    ]);
  });

  it('lists a changed test itself, and names the files no test reaches', () => {
    const config = project({ ...files, 'desktop/README.md': 'The desktop app.\n' });
    const report = affected(config, {
      files: ['desktop/src/services/tasks/task.test.ts', 'desktop/README.md'],
      cwd: config.root,
    });
    expect(report.tests).toEqual(['desktop/src/services/tasks/task.test.ts']);
    expect(report.unreached).toEqual(['desktop/README.md']);
  });

  it('reads the changed files since a ref from git, new files included', () => {
    const config = project(files);
    committed(config.root);
    write(config.root, {
      'desktop/src/services/paths/plan.ts':
        'import { db } from "../store/index.ts";\nexport const plan = db + 1;\n',
      'desktop/src/services/paths/phase.test.ts':
        'import { plan } from "./plan.ts";\nexport const seen = plan;\n',
    });
    const report = affected(config, { files: [], since: 'main', cwd: config.root });
    expect(report.changed).toEqual([
      'desktop/src/services/paths/phase.test.ts',
      'desktop/src/services/paths/plan.ts',
    ]);
    expect(report.tests).toEqual([
      'desktop/src/services/paths/phase.test.ts',
      'desktop/src/services/paths/plan.test.ts',
      'desktop/test/ui/flow.test.ts',
    ]);
  });

  it('lists the tests that imported a deleted file, from the files at HEAD or the ref', () => {
    const config = project(kit);
    committed(config.root);
    rmSync(join(config.root, 'packages/kit/src/old.ts'));
    rmSync(join(config.root, 'packages/kit/src/old.css'));
    write(config.root, {
      'packages/kit/src/use.ts': 'export const use = 1;\n',
      'packages/kit/src/kit.css': ':root { --ink: #111; }\n',
    });
    const named = affected(config, { files: ['packages/kit/src/old.ts'], cwd: config.root });
    expect(named.tests).toEqual(['packages/kit/src/use.test.ts']);
    expect(named.deleted).toEqual(['packages/kit/src/old.ts']);
    expect(named.unreached).toEqual([]);
    const since = affected(config, { files: [], since: 'main', cwd: config.root });
    expect(since.changed).toEqual([
      'packages/kit/src/kit.css',
      'packages/kit/src/old.css',
      'packages/kit/src/old.ts',
      'packages/kit/src/use.ts',
    ]);
    expect(since.tests).toEqual(['packages/kit/src/kit.test.ts', 'packages/kit/src/use.test.ts']);
    expect(since.deleted).toEqual(['packages/kit/src/old.css', 'packages/kit/src/old.ts']);
    expect(since.unreached).toEqual([]);
  });

  it('reads a deleted file and the changes from git when include names the root', () => {
    const config = project(
      {
        'src/old.ts': 'export const old = 1;\n',
        'src/use.ts': 'import { old } from "./old.ts";\nexport const use = old;\n',
        'src/use.test.ts': 'import { use } from "./use.ts";\nexport const seen = use;\n',
      },
      { include: ['.'] },
    );
    committed(config.root);
    rmSync(join(config.root, 'src/old.ts'));
    write(config.root, { 'src/use.ts': 'export const use = 1;\n' });
    expect(affected(config, { files: ['src/old.ts'], cwd: config.root })).toMatchObject({
      tests: ['src/use.test.ts'],
      deleted: ['src/old.ts'],
    });
    expect(affected(config, { files: [], since: 'main', cwd: config.root }).changed).toEqual([
      'src/old.ts',
      'src/use.ts',
    ]);
  });

  it('follows CSS imports and workspace packages, and reads a root file named in any script, when include names the root', () => {
    const config = project(
      {
        'résumé.md': '# Résumé\n',
        'src/a.css': ':root { --ink: #111; }\n',
        'src/b.css': '@import "./a.css";\n',
        'src/style.test.ts': 'import "./b.css";\nexport const seen = 1;\n',
        'sub/pkg/package.json': JSON.stringify({ name: '@acme/ui', exports: { '.': './src/index.ts' } }),
        'sub/pkg/src/index.ts': 'export const ui = 1;\n',
        'sub/pkg/src/gone.ts': 'export const gone = 1;\n',
        'src/ui.test.ts': 'import { ui } from "@acme/ui";\nexport const seen = ui;\n',
      },
      { include: ['.'] },
    );
    committed(config.root);
    expect(affected(config, { files: ['src/a.css'], cwd: config.root }).tests).toEqual(['src/style.test.ts']);
    expect(affected(config, { files: ['sub/pkg/src/index.ts'], cwd: config.root }).tests).toEqual([
      'src/ui.test.ts',
    ]);
    rmSync(join(config.root, 'sub/pkg/src/gone.ts'));
    expect(affected(config, { files: ['sub/pkg/src/gone.ts'], cwd: config.root }).deleted).toEqual([
      'sub/pkg/src/gone.ts',
    ]);
  });

  it('reports a deleted test apart, and never as a file no test reaches', () => {
    const config = project(kit);
    committed(config.root);
    rmSync(join(config.root, 'packages/kit/src/use.test.ts'));
    const report = affected(config, { files: [], since: 'main', cwd: config.root });
    expect(report).toMatchObject({
      changed: ['packages/kit/src/use.test.ts'],
      deleted: ['packages/kit/src/use.test.ts'],
      tests: [],
      unreached: [],
    });
  });

  it('reads the files at the base only for a deleted file under the folders it checks', () => {
    const config = project({ ...kit, 'docs/old.md': 'Gone.\n' });
    committed(config.root);
    const blob = git(config.root, 'rev-parse', 'HEAD:packages/kit/src/use.ts').trim();
    rmSync(join(config.root, '.git', 'objects', blob.slice(0, 2), blob.slice(2)));
    rmSync(join(config.root, 'docs/old.md'));
    rmSync(join(config.root, 'packages/kit/src/old.ts'));
    expect(affected(config, { files: ['docs/old.md'], cwd: config.root })).toMatchObject({
      deleted: ['docs/old.md'],
      tests: [],
      unreached: [],
    });
    expect(() => affected(config, { files: ['packages/kit/src/old.ts'], cwd: config.root })).toThrow(
      "git couldn't read the files at HEAD",
    );
  });
});

const kit = {
  'packages/kit/package.json': JSON.stringify({ name: '@acme/kit', exports: { '.': './src/use.ts' } }),
  'packages/kit/src/old.ts': 'export const old = 1;\n',
  'packages/kit/src/use.ts': 'import { old } from "./old.ts";\nexport const use = old;\n',
  'packages/kit/src/use.test.ts': 'import { use } from "./use.ts";\nexport const seen = use;\n',
  'packages/kit/src/old.css': ':root { --ink: #000; }\n',
  'packages/kit/src/kit.css': "@import './old.css';\n",
  'packages/kit/src/kit.test.ts': 'import "./kit.css";\nexport const seen = 1;\n',
};

const styled = {
  'packages/ui/package.json': JSON.stringify({
    name: '@acme/ui',
    exports: { './styles.css': './src/styles.css' },
  }),
  'packages/ui/src/styles.css': [
    "/* @import './old.css'; */",
    "@import 'tailwindcss';",
    "@import url('./tokens.css') layer(theme);",
    "@source './components';",
    "@source '../lib/**/*.{ts,tsx}';",
    "@source not './legacy';",
    "@source inline('underline');",
    '',
  ].join('\n'),
  'packages/ui/src/tokens.css': ':root { --ink: #111; }\n',
  'packages/ui/src/old.css': ':root { --ink: #000; }\n',
  'packages/ui/src/components/card.tsx': 'export const Card = () => null;\n',
  'packages/ui/src/components/card.css': '.card { color: red; }\n',
  'packages/ui/src/components/card.test.ts': 'export const seen = 1;\n',
  'packages/ui/src/legacy/old.tsx': 'export const Old = () => null;\n',
  'packages/ui/lib/tone.ts': 'export const tone = 1;\n',
  'packages/ui/lib/notes.md': 'Tones.\n',
  'packages/ui/src/look.test.ts': 'import "./styles.css";\nexport const seen = 1;\n',
};

describe('ashlar affected, through stylesheets', () => {
  const reached = (file: string) => {
    const config = project(styled);
    return affected(config, { files: [file], cwd: config.root });
  };

  it("follows a stylesheet's @import, in quotes or url()", () => {
    expect(reached('packages/ui/src/tokens.css').tests).toEqual(['packages/ui/src/look.test.ts']);
  });

  it("follows @source to the folders and globs Tailwind reads a stylesheet's classes from", () => {
    expect(reached('packages/ui/src/components/card.tsx').tests).toEqual(['packages/ui/src/look.test.ts']);
    expect(reached('packages/ui/lib/tone.ts').tests).toEqual(['packages/ui/src/look.test.ts']);
  });

  it('leaves out what a stylesheet only names in a comment, excludes, or matches no glob', () => {
    expect(reached('packages/ui/src/old.css').unreached).toEqual(['packages/ui/src/old.css']);
    expect(reached('packages/ui/src/legacy/old.tsx').unreached).toEqual(['packages/ui/src/legacy/old.tsx']);
    expect(reached('packages/ui/lib/notes.md').unreached).toEqual(['packages/ui/lib/notes.md']);
  });

  it('follows @source from neither a stylesheet, which Tailwind never reads, nor a test, which no build takes in', () => {
    expect(reached('packages/ui/src/components/card.css').unreached).toEqual([
      'packages/ui/src/components/card.css',
    ]);
    expect(reached('packages/ui/src/components/card.test.ts').tests).toEqual([
      'packages/ui/src/components/card.test.ts',
    ]);
  });
});

const electron = {
  'packages/ui/package.json': JSON.stringify({
    name: '@acme/ui',
    exports: { './styles.css': './src/styles.css' },
  }),
  'packages/ui/src/styles.css': "@import './tokens.css';\n",
  'packages/ui/src/tokens.css': ':root { --ink: #111; }\n',
  'desktop/electron-renderer/theme/styles.css': "@import '@acme/ui/styles.css';\n@source '../';\n",
  'desktop/electron-renderer/main.tsx': 'import "./theme/styles.css";\nexport const main = 1;\n',
  'desktop/electron-renderer/features/sidebar/Row.tsx': 'export const Row = () => null;\n',
  'desktop/electron-renderer/features/sidebar/Row.test.tsx':
    'import { Row } from "./Row.tsx";\nexport const seen = Row;\n',
  'desktop/electron-main/window/window.ts': 'export const open = 1;\n',
  'desktop/electron-main/window/window.electron.test.ts': 'export const seen = 1;\n',
  'desktop/electron-main/store/db.ts': 'export const db = 1;\n',
  'desktop/electron-main/store/db.test.ts': 'import { db } from "./db.ts";\nexport const seen = db;\n',
  'desktop/shared/words.ts': 'export const words = 1;\n',
  'desktop/test/ui/frame.test.ts': 'export const seen = 1;\n',
  'desktop/vite.renderer.config.ts': 'export default {};\n',
};

const SCREENS = ['desktop/electron-main/window/window.electron.test.ts', 'desktop/test/ui/frame.test.ts'];

const ELECTRON: AppConfig = {
  root: 'desktop',
  stack: 'electron',
  builds: [
    {
      tests: ['test/ui/**/*.test.ts', 'electron-main/**/*.electron.test.ts'],
      reach: ['electron-main', 'electron-renderer'],
    },
  ],
};

describe('ashlar affected, through a build', () => {
  it('lists the UI and Electron tests for a change under electron-renderer/ or electron-main/', () => {
    const config = project(electron, { include: ['desktop', 'packages'], apps: [ELECTRON] });
    const of = (file: string) => affected(config, { files: [file], cwd: config.root }).tests;
    expect(of('desktop/electron-renderer/features/sidebar/Row.tsx')).toEqual([
      'desktop/electron-main/window/window.electron.test.ts',
      'desktop/electron-renderer/features/sidebar/Row.test.tsx',
      'desktop/test/ui/frame.test.ts',
    ]);
    expect(of('desktop/electron-main/store/db.ts')).toEqual([
      'desktop/electron-main/store/db.test.ts',
      ...SCREENS,
    ]);
    expect(of('packages/ui/src/tokens.css')).toEqual(SCREENS);
  });

  it("leaves a build's tests out for a change the build doesn't take in", () => {
    const config = project(electron, { include: ['desktop', 'packages'], apps: [ELECTRON] });
    const of = (file: string) => affected(config, { files: [file], cwd: config.root });
    expect(of('desktop/electron-main/store/db.test.ts').tests).toEqual([
      'desktop/electron-main/store/db.test.ts',
    ]);
    expect(of('desktop/electron-renderer/features/sidebar/Row.test.tsx').tests).toEqual([
      'desktop/electron-renderer/features/sidebar/Row.test.tsx',
    ]);
    expect(of('desktop/shared/words.ts').unreached).toEqual(['desktop/shared/words.ts']);
    expect(of('desktop/vite.renderer.config.ts').unreached).toEqual(['desktop/vite.renderer.config.ts']);
  });

  it('takes which tests reach which files through a build from ashlar.config.ts', () => {
    const config = project(electron, {
      include: ['desktop', 'packages'],
      apps: [
        {
          ...ELECTRON,
          builds: [
            { tests: ['test/ui/**/*.test.ts'], reach: ['electron-renderer', 'vite.renderer.config.ts'] },
          ],
        },
      ],
    });
    const of = (file: string) => affected(config, { files: [file], cwd: config.root });
    expect(of('desktop/vite.renderer.config.ts').tests).toEqual(['desktop/test/ui/frame.test.ts']);
    expect(of('desktop/electron-main/window/window.ts').unreached).toEqual([
      'desktop/electron-main/window/window.ts',
    ]);
  });
});

const setUp = {
  ...electron,
  'packages/ui/src/styles.css': "@import './tokens.css';\n@source './';\n",
  'packages/ui/src/button.tsx': 'export const Button = () => null;\n',
  'packages/ui/src/button.test.tsx': 'import { Button } from "./button.tsx";\nexport const seen = Button;\n',
  'packages/ui/src/test/setup.ts': 'import "../styles.css";\n',
  'desktop/electron-renderer/theme/styles.css':
    "@import '@acme/ui/styles.css';\n@import './brand.css';\n@source '../';\n",
  'desktop/electron-renderer/theme/brand.css': ':root { --ink: #222; }\n',
  'desktop/electron-renderer/theme/motion.test.tsx': 'export const seen = 1;\n',
  'desktop/electron-renderer/theme/theme.test.ts': 'export const seen = 1;\n',
  'desktop/electron-renderer/primitives/test/styles.css':
    "@import '../../theme/styles.css';\n@source '../';\n",
  'desktop/electron-renderer/primitives/test/setup.ts':
    'import "./styles.css";\nimport { page } from "./page.ts";\nexport const ready = page;\n',
  'desktop/electron-renderer/primitives/test/page.ts':
    'import { dom } from "./dom.ts";\nexport const page = dom;\n',
  'desktop/electron-renderer/primitives/test/dom.ts': 'export const dom = 1;\n',
};

const SETUPS = {
  include: ['desktop', 'packages'],
  setups: [{ files: ['packages/ui/src/test/setup.ts'], tests: ['packages/ui/src/**/*.test.{ts,tsx}'] }],
  apps: [
    {
      ...ELECTRON,
      setups: [
        {
          files: ['electron-renderer/primitives/test/setup.ts'],
          tests: ['electron-renderer/**/*.test.{ts,tsx}'],
          exclude: ['electron-renderer/theme/*.test.ts'],
        },
      ],
    },
  ],
};

const SET_UP = [
  'desktop/electron-renderer/features/sidebar/Row.test.tsx',
  'desktop/electron-renderer/theme/motion.test.tsx',
];

const RENDERER = [
  'desktop/electron-main/window/window.electron.test.ts',
  'desktop/electron-renderer/features/sidebar/Row.test.tsx',
  'desktop/electron-renderer/theme/motion.test.tsx',
  'desktop/test/ui/frame.test.ts',
];

describe('ashlar affected, through a setup file', () => {
  const of = (file: string) => {
    const config = project(setUp, SETUPS);
    return affected(config, { files: [file], cwd: config.root }).tests;
  };

  it('lists the tests a setup file sets up when a change reaches it, as a stylesheet it loads', () => {
    expect(of('desktop/electron-renderer/theme/brand.css')).toEqual(RENDERER);
    expect(of('desktop/electron-renderer/theme/styles.css')).toEqual(RENDERER);
    expect(of('packages/ui/src/tokens.css')).toEqual([...RENDERER, 'packages/ui/src/button.test.tsx']);
  });

  it("lists only the setup's tests for the setup file and what it imports, which no build takes in", () => {
    expect(of('desktop/electron-renderer/primitives/test/setup.ts')).toEqual(SET_UP);
    expect(of('desktop/electron-renderer/primitives/test/dom.ts')).toEqual(SET_UP);
  });

  it('keeps a file a stylesheet only reads classes from (@source) to its own tests and the builds', () => {
    expect(of('desktop/electron-renderer/features/sidebar/Row.tsx')).toEqual([
      'desktop/electron-main/window/window.electron.test.ts',
      'desktop/electron-renderer/features/sidebar/Row.test.tsx',
      'desktop/test/ui/frame.test.ts',
    ]);
    expect(of('packages/ui/src/button.tsx')).toEqual([
      'desktop/electron-main/window/window.electron.test.ts',
      'desktop/test/ui/frame.test.ts',
      'packages/ui/src/button.test.tsx',
    ]);
  });
});

const helped = {
  ...setUp,
  'package.json': '{}\n',
  'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
  'desktop/electron-renderer/features/sidebar/test/world.ts': 'export const world = 1;\n',
  'desktop/electron-renderer/features/sidebar/Row.test.tsx':
    'import { Row } from "./Row.tsx";\nimport { world } from "./test/world.ts";\nexport const seen = [Row, world];\n',
  'desktop/electron-renderer/theme/theme.test.ts': [
    'import css from "./brand.css?raw";',
    'import plain from "./plain.css?inline";',
    'import tokens from "../../../packages/ui/src/tokens.css?url";',
    'export const seen = [css, plain, tokens];',
    '',
  ].join('\n'),
  'desktop/electron-renderer/theme/plain.css': ':root { --paper: #fff; }\n',
  'desktop/test/ui/build.ts': 'export default function setup() {}\n',
  'desktop/vitest.renderer.config.ts':
    'import vite from "./vite.renderer.config.ts";\nexport default vite;\n',
  'packages/ui/vitest.config.ts': 'export default {};\n',
};

const HELPED = {
  ...SETUPS,
  setups: [
    {
      files: ['packages/ui/src/test/setup.ts', 'packages/ui/vitest.config.ts'],
      tests: ['packages/ui/src/**/*.test.{ts,tsx}'],
    },
  ],
  apps: [
    {
      ...ELECTRON,
      builds: [
        {
          tests: ['test/ui/**/*.test.ts'],
          reach: [
            'electron-main',
            'electron-renderer',
            'test/ui/build.ts',
            '../package.json',
            '../pnpm-lock.yaml',
          ],
        },
      ],
      setups: [
        {
          files: ['electron-renderer/primitives/test/setup.ts', 'vitest.renderer.config.ts'],
          tests: ['electron-renderer/**/*.test.{ts,tsx}'],
          exclude: ['electron-renderer/theme/*.test.ts'],
        },
      ],
    },
  ],
};

describe('ashlar affected, for test helpers, configs and the root', () => {
  const of = (file: string) => {
    const config = project(helped, HELPED);
    return affected(config, { files: [file], cwd: config.root }).tests;
  };

  it('keeps a file under a test folder to the tests that use it: no build takes it in, no stylesheet reads it', () => {
    expect(of('desktop/electron-renderer/features/sidebar/test/world.ts')).toEqual([
      'desktop/electron-renderer/features/sidebar/Row.test.tsx',
    ]);
  });

  it('lets a build take in a helper it names', () => {
    expect(of('desktop/test/ui/build.ts')).toEqual(['desktop/test/ui/frame.test.ts']);
  });

  it("lists a setup's tests for the Vitest config that sets them up, and for what the config imports", () => {
    expect(of('desktop/vitest.renderer.config.ts')).toEqual(SET_UP);
    expect(of('desktop/vite.renderer.config.ts')).toEqual(SET_UP);
    expect(of('packages/ui/vitest.config.ts')).toEqual(['packages/ui/src/button.test.tsx']);
  });

  it("lists a build's tests for the root's package.json and lockfile, when the build names them", () => {
    expect(of('package.json')).toEqual(['desktop/test/ui/frame.test.ts']);
    expect(of('pnpm-lock.yaml')).toEqual(['desktop/test/ui/frame.test.ts']);
  });

  it("follows each import with Vite's query (?raw, ?inline, ?url) to its own file", () => {
    const theme = 'desktop/electron-renderer/theme/theme.test.ts';
    const frame = 'desktop/test/ui/frame.test.ts';
    expect(of('desktop/electron-renderer/theme/brand.css')).toEqual([...SET_UP, theme, frame]);
    expect(of('desktop/electron-renderer/theme/plain.css')).toEqual([theme, frame]);
    expect(of('packages/ui/src/tokens.css')).toEqual([
      ...SET_UP,
      theme,
      frame,
      'packages/ui/src/button.test.tsx',
    ]);
  });
});
