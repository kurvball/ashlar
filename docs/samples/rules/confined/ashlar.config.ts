import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['desktop'],
  apps: [{ root: 'desktop', stack: 'tauri' }],
  confined: [
    {
      words: ['stripe'],
      only: ['desktop/src/client/payments.ts'],
      message: 'Only `client/payments.ts` names the payment provider. Call `pay()` from it instead.',
    },
  ],
});
