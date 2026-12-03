import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  FEATURE_REACH,
  isDriveKey,
  reachLine,
  reachScriptOf,
  REACH_LIMITS,
  REACH_REFUSALS,
  REACH_WORDS,
  type ReachScript,
} from './reach.ts';
import { SIDEBAR, START } from './test/featureMap.ts';

const refusalOf = (v: unknown) => {
  const read = reachScriptOf(v);
  return read.ok ? null : { refusal: read.refusal, step: read.step };
};

describe('a reach script', () => {
  it('holds a name and drive steps that end on a snapshot, in the typecheck', () => {
    expectTypeOf(SIDEBAR).toMatchTypeOf<ReachScript>();
    expectTypeOf<{ name: string; steps: [{ click: string }] }>().not.toMatchTypeOf<ReachScript>();
    expectTypeOf<{
      name: string;
      steps: [{ click: string; type: string }, { snapshot: string }];
    }>().not.toMatchTypeOf<ReachScript>();
    expectTypeOf<{
      name: string;
      steps: [{ snapshot: string }, { click: string }, { snapshot: string }];
    }>().not.toMatchTypeOf<ReachScript>();
    expectTypeOf<{
      name: string;
      steps: [{ type: string; role: 'button' }, { snapshot: string }];
    }>().not.toMatchTypeOf<ReachScript>();
    expectTypeOf<{
      name: string;
      steps: [{ click: string; role: 'buton' }, { snapshot: string }];
    }>().not.toMatchTypeOf<ReachScript>();
  });

  it('reads at run time as the typecheck holds it', () => {
    expect(reachScriptOf(SIDEBAR)).toEqual({ ok: true, script: SIDEBAR });
    expect(reachScriptOf({ ...START, name: '  Start ' })).toEqual({ ok: true, script: START });
  });

  it('refuses what drive couldn’t run, naming the step', () => {
    const end = { snapshot: 'Start' };
    expect(refusalOf(null)).toEqual({ refusal: 'not_a_script', step: null });
    expect(refusalOf({ steps: [end] })).toEqual({ refusal: 'no_name', step: null });
    expect(refusalOf({ name: 'x'.repeat(REACH_LIMITS.name + 1), steps: [end] })?.refusal).toBe('long_name');
    expect(refusalOf({ name: 'Start', steps: [] })?.refusal).toBe('no_steps');
    expect(refusalOf({ name: 'Start', steps: Array(REACH_LIMITS.steps + 1).fill(end) })?.refusal).toBe(
      'too_many_steps',
    );
    expect(refusalOf({ name: 'Start', steps: [{ click: 'A', type: 'b' }, end] })).toEqual({
      refusal: 'bad_step',
      step: 1,
    });
    expect(refusalOf({ name: 'Start', steps: [{ type: 'b', role: 'button' }, end] })?.refusal).toBe(
      'bad_step',
    );
    expect(refusalOf({ name: 'Start', steps: [{ click: 'A', role: 'buton' }, end] })?.refusal).toBe(
      'bad_role',
    );
    expect(refusalOf({ name: 'Start', steps: [{ key: 'Hyper+k' }, end] })).toEqual({
      refusal: 'bad_key',
      step: 1,
    });
    expect(refusalOf({ name: 'Start', steps: [{ click: 'A' }] })).toEqual({
      refusal: 'not_ending_on_snapshot',
      step: 1,
    });
    expect(refusalOf({ name: 'Start', steps: [{ click: 'A' }, end, end] })).toEqual({
      refusal: 'snapshot_midway',
      step: 2,
    });
  });

  it('says each refusal in words', () => {
    for (const refusal of REACH_REFUSALS) expect(REACH_WORDS[refusal](3)).toMatch(/\.$/);
    expect(REACH_WORDS.bad_step(3)).toContain('Step 3');
  });

  it('reads as the developer’s way to the feature', () => {
    expect(reachLine(SIDEBAR.steps)).toBe('Atlas › More › Rename… › Rename project');
    expect(reachLine(START.steps)).toBe('Meta+n › “A fix for the board” › Enter › Start');
  });

  it('presses the keys Playwright names', () => {
    for (const key of ['Enter', 'Meta+k', 'Meta+Shift+p', 'ControlOrMeta+j', 'F5', ',', 'ArrowDown'])
      expect(isDriveKey(key)).toBe(true);
    for (const key of ['', 'enter', 'Meta+', 'Hyper+k', 'ControlOrMeta', 'kk', 7])
      expect(isDriveKey(key)).toBe(false);
  });

  it('is what the feature-reach rule counts', () => {
    expect(FEATURE_REACH.rule).toBe('feature-reach');
    expect(FEATURE_REACH.message).toContain('reach.ts');
  });
});
