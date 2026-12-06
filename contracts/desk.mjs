import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const FEATURES = 'desktop/electron-renderer/features';

const BASE = {
  'package.json': '{ "name": "desk", "type": "module", "scripts": { "test": "vitest run" } }\n',
  'ashlar.config.ts': `export default {
  include: ['desktop'],
  apps: [{ root: 'desktop', stack: 'electron', areas: ['electron-main/*'] }],
  drive: 'node drive.mjs',
  onboard: { owner: '@lead' },
};
`,
  'drive.mjs':
    'console.log(JSON.stringify({ ok: true, command: process.argv[2], ms: 1, file: null, tree: null }));\n',
  'DECISIONS.md': '- 2026-12-03 @lead [desktop/electron-main/store] rule: One transaction per write.\n',
  '.claude/rules/store.md':
    "---\npaths: ['desktop/electron-main/store/**']\ngotcha: DB-1\n---\n# Store\n\nWrite once.\n",
  [`${FEATURES}/start/reach.ts`]:
    "export default { name: 'Start', steps: [{ key: 'Meta+n' }, { snapshot: 'Start' }] };\n",
  [`${FEATURES}/start/Start.tsx`]: '// a note\nexport const Start = () => null;\n',
  [`${FEATURES}/start/Start.test.tsx`]: 'import { Start } from "./Start.tsx";\nexport const seen = Start;\n',
  [`${FEATURES}/work/reach.ts`]:
    "export default { name: 'Work', steps: [{ click: 'Save' }, { snapshot: 'Work' }] };\n",
  [`${FEATURES}/work/Work.tsx`]:
    'import { db } from "../../../electron-main/store/index.ts";\nexport const Work = () => db;\n',
  'desktop/electron-main/store/index.ts': 'export { db } from "./db.ts";\n',
  'desktop/electron-main/store/db.ts': 'export const db = 1;\n',
  'desktop/electron-main/store/cutoff.guard.flow.yaml':
    'name: The cutoff holds\nsteps:\n  - snapshot: Orders\n',
};

const HEAD = {
  [`${FEATURES}/start/Start.tsx`]: '// a note\nexport const Start = () => null;\n// and another\n',
  'desktop/electron-main/store/cache.ts': 'import { db } from "./db.ts";\nexport const cache = db;\n',
};

const MEMORY = {
  'ashlar.config.ts': `export default {
  include: ['desktop'],
  apps: [{ root: 'desktop', stack: 'electron', areas: ['electron-main/*'] }],
  onboard: { owner: '@lead', decisions: 'memory/decisions.md', out: 'memory/guide' },
};
`,
  'memory/decisions.md': `# The desk's memory

What the desk's people decided. Ashlar reads the lines that start with a dash, and leaves the rest.

- 2026-12-01 @lead [*] owner: @lead
- 2026-12-02 @lead [desktop/electron-main/store] rule: One transaction per write.
- 2026-12-02 @sam [desktop/electron-renderer/features/work] decision: Work saves as you type.

## How a line reads

\`\`\`markdown
- 2026-12-03 @owner [area] kind: what was decided
\`\`\`
`,
  'memory/README.md': '# Memory\n\nThe desk\'s set-up and decisions, reviewed like code.\n',
  'memory/notes.md': '# Notes\n\n- Ask @sam about the sync service.\n- A list that is not decisions.\n',
  'memory/rehearse.yaml': "base: main\nscenarios:\n  files: ['scenarios/*.rehearse.yaml']\n",
};

const sameEveryRun = '2026-01-01T00:00:00Z';
const env = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Ashlar',
  GIT_AUTHOR_EMAIL: 'ashlar@example.com',
  GIT_COMMITTER_NAME: 'Ashlar',
  GIT_COMMITTER_EMAIL: 'ashlar@example.com',
  GIT_AUTHOR_DATE: sameEveryRun,
  GIT_COMMITTER_DATE: sameEveryRun,
};

function write(root, files) {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
}

export function desk(into) {
  const repo = path.join(into, 'desk');
  const git = (...args) =>
    execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], {
      cwd: repo,
      env,
      stdio: 'ignore',
    });
  write(repo, BASE);
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-qm', 'The desk');
  git('checkout', '-qb', 'change');
  write(repo, HEAD);
  git('add', '-A');
  git('commit', '-qm', 'A cache, and a comment');
  const fresh = { ...BASE, ...HEAD };
  delete fresh['ashlar.config.ts'];
  write(path.join(into, 'fresh'), fresh);
  mkdirSync(path.join(into, 'bare'), { recursive: true });
  const memory = { ...BASE, ...HEAD, ...MEMORY };
  delete memory['DECISIONS.md'];
  write(path.join(into, 'memory'), memory);
}
