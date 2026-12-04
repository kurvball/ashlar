import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['desktop'],
  apps: [{ root: 'desktop', stack: 'tauri' }],
  drive: 'pnpm drive',
  skills: { verify: { attach: 'docs/attach.md' } },
});
