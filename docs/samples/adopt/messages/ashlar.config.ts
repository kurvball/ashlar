import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['apps', 'packages'],
  apps: [
    { root: 'apps/desktop', stack: 'tauri' },
    { root: 'apps/api', stack: 'web', main: ['src'], renderer: [], shared: [], areas: ['src/*'] },
  ],
  messages: {
    'no-timer':
      'A timer patches over a render you don’t control. Wait with `useDebounced` from `primitives/`.',
  },
});
