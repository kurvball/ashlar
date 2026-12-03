import { defineConfig } from './src/index.ts';

export default defineConfig({
  include: ['src', 'scripts'],
  onboard: {
    out: 'onboarding',
    owner: '@daguenette',
    areas: ['src/plugin', 'src/knowledge', 'src/onboard', 'src/test', 'scripts'],
    documents: ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'examples/README.md'],
  },
});
