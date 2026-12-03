import { isDriveKey, isDriveRole, type DriveRole, type ReachStep } from './reach.ts';

export const DRIVE_COMMANDS = ['click', 'type', 'key', 'snapshot', 'screenshot', 'record', 'stop'] as const;
export type DriveVerb = (typeof DRIVE_COMMANDS)[number];

export const isDriveVerb = (v: unknown): v is DriveVerb =>
  typeof v === 'string' && (DRIVE_COMMANDS as readonly string[]).includes(v);

export type DriveCommand =
  | { command: 'click'; name: string; role: DriveRole | null }
  | { command: 'type'; text: string }
  | { command: 'key'; key: string }
  | { command: 'snapshot'; name: string | null; role: DriveRole | null }
  | { command: 'screenshot'; file: string }
  | { command: 'record'; file: string }
  | { command: 'stop' };

export const DRIVE_FILES = { screenshot: '.png', record: '.webm' } as const;

export const DRIVE_USAGE = `Usage:
  drive click --name <name> [--role <role>]
      Clicks the one element with that accessible name, of that role if given.
  drive type <text>
      Types the text into what has focus.
  drive key <key>
      Presses a key, named as Playwright does: Enter, Escape, Meta+k, or ControlOrMeta+j for ⌘ on a Mac and Ctrl elsewhere.
  drive snapshot [--name <name> [--role <role>]]
      Prints the accessibility tree, or the subtree of the one element with that name.
      With --name it fails when no element has that name.
  drive screenshot <file.png>
      Saves the window as it is now.
  drive record <file.webm>
      Records what follows into the file, which stop saves.
  drive stop
      Saves any recording and ends the app.
Each command takes --json, and then prints its result as one JSON object.
The first command starts the app on a scratch home; it stays up until stop.
Each command reads DRIVE_SCHEME=light|dark, and the app shows that colour scheme from then on.
`;

export const SCHEME_VARIABLE = 'DRIVE_SCHEME';

export const DRIVE_USAGE_REFUSALS = [
  'no_command',
  'unknown_command',
  'unknown_flag',
  'flag_value',
  'no_name',
  'role_without_name',
  'bad_role',
  'no_text',
  'no_key',
  'bad_key',
  'no_file',
  'bad_file',
  'extra',
] as const;
export type DriveUsageRefusal = (typeof DRIVE_USAGE_REFUSALS)[number];

export type DriveParse =
  | { ok: true; command: DriveCommand; json: boolean }
  | { ok: false; refusal: DriveUsageRefusal; says: string };

export const DRIVE_USAGE_WORDS: { readonly [R in DriveUsageRefusal]: (said: string) => string } = {
  no_command: () => `Name a drive command: ${DRIVE_COMMANDS.join(', ')}.`,
  unknown_command: (said) => `Drive has no ${said} command: ${DRIVE_COMMANDS.join(', ')}.`,
  unknown_flag: (said) => `Drive's ${said} takes no such flag.`,
  flag_value: (said) => `Give \`--${said}\` a value.`,
  no_name: () => 'Give `click` the element’s accessible name: `--name "Delete path…"`.',
  role_without_name: () => '`--role` narrows `--name`: give the name too.',
  bad_role: (said) => `Drive knows no ${said} role.`,
  no_text: () => 'Give `type` its text.',
  no_key: () => 'Give `key` the key to press.',
  bad_key: (said) => `Drive can't press ${said}: name it as Playwright does, such as Enter or Meta+k.`,
  no_file: (said) => `Give \`${said}\` its file.`,
  bad_file: (said) =>
    `\`${said}\` saves a ${DRIVE_FILES[said as keyof typeof DRIVE_FILES] ?? ''} file: name it so.`,
  extra: (said) => `Drive's ${said} takes nothing more.`,
};

const FLAGS: Readonly<Record<DriveVerb, readonly string[]>> = {
  click: ['name', 'role'],
  type: [],
  key: [],
  snapshot: ['name', 'role'],
  screenshot: [],
  record: [],
  stop: [],
};

const no = (refusal: DriveUsageRefusal, said = ''): DriveParse => ({
  ok: false,
  refusal,
  says: DRIVE_USAGE_WORDS[refusal](said),
});

function commandOf(
  verb: DriveVerb,
  positional: string[],
  values: Map<string, string>,
): DriveCommand | DriveParse {
  const name = values.get('name') ?? null;
  const roleSaid = values.get('role');
  if (roleSaid !== undefined && !isDriveRole(roleSaid)) return no('bad_role', roleSaid);
  const role = roleSaid ?? null;
  if (role && !name) return no('role_without_name');
  const one = positional.length === 1 ? positional[0]! : null;
  if (positional.length > 1 || (positional.length === 1 && ['click', 'snapshot', 'stop'].includes(verb)))
    return no('extra', verb);
  switch (verb) {
    case 'click':
      return name ? { command: 'click', name, role } : no('no_name');
    case 'snapshot':
      return { command: 'snapshot', name, role };
    case 'type':
      return one ? { command: 'type', text: one } : no('no_text');
    case 'key':
      if (!one) return no('no_key');
      return isDriveKey(one) ? { command: 'key', key: one } : no('bad_key', one);
    case 'screenshot':
    case 'record':
      if (!one) return no('no_file', verb);
      return one.toLowerCase().endsWith(DRIVE_FILES[verb]) && one.length > DRIVE_FILES[verb].length
        ? { command: verb, file: one }
        : no('bad_file', verb);
    case 'stop':
      return { command: 'stop' };
  }
}

export function parseDrive(argv: readonly string[]): DriveParse {
  const [verb, ...rest] = argv;
  if (verb === undefined || verb.startsWith('--')) return no('no_command');
  if (!isDriveVerb(verb)) return no('unknown_command', verb);
  const positional: string[] = [];
  const values = new Map<string, string>();
  let json = false;
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i]!;
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const equals = arg.indexOf('=');
    const flag = arg.slice(2, equals === -1 ? undefined : equals);
    if (flag === 'json' && equals === -1) {
      json = true;
      continue;
    }
    if (!FLAGS[verb].includes(flag)) return no('unknown_flag', `${verb} --${flag}`);
    if (equals === -1) i += 1;
    const value = (equals === -1 ? rest[i] : arg.slice(equals + 1))?.trim();
    if (!value || value.startsWith('--')) return no('flag_value', flag);
    values.set(flag, value);
  }
  const command = commandOf(verb, positional, values);
  return 'ok' in command ? command : { ok: true, command, json };
}

export function driveArgv(c: DriveCommand): string[] {
  const role = (r: DriveRole | null): string[] => (r ? ['--role', r] : []);
  switch (c.command) {
    case 'click':
      return ['click', '--name', c.name, ...role(c.role)];
    case 'snapshot':
      return ['snapshot', ...(c.name ? ['--name', c.name] : []), ...role(c.role)];
    case 'type':
      return ['type', c.text];
    case 'key':
      return ['key', c.key];
    case 'screenshot':
    case 'record':
      return [c.command, c.file];
    case 'stop':
      return ['stop'];
  }
}

export function stepCommand(step: ReachStep): DriveCommand {
  if (step.click !== undefined) return { command: 'click', name: step.click, role: step.role ?? null };
  if (step.type !== undefined) return { command: 'type', text: step.type };
  if (step.key !== undefined) return { command: 'key', key: step.key };
  return { command: 'snapshot', name: step.snapshot!, role: step.role ?? null };
}

export const DRIVE_FAILURES = [
  'usage',
  'not_found',
  'ambiguous',
  'not_running',
  'timed_out',
  'crashed',
] as const;
export type DriveFailure = (typeof DRIVE_FAILURES)[number];

export interface DriveDone {
  ok: true;
  command: DriveVerb;
  ms: number;
  file: string | null;
  tree: string | null;
}

export interface DriveFailed {
  ok: false;
  command: DriveVerb | null;
  ms: number;
  failure: DriveFailure;
  says: string;
}

export type DriveResult = DriveDone | DriveFailed;

export const DRIVE_EXIT = { done: 0, failed: 1, usage: 2 } as const;

export const exitOf = (r: DriveResult): number =>
  r.ok ? DRIVE_EXIT.done : r.failure === 'usage' ? DRIVE_EXIT.usage : DRIVE_EXIT.failed;

export const DRIVE_FAILURE_WORDS: {
  readonly [F in Exclude<DriveFailure, 'usage'>]: (name: string | null) => string;
} = {
  not_found: (name) => `Nothing on screen is named ${name ? `“${name}”` : 'that'}.`,
  ambiguous: (name) =>
    `More than one element is named ${name ? `“${name}”` : 'that'}: give \`--role\` to say which.`,
  not_running: () => 'The app isn’t running: drive starts it with its first command.',
  timed_out: (name) => `${name ? `“${name}”` : 'It'} didn’t answer in time.`,
  crashed: () => 'The app stopped while drive was using it.',
};

export function driveResultText(r: DriveResult): string {
  if (!r.ok) return `${r.says}\n`;
  if (r.tree !== null) return r.tree.endsWith('\n') ? r.tree : `${r.tree}\n`;
  if (r.file !== null) return `Saved ${r.file}.\n`;
  return '';
}
