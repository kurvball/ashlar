import { fileURLToPath } from 'node:url';
import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: '@kurvball/ashlar',
    include: ['src/**/*.test.ts'],
    alias: [
      { find: /^@kurvball\/ashlar$/, replacement: fileURLToPath(new URL('./src/index.ts', import.meta.url)) },
      {
        find: /^@kurvball\/ashlar\/reach$/,
        replacement: fileURLToPath(new URL('./src/reach.ts', import.meta.url)),
      },
    ],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
