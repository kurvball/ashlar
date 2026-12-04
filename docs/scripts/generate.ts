import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { USAGE } from '../../src/usage.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SINCE = JSON.parse(readFileSync(new URL('../since.json', import.meta.url), 'utf8')) as Record<
  'cli' | 'config' | 'json',
  Record<string, string>
>;

const since = (part: 'cli' | 'json', entry: string): string => {
  const version = SINCE[part][entry];
  if (!version)
    throw new Error(
      `docs/since.json has no ${part} entry for ${entry}: add it, as "unreleased" if it is new.`,
    );
  return version;
};
const CONTENT = fileURLToPath(new URL('../src/content/docs/', import.meta.url));

function write(path: string, text: string): void {
  const file = join(CONTENT, path);
  mkdirSync(dirname(file), { recursive: true });
  rmSync(file.replace(/\.mdx$/, '.md'), { force: true });
  writeFileSync(file, text);
}

function mdxSafe(text: string): string {
  let fenced = false;
  return text
    .split('\n')
    .map((line) => {
      if (/^\s*```/.test(line)) fenced = !fenced;
      if (fenced || /^\s*```/.test(line)) return line;
      return line
        .split(/(`[^`]*`)/)
        .map((part) =>
          part.startsWith('`')
            ? part
            : part.replace(/[{}]/g, (brace) => `\\${brace}`).replace(/<(?!\/?[A-Za-z])/g, '&lt;'),
        )
        .join('');
    })
    .join('\n');
}

interface Page {
  path: string;
  title: string;
  description: string;
  type: string;
  editUrl: string | false;
  source: string;
}

function page(meta: Page, body: string[]): void {
  const components = '../'.repeat(meta.path.split('/').length + 1);
  write(
    meta.path,
    [
      '---',
      `title: ${meta.title}`,
      `description: ${meta.description}`,
      `type: ${meta.type}`,
      `editUrl: ${meta.editUrl}`,
      '---',
      '',
      `import DontEditWarning from '${components}components/DontEditWarning.astro';`,
      `import Since from '${components}components/Since.astro';`,
      '',
      `<DontEditWarning source="${meta.source}" />`,
      '',
      mdxSafe(body.join('\n')),
    ].join('\n'),
  );
}

const coded = (text: string): string =>
  text.replace(
    /\S*<[^>\s]+>\S*|--[a-z][a-z-]*|\.claude\/\S+/g,
    (token) => `\`${token.replace(/[.,]$/, '')}\`${/[.,]$/.test(token) ? token.slice(-1) : ''}`,
  );

const laterFlags = (command: string): string[] =>
  Object.keys(SINCE.cli)
    .filter((entry) => entry.startsWith(`${command} --`))
    .map((entry) => entry.slice(command.length + 1));

function cli(): string[] {
  const blocks: { command: string; says: string[] }[] = [];
  for (const line of USAGE.split('\n').slice(1)) {
    if (line.startsWith('  ashlar ')) blocks.push({ command: line.trim(), says: [] });
    else if (line.trim() && blocks.length > 0) blocks.at(-1)!.says.push(line.trim());
  }
  const sections: string[] = [];
  let last = '';
  for (const block of blocks) {
    const name = block.command.split(' ')[1]!;
    if (name !== last) {
      sections.push(`## ashlar ${name}`, '', `<Since v="${since('cli', name)}" />`, '');
      for (const flag of laterFlags(name)) {
        sections.push(`\`${flag}\`: <Since v="${since('cli', `${name} ${flag}`)}" />`, '');
      }
    }
    last = name;
    sections.push('```sh title="Terminal"', block.command, '```', '');
    if (block.says.length > 0) sections.push(coded(block.says.join(' ')), '');
  }
  return [
    'Run every command from inside the repository, through your package manager: `pnpm exec ashlar`,',
    '`yarn ashlar` or `npx --no-install ashlar`. Ashlar finds `ashlar.config.ts` in the folder you run it from',
    'or the nearest one above it.',
    '',
    '| Exit code | Means |',
    '| --- | --- |',
    '| 0 | It did what it was asked, and nothing failed. |',
    '| 1 | It ran, and something failed: a count rose, a reach stopped, the guide is stale. |',
    '| 2 | It couldn’t run: the config or the command line is wrong. It says why on stderr, or, with `--json`, in the error object on stdout. |',
    '',
    'Every command that takes `--json` prints one JSON object (or, for `drive --all`, one array) with a',
    '`version`. See [JSON contract](/reference/json/).',
    '',
    ...sections,
  ];
}

interface Schema {
  title?: string;
  description?: string;
  type?: string | string[];
  const?: unknown;
  enum?: unknown[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  anyOf?: Schema[];
  $ref?: string;
  $defs?: Record<string, Schema>;
  pattern?: string;
}

const plural = (type: string): string => (/^[a-z]+$/.test(type) ? `${type}s` : type);

function typeOf(schema: Schema): string {
  if (schema.const !== undefined) return `\`${JSON.stringify(schema.const)}\``;
  if (schema.enum) return schema.enum.map((value) => `\`${JSON.stringify(value)}\``).join(' or ');
  if (schema.anyOf) return schema.anyOf.map(typeOf).join(' or ');
  if (schema.$ref) return schema.$ref.split('/').at(-1)!;
  if (schema.type === 'array') return `list of ${schema.items ? plural(typeOf(schema.items)) : 'values'}`;
  if (Array.isArray(schema.type)) return schema.type.join(' or ');
  return schema.type ?? 'value';
}

function fields(schema: Schema, output: string, prefix = ''): string[] {
  const rows: string[] = [];
  for (const [key, value] of Object.entries(schema.properties ?? {})) {
    const path = `${prefix}${key}`;
    const added = SINCE.json[`${output}.${path}`] ?? since('json', output);
    rows.push(`| \`${path}\` | ${typeOf(value)} | <Since v="${added}" /> |`);
    if (value.type === 'object') rows.push(...fields(value, output, `${path}.`));
    if (value.type === 'array' && value.items?.type === 'object')
      rows.push(...fields(value.items, output, `${path}[].`));
  }
  return rows;
}

function json(): string[] {
  const folder = join(ROOT, 'schema');
  const sections: string[] = [];
  for (const file of readdirSync(folder).sort()) {
    const schema = JSON.parse(readFileSync(join(folder, file), 'utf8')) as Schema;
    const body = schema.$defs?.run && schema.anyOf ? schema.$defs.run : schema;
    const output = file.replace(/\.v\d+\.json$/, '');
    sections.push(
      `## ${schema.title}`,
      '',
      `<Since v="${since('json', output)}" />`,
      '',
      `${schema.description} Schema: \`schema/${file}\`.`,
      '',
    );
    if (body !== schema) sections.push('It prints one of these objects, or a list of them with `--all`.', '');
    sections.push('| Field | Type | Added in |', '| --- | --- | --- |', ...fields(body, output), '');
  }
  return [
    'Every command that takes `--json` prints one JSON value on stdout and nothing else. Each carries a',
    '`version` and has a JSON Schema in `schema/`, shipped in the package as `@kurvball/ashlar/schema/<name>.v1.json`.',
    'Two answer to [Rehearse](https://rehearse.kurvball.ca/) rather than to Ashlar: `dependents` and `rehearse`',
    'carry Rehearse’s `v`, and follow [its JSON contract](https://rehearse.kurvball.ca/reference/json/).',
    'A new field is added without a new version; a field that changes or goes raises the version.',
    'A command that can’t do what it was asked prints the `error` object instead, with `v`, `ok: false`, a `code` and',
    'what it `says`: the same shape as Rehearse’s and Marquee’s refusals.',
    '`ashlar check --gate` prints the gate answer instead, the shape every Kurvball tool answers a pull request',
    'report with: `https://marquee.kurvball.ca/schema/v1/check.schema.json#/$defs/answer`.',
    '[Answer a pull request’s gate](/recipes/answer-a-gate/) shows one.',
    'Tools such as Rehearse read these and nothing else.',
    '',
    ...sections,
  ];
}

function changelog(): string[] {
  const text = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');
  const body = text.slice(text.indexOf('\n## '));
  return [
    'Ashlar follows [semantic versioning](https://semver.org/spec/v2.0.0.html), and this page is',
    '`CHANGELOG.md`.',
    body,
  ];
}

page(
  {
    path: 'reference/cli.mdx',
    title: 'CLI',
    description: 'Every ashlar command and its flags, generated from the usage text the command prints.',
    type: 'reference',
    editUrl: 'https://github.com/kurvball/ashlar/edit/main/src/usage.ts',
    source: 'src/usage.ts',
  },
  cli(),
);
page(
  {
    path: 'reference/json.mdx',
    title: 'JSON contract',
    description: 'What each command prints with --json, generated from the JSON Schemas Ashlar ships.',
    type: 'reference',
    editUrl: 'https://github.com/kurvball/ashlar/tree/main/schema',
    source: 'schema/',
  },
  json(),
);
page(
  {
    path: 'changelog.mdx',
    title: 'Changelog',
    description: 'What changed in each version of Ashlar, copied from CHANGELOG.md.',
    type: 'changelog',
    editUrl: false,
    source: 'CHANGELOG.md',
  },
  changelog(),
);

copyFileSync(join(ROOT, 'skill/ashlar/SKILL.md'), join(ROOT, 'docs/public/SKILL.md'));
