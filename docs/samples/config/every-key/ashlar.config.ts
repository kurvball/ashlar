import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['apps', 'packages'],
  ignore: ['node_modules', 'dist', 'out', 'coverage'],
  tests: ['.test.ts', '.test.tsx'],
  maxLines: 500,
  baseline: 'ashlar.baseline.json',
  drive: 'pnpm drive',
  apps: [
    {
      root: 'apps/desktop',
      stack: 'tauri',
      main: ['src-tauri'],
      renderer: ['src'],
      shared: ['src/shared'],
      features: ['src/features/*'],
      client: ['src/client'],
      primitives: ['src/primitives'],
      areas: ['src-tauri/*'],
      bridge: {
        global: 'shop',
        modules: ['src/client/ipc.ts'],
        packages: ['@tauri-apps/api', '@tauri-apps/plugin-*'],
      },
      builds: [{ tests: ['e2e/**/*.e2e.test.ts'], reach: ['src', 'index.html', 'vite.config.ts'] }],
      setups: [
        {
          files: ['src/test/setup.ts'],
          tests: ['src/**/*.test.{ts,tsx}'],
          exclude: ['src/theme/*.test.ts'],
        },
      ],
    },
    { root: 'apps/api', stack: 'web', main: ['src'], renderer: [], shared: [], areas: ['src/*'] },
  ],
  setups: [{ files: ['packages/money/test/setup.ts'], tests: ['packages/money/src/**/*.test.ts'] }],
  confined: [
    {
      words: ['stripe'],
      only: ['apps/api/src/payments'],
      within: ['apps'],
      message:
        'Only `apps/api/src/payments/` names the payment provider. Call `charge` from its index instead.',
    },
  ],
  rules: { 'no-dom-query': 'off' },
  messages: {
    'no-timer':
      'A timer patches over a render you don’t control. Wait with `useDebounced` from `primitives/`.',
  },
  skills: { verify: { attach: 'docs/attach.md' } },
  onboard: {
    out: 'docs/onboarding',
    decisions: 'DECISIONS.md',
    rules: '.claude/rules',
    owner: '@sam',
    owners: { 'apps/api': '@lee' },
    areas: ['packages/*'],
    documents: ['README.md', 'apps/api/README.md'],
    dataRules: [
      'Real data never enters the repository: not in code, tests, fixtures or documents.',
      'Secrets are never printed, logged or written into the repository.',
      'A fixture’s email address ends in @example.com.',
    ],
  },
});
