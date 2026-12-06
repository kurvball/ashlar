import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { affectedAnswer, briefAnswer, checkAnswer, mapAnswer, onboardAnswer } from './answers.ts';
import { AshlarError, loadConfig, type Loaded } from './config.ts';
import { configFor, decide } from './decide.ts';
import { errorJson } from './errors.ts';
import { init } from './init.ts';
import { DECISION_KINDS } from './knowledge/decisions.ts';

export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const;

export const INSTRUCTIONS =
  'Ashlar checks a TypeScript repository against rules that came from corrections, and holds each file to a baseline that only shrinks. In a repository with no ashlar.config.ts, init writes one. Brief before you write, check before you push, and record what a person decides with decide: the skill at skill/ashlar/SKILL.md in the package teaches the loop.';

type Kind = 'boolean' | 'string' | 'paths';

interface Argument {
  kind: Kind;
  description: string;
  values?: readonly string[];
}

interface Answer {
  json: object;
  warnings?: readonly string[];
}

interface Tool {
  name: string;
  description: string;
  args: Record<string, Argument>;
  required?: string[];
  readOnly: boolean;
  idempotent?: boolean;
  run?: (config: Loaded, args: Record<string, unknown>) => Answer;
  start?: (args: Record<string, unknown>, cwd: string) => Answer | Promise<Answer>;
}

const paths = (args: Record<string, unknown>, name: string): string[] =>
  (args[name] as string[] | undefined) ?? [];
const flag = (args: Record<string, unknown>, name: string): boolean => args[name] === true;
const text = (args: Record<string, unknown>, name: string): string | undefined =>
  args[name] as string | undefined;

export const TOOLS: readonly Tool[] = [
  {
    name: 'init',
    description:
      'Finds the repository’s apps, their features and areas, writes ashlar.config.ts and takes the baseline, where there is no config yet. With dryRun, answers with the config it would write, and writes nothing. Answers with init.v1.json.',
    args: {
      dryRun: { kind: 'boolean', description: 'Answer with the config it would write, and write nothing.' },
    },
    readOnly: false,
    start: (args, cwd) => {
      const { report, warnings } = init(cwd, { dryRun: flag(args, 'dryRun') });
      return { json: report, warnings };
    },
  },
  {
    name: 'brief',
    description:
      'What an agent needs before it changes some files: the data rules, the rules that apply there, the folder rules and gotchas, the decisions, the features and the open questions. Answers with brief.v1.json.',
    args: { paths: { kind: 'paths', description: 'The files or folders the agent will change.' } },
    required: ['paths'],
    readOnly: true,
    run: (config, args) => ({ json: briefAnswer(config, paths(args, 'paths')) }),
  },
  {
    name: 'check',
    description:
      "Runs the rules and the import graph, and answers ok: false when a file's count rises above what the baseline holds for it. A rise is a finding, not an error. Answers with check.v1.json.",
    args: {
      shrink: {
        kind: 'boolean',
        description: 'Write the baseline: take it the first time, then only lower each file’s counts.',
      },
      acceptRise: {
        kind: 'boolean',
        description: 'Take each count that rose into the baseline. Ask a person first.',
      },
      since: {
        kind: 'string',
        description:
          'Measure the lines a change wrote from where it left this ref rather than main, such as a release line.',
      },
    },
    readOnly: false,
    run: (config, args) => {
      const { json, warnings } = checkAnswer(config, {
        shrink: flag(args, 'shrink'),
        acceptRise: flag(args, 'acceptRise'),
        since: text(args, 'since'),
      });
      return { json, warnings };
    },
  },
  {
    name: 'affected',
    description:
      'Lists the tests that reach the files, or the files changed since a ref, through imports, stylesheets, setup files and builds. Answers with affected.v1.json.',
    args: {
      files: { kind: 'paths', description: 'The changed files.' },
      since: { kind: 'string', description: 'Take the files changed since this ref instead, or as well.' },
    },
    readOnly: true,
    run: (config, args) => ({ json: affectedAnswer(config, paths(args, 'files'), text(args, 'since')).json }),
  },
  {
    name: 'map',
    description:
      'Lists each feature folder in the layout: its name, its reach script and its proofs, the tests in it. Answers with map.v1.json.',
    args: {},
    readOnly: true,
    run: (config) => ({ json: mapAnswer(config).json }),
  },
  {
    name: 'onboard',
    description:
      'Writes the onboarding guide from the map, DECISIONS.md and .claude/rules/, with every unknown as a question routed to its owner. With check, answers ok: false when the guide is stale, and writes nothing. Answers with onboard.v1.json.',
    args: {
      check: { kind: 'boolean', description: 'Only check that the guide is current, and write nothing.' },
    },
    readOnly: false,
    run: (config, args) => ({ json: onboardAnswer(config, flag(args, 'check')) }),
  },
  {
    name: 'decide',
    description:
      'Records one decision a person made: adds a well-formed line to the decisions file the config names, or the one decisions names, so it is proposed in a pull request rather than written by hand. It refuses an area that is neither one of the guide’s areas nor a folder or file in the repository, a secret, and a decision the file already holds. With dryRun, answers with the line it would write, and writes nothing. Answers with decide.v1.json.',
    args: {
      text: { kind: 'string', description: 'What was decided, in one line, in the person’s words.' },
      areas: {
        kind: 'paths',
        description: 'The guide’s areas, folders or files it covers, or * for everywhere.',
      },
      by: { kind: 'string', description: 'Who decided, as a handle such as @robin.' },
      kind: {
        kind: 'string',
        description: 'What kind of line it is: decision, unless given.',
        values: DECISION_KINDS,
      },
      date: { kind: 'string', description: 'The day it was decided, as 2026-12-03: today, unless given.' },
      decisions: {
        kind: 'string',
        description:
          'The decisions file, from the folder the server started in, instead of the one the config names. With it, decide needs no ashlar.config.ts.',
      },
      dryRun: { kind: 'boolean', description: 'Answer with the line it would write, and write nothing.' },
    },
    required: ['text', 'areas', 'by'],
    readOnly: false,
    idempotent: false,
    start: async (args, cwd) => ({
      json: decide(await configFor(cwd, text(args, 'decisions')), {
        text: text(args, 'text')!,
        areas: paths(args, 'areas'),
        by: text(args, 'by')!,
        kind: text(args, 'kind'),
        date: text(args, 'date'),
        dryRun: flag(args, 'dryRun'),
      }),
    }),
  },
];

const SCHEMA_DIR = new URL('../schema/', import.meta.url);

export function outputSchemaOf(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`${name}.v1.json`, SCHEMA_DIR), 'utf8')) as Record<string, unknown>;
}

function inputSchemaOf(tool: Tool): Record<string, unknown> {
  const properties = Object.fromEntries(
    Object.entries(tool.args).map(([name, arg]) => [
      name,
      arg.kind === 'paths'
        ? { type: 'array', items: { type: 'string' }, description: arg.description }
        : { type: arg.kind, ...(arg.values ? { enum: arg.values } : {}), description: arg.description },
    ]),
  );
  return {
    type: 'object',
    properties,
    ...(tool.required ? { required: tool.required } : {}),
    additionalProperties: false,
  };
}

export function toolList(): Record<string, unknown>[] {
  return TOOLS.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: inputSchemaOf(tool),
    outputSchema: outputSchemaOf(tool.name),
    annotations: {
      readOnlyHint: tool.readOnly,
      ...(tool.readOnly ? {} : { destructiveHint: false }),
      idempotentHint: tool.idempotent ?? true,
      openWorldHint: false,
    },
  }));
}

function argumentsOf(tool: Tool, given: unknown): Record<string, unknown> {
  if (given === undefined || given === null) given = {};
  if (typeof given !== 'object' || Array.isArray(given)) {
    throw new AshlarError(`Give \`${tool.name}\` its arguments as an object.`);
  }
  const args = given as Record<string, unknown>;
  const takes = Object.keys(tool.args);
  for (const [name, value] of Object.entries(args)) {
    const arg = tool.args[name];
    if (!arg) {
      const named = takes.length ? takes.join(', ') : 'none';
      throw new AshlarError(`\`${tool.name}\` takes no ${name}: it takes ${named}.`);
    }
    const fits =
      arg.kind === 'paths'
        ? Array.isArray(value) && value.every((entry) => typeof entry === 'string')
        : typeof value === arg.kind;
    if (!fits) {
      const wanted =
        arg.kind === 'paths' ? 'a list of paths' : arg.kind === 'string' ? 'a string' : 'true or false';
      throw new AshlarError(`Give \`${name}\` ${wanted}.`);
    }
  }
  for (const name of tool.required ?? []) {
    if (args[name] === undefined) throw new AshlarError(`\`${tool.name}\` needs ${name}.`);
  }
  return args;
}

const refused = (error: unknown) => ({
  content: [{ type: 'text', text: JSON.stringify(errorJson(error)) }],
  isError: true,
});

export async function callTool(name: string, given: unknown, cwd = process.cwd(), log = process.stderr) {
  const tool = TOOLS.find((entry) => entry.name === name);
  if (!tool) return null;
  try {
    const args = argumentsOf(tool, given);
    const { json, warnings = [] } = tool.start
      ? await tool.start(args, cwd)
      : tool.run!(await loadConfig(cwd), args);
    for (const warning of warnings) log.write(`Warning: ${warning}\n`);
    return {
      content: [{ type: 'text', text: JSON.stringify(json) }],
      structuredContent: json,
      isError: false,
    };
  } catch (error) {
    if (!(error instanceof AshlarError)) {
      log.write(`${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
    }
    return refused(error);
  }
}

interface Message {
  jsonrpc?: unknown;
  id?: unknown;
  method?: unknown;
  params?: { name?: unknown; arguments?: unknown; protocolVersion?: unknown } | null;
}

const VERSION = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
).version;

async function reply(message: Message): Promise<Record<string, unknown> | null> {
  const id = message.id;
  const answer = (result: unknown) => ({ jsonrpc: '2.0', id, result });
  const fail = (code: number, text: string) => ({
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message: text },
  });
  if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return id === undefined || message.method === undefined ? null : fail(-32600, 'Invalid request');
  }
  if (id === undefined) return null;
  const params = message.params ?? {};
  switch (message.method) {
    case 'initialize': {
      const asked = params.protocolVersion;
      const protocolVersion = PROTOCOL_VERSIONS.find((version) => version === asked) ?? PROTOCOL_VERSIONS[0];
      return answer({
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'ashlar', version: VERSION },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return answer({});
    case 'tools/list':
      return answer({ tools: toolList() });
    case 'tools/call': {
      if (typeof params.name !== 'string') return fail(-32602, 'Name the tool to call.');
      const result = await callTool(params.name, params.arguments);
      return result ? answer(result) : fail(-32602, `Ashlar has no ${params.name} tool.`);
    }
    default:
      return fail(-32601, `Ashlar's server has no method ${message.method}.`);
  }
}

export async function serve(
  input: Readable = process.stdin,
  output: Writable = process.stdout,
): Promise<void> {
  const write = output.write.bind(output);
  if (output === process.stdout) {
    process.stdout.write = process.stderr.write.bind(process.stderr) as typeof process.stdout.write;
  }
  const send = (message: unknown) => write(`${JSON.stringify(message)}\n`);
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (line.trim() === '') continue;
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      continue;
    }
    if (typeof message !== 'object' || message === null || Array.isArray(message)) {
      send({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } });
      continue;
    }
    const response = await reply(message as Message);
    if (response) send(response);
  }
}
