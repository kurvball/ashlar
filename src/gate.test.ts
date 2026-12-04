import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { check } from './check.ts';
import { settle } from './config.ts';
import { GATE_ANSWER, gateAnswer } from './gate.ts';
import { committed, DESKTOP_CONFIG, git, project, scratch, write } from './test/scratch.ts';

const CLI = fileURLToPath(new URL('./cli.ts', import.meta.url));
const MARQUEE = fileURLToPath(new URL('../test/fixtures/marquee/v1/', import.meta.url));

const ajv = new Ajv2020({ allErrors: true, strict: false });
ajv.addSchema(JSON.parse(readFileSync(join(MARQUEE, 'check.schema.json'), 'utf8')));
const answerSchema = ajv.getSchema(GATE_ANSWER)!;

function meets(value: unknown): void {
  expect(answerSchema(value) ? [] : answerSchema.errors).toEqual([]);
}

const STORE = 'desktop/src/services/store/db.ts';
const commented = '// the store\nexport const db = 1;\n';

describe('the gate answer, against Marquee’s schema', () => {
  it('holds for the samples it ships, as vendored', () => {
    const samples = readdirSync(join(MARQUEE, 'samples'));
    expect(samples).toEqual(['answer-ashlar.json', 'answer-minimal.json']);
    for (const sample of samples) meets(JSON.parse(readFileSync(join(MARQUEE, 'samples', sample), 'utf8')));
  });

  it('fails a rise, with an error on each line the change wrote, the same id on every run', () => {
    const config = project({ [STORE]: commented });
    committed(config.root);
    check(config, { shrink: true });
    write(config.root, { [STORE]: '// the store\nexport const db = 1;\n// and its rows\n' });
    const answer = gateAnswer(check(config), config);
    meets(answer);
    expect(answer).toMatchObject({ v: 1, ok: false, summary: '1 count rose', tool: { name: 'ashlar' } });
    expect(answer.details).toContain('| `no-comment` | 1 | 2 |');
    expect(answer.annotations).toEqual([
      expect.objectContaining({ file: STORE, line: 3, column: 1, level: 'error', title: 'no-comment' }),
    ]);
    expect(gateAnswer(check(config), config).annotations![0]!.id).toBe(answer.annotations![0]!.id);
  });

  it('passes when nothing rose, and says how many breaks fell', () => {
    const config = project({ [STORE]: '// the store\n// its rows\nexport const db = 1;\n' });
    committed(config.root);
    check(config, { shrink: true });
    write(config.root, { [STORE]: '// the store\nexport const db = 1;\n' });
    const answer = gateAnswer(check(config), config);
    meets(answer);
    expect(answer).toMatchObject({ ok: true, summary: 'No count rose, and 1 break fell' });
    expect(answer.details).toContain('`ashlar check --shrink` lowers the baseline');
    expect(answer.annotations).toBeUndefined();
  });

  it('names the whole file when no line of the rise is new, and gives a path from the repository’s root', () => {
    const root = scratch({ [`app/${STORE}`]: commented });
    git(root, 'init', '--quiet', '--initial-branch=main');
    const config = settle(DESKTOP_CONFIG, join(root, 'app'));
    const answer = gateAnswer(check(config), config);
    meets(answer);
    expect(answer.annotations).toEqual([
      {
        file: `app/${STORE}`,
        level: 'error',
        title: 'no-comment',
        message: expect.stringMatching(/^no-comment: 1, up from 0\. Comments go stale/),
        id: `no-comment:app/${STORE}`,
      },
    ]);
  });
});

describe('ashlar check --gate', () => {
  it('prints one JSON answer, exits with 1 on a rise and 0 without, and refuses --json beside it', () => {
    const config = project({
      'ashlar.config.ts': 'export default { include: ["desktop"] };\n',
      [STORE]: commented,
    });
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [CLI, ...args], { cwd: config.root, encoding: 'utf8' });
    const failing = run('check', '--gate');
    expect(failing.status).toBe(1);
    meets(JSON.parse(failing.stdout));
    run('check', '--shrink');
    const passing = run('check', '--gate');
    expect(passing.status).toBe(0);
    expect(JSON.parse(passing.stdout)).toMatchObject({ ok: true, summary: 'No count rose' });
    const refused = run('check', '--gate', '--json');
    expect(refused.status).toBe(2);
    expect(JSON.parse(refused.stdout)).toMatchObject({ v: 1, ok: false, error: { code: 'usage' } });
  });
});
