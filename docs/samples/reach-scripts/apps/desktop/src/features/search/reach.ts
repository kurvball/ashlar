import type { ReachScript } from '@kurvball/ashlar/reach';

export default {
  name: 'Search',
  steps: [
    { key: 'ControlOrMeta+k' },
    { type: 'red shoes' },
    { key: 'Enter' },
    { snapshot: 'Results', role: 'list' },
  ],
} satisfies ReachScript;
