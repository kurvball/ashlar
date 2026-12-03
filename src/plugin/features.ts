import { found, hereOf } from './here.ts';
import { MESSAGES } from './messages.ts';
import { calleeName } from './references.ts';
import type { Rule, Visitor } from './types.ts';

const EFFECTS = new Set(['useEffect', 'useLayoutEffect', 'useInsertionEffect']);
const TIMERS = new Set(['setTimeout', 'setInterval', 'requestAnimationFrame', 'requestIdleCallback']);
const QUERIES = new Set([
  'querySelector',
  'querySelectorAll',
  'getElementById',
  'getElementsByClassName',
  'getElementsByTagName',
  'getElementsByName',
  'closest',
]);

function inFeatures(
  rule: 'no-effect' | 'no-timer' | 'no-dom-query',
  calls: Set<string>,
  description: string,
): Rule {
  return {
    meta: { type: 'problem', docs: { description } },
    create(context): Visitor {
      const here = hereOf(context);
      if (!here || here.test || here.place.role !== 'features') return {};
      return {
        CallExpression(node) {
          const callee = calleeName(node);
          if (callee && calls.has(callee)) found(context, here, rule, node.callee.loc, MESSAGES[rule]);
        },
      };
    },
  };
}

export const noEffect = inFeatures('no-effect', EFFECTS, 'Features use no effects.');
export const noTimer = inFeatures('no-timer', TIMERS, 'Features use no timers.');
export const noDomQuery = inFeatures('no-dom-query', QUERIES, 'Features reach elements by their refs.');
