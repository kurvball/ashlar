import { names, type AppLayout } from '../layout.ts';

export const LINT_RULES = [
  'no-cross-process-import',
  'shared-is-pure',
  'public-api-only',
  'no-effect',
  'no-timer',
  'no-dom-query',
  'client-only',
  'no-comment',
  'no-disable',
  'max-lines',
  'named-only-in',
] as const;

export type LintRule = (typeof LINT_RULES)[number];

export const RULES = [...LINT_RULES, 'feature-reach'] as const;

export type RuleName = (typeof RULES)[number];

export const lintRulesOf = (config: { rules: readonly RuleName[] }): LintRule[] =>
  LINT_RULES.filter((rule) => config.rules.includes(rule));

export const MESSAGES = {
  'shared-is-pure':
    '`shared/` holds types and pure functions: no `node:`, React, DOM or the packages that reach the other side, and nothing that runs on import.',
  'public-api-only':
    'Import another feature or area through its `index.ts`. If you need something inside it, it belongs in its index or in `shared/`.',
  'no-effect':
    '`useEffect` belongs to `client/` and `primitives/`. A feature that needs one needs a hook in `primitives/`, named for what it does, instead.',
  'no-timer':
    "A timer patches over a render you don't control. Use a hook from `primitives/`, named for what it waits on.",
  'no-dom-query': 'Reach an element by its ref, not by `querySelector`.',
  'client-only': 'Only `client/` talks to the services.',
  'no-comment':
    'Comments go stale and nothing checks them. Rename it, or write a test. Git leads from any line to the item or task that wrote it.',
  'no-disable':
    'No comment turns a rule off. If a rule is wrong for a case, change the rule and record why in the ledger.',
} as const;

export function crossProcess(app: AppLayout | null): string {
  if (!app) {
    return 'The two processes never import each other, not even types. Put the contract in `shared/`.';
  }
  const folders = names(app);
  return `\`${folders.renderer}/\` and \`${folders.main}/\` never import each other, not even types. Put the contract in \`${folders.shared}/\`.`;
}

export function maxLines(limit: number): string {
  return `A file over ${limit} lines costs every agent that reads it. Split it along what it does.`;
}
