import { decide } from '@kurvball/ashlar';

export function record(project: string) {
  return decide(
    { root: project, decisions: 'memory/decisions.md' },
    { text: 'Prices are whole cents.', areas: ['src/cart'], by: '@robin', kind: 'rule' },
  );
}
