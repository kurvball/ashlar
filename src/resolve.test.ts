import { describe, expect, it } from 'vitest';
import { makeResolver } from './resolve.ts';
import { scratch } from './test/scratch.ts';
import { readWorkspace } from './workspace.ts';

const root = scratch({
  'tsconfig.json': '{ "compilerOptions": { "strict": true } }\n',
  'desktop/tsconfig.json': [
    '{',
    '  "extends": "../tsconfig.json",',
    '  "compilerOptions": {',
    '    // the services, by their alias',
    '    "paths": { "@services/*": ["src/services/*"], "@words": ["src/shared/words.ts"], },',
    '  },',
    '}',
  ].join('\n'),
  'desktop/src/renderer/tsconfig.json': '{ "extends": "../../tsconfig.json" }\n',
  'desktop/src/services/store/db.ts': 'export const db = 1;\n',
  'desktop/src/services/store/index.ts': 'export * from "./db.ts";\n',
  'desktop/src/services/store/schema.sql': 'create table rows (id text);\n',
  'desktop/src/shared/words.ts': 'export const words = [];\n',
  'desktop/src/renderer/App.tsx': 'export const App = () => null;\n',
  'desktop/src/renderer/theme/brand.light.json': '{}\n',
  'packages/ui/package.json': JSON.stringify({
    name: '@acme/ui',
    exports: {
      '.': './src/index.ts',
      './button': './src/components/button.tsx',
      './styles.css': './src/styles.css',
    },
  }),
  'packages/ui/src/index.ts': 'export * from "./components/button.tsx";\n',
  'packages/ui/src/components/button.tsx': 'export const Button = () => null;\n',
  'packages/ui/src/styles.css': ':root {}\n',
  'packages/tokens/package.json': JSON.stringify({
    name: '@acme/tokens',
    exports: { '.': { types: './src/index.d.ts', import: './src/index.ts' }, './tokens/*': './tokens/*' },
  }),
  'packages/tokens/src/index.ts': 'export const tokens = {};\n',
  'packages/tokens/tokens/color.json': '{}\n',
});

const resolve = makeResolver(root, readWorkspace(root, ['desktop', 'packages'], new Set(['node_modules'])));

describe('a relative import', () => {
  it('finds the TypeScript file behind a .js specifier', () => {
    expect(resolve('desktop/src/services/paths/plan.ts', '../store/db.js')).toBe(
      'desktop/src/services/store/db.ts',
    );
  });

  it('finds a file without its extension, and a folder by its index', () => {
    expect(resolve('desktop/src/services/paths/plan.ts', '../store/db')).toBe(
      'desktop/src/services/store/db.ts',
    );
    expect(resolve('desktop/src/services/paths/plan.ts', '../store')).toBe(
      'desktop/src/services/store/index.ts',
    );
  });

  it('finds a .tsx file, a JSON file and a file asked for with a query', () => {
    expect(resolve('desktop/src/renderer/main.tsx', './App.js')).toBe('desktop/src/renderer/App.tsx');
    expect(resolve('desktop/src/renderer/main.tsx', './theme/brand.light.json')).toBe(
      'desktop/src/renderer/theme/brand.light.json',
    );
    expect(resolve('desktop/src/services/store/migrate.ts', './schema.sql?raw')).toBe(
      'desktop/src/services/store/schema.sql',
    );
  });

  it('finds nothing outside the root or where no file is', () => {
    expect(resolve('desktop/src/main/index.ts', '../../../../elsewhere.ts')).toBeNull();
    expect(resolve('desktop/src/main/index.ts', './missing.ts')).toBeNull();
  });
});

describe("a tsconfig's paths", () => {
  it('resolve an alias with a star, from the nearest tsconfig that has paths, comments and all', () => {
    expect(resolve('desktop/test/ui/flow.test.ts', '@services/store/db.ts')).toBe(
      'desktop/src/services/store/db.ts',
    );
    expect(resolve('desktop/src/services/paths/plan.ts', '@services/store')).toBe(
      'desktop/src/services/store/index.ts',
    );
  });

  it('resolve an exact alias, inherited by a tsconfig that extends one without paths', () => {
    expect(resolve('desktop/src/renderer/App.tsx', '@words')).toBe('desktop/src/shared/words.ts');
  });

  it('stay inside the folder of the tsconfig that names them', () => {
    expect(resolve('packages/ui/src/index.ts', '@services/store/db.ts')).toBeNull();
  });
});

describe("a workspace package's exports", () => {
  it('resolve its root and a named subpath to their sources', () => {
    expect(resolve('desktop/src/renderer/App.tsx', '@acme/ui')).toBe('packages/ui/src/index.ts');
    expect(resolve('desktop/src/renderer/App.tsx', '@acme/ui/button')).toBe(
      'packages/ui/src/components/button.tsx',
    );
    expect(resolve('desktop/src/renderer/App.tsx', '@acme/ui/styles.css')).toBe('packages/ui/src/styles.css');
  });

  it('resolve a subpath pattern and the import condition', () => {
    expect(resolve('desktop/src/renderer/App.tsx', '@acme/tokens/tokens/color.json')).toBe(
      'packages/tokens/tokens/color.json',
    );
    expect(resolve('desktop/src/renderer/App.tsx', '@acme/tokens')).toBe('packages/tokens/src/index.ts');
  });

  it("leave other packages and Node's own modules out of the graph", () => {
    expect(resolve('desktop/src/renderer/App.tsx', 'react')).toBeNull();
    expect(resolve('desktop/src/main/index.ts', 'node:fs')).toBeNull();
    expect(resolve('desktop/src/main/index.ts', 'electron')).toBeNull();
  });
});
