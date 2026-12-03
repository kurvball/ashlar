import type { ReachScript } from '@kurvball/ashlar/reach';

export default {
  name: 'Settings',
  steps: [{ click: 'Settings' }, { snapshot: 'Color scheme' }],
} satisfies ReachScript;
