import { existsSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ashlarRun, SKILL_FILE, skillText, verifySkill, writeSkill } from './skill.ts';
import { scratch } from './test/scratch.ts';

const DESKTOP = { drive: 'pnpm drive', ashlar: 'pnpm exec ashlar' };

const LOCK = { 'pnpm-lock.yaml': '' };

describe('the verify skill', () => {
  it('is a skill an agent loads by its name and description', () => {
    const text = verifySkill(DESKTOP);
    expect(text).toMatch(
      /^---\nname: verify\ndescription: Check your own work in the running app[^\n]+\n---\n/,
    );
    expect(text.endsWith('\n')).toBe(true);
  });

  it('teaches the map, drive, screens and video, and asks for them in the report', () => {
    const text = verifySkill(DESKTOP);
    for (const said of [
      '`pnpm exec ashlar map`',
      '`pnpm exec ashlar map --json`',
      '`pnpm exec ashlar drive <feature>`',
      'It restarts the app',
      '`pnpm exec ashlar drive --all`',
      '`--scheme dark`',
      '`pnpm drive click --name "Save"`',
      '`pnpm drive screenshot proof.png`',
      '`pnpm drive record proof.webm`',
      '`pnpm drive stop`',
      '## 4. Name them in your report',
      "import type { ReachScript } from '@kurvball/ashlar/reach'",
      'plain data',
      'imports only types',
    ]) {
      expect(text).toContain(said);
    }
  });

  it('names the project’s own drive command, or says it has none', () => {
    expect(verifySkill({ drive: 'npm run drive', ashlar: 'npx --no-install ashlar' })).toContain(
      '`npm run drive snapshot`',
    );
    const none = verifySkill({ drive: null, ashlar: 'npx --no-install ashlar' });
    expect(none).toContain('This project has no drive command yet');
    expect(none).not.toContain('drive click');
    expect(skillText('verify', { root: scratch(LOCK), drive: DESKTOP.drive })).toBe(verifySkill(DESKTOP));
  });
});

describe('a project that rehearses', () => {
  it('drives through rehearse drive, and names the flows Rehearse runs', () => {
    const root = scratch({ ...LOCK, 'rehearse.yaml': 'base: main\n' });
    const text = skillText('verify', { root, drive: null });
    expect(text).toContain('`pnpm exec rehearse drive start`');
    expect(text).toContain('`pnpm exec rehearse drive click --name "Save"`');
    expect(text).toContain('`pnpm exec rehearse run <feature folder>/reach.ts`, from Rehearse 0.3.0');
    expect(text).toContain('`pnpm exec rehearse list --affected <files>`');
    expect(text).not.toContain('DRIVE_SCHEME');
    expect(text).not.toContain('drive record');
  });
});

describe("the project's own attach section", () => {
  it('takes the place of the report section, read from the file the config names', () => {
    const root = scratch({ ...LOCK, 'docs/attach.md': '## 4. Attach them\n\nWith `upload_screens`.\n' });
    const text = skillText('verify', {
      root,
      drive: DESKTOP.drive,
      skills: { verify: { attach: 'docs/attach.md' } },
    });
    expect(text).toContain('## 4. Attach them\n\nWith `upload_screens`.\n');
    expect(text).not.toContain('Name them in your report');
  });

  it('says so when the file it names is missing', () => {
    expect(() =>
      skillText('verify', { root: scratch(LOCK), drive: null, skills: { verify: { attach: 'gone.md' } } }),
    ).toThrow('skills.verify.attach names gone.md, and there is no such file.');
  });
});

describe('the command the skill runs Ashlar with', () => {
  it('is the project’s package manager’s, so it runs where ashlar isn’t on the PATH', () => {
    expect(ashlarRun(scratch(LOCK))).toBe('pnpm exec ashlar');
    expect(ashlarRun(scratch({ 'yarn.lock': '' }))).toBe('yarn ashlar');
    expect(ashlarRun(scratch({ 'bun.lock': '' }))).toBe('bun run ashlar');
    expect(ashlarRun(scratch({ 'package-lock.json': '' }))).toBe('npx --no-install ashlar');
    expect(verifySkill(DESKTOP)).not.toMatch(/`ashlar /);
  });

  it('finds the lockfile of the workspace a package sits in', () => {
    const root = scratch({ 'pnpm-lock.yaml': '', 'packages/app/package.json': '{}' });
    expect(ashlarRun(`${root}/packages/app`)).toBe('pnpm exec ashlar');
  });

  it('stops looking at an npm lockfile or the repository root', () => {
    const above = scratch({ 'yarn.lock': '', 'app/package-lock.json': '', 'repo/.git/HEAD': '' });
    expect(ashlarRun(`${above}/app`)).toBe('npx --no-install ashlar');
    expect(ashlarRun(`${above}/repo`)).toBe('npx --no-install ashlar');
  });

  it('never runs a bare npx ashlar, which would fetch an unrelated package', () => {
    for (const lock of ['pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'package-lock.json']) {
      expect(ashlarRun(scratch({ [lock]: '' }))).not.toMatch(/^(npx|bunx) ashlar$/);
    }
  });
});

describe('writing the verify skill', () => {
  it('writes it into the project, then finds it the same', () => {
    const root = scratch(LOCK);
    expect(writeSkill({ root, ...DESKTOP }, 'verify')).toBe('written');
    const file = join(root, SKILL_FILE.verify);
    expect(readFileSync(file, 'utf8')).toBe(verifySkill(DESKTOP));
    expect(writeSkill({ root, ...DESKTOP }, 'verify')).toBe('same');
  });

  it('refuses to replace one that differs, unless forced', () => {
    const root = scratch({ ...LOCK, [SKILL_FILE.verify]: '# Our own way\n' });
    expect(() => writeSkill({ root, ...DESKTOP }, 'verify')).toThrow(
      ".claude/skills/verify/SKILL.md differs from Ashlar's verify skill: give `--force` to replace it with Ashlar's.",
    );
    expect(readFileSync(join(root, SKILL_FILE.verify), 'utf8')).toBe('# Our own way\n');
    expect(writeSkill({ root, ...DESKTOP }, 'verify', { force: true })).toBe('replaced');
    expect(readFileSync(join(root, SKILL_FILE.verify), 'utf8')).toBe(verifySkill(DESKTOP));
  });

  it('writes nothing through a link that leads out of the project', () => {
    const root = scratch();
    const elsewhere = scratch();
    mkdirSync(join(root, '.claude'), { recursive: true });
    symlinkSync(elsewhere, join(root, '.claude/skills'));
    expect(() => writeSkill({ root, ...DESKTOP }, 'verify')).toThrow(
      '.claude/skills/verify/SKILL.md leads out of the project: Ashlar writes skills only into it.',
    );
    expect(existsSync(join(elsewhere, 'verify'))).toBe(false);
  });

  it('writes nothing through a SKILL.md that links out of the project, even when forced', () => {
    const root = scratch();
    const elsewhere = scratch({ 'theirs.md': '# Not the project’s\n' });
    mkdirSync(join(root, '.claude/skills/verify'), { recursive: true });
    symlinkSync(join(elsewhere, 'theirs.md'), join(root, SKILL_FILE.verify));
    expect(() => writeSkill({ root, ...DESKTOP }, 'verify', { force: true })).toThrow(
      '.claude/skills/verify/SKILL.md leads out of the project: Ashlar writes skills only into it.',
    );
    expect(readFileSync(join(elsewhere, 'theirs.md'), 'utf8')).toBe('# Not the project’s\n');
  });
});
