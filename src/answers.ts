import { affected, type AffectedReport } from './affected.ts';
import { check, type CheckOptions, type CheckReport } from './check.ts';
import { AshlarError, type Loaded } from './config.ts';
import { buildMap, featuresOf, type Feature } from './features.ts';
import { brief, type Brief } from './onboard/brief.ts';
import { onboard, type OnboardReport } from './onboard/onboard.ts';

export function checkAnswer(config: Loaded, options: CheckOptions) {
  const checked: CheckReport = check(config, options);
  const { warnings, ...report } = checked;
  return { checked, warnings, json: { version: 1 as const, ...report } };
}

export function affectedAnswer(config: Loaded, files: readonly string[], since: string | undefined) {
  if (files.length === 0 && since === undefined) {
    throw new AshlarError('Name the changed files, or give `--since <ref>`.');
  }
  const report: AffectedReport = affected(config, { files: [...files], since });
  return { report, json: { version: 1 as const, ...report } };
}

export function mapAnswer(config: Loaded) {
  const features: Feature[] = featuresOf(config);
  return { features, json: buildMap(config, features) };
}

export function onboardAnswer(config: Loaded, checkOnly: boolean): OnboardReport {
  return onboard(config, { check: checkOnly });
}

export function briefAnswer(config: Loaded, files: readonly string[], cwd?: string): Brief {
  if (files.length === 0) throw new AshlarError('Name the files or folders the agent will change.');
  return brief(config, files, cwd);
}
