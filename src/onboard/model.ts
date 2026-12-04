import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AshlarError, type Loaded } from '../config.ts';
import { featuresOf, type Feature } from '../features.ts';
import { areasOf, type Area } from '../knowledge/areas.ts';
import { readDecisions, type Decision } from '../knowledge/decisions.ts';
import { readGuards } from '../knowledge/guards.ts';
import { readRules, type FolderRule } from '../knowledge/rules.ts';
import { secretsIn } from '../knowledge/secrets.ts';
import { walkFolders } from '../workspace.ts';

export interface Knowledge {
  project: string;
  decisions: Decision[];
  rules: FolderRule[];
  features: Feature[];
  areas: Area[];
}

function knowledgeFiles(config: Loaded): string[] {
  const files = [config.onboard.decisions].filter((file) => existsSync(join(config.root, file)));
  if (existsSync(join(config.root, config.onboard.rules))) {
    walkFolders(config.root, [config.onboard.rules], new Set(), (file) => {
      if (file.endsWith('.md')) files.push(file);
    });
  }
  return files.sort();
}

export function refuseSecrets(config: Loaded): void {
  const found = knowledgeFiles(config).flatMap((file) =>
    secretsIn(readFileSync(join(config.root, file), 'utf8')).map(
      (at) => `  ${file}:${at.line}:${at.column} holds what looks like ${at.kind}.`,
    ),
  );
  if (found.length > 0) {
    throw new AshlarError(
      [
        'Secrets never enter knowledge files, and these lines look like one:',
        ...found,
        'Take the value out. Say who grants access instead, as an `access` line, never the credential.',
      ].join('\n'),
      'secret',
    );
  }
}

const UNNAMED = 'this project';

export function projectName(config: Loaded): string {
  const manifest = join(config.root, 'package.json');
  if (existsSync(manifest)) {
    try {
      const name = (JSON.parse(readFileSync(manifest, 'utf8')) as { name?: unknown }).name;
      if (typeof name === 'string' && name.trim()) return name.trim();
    } catch {
      return UNNAMED;
    }
  }
  return UNNAMED;
}

export function knowledgeOf(config: Loaded): Knowledge {
  refuseSecrets(config);
  const features = featuresOf(config);
  const names = new Map(features.map((feature) => [feature.folder, feature.name]));
  return {
    project: projectName(config),
    decisions: readDecisions(config.root, config.onboard.decisions),
    rules: [...readRules(config.root, config.onboard.rules), ...readGuards(config)],
    features,
    areas: areasOf(config, names),
  };
}
