import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['apps', 'packages'],
  apps: [
    { root: 'apps/desktop', stack: 'tauri' },
    { root: 'apps/api', stack: 'web', main: ['src'], renderer: [], shared: [], areas: ['src/*'] },
  ],
  onboard: { owner: '@sam', decisions: 'memory/decisions.md', out: 'memory/guide' },
});
