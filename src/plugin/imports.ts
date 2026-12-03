import type { Node, Visitor } from './types.ts';

export interface Import {
  specifier: string;
  node: Node;
  type: boolean;
  effect: boolean;
  takes?: string[] | null;
  passes?: [string, string][];
}

const MOCKS = new Set(['mock', 'doMock', 'unmock', 'importActual', 'importMock']);

function literal(node: Node | null | undefined): string | null {
  if (!node) return null;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0)
    return node.quasis[0]?.value.cooked ?? null;
  return null;
}

function allTypes(specifiers: Node[], kind: string): boolean {
  return specifiers.length > 0 && specifiers.every((specifier) => specifier[kind] === 'type');
}

export const nameOf = (node: Node): string => (node.type === 'Identifier' ? node.name : String(node.value));

function taken(specifiers: Node[]): string[] | null {
  const names: string[] = [];
  for (const specifier of specifiers) {
    if (specifier.type === 'ImportNamespaceSpecifier') return null;
    if (specifier.importKind === 'type') continue;
    names.push(specifier.type === 'ImportDefaultSpecifier' ? 'default' : nameOf(specifier.imported));
  }
  return names;
}

function isImportMetaUrl(node: Node | undefined): boolean {
  return (
    node?.type === 'MemberExpression' &&
    node.object.type === 'MetaProperty' &&
    node.object.meta.name === 'import' &&
    node.property.name === 'url'
  );
}

function isMock(callee: Node): boolean {
  return (
    callee.type === 'MemberExpression' &&
    callee.object.type === 'Identifier' &&
    callee.object.name === 'vi' &&
    callee.property.type === 'Identifier' &&
    MOCKS.has(callee.property.name)
  );
}

export function importVisitor(on: (seen: Import) => void): Visitor {
  const seen = (
    source: Node | null | undefined,
    type: boolean,
    effect = false,
    uses: Pick<Import, 'takes' | 'passes'> = { takes: null },
  ) => {
    const specifier = literal(source);
    if (specifier !== null && source) on({ specifier, node: source, type, effect, ...uses });
  };
  return {
    ImportDeclaration(node) {
      const type = node.importKind === 'type' || allTypes(node.specifiers, 'importKind');
      const effect = node.specifiers.length === 0 && node.importKind !== 'type';
      seen(node.source, type, effect, { takes: effect ? null : taken(node.specifiers) });
    },
    ExportAllDeclaration(node) {
      const here = node.exported ? nameOf(node.exported) : '*';
      seen(node.source, node.exportKind === 'type', false, { passes: [['*', here]] });
    },
    ExportNamedDeclaration(node) {
      if (!node.source) return;
      const passes = (node.specifiers as Node[])
        .filter((specifier) => specifier.exportKind !== 'type')
        .map((specifier): [string, string] => [nameOf(specifier.local), nameOf(specifier.exported)]);
      seen(node.source, node.exportKind === 'type' || allTypes(node.specifiers, 'exportKind'), false, {
        passes,
      });
    },
    ImportExpression(node) {
      seen(node.source, false);
    },
    TSImportType(node) {
      seen(node.source ?? node.argument?.literal, true);
    },
    TSExternalModuleReference(node) {
      seen(node.expression, false);
    },
    CallExpression(node) {
      const callee = node.callee;
      if ((callee.type === 'Identifier' && callee.name === 'require') || isMock(callee)) {
        seen(node.arguments[0], false);
      }
    },
    NewExpression(node) {
      if (
        node.callee.type === 'Identifier' &&
        node.callee.name === 'URL' &&
        isImportMetaUrl(node.arguments[1])
      ) {
        seen(node.arguments[0], false);
      }
    },
  };
}

export function merge(...visitors: Visitor[]): Visitor {
  const out: Visitor = {};
  for (const visitor of visitors) {
    for (const [key, handler] of Object.entries(visitor)) {
      const before = out[key];
      out[key] = before
        ? (node) => {
            before(node);
            handler(node);
          }
        : handler;
    }
  }
  return out;
}
