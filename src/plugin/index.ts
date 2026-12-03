import { clientOnly, noCrossProcessImport, publicApiOnly, sharedIsPure } from './boundaries.ts';
import { noDomQuery, noEffect, noTimer } from './features.ts';
import type { LintRule } from './messages.ts';
import { namedOnlyIn } from './names.ts';
import { graph, maxLines, noComment, noDisable } from './text.ts';
import type { Rule } from './types.ts';

export const rules: Record<LintRule, Rule> & { graph: Rule } = {
  'no-cross-process-import': noCrossProcessImport,
  'shared-is-pure': sharedIsPure,
  'public-api-only': publicApiOnly,
  'no-effect': noEffect,
  'no-timer': noTimer,
  'no-dom-query': noDomQuery,
  'client-only': clientOnly,
  'no-comment': noComment,
  'no-disable': noDisable,
  'max-lines': maxLines,
  'named-only-in': namedOnlyIn,
  graph,
};

export default { meta: { name: 'ashlar' }, rules };
