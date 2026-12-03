import { describe, expect, it } from 'vitest';
import { settle } from './config.ts';
import { appLayout, isIndexOf, placeOf } from './layout.ts';
import { DESKTOP } from './test/scratch.ts';

const electronApp = [appLayout(DESKTOP)];

const where = (path: string, apps = electronApp) => {
  const place = placeOf(path, apps);
  return { process: place.process, role: place.role, unit: place.unit };
};

describe("an Electron app's layout", () => {
  it('reads a service area as the main process', () => {
    expect(where('desktop/src/services/store/db.ts')).toEqual({
      process: 'main',
      role: null,
      unit: 'desktop/src/services/store',
    });
  });

  it('reads the shell as a feature of the renderer', () => {
    expect(where('desktop/src/renderer/shell/Ongoing.tsx')).toEqual({
      process: 'renderer',
      role: 'features',
      unit: 'desktop/src/renderer/shell',
    });
  });

  it('reads the main window and the preload as the main process outside any area', () => {
    expect(where('desktop/src/main/window.ts')).toEqual({ process: 'main', role: null, unit: null });
    expect(where('desktop/src/preload/api.ts')).toEqual({ process: 'main', role: null, unit: null });
  });

  it('leaves the tests outside src and the other packages in no process', () => {
    expect(where('desktop/test/ui/harness.ts')).toEqual({ process: null, role: null, unit: null });
    expect(placeOf('packages/ui/src/button.tsx', electronApp).app).toBeNull();
  });
});

describe('the layout wave 1 moves to', () => {
  it('reads each folder under features/ as a feature', () => {
    expect(where('desktop/electron-renderer/features/sidebar/Row.tsx')).toEqual({
      process: 'renderer',
      role: 'features',
      unit: 'desktop/electron-renderer/features/sidebar',
    });
  });

  it('reads client/ and primitives/ by their roles', () => {
    expect(where('desktop/electron-renderer/client/live.ts').role).toBe('client');
    expect(where('desktop/electron-renderer/primitives/useNow.ts').role).toBe('primitives');
  });

  it('reads each folder of electron-main/ as an area, and shared/ as shared', () => {
    expect(where('desktop/electron-main/store/db.ts')).toEqual({
      process: 'main',
      role: null,
      unit: 'desktop/electron-main/store',
    });
    expect(where('desktop/shared/commands/index.ts').process).toBe('shared');
  });
});

describe("each stack's names", () => {
  it('reads src-tauri and src for Tauri', () => {
    const tauri = [appLayout({ root: 'app', stack: 'tauri' })];
    expect(where('app/src-tauri/commands.ts', tauri).process).toBe('main');
    expect(where('app/src/features/editor/Pane.tsx', tauri)).toEqual({
      process: 'renderer',
      role: 'features',
      unit: 'app/src/features/editor',
    });
  });

  it('reads server and client for the web', () => {
    const web = [appLayout({ root: 'site', stack: 'web' })];
    expect(where('site/server/routes/index.ts', web)).toEqual({
      process: 'main',
      role: null,
      unit: 'site/server/routes',
    });
    expect(where('site/client/client/api.ts', web).role).toBe('client');
    expect(where('site/shared/rows.ts', web).process).toBe('shared');
  });
});

describe("each stack's builds", () => {
  it('gives no stack a build of its own, and takes the builds the config states', () => {
    expect(appLayout({ root: 'app', stack: 'tauri' }).builds).toEqual([]);
    expect(appLayout({ root: 'desktop', stack: 'electron' }).builds).toEqual([]);
    const said = appLayout({
      root: 'desktop',
      stack: 'electron',
      builds: [{ tests: ['e2e/*.test.ts'], reach: ['electron-renderer', 'vite.config.ts'] }],
    });
    expect(said.builds).toEqual([
      { tests: ['desktop/e2e/*.test.ts'], reach: ['desktop/electron-renderer', 'desktop/vite.config.ts'] },
    ]);
  });
});

describe('setup files', () => {
  it("reads an app's setup files and the tests they set up from its root, and gives no stack any by default", () => {
    expect(appLayout({ root: 'desktop', stack: 'electron' }).setups).toEqual([]);
    const said = appLayout({
      root: 'desktop',
      stack: 'electron',
      setups: [
        {
          files: ['electron-renderer/test/setup.ts'],
          tests: ['electron-renderer/**/*.test.{ts,tsx}'],
          exclude: ['electron-renderer/theme/*.test.ts'],
        },
      ],
    });
    expect(said.setups).toEqual([
      {
        files: ['desktop/electron-renderer/test/setup.ts'],
        tests: ['desktop/electron-renderer/**/*.test.{ts,tsx}'],
        exclude: ['desktop/electron-renderer/theme/*.test.ts'],
      },
    ]);
  });

  it("reads the config's own setup files from the repository's root", () => {
    const loaded = settle(
      {
        include: ['packages'],
        setups: [{ files: ['./packages/ui/src/test/setup.ts'], tests: ['packages/ui/src/**/*.test.tsx'] }],
      },
      '/repo',
    );
    expect(loaded.setups).toEqual([
      { files: ['packages/ui/src/test/setup.ts'], tests: ['packages/ui/src/**/*.test.tsx'], exclude: [] },
    ]);
  });
});

describe('an index', () => {
  it("is a unit's own index.ts or index.tsx", () => {
    expect(isIndexOf('desktop/src/services/git/index.ts', 'desktop/src/services/git')).toBe(true);
    expect(isIndexOf('desktop/src/renderer/screens/index.tsx', 'desktop/src/renderer/screens')).toBe(true);
    expect(isIndexOf('desktop/src/services/git/host.ts', 'desktop/src/services/git')).toBe(false);
    expect(isIndexOf('desktop/src/services/git/deep/index.ts', 'desktop/src/services/git')).toBe(false);
  });
});
