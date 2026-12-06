import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AshlarError, type Loaded } from '../config.ts';
import { decisionCovers, ownerOf, ruleCoversArea } from '../knowledge/areas.ts';
import { EVERYWHERE } from '../knowledge/decisions.ts';
import { within } from '../layout.ts';
import { byText } from '../order.ts';
import { REACH_FILE } from '../reach.ts';
import type { Knowledge } from './model.ts';

export const QUESTION_KINDS = ['owner', 'reach', 'know', 'setup', 'trust'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export interface Question {
  id: string;
  kind: QuestionKind;
  area: string;
  owner: string;
  asks: string;
  answer: string;
}

const RUNS = ['dev', 'start'];

function scriptsOf(root: string, folder: string): Record<string, unknown> | null {
  const file = join(root, folder, 'package.json');
  if (!existsSync(file)) return null;
  try {
    const scripts = (JSON.parse(readFileSync(file, 'utf8')) as { scripts?: unknown }).scripts;
    return scripts && typeof scripts === 'object' ? (scripts as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function documentsOf(config: Loaded): string[] {
  const named = config.onboard.documents ?? [
    'README.md',
    ...config.apps.map((app) => (app.root ? `${app.root}/README.md` : 'README.md')),
  ];
  return [...new Set(named)].filter((file) => existsSync(join(config.root, file))).sort();
}

export function defaultOwner(config: Loaded): string {
  if (config.onboard.owner) return config.onboard.owner;
  throw new AshlarError(
    'Name the project’s default owner, who gets every question nobody else owns: `onboard: { owner: "@handle" }` in ashlar.config.ts.',
    'config',
  );
}

export function questionsOf(config: Loaded, knowledge: Knowledge): Question[] {
  const fallback = defaultOwner(config);
  const { decisions, rules } = knowledge;
  const ownerAt = (path: string): string => ownerOf(config, decisions, path)?.handle ?? fallback;
  const questions: Question[] = [];
  const ask = (kind: QuestionKind, area: string, asks: string, answer: string, id = `${kind}:${area}`) =>
    questions.push({
      id,
      kind,
      area,
      owner: ownerAt(area === EVERYWHERE ? '' : area),
      asks,
      answer,
    });
  const line = (area: string, kind: string, what: string) =>
    `a line in ${config.onboard.decisions}: \`- <date> @you [${area}] ${kind}: ${what}\``;

  const owned = knowledge.areas.filter((area) => ownerOf(config, decisions, area.path)?.from !== 'default');
  if (owned.length === 0 && knowledge.areas.length > 0) {
    ask(
      'owner',
      EVERYWHERE,
      `Who owns what? No area names its owner yet, so every question goes to ${fallback}.`,
      `${line('<area>', 'owner', '@handle')} for each area, or one for \`*\``,
    );
  }
  for (const area of knowledge.areas) {
    if (owned.length > 0 && !owned.includes(area)) {
      ask(
        'owner',
        area.path,
        `Who owns ${area.name} (\`${area.path}\`)?`,
        line(area.path, 'owner', '@handle'),
      );
    }
    const feature = knowledge.features.find((candidate) => candidate.folder === area.path);
    if (feature && feature.reach === null) {
      ask(
        'reach',
        area.path,
        `How does a person reach ${area.name} from the app’s home?`,
        `its reach script, \`${area.path}/${REACH_FILE}\``,
      );
    }
    const decided = decisions.some(
      (decision) =>
        decision.kind !== 'owner' &&
        !decision.areas.includes(EVERYWHERE) &&
        decisionCovers(decision, area.path),
    );
    const ruled = rules.some((rule) => ruleCoversArea(rule, area.path));
    if (!decided && !ruled) {
      ask(
        'know',
        area.path,
        `What must an agent know before changing ${area.name} (\`${area.path}\`)?`,
        `${line(area.path, 'rule', 'what to know')}, or a rule in \`${config.onboard.rules}/\` whose paths cover it`,
      );
    }
  }

  const setUp = (area: string) =>
    decisions.some(
      (decision) =>
        decision.kind === 'setup' &&
        (area === EVERYWHERE ? decision.areas.includes(EVERYWHERE) : decisionCovers(decision, area)),
    );
  const root = scriptsOf(config.root, '');
  if (root && typeof root.test !== 'string' && !setUp(EVERYWHERE)) {
    ask(
      'setup',
      EVERYWHERE,
      'How are the tests run?',
      `a \`test\` script, or ${line(EVERYWHERE, 'setup', 'how')}`,
      'setup:tests',
    );
  }
  for (const app of config.apps) {
    const area = app.root || EVERYWHERE;
    const scripts = scriptsOf(config.root, app.root) ?? root ?? {};
    if (RUNS.some((name) => typeof scripts[name] === 'string') || setUp(area)) continue;
    ask(
      'setup',
      area,
      `How do you run ${app.root ? `\`${app.root}\`` : 'the app'} locally?`,
      `a \`dev\` or \`start\` script, or ${line(area, 'setup', 'how')}`,
      `setup:${app.root || '.'}`,
    );
  }

  for (const document of documentsOf(config)) {
    const trusted = decisions.some(
      (decision) =>
        decision.kind === 'trust' &&
        decision.areas.some((area) => area !== EVERYWHERE && within(document, area)),
    );
    if (!trusted) {
      ask(
        'trust',
        document,
        `Is \`${document}\` current, and who keeps it?`,
        line(document, 'trust', 'what holds'),
      );
    }
  }
  return questions.sort((a, b) => byText(a.owner, b.owner) || byText(a.id, b.id));
}
