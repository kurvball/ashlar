import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['src'],
  apps: [{ root: 'src', stack: 'web', main: ['.'], renderer: [], areas: ['*'] }],
});
