import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['apps', 'packages'],
  ignore: ['node_modules', 'dist', 'out', 'target', 'coverage', 'storybook-static', '.turbo', 'generated'],
  onboard: {
    owner: '@daguenette',
    areas: ['packages/*', 'packages/modules/*'],
  },
  apps: [
    {
      root: 'apps/desktop',
      stack: 'tauri',
      main: ['src-tauri'],
      renderer: ['src'],
      shared: [],
      features: ['src/features/*'],
      client: ['src/platform'],
      primitives: ['src/ui'],
      areas: [],
    },
    { root: 'apps/api', stack: 'web', main: ['src'], renderer: [], shared: [], areas: ['src/*'] },
    { root: 'apps/worker', stack: 'web', main: ['src'], renderer: [], shared: [], areas: [] },
  ],
});
