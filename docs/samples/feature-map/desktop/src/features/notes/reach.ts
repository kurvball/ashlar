import type { ReachScript } from '@kurvball/ashlar/reach';

export default {
  name: 'Notes',
  steps: [
    { click: 'Notes', role: 'link' },
    { click: 'New note', role: 'button' },
    { type: 'Buy bread' },
    { key: 'Enter' },
    { snapshot: 'Buy bread', role: 'listitem' },
  ],
} satisfies ReachScript;
