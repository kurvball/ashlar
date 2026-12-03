import type { Context, Node, Scope } from './types.ts';

const NOT_VALUES = new Set([
  'ImportSpecifier',
  'ImportDefaultSpecifier',
  'ImportNamespaceSpecifier',
  'ExportSpecifier',
  'LabeledStatement',
  'BreakStatement',
  'ContinueStatement',
  'TSTypeQuery',
  'TSTypeReference',
  'TSQualifiedName',
  'TSPropertySignature',
  'TSMethodSignature',
  'TSInterfaceDeclaration',
  'TSTypeAliasDeclaration',
  'TSEnumMember',
  'TSModuleDeclaration',
]);

export function isValueReference(node: Node): boolean {
  const parent = node.parent;
  if (!parent || NOT_VALUES.has(parent.type)) return false;
  if (parent.type === 'MemberExpression') return parent.object === node || parent.computed === true;
  if (parent.type === 'Property') return parent.value === node || parent.computed === true;
  if (parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') {
    return parent.key !== node || parent.computed === true;
  }
  return true;
}

export function isGlobal(context: Context, node: Node): boolean {
  let scope: Scope | null = context.sourceCode.getScope(node);
  while (scope) {
    if (scope.type !== 'global' && scope.set.has(node.name)) return false;
    scope = scope.upper;
  }
  return true;
}

export function isGlobalValue(context: Context, node: Node): boolean {
  return isValueReference(node) && isGlobal(context, node);
}

export function calleeName(node: Node): string | null {
  const callee = node.callee;
  if (callee.type === 'Identifier') return callee.name;
  if (callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier') {
    return callee.property.name;
  }
  return null;
}
