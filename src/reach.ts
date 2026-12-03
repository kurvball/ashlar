export const REACH_FILE = 'reach.ts';

export const DRIVE_ROLES = [
  'alertdialog',
  'article',
  'button',
  'checkbox',
  'combobox',
  'complementary',
  'dialog',
  'grid',
  'gridcell',
  'group',
  'heading',
  'link',
  'list',
  'listitem',
  'main',
  'menu',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'navigation',
  'option',
  'radio',
  'region',
  'row',
  'searchbox',
  'status',
  'switch',
  'tab',
  'tablist',
  'tabpanel',
  'textbox',
  'toolbar',
  'tree',
  'treeitem',
] as const;
export type DriveRole = (typeof DRIVE_ROLES)[number];

export const isDriveRole = (v: unknown): v is DriveRole =>
  typeof v === 'string' && (DRIVE_ROLES as readonly string[]).includes(v);

export const NAMED_KEYS = [
  'Enter',
  'Escape',
  'Tab',
  'Backspace',
  'Delete',
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
] as const;

export const MODIFIERS = ['ControlOrMeta', 'Meta', 'Control', 'Alt', 'Shift'] as const;

const KEY = new RegExp(
  `^(?:(?:${MODIFIERS.join('|')})\\+)*(?:${NAMED_KEYS.join('|')}|F(?:[1-9]|1[0-2])|[a-z0-9]|[,./;'\`\\[\\]\\\\=-])$`,
);

export const isDriveKey = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);

export interface ClickStep {
  readonly click: string;
  readonly role?: DriveRole;
  readonly type?: never;
  readonly key?: never;
  readonly snapshot?: never;
}

export interface TypeStep {
  readonly type: string;
  readonly click?: never;
  readonly role?: never;
  readonly key?: never;
  readonly snapshot?: never;
}

export interface KeyStep {
  readonly key: string;
  readonly click?: never;
  readonly role?: never;
  readonly type?: never;
  readonly snapshot?: never;
}

export interface SnapshotStep {
  readonly snapshot: string;
  readonly role?: DriveRole;
  readonly click?: never;
  readonly type?: never;
  readonly key?: never;
}

export type ReachAction = ClickStep | TypeStep | KeyStep;

export type ReachStep = ReachAction | SnapshotStep;

export type ReachSteps = readonly [...ReachAction[], SnapshotStep];

export interface ReachScript {
  readonly name: string;
  readonly steps: ReachSteps;
}

export const REACH_LIMITS = { name: 60, steps: 40, words: 120 } as const;

export const REACH_REFUSALS = [
  'not_a_script',
  'no_name',
  'long_name',
  'no_steps',
  'too_many_steps',
  'bad_step',
  'bad_key',
  'bad_role',
  'not_ending_on_snapshot',
  'snapshot_midway',
] as const;
export type ReachRefusal = (typeof REACH_REFUSALS)[number];

export type ReachRead =
  { ok: true; script: ReachScript } | { ok: false; refusal: ReachRefusal; step: number | null; says: string };

const record = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const words = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t && t.length <= REACH_LIMITS.words ? t : null;
};

const VERBS = ['click', 'type', 'key', 'snapshot'] as const;

function refused(refusal: ReachRefusal, step: number | null): ReachRead {
  return { ok: false, refusal, step, says: REACH_WORDS[refusal](step ?? 0) };
}

function stepOf(v: unknown, at: number): ReachStep | ReachRead {
  const s = record(v);
  const verbs = s ? VERBS.filter((verb) => verb in s) : [];
  if (!s || verbs.length !== 1) return refused('bad_step', at);
  const verb = verbs[0]!;
  const extra = Object.keys(s).filter(
    (k) => k !== verb && !(k === 'role' && (verb === 'click' || verb === 'snapshot')),
  );
  if (extra.length > 0) return refused('bad_step', at);
  if (s.role !== undefined && !isDriveRole(s.role)) return refused('bad_role', at);
  const role = s.role as DriveRole | undefined;
  if (verb === 'key') return isDriveKey(s.key) ? { key: s.key } : refused('bad_key', at);
  if (verb === 'type')
    return typeof s.type === 'string' && s.type !== '' ? { type: s.type } : refused('bad_step', at);
  const name = words(s[verb]);
  if (!name) return refused('bad_step', at);
  if (verb === 'click') return role ? { click: name, role } : { click: name };
  return role ? { snapshot: name, role } : { snapshot: name };
}

export function reachScriptOf(v: unknown): ReachRead {
  const s = record(v);
  if (!s) return refused('not_a_script', null);
  if (typeof s.name !== 'string' || !s.name.trim()) return refused('no_name', null);
  const name = s.name.trim();
  if (name.length > REACH_LIMITS.name) return refused('long_name', null);
  if (!Array.isArray(s.steps) || s.steps.length === 0) return refused('no_steps', null);
  if (s.steps.length > REACH_LIMITS.steps) return refused('too_many_steps', null);
  const steps: ReachStep[] = [];
  for (const [i, raw] of (s.steps as unknown[]).entries()) {
    const step = stepOf(raw, i + 1);
    if ('ok' in step) return step;
    steps.push(step);
  }
  const last = steps.at(-1)!;
  if (last.snapshot === undefined) return refused('not_ending_on_snapshot', steps.length);
  const midway = steps.findIndex((step, i) => i < steps.length - 1 && step.snapshot !== undefined);
  if (midway !== -1) return refused('snapshot_midway', midway + 1);
  return { ok: true, script: { name, steps: steps as unknown as ReachSteps } };
}

export const REACH_WORDS: { readonly [R in ReachRefusal]: (step: number) => string } = {
  not_a_script: () => `A reach script's default export is an object: its name and its steps.`,
  no_name: () => 'Give the reach script the name the developer and the agents say the feature by.',
  long_name: () => `A feature's name is at most ${REACH_LIMITS.name} characters.`,
  no_steps: () => 'Give the reach script its steps, ending on a snapshot of what it reaches.',
  too_many_steps: () => `A reach is at most ${REACH_LIMITS.steps} steps.`,
  bad_step: (n) =>
    `Step ${n} isn't a drive step: one of click (with a role, if it helps), type, key or snapshot.`,
  bad_key: (n) => `Step ${n} presses a key drive doesn't know: name it as Playwright does, such as Meta+k.`,
  bad_role: (n) => `Step ${n} names a role drive doesn't know.`,
  not_ending_on_snapshot: () =>
    'A reach ends on a snapshot of what it reaches, so a run proves it got there.',
  snapshot_midway: (n) => `Step ${n} is a snapshot: only the last step is.`,
};

export function stepSays(step: ReachStep): string {
  if (step.click !== undefined) return step.click;
  if (step.type !== undefined) return `“${step.type}”`;
  if (step.key !== undefined) return step.key;
  return step.snapshot!;
}

export const REACH_SEPARATOR = ' › ';

export function reachLine(steps: readonly ReachStep[]): string {
  return steps.map(stepSays).join(REACH_SEPARATOR);
}

export const FEATURE_REACH = {
  rule: 'feature-reach',
  counts:
    'Each feature folder in the layout’s features without a reach script that reads: one per folder, counted on its `reach.ts`.',
  message: `Every feature folder holds a reach script, \`${REACH_FILE}\`: the developer's way to the feature as drive steps, ending on a snapshot of what it reaches. It is plain data that imports only types. Write one, then run it with \`ashlar drive <feature>\`.`,
} as const;

export const REACH_OUTCOMES = ['reached', 'stopped', 'no_reach', 'unreadable'] as const;
export type ReachOutcome = (typeof REACH_OUTCOMES)[number];

export interface ReachRun {
  feature: string;
  folder: string;
  outcome: ReachOutcome;
  steps: number;
  stoppedAt: number | null;
  step: string | null;
  says: string | null;
  ms: number;
}
