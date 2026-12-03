import { describe, expect, it } from 'vitest';
import {
  DRIVE_COMMANDS,
  DRIVE_USAGE,
  DRIVE_USAGE_REFUSALS,
  DRIVE_USAGE_WORDS,
  driveArgv,
  driveResultText,
  exitOf,
  parseDrive,
  stepCommand,
  type DriveCommand,
} from './drive.ts';
import { SIDEBAR, START } from './test/featureMap.ts';

const refusalOf = (argv: string[]) => {
  const parsed = parseDrive(argv);
  return parsed.ok ? null : parsed.refusal;
};

const COMMANDS: DriveCommand[] = [
  { command: 'click', name: 'Delete path…', role: null },
  { command: 'click', name: 'Atlas', role: 'treeitem' },
  { command: 'type', text: 'A fix for the board' },
  { command: 'key', key: 'Meta+k' },
  { command: 'snapshot', name: null, role: null },
  { command: 'snapshot', name: 'Rename project', role: 'dialog' },
  { command: 'screenshot', file: 'proof.png' },
  { command: 'record', file: 'out/proof.webm' },
  { command: 'stop' },
];

describe('the drive commands', () => {
  it('parse back from the arguments they print', () => {
    for (const command of COMMANDS)
      expect(parseDrive(driveArgv(command))).toEqual({ ok: true, command, json: false });
  });

  it('read flags with = and --json anywhere', () => {
    expect(parseDrive(['click', '--json', '--name=Delete path…'])).toEqual({
      ok: true,
      command: { command: 'click', name: 'Delete path…', role: null },
      json: true,
    });
  });

  it('refuse what they can’t run, in words', () => {
    expect(refusalOf([])).toBe('no_command');
    expect(refusalOf(['--json'])).toBe('no_command');
    expect(refusalOf(['drag'])).toBe('unknown_command');
    expect(refusalOf(['click'])).toBe('no_name');
    expect(refusalOf(['click', '--name'])).toBe('flag_value');
    expect(refusalOf(['click', '--name', '--role', 'button'])).toBe('flag_value');
    expect(refusalOf(['click', '--label', 'x'])).toBe('unknown_flag');
    expect(refusalOf(['click', '--name', 'x', '--role', 'buton'])).toBe('bad_role');
    expect(refusalOf(['snapshot', '--role', 'dialog'])).toBe('role_without_name');
    expect(refusalOf(['click', 'x', '--name', 'y'])).toBe('extra');
    expect(refusalOf(['type'])).toBe('no_text');
    expect(refusalOf(['type', 'a', 'b'])).toBe('extra');
    expect(refusalOf(['key'])).toBe('no_key');
    expect(refusalOf(['key', 'Hyper+k'])).toBe('bad_key');
    expect(refusalOf(['screenshot'])).toBe('no_file');
    expect(refusalOf(['screenshot', 'proof.jpg'])).toBe('bad_file');
    expect(refusalOf(['record', '.webm'])).toBe('bad_file');
    expect(refusalOf(['stop', 'now'])).toBe('extra');
    for (const refusal of DRIVE_USAGE_REFUSALS)
      expect(DRIVE_USAGE_WORDS[refusal]('screenshot')).toMatch(/\.$/);
  });

  it('are each in the usage', () => {
    for (const verb of DRIVE_COMMANDS) expect(DRIVE_USAGE).toContain(`drive ${verb}`);
  });

  it('take a reach script’s steps', () => {
    expect(SIDEBAR.steps.map(stepCommand)).toEqual([
      { command: 'click', name: 'Atlas', role: 'treeitem' },
      { command: 'click', name: 'More', role: null },
      { command: 'click', name: 'Rename…', role: null },
      { command: 'snapshot', name: 'Rename project', role: 'dialog' },
    ]);
    expect(START.steps.map(stepCommand).map((c) => c.command)).toEqual(['key', 'type', 'key', 'snapshot']);
  });

  it('end with a result, its exit code and its text', () => {
    const done = { ok: true, command: 'screenshot', ms: 120, file: 'proof.png', tree: null } as const;
    const tree = {
      ok: true,
      command: 'snapshot',
      ms: 30,
      file: null,
      tree: '- dialog "Rename project"',
    } as const;
    const lost = {
      ok: false,
      command: 'click',
      ms: 5000,
      failure: 'not_found',
      says: 'Nothing on screen is named “Rename…”.',
    } as const;
    const usage = {
      ok: false,
      command: null,
      ms: 0,
      failure: 'usage',
      says: 'Name a drive command.',
    } as const;
    expect([done, tree, lost, usage].map(exitOf)).toEqual([0, 0, 1, 2]);
    expect(driveResultText(done)).toBe('Saved proof.png.\n');
    expect(driveResultText(tree)).toBe('- dialog "Rename project"\n');
    expect(driveResultText(lost)).toBe('Nothing on screen is named “Rename…”.\n');
  });
});
