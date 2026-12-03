import { builtinModules } from 'node:module';
import { isIndexOf, isPackageIn } from '../layout.ts';
import { found, hereOf } from './here.ts';
import { importVisitor, merge } from './imports.ts';
import { crossProcess, MESSAGES } from './messages.ts';
import { isGlobalValue } from './references.ts';
import type { Context, Loc, Node, Rule, Visitor } from './types.ts';

const BUILTINS = new Set(builtinModules);
const IMPURE_PACKAGES = ['react', 'react-dom'];
const IMPURE_GLOBALS = new Set([
  'window',
  'document',
  'navigator',
  'location',
  'localStorage',
  'sessionStorage',
  'process',
  'Buffer',
  '__dirname',
  '__filename',
  'global',
]);
const RUNS_ON_IMPORT = new Set([
  'ExpressionStatement',
  'IfStatement',
  'SwitchStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
  'TryStatement',
  'BlockStatement',
  'ThrowStatement',
  'LabeledStatement',
]);
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);

function meta(description: string): Rule['meta'] {
  return { type: 'problem', docs: { description } };
}

export const noCrossProcessImport: Rule = {
  meta: meta('The two processes never import each other, not even types.'),
  create(context): Visitor {
    const here = hereOf(context);
    const app = here?.place.app;
    const side = here?.place.process;
    if (!here || !app || (side !== 'main' && side !== 'renderer')) return {};
    return importVisitor(({ specifier, node }) => {
      const target = here.resolve(specifier);
      if (!target) return;
      const there = here.placeOf(target);
      const other = there.process === 'main' || there.process === 'renderer';
      if (there.app?.root === app.root && other && there.process !== side) {
        found(context, here, 'no-cross-process-import', node.loc, crossProcess(app));
      }
    });
  },
};

export const sharedIsPure: Rule = {
  meta: meta('Shared code holds types and pure functions.'),
  create(context): Visitor {
    const here = hereOf(context);
    const app = here?.place.app;
    if (!here || here.test || !app || here.place.process !== 'shared') return {};
    const flag = (loc: Loc) => found(context, here, 'shared-is-pure', loc, MESSAGES['shared-is-pure']);
    return merge(
      importVisitor(({ specifier, node, effect }) => {
        const bare =
          specifier.startsWith('node:') ||
          BUILTINS.has(specifier) ||
          isPackageIn(specifier, IMPURE_PACKAGES) ||
          isPackageIn(specifier, app.bridge.packages);
        if (bare || effect) return flag(node.loc);
        const target = here.resolve(specifier);
        if (!target) return;
        const there = here.placeOf(target);
        if (there.app?.root === app.root && (there.process === 'main' || there.process === 'renderer')) {
          flag(node.loc);
        }
      }),
      {
        Program(node) {
          for (const statement of node.body as Node[]) {
            if (RUNS_ON_IMPORT.has(statement.type) && !statement.directive) flag(statement.loc);
          }
        },
        Identifier(node) {
          if (IMPURE_GLOBALS.has(node.name) && isGlobalValue(context, node)) flag(node.loc);
        },
      },
    );
  },
};

export const publicApiOnly: Rule = {
  meta: meta('Another feature or service area is reached through its index.'),
  create(context): Visitor {
    const here = hereOf(context);
    if (!here) return {};
    return importVisitor(({ specifier, node }) => {
      const target = here.resolve(specifier);
      if (!target) return;
      const unit = here.placeOf(target).unit;
      if (unit && unit !== here.place.unit && !isIndexOf(target, unit)) {
        found(context, here, 'public-api-only', node.loc, MESSAGES['public-api-only']);
      }
    });
  },
};

const WRAPPERS = new Set([
  'TSAsExpression',
  'TSNonNullExpression',
  'TSSatisfiesExpression',
  'TSTypeAssertion',
  'ParenthesizedExpression',
]);

function unwrapped(node: Node): Node {
  let at = node;
  while (WRAPPERS.has(at.type)) at = at.expression as Node;
  return at;
}

function isGlobalObject(node: Node): boolean {
  const object = unwrapped(node);
  return object.type === 'Identifier' && GLOBAL_OBJECTS.has(object.name);
}

function isBridge(context: Context, node: Node): boolean {
  const parent = node.parent;
  if (parent?.type === 'MemberExpression' && parent.property === node && !parent.computed) {
    return isGlobalObject(parent.object);
  }
  return isGlobalValue(context, node);
}

function bridgeKey(node: Node, bridge: string): boolean {
  const key = node.property as Node;
  const named =
    (key.type === 'Literal' && key.value === bridge) ||
    (key.type === 'TemplateLiteral' &&
      key.expressions.length === 0 &&
      key.quasis[0]?.value.cooked === bridge);
  return named && isGlobalObject(node.object);
}

export const clientOnly: Rule = {
  meta: meta('Only the client talks to the services.'),
  create(context): Visitor {
    const here = hereOf(context);
    const app = here?.place.app;
    const role = here?.place.role;
    if (!here || here.test || !app || (role !== 'features' && role !== 'primitives')) return {};
    const flag = (loc: Loc) => found(context, here, 'client-only', loc, MESSAGES['client-only']);
    const bridge = app.bridge.global;
    return merge(
      importVisitor(({ specifier, node }) => {
        if (isPackageIn(specifier, app.bridge.packages)) return flag(node.loc);
        const target = here.resolve(specifier);
        if (target && app.bridge.modules.includes(target)) flag(node.loc);
      }),
      bridge
        ? {
            Identifier(node) {
              if (node.name === bridge && isBridge(context, node)) flag(node.loc);
            },
            MemberExpression(node) {
              if (node.computed && bridgeKey(node, bridge)) flag(node.loc);
            },
          }
        : {},
    );
  },
};
