import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { AshlarError, type Loaded } from './config.ts';
import { PACKAGE } from './identity.ts';
import { ashlarRun, rehearseRun } from './runner.ts';
import { REACH_FILE } from './reach.ts';
import { SCHEME_VARIABLE } from './reachDrive.ts';

export const SKILLS = ['verify', 'onboard'] as const;
export type SkillName = (typeof SKILLS)[number];

export const isSkill = (v: unknown): v is SkillName =>
  typeof v === 'string' && (SKILLS as readonly string[]).includes(v);

export const SKILL_FILE: Readonly<Record<SkillName, string>> = {
  verify: '.claude/skills/verify/SKILL.md',
  onboard: '.claude/skills/onboard/SKILL.md',
};

export { ashlarRun } from './runner.ts';

export interface SkillConfig {
  drive: string | null;
  ashlar: string;
  attach?: string | null;
  rehearse?: string | null;
}

function attachSection(attach: string | null | undefined): string[] {
  if (attach)
    return ['Save them in your worktree, and don’t commit them.', '', ...attach.trimEnd().split('\n'), ''];
  return [
    'Save them in your worktree, and don’t commit them.',
    '',
    '## 4. Name them in your report',
    '',
    'For each file, say which feature it shows, by its name on the map, and in one line what it shows. The',
    'developer reads proof, not prose.',
    '',
  ];
}

function rehearseLines(rehearse: string | null | undefined, also = true): string[] {
  if (!rehearse) return [];
  return [
    '',
    `${also ? 'The project also rehearses its changes. ' : ''}Rehearse runs each feature’s reach script as a flow, on the base`,
    `and on your work, and compares them: \`${rehearse} run <feature folder>/reach.ts\`, from Rehearse 0.3.0.`,
    `\`${rehearse} list --affected <files>\` says which scenarios your work reaches, through Ashlar’s import graph.`,
  ];
}

function rehearseDriveSection(rehearse: string, ashlar: string): string[] {
  return [
    `The project rehearses its changes, and Rehearse drives its running app: \`${rehearse} drive start\` brings it up,`,
    `then \`${rehearse} drive click --name "Save"\`, \`type "A first note"\`, \`key Meta+k\`, \`snapshot\`,`,
    `\`screenshot proof.png\` and \`stop\` each take one step, and each takes \`--json\`. Rehearse drives from its`,
    `0.3.0; before then, take the screens and the video with the project’s own tooling.`,
    '',
    `\`${ashlar} drive <feature>\` walks a feature’s reach through \`${rehearse} drive\`, and stops at the first step that`,
    `fails, saying which and why. \`${ashlar} drive --all\` walks every feature.`,
    ...rehearseLines(rehearse, false),
  ];
}

function driveSection(drive: string | null, ashlar: string, rehearse?: string | null): string[] {
  if (!drive && rehearse) return rehearseDriveSection(rehearse, ashlar);
  if (!drive) {
    return [
      `This project has no drive command yet, so \`${ashlar} drive\` can’t walk its features. Run the work with the`,
      'project’s own tooling, and take the screens and the video with it.',
    ];
  }
  return [
    `The project drives its running app with \`${drive}\`. The first command starts the app on a scratch home`,
    `with a seeded scenario, and the app stays up between commands until \`${drive} stop\`:`,
    '',
    `- \`${drive} click --name "Save"\` clicks the one element with that accessible name. Add`,
    '  `--role button` when more than one element has it.',
    `- \`${drive} type "A first note"\` types into what has focus.`,
    `- \`${drive} key Meta+k\` presses a key, named as Playwright names it.`,
    `- \`${drive} snapshot\` prints the accessibility tree. With \`--name\`, it prints that element's, and fails`,
    '  when nothing on screen has that name.',
    `- \`${drive} screenshot proof.png\` saves the window as it is now.`,
    `- \`${drive} record proof.webm\` records what follows, and \`${drive} stop\` saves it and ends the app.`,
    '',
    'Each command takes `--json`, and then prints its result as one JSON object.',
    '',
    `First walk the reach of each feature your work changes with \`${ashlar} drive <feature>\`. It restarts the app:`,
    'it stops any app you left running, so the reach starts fresh on the seeded scenario in the scheme asked,',
    'and it stops the app again after. It runs each step and stops at the first that fails, saying which step',
    "and why. Give it `--scheme dark` to walk it in the dark scheme. For drive's own commands, put",
    `\`${SCHEME_VARIABLE}=dark\` in front of the first one. \`${ashlar} drive --all\` walks every feature.`,
    '',
    'Then drive through what your work changed, the way the developer would reach it, and read the snapshot:',
    'what it says is what the developer and a screen reader get.',
    ...rehearseLines(rehearse),
  ];
}

export function verifySkill(config: SkillConfig): string {
  const { drive, ashlar, attach } = config;
  const lines = [
    '---',
    'name: verify',
    'description: Check your own work in the running app before you report it finished. Use it when your item or task changes what the developer sees or does. Find the features it changes on the feature map, drive the running work through them, and show what you saw: screens and a short video.',
    '---',
    '',
    '# Verify your work',
    '',
    'Tests say the code does what they check. This says the work does what the developer will see. Drive the',
    'running app the way the developer reaches it, then show what you saw, so the review reads proof, not',
    'prose.',
    '',
    '## 1. Find the features your work changes',
    '',
    `Run \`${ashlar} map\`. It lists each feature: its name, its folder, its reach (the way in, as drive steps) and`,
    `its proofs (the tests in its folder). \`${ashlar} map --json\` prints the same map as JSON.`,
    '',
    'Your work changes a feature when it changes a file in that feature’s folder. Say each feature by its name',
    'on the map: in your report, and on everything you attach. The developer and the other agents then mean',
    'one thing by one name.',
    '',
    '## 2. Drive the running work',
    '',
    ...driveSection(drive, ashlar, config.rehearse),
    '',
    'If a reach stops, fix the work, not the reach. Change a reach script only when the way in itself changed,',
    `and run \`${ashlar} drive <feature>\` until it reaches. A feature folder without a \`${REACH_FILE}\` is a break`,
    `that \`${ashlar} check\` counts: when you add a feature folder, write its reach script.`,
    '',
    'A reach script is plain data: its default export is `{ name, steps }`, and it imports only types, with',
    `\`import type { ReachScript } from '${PACKAGE}/reach'\`. Node reads it as it is, so it imports no`,
    'component, no other module and nothing to run. Its steps name elements by the words on screen, as the',
    'snapshot shows them, and its name is the feature’s own: no other feature may use it.',
    '',
    '## 3. Take screens and a short video',
    '',
    '- A screen of each state your work changed, in the light scheme and in the dark one.',
    '- A short video of the developer’s way through the change: start recording just before the steps that',
    '  show it and stop just after, so it runs under a minute.',
    '',
    ...attachSection(attach),
  ];
  return lines.join('\n');
}

export type SkillLoaded = Pick<Loaded, 'drive' | 'root'> & Partial<Pick<Loaded, 'skills' | 'onboard'>>;

function attachOf(config: SkillLoaded): string | null {
  const file = config.skills?.verify.attach;
  if (!file) return null;
  const path = join(config.root, file);
  if (!existsSync(path)) {
    throw new AshlarError(`skills.verify.attach names ${file}, and there is no such file.`, 'config');
  }
  return readFileSync(path, 'utf8');
}

export function onboardSkill(
  ashlar: string,
  decisions: string = 'DECISIONS.md',
  rules: string = '.claude/rules',
): string {
  return [
    '---',
    'name: onboard',
    'description: Learn what a part of this codebase needs before you change it, and keep what people decide. Use it before you change files in an area you have not worked in, and whenever a person tells you how something should be done.',
    '---',
    '',
    '# Know the area before you change it',
    '',
    `Before you change files, run \`${ashlar} brief <the files or folders>\`. It prints only what that area needs:`,
    'the data rules, the rules that apply there, the folder rules and their gotchas, the decisions people made',
    'about it, the features it touches and the questions still open there. Follow what it says. It never holds',
    'access or account details, and you never ask for them.',
    '',
    '## When a person decides something',
    '',
    `When a person tells you how something should be done, and it should outlive your task, record it with`,
    `\`${ashlar} decide\`, in their words, with their handle, the area and the kind:`,
    '',
    '```sh',
    `${ashlar} decide "What they decided, in their words." --areas src/area --by @their-handle --kind rule`,
    '```',
    '',
    `It adds one line to \`${decisions}\` with today's date, and prints it. Commit it with your change.`,
    '',
    'Add a line only on a person’s word, never on your own guess. The kinds are `decision`, `rule`, `trust`',
    '(a document is current), `access` (who grants access to what, never a credential), `owner` (the text is',
    'the owner’s handle) and `setup` (how to run something).',
    '',
    `A rule that belongs to a folder can also go in \`${rules}/<folder>.md\`, with \`paths:\` in its`,
    'frontmatter, so every agent meets it when it opens those files. Mark one that guards against a mistake',
    'made before with `gotcha: <ticket>`.',
    '',
    '## Never',
    '',
    '- Never put a secret, a credential, a token or an account detail anywhere in the repository. Ashlar',
    '  refuses a knowledge file that holds one.',
    `- Never edit the generated guide. Run \`${ashlar} onboard\` to write it again from its sources.`,
    '',
  ].join('\n');
}

export function skillText(name: SkillName, config: SkillLoaded): string {
  switch (name) {
    case 'verify':
      return verifySkill({
        drive: config.drive,
        ashlar: ashlarRun(config.root),
        attach: attachOf(config),
        rehearse: rehearseRun(config.root),
      });
    case 'onboard':
      return onboardSkill(ashlarRun(config.root), config.onboard?.decisions, config.onboard?.rules);
  }
}

export type SkillWrite = 'written' | 'same' | 'replaced';

function inside(root: string, path: string): boolean {
  const from = relative(root, path);
  return from === '' || (!from.startsWith('..') && !isAbsolute(from));
}

function nearest(path: string): string {
  let at = path;
  while (!existsSync(at) && dirname(at) !== at) at = dirname(at);
  return at;
}

function linkedOut(root: string, file: string): boolean {
  if (!lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) return false;
  try {
    return !inside(root, realpathSync(file));
  } catch {
    return true;
  }
}

export function writeSkill(
  config: SkillLoaded,
  name: SkillName,
  options: { force?: boolean } = {},
): SkillWrite {
  const shown = SKILL_FILE[name];
  const file = join(config.root, shown);
  const text = skillText(name, config);
  const root = realpathSync(config.root);
  if (!inside(root, realpathSync(nearest(dirname(file)))) || linkedOut(root, file)) {
    throw new AshlarError(`${shown} leads out of the project: Ashlar writes skills only into it.`, 'refused');
  }
  mkdirSync(dirname(file), { recursive: true });
  const was = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (was === text) return 'same';
  if (was !== null && !options.force) {
    throw new AshlarError(
      `${shown} differs from Ashlar's ${name} skill: give \`--force\` to replace it with Ashlar's.`,
      'refused',
    );
  }
  writeFileSync(file, text);
  return was === null ? 'written' : 'replaced';
}

export const SKILL_WRITE_WORDS: { readonly [W in SkillWrite]: (file: string) => string } = {
  written: (file) => `Wrote ${file}.`,
  same: (file) => `${file} is already Ashlar's skill.`,
  replaced: (file) => `Replaced ${file} with Ashlar's skill.`,
};
