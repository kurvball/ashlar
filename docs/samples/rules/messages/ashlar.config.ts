import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['desktop'],
  apps: [{ root: 'desktop', stack: 'tauri' }],
  messages: {
    'client-only': 'Only `client/` calls Rust. Add a function to `client/commands.ts` and call that.',
  },
});
