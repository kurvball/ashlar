import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { besideModule } from './beside.ts';
import { AshlarError, type Loaded } from './config.ts';
import type { LintRule } from './plugin/messages.ts';
import type { Edge, FileFindings, Findings, Settings } from './plugin/types.ts';
import { readWorkspace, type Workspace } from './workspace.ts';

const PLUGIN = besideModule('./plugin/index', import.meta.url);
const CATEGORIES = ['correctness', 'suspicious', 'pedantic', 'perf', 'style', 'restriction', 'nursery'];

function oxlintBin(): string {
  return join(dirname(createRequire(import.meta.url).resolve('oxlint/package.json')), 'bin', 'oxlint');
}

export interface Linted {
  files: Record<string, FileFindings>;
  seconds: number;
}

interface OxlintReport {
  diagnostics?: {
    message: string;
    filename: string;
    labels?: { span: { line: number; column: number } }[];
  }[];
}

function unreadable(stdout: string) {
  let report: OxlintReport;
  try {
    report = JSON.parse(stdout) as OxlintReport;
  } catch {
    return;
  }
  const errors = report.diagnostics ?? [];
  if (errors.length === 0) return;
  const lines = errors.slice(0, 10).map((error) => {
    const span = error.labels?.[0]?.span;
    return `  ${error.filename}${span ? `:${span.line}:${span.column}` : ''} ${error.message}`;
  });
  if (errors.length > 10) lines.push(`  and ${errors.length - 10} more`);
  throw new AshlarError(
    `oxlint couldn't read these files, so Ashlar can't count them:\n${lines.join('\n')}`,
    'lint',
  );
}

export function workspaceOf(config: Loaded): Workspace {
  return readWorkspace(config.root, config.include, new Set(config.ignore));
}

export function lint(
  config: Loaded,
  rules: readonly (LintRule | 'graph')[],
  workspace: Workspace = workspaceOf(config),
): Linted {
  const started = performance.now();
  const scratch = mkdtempSync(join(tmpdir(), 'ashlar-'));
  try {
    const record = join(scratch, 'findings.json');
    const settings: Settings = {
      root: config.root,
      apps: config.apps,
      maxLines: config.maxLines,
      tests: config.tests,
      confined: config.confined,
      messages: config.messages,
      workspace,
      record,
    };
    const oxlintrc = {
      plugins: [],
      jsPlugins: [PLUGIN],
      categories: Object.fromEntries(CATEGORIES.map((category) => [category, 'off'])),
      settings: { ashlar: settings },
      rules: Object.fromEntries(rules.map((rule) => [`ashlar/${rule}`, 'warn'])),
    };
    const rc = join(scratch, 'oxlintrc.json');
    writeFileSync(rc, JSON.stringify(oxlintrc));
    const folders = config.include.filter((folder) => existsSync(join(config.root, folder)));
    const ignores = config.ignore.map((name) => `--ignore-pattern=**/${name}/**`);
    const run = spawnSync(
      process.execPath,
      [
        oxlintBin(),
        '-c',
        rc,
        '--format=json',
        '--quiet',
        '--disable-nested-config',
        '--no-error-on-unmatched-pattern',
        ...ignores,
        ...folders,
      ],
      { cwd: config.root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    );
    if (!existsSync(record)) {
      const said = `${run.stderr ?? ''}${run.stdout ?? ''}`.trim();
      throw new AshlarError(`oxlint stopped before it finished${said ? `: ${said}` : '.'}`, 'lint');
    }
    unreadable(run.stdout);
    const findings = JSON.parse(readFileSync(record, 'utf8')) as Findings;
    return { files: findings.files, seconds: (performance.now() - started) / 1000 };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function joined(known: Edge | undefined, edge: Edge): Edge {
  const uses: Pick<Edge, 'takes' | 'passes'> = edge.type ? {} : edge;
  const takes =
    known?.takes === null || uses.takes === null
      ? null
      : known?.takes === undefined && uses.takes === undefined
        ? undefined
        : [...(known?.takes ?? []), ...(uses.takes ?? [])];
  const passes = [...(known?.passes ?? []), ...(uses.passes ?? [])];
  return {
    to: edge.to,
    type: (known?.type ?? true) && edge.type,
    ...(takes !== undefined && { takes }),
    ...(passes.length > 0 && { passes }),
  };
}

export function edgesOf(files: Record<string, FileFindings>): Map<string, Edge[]> {
  const edges = new Map<string, Edge[]>();
  for (const [file, findings] of Object.entries(files)) {
    const unique = new Map<string, Edge>();
    for (const edge of findings.edges) unique.set(edge.to, joined(unique.get(edge.to), edge));
    edges.set(file, [...unique.values()]);
  }
  return edges;
}
