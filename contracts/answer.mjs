import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { desk } from './desk.mjs';

const [folder, out, ...args] = process.argv.slice(2);
const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'ashlar-contract-')));
try {
  desk(root);
  const run = spawnSync(process.execPath, [cli, ...args], { cwd: path.join(root, folder), encoding: 'utf8' });
  writeFileSync(out, run.stdout);
  try {
    JSON.parse(run.stdout);
  } catch {
    process.stderr.write(`ashlar ${args.join(' ')} printed no JSON (exit ${run.status}):\n${run.stderr}`);
    process.exitCode = 1;
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
