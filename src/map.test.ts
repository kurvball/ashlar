import { describe, expect, it } from 'vitest';
import { featureMap, mapFeature, mapStep, mapText, MAP_VERSION, nameOfFolder } from './map.ts';
import { FEATURES, printedMap, SIDEBAR, START } from './test/featureMap.ts';

const built = () =>
  featureMap([
    mapFeature(`${FEATURES}/the-fix`, null, []),
    mapFeature(`${FEATURES}/start`, START, [`${FEATURES}/start/Start.test.tsx`]),
    mapFeature(`${FEATURES}/sidebar`, SIDEBAR, [
      `${FEATURES}/sidebar/rows.test.ts`,
      `${FEATURES}/sidebar/Sidebar.test.tsx`,
    ]),
  ]);

describe('the feature map Ashlar prints', () => {
  it('is the map its schema describes, field for field', () => {
    expect(built()).toEqual(printedMap());
    expect(JSON.parse(JSON.stringify(built()))).toEqual(built());
  });

  it('carries its version, and lists the features by folder', () => {
    const map = built();
    expect(map.version).toBe(MAP_VERSION);
    expect(map.features.map((f) => f.name)).toEqual(['Sidebar', 'Start', 'The fix']);
  });

  it('turns each step into its words and the drive command that takes it', () => {
    expect(mapStep({ click: 'Rename…' })).toEqual({ says: 'Rename…', run: ['click', '--name', 'Rename…'] });
    expect(mapStep({ type: 'Hello' })).toEqual({ says: '“Hello”', run: ['type', 'Hello'] });
    expect(mapStep({ snapshot: 'Rename project', role: 'dialog' }).run).toEqual([
      'snapshot',
      '--name',
      'Rename project',
      '--role',
      'dialog',
    ]);
  });

  it('names a folder without a reach script as the developer would say it', () => {
    expect(nameOfFolder(`${FEATURES}/needs-you`)).toBe('Needs you');
    expect(nameOfFolder(`${FEATURES}/what-changed/`)).toBe('What changed');
    expect(mapFeature(`${FEATURES}/try-it`, null, []).reach).toEqual([]);
  });

  it('reads as text, one feature to three lines', () => {
    expect(mapText(built())).toContain('Sidebar  desktop/electron-renderer/features/sidebar');
    expect(mapText(built())).toContain('Atlas › More › Rename… › Rename project\n  2 proofs');
    expect(mapText(built())).toContain('no reach script yet\n  0 proofs');
    expect(mapText(featureMap([]))).toBe('No feature folders in the layout.\n');
  });
});
