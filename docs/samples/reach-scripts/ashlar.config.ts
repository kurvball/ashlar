import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['apps', 'packages'],
  drive: 'pnpm drive',
  apps: [{ root: 'apps/desktop', stack: 'tauri' }],
});
