import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['apps'],
  apps: [{ root: 'apps/web', stack: 'web', bridge: { global: 'fetch' } }],
});
