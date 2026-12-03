import { nameOf } from './imports.ts';
import type { Node, Visitor } from './types.ts';

function bound(node: Node | null | undefined, out: string[]) {
  if (!node) return;
  if (node.type === 'Identifier') out.push(node.name);
  else if (node.type === 'ObjectPattern')
    for (const property of node.properties as Node[])
      bound(property.type === 'RestElement' ? property.argument : property.value, out);
  else if (node.type === 'ArrayPattern') for (const element of node.elements as Node[]) bound(element, out);
  else if (node.type === 'RestElement') bound(node.argument, out);
  else if (node.type === 'AssignmentPattern') bound(node.left, out);
}

function declared(node: Node, out: string[]) {
  if (node.type === 'VariableDeclaration')
    for (const declarator of node.declarations as Node[]) bound(declarator.id, out);
  else if (node.id) out.push(nameOf(node.id));
}

export function exportsVisitor(on: (name: string) => void): Visitor {
  return {
    ExportNamedDeclaration(node) {
      if (node.source) return;
      const names: string[] = [];
      if (node.declaration) declared(node.declaration, names);
      for (const specifier of node.specifiers as Node[]) names.push(nameOf(specifier.exported));
      names.forEach(on);
    },
    ExportDefaultDeclaration() {
      on('default');
    },
  };
}
