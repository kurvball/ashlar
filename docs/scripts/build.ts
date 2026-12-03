import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WARNING = /\[warn\]|warning/i;
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));

const run = spawnSync('pnpm', ['exec', 'astro', 'build'], {
  encoding: 'utf8',
  env: { ...process.env, FORCE_COLOR: '0' },
});
const said = `${run.stdout ?? ''}${run.stderr ?? ''}`;
process.stdout.write(said);
const warnings = said.split('\n').filter((line) => WARNING.test(line));
if (run.status !== 0) process.exit(run.status ?? 1);
if (warnings.length > 0) {
  process.stderr.write(`\nThe docs build warned, and a warning fails it:\n${warnings.join('\n')}\n`);
  process.exit(1);
}

function htmlFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}

const base = (process.env.DOCS_BASE ?? '').replace(/\/+$/, '');
if (base) {
  const rooted = new RegExp(`(href|src)="/(?!/|${base.slice(1)}/)`, 'g');
  let links = 0;
  for (const file of htmlFiles(DIST)) {
    const text = readFileSync(file, 'utf8');
    const moved = text.replace(rooted, (_match, attribute: string) => {
      links += 1;
      return `${attribute}="${base}/`;
    });
    if (moved !== text) writeFileSync(file, moved);
  }
  process.stdout.write(`Moved ${links} links under ${base}/ for a site served there.\n`);
}
