import { readFileSync } from 'node:fs';
import type { FeatureMap } from '../map.ts';
import type { ReachScript } from '../reach.ts';

export const FEATURES = 'desktop/electron-renderer/features';

export const SIDEBAR = {
  name: 'Sidebar',
  steps: [
    { click: 'Atlas', role: 'treeitem' },
    { click: 'More' },
    { click: 'Rename…' },
    { snapshot: 'Rename project', role: 'dialog' },
  ],
} satisfies ReachScript;

export const START = {
  name: 'Start',
  steps: [{ key: 'Meta+n' }, { type: 'A fix for the board' }, { key: 'Enter' }, { snapshot: 'Start' }],
} satisfies ReachScript;

export const PRINTED_MAP = new URL('./featureMap.json', import.meta.url);

export const printedMap = (): FeatureMap => JSON.parse(readFileSync(PRINTED_MAP, 'utf8')) as FeatureMap;
