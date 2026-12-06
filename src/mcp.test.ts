import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { committed, scratch } from './test/scratch.ts';

const CLI = fileURLToPath(new URL('./cli.ts', import.meta.url));
const SCHEMAS = new URL('../schema/', import.meta.url);
const VERSION = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
).version;

const CONFIG = `export default {
  include: ['desktop'],
  apps: [{ root: 'desktop', stack: 'electron', features: ['src/renderer/shell'], main: ['src/services'], renderer: ['src/renderer'] }],
  onboard: { owner: '@robin' },
};
`;

const schemaOf = (name: string) =>
  JSON.parse(readFileSync(new URL(`${name}.v1.json`, SCHEMAS), 'utf8')) as Record<string, unknown>;

function command(root: string, ...args: string[]): unknown {
  const run = spawnSync(process.execPath, [CLI, ...args, '--json'], { cwd: root, encoding: 'utf8' });
  return JSON.parse(run.stdout);
}

const timeless = (value: unknown) => ({ ...(value as Record<string, unknown>), seconds: 0 });

const CALLS: [string, Record<string, unknown>, string[]][] = [
  ['brief', { paths: ['desktop/src/services/store'] }, ['brief', 'desktop/src/services/store']],
  ['check', {}, ['check']],
  [
    'affected',
    { files: ['desktop/src/services/store/db.ts'] },
    ['affected', 'desktop/src/services/store/db.ts'],
  ],
  ['map', {}, ['map']],
  ['onboard', { check: true }, ['onboard', '--check']],
  [
    'decide',
    {
      text: 'One write per transaction.',
      areas: ['desktop/src/services/store'],
      by: '@robin',
      kind: 'rule',
      date: '2026-12-03',
      dryRun: true,
    },
    [
      'decide',
      'One write per transaction.',
      '--areas',
      'desktop/src/services/store',
      '--by',
      '@robin',
      '--kind',
      'rule',
      '--date',
      '2026-12-03',
      '--dry-run',
    ],
  ],
];

let root = '';
let client: Client;

beforeAll(async () => {
  root = scratch({
    'ashlar.config.ts': CONFIG,
    'desktop/src/services/store/db.ts': '// the store\nexport const db = 1;\n',
    'desktop/src/services/store/db.test.ts': 'import { db } from "./db.ts";\nexport const seen = db;\n',
  });
  committed(root);
  client = new Client({ name: 'ashlar-test', version: '0.0.0' });
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [CLI, 'mcp'], cwd: root, stderr: 'pipe' }),
  );
});

afterAll(async () => {
  await client?.close();
});

describe('ashlar mcp, through an MCP client', () => {
  it('names itself, and serves the commands as tools with their schemas', async () => {
    expect(client.getServerVersion()).toEqual({ name: 'ashlar', version: VERSION });
    expect(client.getInstructions()).toContain('skill/ashlar/SKILL.md');
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      'init',
      'brief',
      'check',
      'affected',
      'map',
      'onboard',
      'decide',
    ]);
    for (const tool of tools) {
      expect(tool.outputSchema).toEqual(schemaOf(tool.name));
      expect(tool.inputSchema).toMatchObject({ type: 'object', additionalProperties: false });
    }
    const readOnly = tools.filter((tool) => tool.annotations?.readOnlyHint).map((tool) => tool.name);
    expect(readOnly).toEqual(['brief', 'affected', 'map']);
    const repeatable = tools.filter((tool) => tool.annotations?.idempotentHint).map((tool) => tool.name);
    expect(repeatable).not.toContain('decide');
    const decide = tools.find((tool) => tool.name === 'decide');
    expect(decide?.inputSchema).toMatchObject({
      required: ['text', 'areas', 'by'],
      properties: { kind: { enum: ['decision', 'rule', 'trust', 'access', 'owner', 'setup'] } },
    });
  });

  it.each(CALLS)('answers %s with the object its command prints with --json', async (name, args, cli) => {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError).toBe(false);
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    const validate = ajv.compile(schemaOf(name));
    expect(validate(result.structuredContent) ? [] : validate.errors).toEqual([]);
    const content = result.content as { type: string; text: string }[];
    expect(content).toHaveLength(1);
    expect(JSON.parse(content[0]!.text)).toEqual(result.structuredContent);
    expect(timeless(result.structuredContent)).toEqual(timeless(command(root, ...cli)));
  });

  it('answers a check that found a rise as a finding, not an error', async () => {
    const result = await client.callTool({ name: 'check', arguments: {} });
    expect(result.isError).toBe(false);
    expect(result.structuredContent).toMatchObject({ ok: false, rises: [{ rule: 'no-comment' }] });
  });

  it('refuses what the command would refuse, with the error object and no structured answer', async () => {
    const refusal = async (name: string, args: Record<string, unknown>) => {
      const result = await client.callTool({ name, arguments: args });
      expect(result.isError).toBe(true);
      expect(result.structuredContent).toBeUndefined();
      const text = (result.content as { text: string }[])[0]!.text;
      const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schemaOf('error'));
      const object = JSON.parse(text) as unknown;
      expect(validate(object) ? [] : validate.errors).toEqual([]);
      return object;
    };
    expect(await refusal('check', { since: 'release/9.x' })).toEqual({
      v: 1,
      ok: false,
      error: { code: 'git', says: 'git knows no release/9.x here.' },
    });
    expect(await refusal('map', { all: true })).toEqual({
      v: 1,
      ok: false,
      error: { code: 'usage', says: '`map` takes no all: it takes none.' },
    });
    expect(await refusal('brief', { paths: 'desktop' })).toMatchObject({
      error: { code: 'usage', says: 'Give `paths` a list of paths.' },
    });
    expect(await refusal('decide', { text: 'x', areas: ['desktop/payments'], by: '@robin' })).toMatchObject({
      error: { code: 'usage', says: expect.stringMatching(/^desktop\/payments is no area of the guide/) },
    });
    expect(await refusal('decide', { text: 'x', areas: ['*'] })).toMatchObject({
      error: { code: 'usage', says: '`decide` needs by.' },
    });
  });
});

describe('ashlar mcp in a repository with no config', () => {
  it('answers init with what init --json prints, and writes the config only without dryRun', async () => {
    const fresh = scratch({
      'package.json': '{ "type": "module" }\n',
      'src/cli.ts': 'export const cli = 1;\n',
      'src/run/run.ts': 'export const run = 1;\n',
    });
    const bare = new Client({ name: 'ashlar-test', version: '0.0.0' });
    await bare.connect(
      new StdioClientTransport({ command: process.execPath, args: [CLI, 'mcp'], cwd: fresh, stderr: 'pipe' }),
    );
    try {
      const planned = await bare.callTool({ name: 'init', arguments: { dryRun: true } });
      expect(planned.isError).toBe(false);
      const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schemaOf('init'));
      expect(validate(planned.structuredContent) ? [] : validate.errors).toEqual([]);
      expect(timeless(planned.structuredContent)).toEqual(timeless(command(fresh, 'init', '--dry-run')));
      const done = await bare.callTool({ name: 'init', arguments: {} });
      expect(done.structuredContent).toMatchObject({ wrote: true, config: 'ashlar.config.ts' });
      const again = await bare.callTool({ name: 'init', arguments: {} });
      expect(again).toMatchObject({ isError: true });
      expect(JSON.parse((again.content as { text: string }[])[0]!.text)).toMatchObject({
        error: { code: 'refused' },
      });
    } finally {
      await bare.close();
    }
  });
});

describe('ashlar mcp in a folder with no config', () => {
  it('records a decision to the decisions file decide names', async () => {
    const root = scratch({ 'src/cart/cart.ts': 'export const cart = 1;\n' });
    const bare = new Client({ name: 'ashlar-test', version: '0.0.0' });
    await bare.connect(
      new StdioClientTransport({ command: process.execPath, args: [CLI, 'mcp'], cwd: root, stderr: 'pipe' }),
    );
    try {
      const args = { text: 'Prices are whole cents.', areas: ['src/cart'], by: '@robin', date: '2026-12-03' };
      const refused = await bare.callTool({ name: 'decide', arguments: args });
      expect(refused).toMatchObject({ isError: true });
      const done = await bare.callTool({
        name: 'decide',
        arguments: { ...args, decisions: 'memory/decisions.md' },
      });
      expect(done.structuredContent).toMatchObject({ file: 'memory/decisions.md', wrote: true });
      expect(readFileSync(join(root, 'memory/decisions.md'), 'utf8')).toContain(
        '- 2026-12-03 @robin [src/cart] decision: Prices are whole cents.',
      );
    } finally {
      await bare.close();
    }
  });
});

describe('ashlar mcp on stdout', () => {
  it('writes nothing but the protocol, one JSON message a line', () => {
    const input = [
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-06-18', capabilities: {} },
      },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'check', arguments: {} } },
      { jsonrpc: '2.0', id: 3, method: 'nothing' },
    ]
      .map((message) => JSON.stringify(message))
      .join('\n');
    const run = spawnSync(process.execPath, [CLI, 'mcp'], {
      cwd: root,
      input: `${input}\n`,
      encoding: 'utf8',
    });
    const lines = run.stdout.trim().split('\n');
    const replies = lines.map(
      (line) => JSON.parse(line) as { id: number; result?: unknown; error?: unknown },
    );
    expect(replies.map((reply) => reply.id)).toEqual([1, 2, 3]);
    expect(replies[0]!.result).toMatchObject({ protocolVersion: '2025-06-18' });
    expect(replies[2]!.error).toMatchObject({ code: -32601 });
    expect(run.status).toBe(0);
  });
});
