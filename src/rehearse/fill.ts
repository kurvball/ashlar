import type { Loaded } from '../config.ts';
import { featuresOf } from '../features.ts';
import { REACH_FILE, type ReachStep } from '../reach.ts';

export const REHEARSE_CONTRACT = 1;

export interface FlowEntry {
  path: string;
  covers: string[];
}

export interface RehearseFlow {
  file: string;
  flow: { name: string; covers: string[]; steps: ReachStep[] };
}

export interface RehearseFill {
  v: typeof REHEARSE_CONTRACT;
  manifest: { version: 1; scenarios?: { flows: FlowEntry[] } };
  flows: RehearseFlow[];
  missing: string[];
}

export function rehearseFill(config: Loaded): RehearseFill {
  const features = featuresOf(config);
  const plain = (folder: string): boolean => !/[*?[\]{}]/.test(folder);
  const reached = features.flatMap((feature) =>
    feature.reach?.ok && plain(feature.folder) ? [{ feature, script: feature.reach.script }] : [],
  );
  const entries = reached.map(({ feature }) => ({
    path: `${feature.folder}/${REACH_FILE}`,
    covers: [`${feature.folder}/**`],
  }));
  return {
    v: REHEARSE_CONTRACT,
    manifest: { version: 1, ...(entries.length > 0 && { scenarios: { flows: entries } }) },
    flows: reached.map(({ feature, script }) => ({
      file: `${feature.folder}/${REACH_FILE}`,
      flow: { name: script.name, covers: [`${feature.folder}/**`], steps: [...script.steps] },
    })),
    missing: features
      .filter((feature) => !reached.some((r) => r.feature === feature))
      .map((feature) => feature.folder),
  };
}

const quoted = (text: string): string => `'${text.replaceAll("'", "''")}'`;

export function fillText(fill: RehearseFill): string {
  const lines = [
    '# Ashlar fills these blocks of rehearse.yaml: each feature’s reach script is a flow, and it',
    '# covers its feature’s folder. rehearse list --affected asks `ashlar dependents` for the rest.',
    'scenarios:',
    '  flows:',
  ];
  if (fill.manifest.scenarios) {
    for (const entry of fill.manifest.scenarios.flows) {
      lines.push(
        `    - path: ${quoted(entry.path)}`,
        `      covers: [${entry.covers.map(quoted).join(', ')}]`,
      );
    }
  } else lines.push('    []');
  if (fill.missing.length > 0) {
    const one = fill.missing.length === 1;
    lines.push(
      '',
      `# ${fill.missing.length} ${one ? 'feature has' : 'features have'} no flow: no reach script that reads, or a glob character in the folder's name. ${fill.missing.join(', ')}.`,
    );
  }
  return `${lines.join('\n')}\n`;
}
