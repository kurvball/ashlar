import { describe, expect, it } from 'vitest';
import * as drive from './drive.ts';
import * as index from './index.ts';
import * as map from './map.ts';
import * as reach from './reach.ts';

const names = (module: object): string[] => Object.keys(module).sort();

describe("each entry point's names", () => {
  it('keeps what @kurvball/ashlar exports, which the projects that use it import', () => {
    expect(names(index)).toEqual([
      'AshlarError',
      'DECISION_KINDS',
      'DRIVE_COMMANDS',
      'FEATURE_REACH',
      'LEDGER_EXPORT',
      'LINT_RULES',
      'MAP_VERSION',
      'REACH_FILE',
      'RULES',
      'SCHEMES',
      'SCHEME_VARIABLE',
      'SERVICE_PACKAGES',
      'SKILLS',
      'SKILL_FILE',
      'STACKS',
      'brief',
      'buildMap',
      'checkConfig',
      'checkText',
      'decide',
      'decideText',
      'defineConfig',
      'driveLine',
      'featureFolders',
      'featuresOf',
      'ledgerOf',
      'loadConfig',
      'onboard',
      'onboardSkill',
      'parseDecisions',
      'parseDrive',
      'parseRule',
      'questionsOf',
      'reachScriptOf',
      'readLedger',
      'settle',
      'snapshot',
      'verifySkill',
    ]);
  });

  it('keeps the reach grammar a reach script and a drive tool import', () => {
    expect(names(reach)).toEqual([
      'DRIVE_ROLES',
      'FEATURE_REACH',
      'MODIFIERS',
      'NAMED_KEYS',
      'REACH_FILE',
      'REACH_LIMITS',
      'REACH_OUTCOMES',
      'REACH_REFUSALS',
      'REACH_SEPARATOR',
      'REACH_WORDS',
      'isDriveKey',
      'isDriveRole',
      'reachLine',
      'reachScriptOf',
      'stepSays',
    ]);
  });

  it('keeps the drive grammar a project’s drive command is built on', () => {
    expect(names(drive)).toEqual([
      'DRIVE_COMMANDS',
      'DRIVE_EXIT',
      'DRIVE_FAILURES',
      'DRIVE_FAILURE_WORDS',
      'DRIVE_FILES',
      'DRIVE_USAGE',
      'DRIVE_USAGE_REFUSALS',
      'DRIVE_USAGE_WORDS',
      'SCHEME_VARIABLE',
      'driveArgv',
      'driveResultText',
      'exitOf',
      'isDriveVerb',
      'parseDrive',
      'stepCommand',
    ]);
  });

  it('keeps the feature map’s builders', () => {
    expect(names(map)).toEqual([
      'MAP_VERSION',
      'UNREAD_REACH',
      'featureMap',
      'mapFeature',
      'mapStep',
      'mapText',
      'nameOfFolder',
    ]);
  });
});
