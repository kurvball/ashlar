import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkConfig } from './configCheck.ts';
import { parseDecisions } from './knowledge/decisions.ts';
import { parseRule } from './knowledge/rules.ts';
import { reachScriptOf } from './reach.ts';
import { scratch } from './test/scratch.ts';

const SAMPLES = fileURLToPath(new URL('../docs/samples/', import.meta.url));
const PAGES = fileURLToPath(new URL('../docs/src/content/docs/', import.meta.url));

function filesIn(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  });
}

const samples = filesIn(SAMPLES).map((file) => relative(SAMPLES, file).replaceAll('\\', '/'));
const named = (end: string) => samples.filter((file) => file.endsWith(end));
const text = (sample: string) => readFileSync(join(SAMPLES, sample), 'utf8');
const load = async (sample: string) =>
  ((await import(pathToFileURL(join(SAMPLES, sample)).href)) as { default: unknown }).default;

describe('the docs samples', () => {
  it('are each shown on a page, so what a reader copies is what this test ran', () => {
    const pages = filesIn(PAGES)
      .filter((file) => file.endsWith('.mdx'))
      .map((file) => readFileSync(file, 'utf8'))
      .join('\n');
    expect(samples.filter((sample) => !pages.includes(`samples/${sample}?raw`))).toEqual([]);
  });

  it.each(named('ashlar.config.ts'))('%s is a config Ashlar reads', async (sample) => {
    expect(checkConfig(await load(sample))).toEqual([]);
  });

  it.each(named('reach.ts'))('%s is a reach script that reads', async (sample) => {
    expect(reachScriptOf(await load(sample))).toMatchObject({ ok: true });
  });

  it.each(samples.filter((sample) => /decisions\.md$/i.test(sample)))('%s holds decision lines', (sample) => {
    expect(parseDecisions(text(sample), sample).length).toBeGreaterThan(0);
  });

  it.each(samples.filter((sample) => sample.includes('.claude/rules/')))('%s is a folder rule', (sample) => {
    expect(parseRule(text(sample), sample).paths ?? []).not.toEqual([]);
  });

  it.each(named('package.json'))('%s parses, and any script it holds runs Ashlar', (sample) => {
    const manifest = JSON.parse(text(sample)) as { type?: string; scripts?: Record<string, string> };
    const scripts = Object.values(manifest.scripts ?? {});
    expect(scripts.every((script) => script.includes('ashlar'))).toBe(true);
    expect(scripts.length > 0 || manifest.type === 'module').toBe(true);
  });

  it.each(named('.yml'))('%s checks out the history and runs the check', (sample) => {
    expect(text(sample)).toMatch(/fetch-depth: 0/);
    expect(text(sample)).toMatch(/run: pnpm check/);
  });

  it.each(named('.mcp.json'))('%s starts Ashlar’s server through the package manager', (sample) => {
    const servers = (JSON.parse(text(sample)) as { mcpServers: Record<string, { args: string[] }> })
      .mcpServers;
    expect(servers.ashlar?.args).toEqual(['--no-install', 'ashlar', 'mcp']);
  });

  it.each(named('attach.md'))('%s is an attach section with a heading', (sample) => {
    expect(text(sample)).toMatch(/^## /);
  });

  it('records a decision from code, in a project with no config', async () => {
    const { record } = (await import(pathToFileURL(join(SAMPLES, 'decisions/app/record.ts')).href)) as {
      record: (project: string) => { file: string; wrote: boolean; line: string };
    };
    const project = scratch({ 'src/cart/cart.ts': 'export const cart = 1;\n' });
    expect(record(project)).toMatchObject({ file: 'memory/decisions.md', wrote: true });
    expect(readFileSync(join(project, 'memory/decisions.md'), 'utf8')).toMatch(
      /^- \d{4}-\d{2}-\d{2} @robin \[src\/cart\] rule: Prices are whole cents\.$/m,
    );
  });

  it('runs the tutorial code, before and after its fix', async () => {
    const start = (await import(pathToFileURL(join(SAMPLES, 'tutorial/start/src/total.ts')).href)) as {
      total: (prices: number[]) => number;
    };
    const broken = (await import(pathToFileURL(join(SAMPLES, 'tutorial/break/src/total.ts')).href)) as {
      total: (prices: number[]) => number;
    };
    const fixed = (await import(pathToFileURL(join(SAMPLES, 'tutorial/fix/src/total.ts')).href)) as {
      cartTotal: (prices: number[]) => number;
    };
    expect([start.total([2, 3]), broken.total([2, 3]), fixed.cartTotal([2, 3])]).toEqual([5, 5, 5]);
    expect(text('tutorial/break/src/total.ts')).toMatch(/^\/\/ /);
  });
});
