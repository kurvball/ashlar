import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { check } from '../check.ts';
import { settle, type AshlarConfig } from '../config.ts';
import { committed, DESKTOP_CONFIG, project, scratch, write } from '../test/scratch.ts';
import { brief } from './brief.ts';
import { onboard } from './onboard.ts';
import { snapshot } from './snapshot.ts';

const REACH =
  "export default { name: 'Board', steps: [{ click: 'Board' }, { snapshot: 'Cards', role: 'list' }] };\n";

const files = {
  'package.json': JSON.stringify({ name: 'desk', scripts: { test: 'vitest run' } }),
  'README.md': '# Desk\n',
  'desktop/package.json': JSON.stringify({ name: 'desk-app', scripts: { dev: 'vite' } }),
  'desktop/electron-renderer/features/board/Board.tsx': 'export const Board = () => null;\n',
  'desktop/electron-renderer/features/board/reach.ts': REACH,
  'desktop/electron-renderer/features/board/Board.test.tsx': 'export const seen = 1;\n',
  'desktop/electron-renderer/features/inbox/Inbox.tsx': 'export const Inbox = () => null;\n',
  'desktop/electron-main/store/db.ts': 'export const db = 1;\n',
};

const CONFIG: AshlarConfig = { ...DESKTOP_CONFIG, onboard: { owner: '@lead' } };

const ids = (report: ReturnType<typeof onboard>) => report.questions.map((q) => `${q.owner} ${q.id}`);

describe('ashlar onboard', () => {
  it('asks each unknown once, routed to the default owner', () => {
    const config = project(files, CONFIG);
    expect(ids(onboard(config))).toEqual([
      '@lead know:desktop/electron-main/store',
      '@lead know:desktop/electron-renderer/features/board',
      '@lead know:desktop/electron-renderer/features/inbox',
      '@lead owner:*',
      '@lead reach:desktop/electron-renderer/features/inbox',
      '@lead trust:README.md',
    ]);
  });

  it('asks who owns each area left unowned, once some area names its owner', () => {
    const config = project(
      { ...files, 'DECISIONS.md': '- 2026-12-01 @lead [desktop/electron-main] owner: @sam\n' },
      CONFIG,
    );
    expect(ids(onboard(config)).filter((id) => id.includes('owner:'))).toEqual([
      '@lead owner:desktop/electron-renderer/features/board',
      '@lead owner:desktop/electron-renderer/features/inbox',
    ]);
  });

  it('routes questions to the owner a config or a decision names, the config first', () => {
    const config = project(
      {
        ...files,
        'DECISIONS.md': [
          '- 2026-12-01 @lead [desktop/electron-renderer] owner: @rae',
          '- 2026-12-02 @lead [desktop/electron-renderer/features/inbox] owner: @kim',
        ].join('\n'),
      },
      { ...CONFIG, onboard: { owner: '@lead', owners: { 'desktop/electron-main': '@sam' } } },
    );
    const asked = onboard(config).questions;
    expect(asked.find((q) => q.id === 'know:desktop/electron-main/store')?.owner).toBe('@sam');
    expect(asked.find((q) => q.id === 'know:desktop/electron-renderer/features/board')?.owner).toBe('@rae');
    expect(asked.find((q) => q.id === 'reach:desktop/electron-renderer/features/inbox')?.owner).toBe('@kim');
    expect(asked.filter((q) => q.kind === 'owner')).toEqual([]);
  });

  it('lets each question go once its answer is in the repository', () => {
    const config = project(
      {
        ...files,
        'desktop/electron-renderer/features/inbox/reach.ts': REACH.replace('Board', 'Inbox'),
        'DECISIONS.md': [
          '- 2026-12-03 @lead [*] owner: @lead',
          '- 2026-12-03 @lead [desktop/electron-main/store] rule: The store writes through one transaction.',
          '- 2026-12-03 @lead [README.md] trust: Current; @lead keeps it.',
        ].join('\n'),
        '.claude/rules/features.md':
          "---\npaths: ['desktop/electron-renderer/features/**']\n---\n# Features\n\nNo effects.\n",
      },
      CONFIG,
    );
    expect(onboard(config).questions).toEqual([]);
  });

  it('asks how to run an app and its tests when no script and no setup line says', () => {
    const config = project(
      { ...files, 'package.json': '{"name":"desk"}', 'desktop/package.json': '{"name":"desk-app"}' },
      CONFIG,
    );
    const setup = onboard(config).questions.filter((q) => q.kind === 'setup');
    expect(setup.map((q) => q.asks)).toEqual(['How do you run `desktop` locally?', 'How are the tests run?']);
  });

  it('lets a setup line answer how an app runs, and only a line for the whole project answer the tests', () => {
    const bare = {
      ...files,
      'package.json': '{"name":"desk"}',
      'desktop/package.json': '{"name":"desk-app"}',
    };
    const scoped = project(
      { ...bare, 'DECISIONS.md': '- 2026-12-03 @lead [desktop] setup: `pnpm --filter desk-app dev`.\n' },
      CONFIG,
    );
    expect(
      onboard(scoped)
        .questions.filter((q) => q.kind === 'setup')
        .map((q) => q.id),
    ).toEqual(['setup:tests']);
    const whole = project(
      { ...bare, 'DECISIONS.md': '- 2026-12-03 @lead [*] setup: `pnpm test`, `pnpm dev`.\n' },
      CONFIG,
    );
    expect(onboard(whole).questions.filter((q) => q.kind === 'setup')).toEqual([]);
  });

  it('asks how to run an app at the repository root without an empty area', () => {
    const config = project(
      {
        'package.json': '{"name":"site","scripts":{"test":"vitest"}}',
        'client/main.ts': 'export const a = 1;\n',
      },
      { include: ['client'], apps: [{ root: '.', stack: 'web' }], onboard: { owner: '@lead' } },
    );
    const setup = onboard(config).questions.find((q) => q.kind === 'setup');
    expect(setup).toMatchObject({ id: 'setup:.', area: '*', asks: 'How do you run the app locally?' });
  });

  it('writes a guide that --check then finds current, and catches a stale or hand-edited page', () => {
    const config = project(files, CONFIG);
    const first = onboard(config);
    expect(first.written).toEqual([
      'README.md',
      'questions.md',
      'areas/desktop--electron-main--store.md',
      'areas/desktop--electron-renderer--features--board.md',
      'areas/desktop--electron-renderer--features--inbox.md',
    ]);
    const guide = join(config.root, 'docs/onboarding');
    expect(
      readFileSync(join(guide, 'areas/desktop--electron-renderer--features--board.md'), 'utf8'),
    ).toContain('- Reach: Board › Cards');
    expect(readFileSync(join(guide, 'questions.md'), 'utf8')).toContain(
      '- [ ] TODO(@lead) How does a person reach Inbox from the app’s home?',
    );
    expect(onboard(config, { check: true })).toMatchObject({ ok: true, stale: [], written: [] });

    writeFileSync(join(guide, 'README.md'), 'edited by hand\n');
    write(config.root, {
      'DECISIONS.md': '- 2026-12-03 @lead [desktop/electron-main/store] Keep it small.\n',
    });
    const stale = onboard(config, { check: true });
    expect(stale.ok).toBe(false);
    expect(stale.stale).toEqual(['README.md', 'questions.md', 'areas/desktop--electron-main--store.md']);
    expect(readFileSync(join(guide, 'README.md'), 'utf8')).toBe('edited by hand\n');
  });

  it('goes stale when a package.json script changes, since the guide lists each one', () => {
    const config = project(files, CONFIG);
    onboard(config);
    write(config.root, {
      'package.json': JSON.stringify({ name: 'desk', scripts: { test: 'vitest run --coverage' } }),
    });
    const stale = onboard(config, { check: true });
    expect(stale.ok).toBe(false);
    expect(stale.stale).toContain('README.md');
    onboard(config);
    expect(onboard(config, { check: true }).ok).toBe(true);
  });

  it('removes a page whose area is gone, and only pages it wrote', () => {
    const config = project(files, CONFIG);
    onboard(config);
    write(config.root, { 'docs/onboarding/notes.md': 'Our own notes.\n' });
    const gone = join(config.root, 'desktop/electron-main/store');
    for (const file of readdirSync(gone)) writeFileSync(join(gone, file), '');
    write(config.root, { 'desktop/electron-main/store/db.ts': '' });
    const report = onboard({ ...config, apps: config.apps.map((app) => ({ ...app, areas: [] })) });
    expect(report.removed).toEqual(['areas/desktop--electron-main--store.md']);
    expect(existsSync(join(config.root, 'docs/onboarding/notes.md'))).toBe(true);
  });

  it('refuses a knowledge file that holds a secret, naming its line', () => {
    const config = project(
      { ...files, 'DECISIONS.md': '- 2026-12-03 @lead [*] access: The key is AKIAABCDEFGHIJKLMNOP.\n' },
      CONFIG,
    );
    expect(() => onboard(config)).toThrow(/DECISIONS\.md:1:\d+ holds what looks like an AWS access key\./);
  });

  it('needs a default owner to route questions to', () => {
    expect(() => onboard(project(files))).toThrow('Name the project’s default owner');
  });
});

describe('gotchas guarded by Rehearse', () => {
  it('takes a guard scenario as a gotcha of its folder, in the guide and in a brief', () => {
    const config = project(
      {
        ...files,
        'desktop/electron-main/store/cutoff.guard.flow.yaml':
          "name: 'A Toronto order at 16:59 still ships today'\ndescribe: The 17:00 cutoff once acted at noon.\nsteps:\n  - snapshot: Orders\n",
      },
      CONFIG,
    );
    onboard(config);
    const page = readFileSync(
      join(config.root, 'docs/onboarding/areas/desktop--electron-main--store.md'),
      'utf8',
    );
    expect(page).toContain('### A Toronto order at 16:59 still ships today (guard)');
    expect(page).toContain(
      'Rehearse guards it with the scenario `desktop/electron-main/store/cutoff.guard.flow.yaml`',
    );
    const said = brief(config, ['desktop/electron-main/store/db.ts'], config.root);
    expect(said.folderRules).toEqual([
      expect.objectContaining({
        gotcha: 'guard',
        guard: 'desktop/electron-main/store/cutoff.guard.flow.yaml',
      }),
    ]);
  });
});

describe('guard scenarios, read for their name and description', () => {
  it('reads folded and literal blocks, leaves comments out, and finds guards outside the include folders', () => {
    const config = project(
      {
        ...files,
        'scenarios/cutoff.guard.rehearse.yaml':
          'name: >\n  A Toronto order at 16:59\n  still ships today\ndescribe: | # why it matters\n  The cutoff once acted at noon.\ninput: orders.csv\n',
      },
      CONFIG,
    );
    const { rules } = onboard(config);
    expect(rules.find((rule) => rule.guard === 'scenarios/cutoff.guard.rehearse.yaml')).toMatchObject({
      title: 'A Toronto order at 16:59 still ships today',
      paths: ['scenarios/**'],
      text: 'The cutoff once acted at noon. Rehearse guards it with the scenario `scenarios/cutoff.guard.rehearse.yaml`, on every change that reaches it.',
    });
  });
});

describe('ashlar brief', () => {
  const known = {
    ...files,
    'DECISIONS.md': [
      '- 2026-12-03 @lead [*] Ship small changes.',
      '- 2026-12-03 @lead [desktop/electron-main] access: @ops grants the production database.',
      '- 2026-12-03 @lead [desktop/electron-main/store] The store keeps AKIAABCDEFGHIJKLMNOP out.',
      '- 2026-12-03 @lead [desktop/electron-renderer/features/inbox] rule: The inbox sorts newest first.',
    ].join('\n'),
    '.claude/rules/store.md':
      "---\npaths: ['desktop/electron-main/store/**']\ngotcha: DB-12\n---\n# One transaction\n\nWrite once.\n",
    '.claude/rules/inbox.md':
      "---\npaths: ['desktop/electron-renderer/features/inbox/**']\n---\n# Inbox\n\nNewest first.\n",
  };

  it('gives an agent only its area’s rules and decisions, never access lines', () => {
    const config = project(
      { ...known, 'DECISIONS.md': known['DECISIONS.md'].replace(' AKIAABCDEFGHIJKLMNOP', '') },
      CONFIG,
    );
    const said = brief(config, ['desktop/electron-main/store/db.ts'], config.root);
    expect(said.areas).toEqual([{ path: 'desktop/electron-main/store', name: 'Store', owner: '@lead' }]);
    expect(said.folderRules.map((rule) => [rule.title, rule.gotcha])).toEqual([['One transaction', 'DB-12']]);
    expect(said.decisions.map((d) => d.text)).toEqual(['Ship small changes.', 'The store keeps out.']);
    expect(said.dataRules).toHaveLength(2);
    expect(JSON.stringify(said)).not.toContain('@ops');
    expect(said.rules.map((rule) => rule.id)).toContain('no-cross-process-import');
    expect(said.rules.map((rule) => rule.id)).not.toContain('no-effect');
  });

  it('refuses to brief from a rule that holds a secret, naming its line', () => {
    const config = project(files, CONFIG);
    write(config.root, {
      '.claude/rules/store.md':
        "---\npaths: ['desktop/electron-main/store/**']\n---\n# Store\n\nThe old key was sk-abcdefghijklmnopqrstuvwx, now rotated.\n",
    });
    expect(() => brief(config, ['desktop/electron-main/store/db.ts'], config.root)).toThrow(
      /\.claude\/rules\/store\.md:6:\d+ holds what looks like an API key\./,
    );
  });

  it('gives a file only the folder rules whose globs match it', () => {
    const config = project(
      {
        ...files,
        '.claude/rules/tests.md': "---\npaths: ['**/*.test.tsx']\n---\n# Tests\n\nOne behaviour per test.\n",
        '.claude/rules/sql.md':
          "---\npaths: ['desktop/electron-main/**/*.sql']\n---\n# SQL\n\nForward only.\n",
      },
      CONFIG,
    );
    const titles = (path: string) => brief(config, [path], config.root).folderRules.map((rule) => rule.title);
    expect(titles('desktop/electron-main/store/db.ts')).toEqual([]);
    expect(titles('desktop/electron-renderer/features/board/Board.test.tsx')).toEqual(['Tests']);
    expect(titles('desktop/electron-main')).toEqual(['SQL']);
  });

  it('refuses a path outside the project, and paths that are none of its files', () => {
    const config = project(files, CONFIG);
    expect(() => brief(config, ['../elsewhere.ts'], config.root)).toThrow('lies outside it');
    expect(() => brief(config, ['nope/none.ts'], config.root)).toThrow('None of these is in the project');
  });

  it('names the owner of a briefed file outside every area', () => {
    const config = project(files, CONFIG);
    expect(brief(config, ['README.md'], config.root)).toMatchObject({
      areas: [],
      owners: [{ path: 'README.md', owner: '@lead' }],
    });
    expect(brief(config, ['README.md'], config.root).questions.map((q) => q.id)).toEqual(['trust:README.md']);
  });

  it('names a feature’s reach and the questions open in its area', () => {
    const config = project(files, CONFIG);
    const said = brief(config, ['desktop/electron-renderer/features/inbox'], config.root);
    expect(said.features).toEqual([
      { name: 'Inbox', folder: 'desktop/electron-renderer/features/inbox', reach: null },
    ]);
    expect(said.questions.map((q) => q.kind)).toEqual(['know', 'reach']);
    expect(said.rules.map((rule) => rule.id)).toContain('no-effect');
  });
});

describe('ashlar snapshot', () => {
  it('prints where things stand and writes nothing', () => {
    const config = project(files, CONFIG);
    const before = readdirSync(config.root).sort();
    const said = snapshot(config, new Date('2026-12-03T12:00:00Z'));
    expect(said).toMatchObject({
      date: '2026-12-03',
      commit: null,
      map: { features: 2, withReach: 1 },
      decisions: 0,
      questions: 6,
    });
    expect(readdirSync(config.root).sort()).toEqual(before);
  });
});

describe('a project whose include or app is its root', () => {
  const root = {
    'package.json': JSON.stringify({ name: 'shop', scripts: { test: 'vitest run' } }),
    'README.md': '# Shop\n',
    'src/cart/cart.ts': 'export const cart = 1;\n',
    'lib/lib.ts': 'export const lib = 1;\n',
  };

  it('takes each folder of the root as an area, named from the root', () => {
    const plain = project(root, { include: ['.'], onboard: { owner: '@lead' } });
    expect(onboard(plain, { check: true }).areas.map((area) => [area.path, area.page])).toEqual([
      ['lib', 'docs/onboarding/areas/lib.md'],
      ['src', 'docs/onboarding/areas/src.md'],
    ]);
    const app = project(root, {
      include: ['.'],
      apps: [{ root: '.', stack: 'web', main: ['.'], renderer: [], shared: [], areas: ['*'] }],
      onboard: { owner: '@lead' },
    });
    const report = onboard(app, { check: true });
    expect(report.areas.map((area) => area.path)).toEqual(['lib', 'src']);
    expect(report.questions.filter((question) => question.id.startsWith('trust:')).map((q) => q.id)).toEqual([
      'trust:README.md',
    ]);
  });
});

describe('a memory folder: the decisions file and the guide in a folder with other files', () => {
  const memory = {
    ...files,
    'memory/decisions.md': [
      '# Memory',
      '',
      'What people decided. Only the lines that start with a dash are read.',
      '',
      '- 2026-12-01 @lead [*] owner: @lead',
      '- 2026-12-02 @lead [desktop/electron-main/store] rule: One transaction per write.',
      '',
      '```markdown',
      '- an example, never read',
      '```',
      '',
    ].join('\n'),
    'memory/README.md': '# Memory\n\nThe set-up and the decisions, reviewed like code.\n',
    'memory/notes.md': '# Notes\n\n- A list that is not decisions.\n',
    'memory/rehearse.yaml': "base: main\nscenarios:\n  files: ['scenarios/*.rehearse.yaml']\n",
  };
  const inMemory: AshlarConfig = {
    ...CONFIG,
    onboard: { owner: '@lead', decisions: 'memory/decisions.md', out: 'memory/guide' },
  };
  const read = (root: string, path: string) => readFileSync(join(root, path), 'utf8');

  it('reads only the decisions file, writes the guide beside it, and leaves the rest alone', () => {
    const root = scratch(memory);
    committed(root);
    const config = settle(inMemory, root);
    const report = onboard(config);
    expect(report.decisions.map((d) => d.text)).toEqual(['@lead', 'One transaction per write.']);
    expect(report.out).toBe('memory/guide');
    expect(report.written).toContain('README.md');
    for (const file of ['memory/README.md', 'memory/notes.md', 'memory/rehearse.yaml', 'memory/decisions.md'])
      expect(read(root, file)).toBe(memory[file as keyof typeof memory]);
    expect(onboard(config, { check: true })).toMatchObject({ ok: true, stale: [], removed: [] });
    expect(brief(config, ['desktop/electron-main/store'], root).decisions.map((d) => d.text)).toEqual([
      'One transaction per write.',
    ]);
    expect(check(config).rises.map((rise) => rise.file)).toEqual([
      'desktop/electron-renderer/features/inbox/reach.ts',
    ]);
  });

  it('refuses to write the guide over a file it did not write, and writes nothing', () => {
    const config = project(memory, { ...CONFIG, onboard: { owner: '@lead', out: 'memory' } });
    expect(() => onboard(config)).toThrow(
      expect.objectContaining({
        code: 'refused',
        file: 'memory/README.md',
        message:
          "memory/README.md isn't part of the guide, and `ashlar onboard` would write over it. Move it, or point `onboard.out` at a folder of the guide's own.",
      }),
    );
    expect(read(config.root, 'memory/README.md')).toBe(memory['memory/README.md']);
    expect(existsSync(join(config.root, 'memory/questions.md'))).toBe(false);
    expect(onboard(config, { check: true })).toMatchObject({ ok: false, written: [] });
  });

  it('refuses as well when the guide sits in a folder inside, or a note quotes its words', () => {
    const notes = '# Notes\n\nThe pages say they are Generated by `ashlar onboard`.\n';
    const nested = project({ ...memory, 'memory/notes.md': notes }, inMemory);
    onboard(nested);
    const config = settle({ ...CONFIG, onboard: { owner: '@lead', out: 'memory' } }, nested.root);
    expect(() => onboard(config)).toThrow(
      expect.objectContaining({ code: 'refused', file: 'memory/README.md' }),
    );
    expect(read(config.root, 'memory/README.md')).toBe(memory['memory/README.md']);
    expect(read(config.root, 'memory/notes.md')).toBe(notes);
    expect(existsSync(join(config.root, 'memory/guide/README.md'))).toBe(true);
  });
});
