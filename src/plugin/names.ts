import { within } from '../layout.ts';
import { found, hereOf } from './here.ts';
import type { Confined, Node, Rule, Visitor } from './types.ts';

const SOURCES = new Set([
  'ImportDeclaration',
  'ExportNamedDeclaration',
  'ExportAllDeclaration',
  'ImportExpression',
  'TSExternalModuleReference',
  'TSImportType',
]);

const escaped = (word: string): string => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function isSource(node: Node): boolean {
  const parent = node.parent;
  if (!parent) return false;
  if (SOURCES.has(parent.type)) return true;
  if (parent.type === 'TSLiteralType') return isSource(parent);
  return (
    parent.type === 'CallExpression' &&
    parent.callee.type === 'Identifier' &&
    parent.callee.name === 'require'
  );
}

function inTestFolder(path: string): boolean {
  return path.split('/').includes('test');
}

function holds(path: string, places: readonly string[]): boolean {
  return places.some((place) => within(path, place));
}

function textOf(node: Node): string | null {
  if (node.type === 'Literal') {
    if (typeof node.value === 'string') return node.value;
    return node.regex ? String(node.regex.pattern) : null;
  }
  if (node.type === 'TemplateElement') return String(node.value.raw);
  if (node.type === 'JSXText') return String(node.value);
  return null;
}

export function confinedHere(path: string, confined: readonly Confined[]): Confined[] {
  return confined.filter(
    (entry) => (entry.within.length === 0 || holds(path, entry.within)) && !holds(path, entry.only),
  );
}

export const namedOnlyIn: Rule = {
  meta: { type: 'problem', docs: { description: 'A confined name appears only where its config allows.' } },
  create(context): Visitor {
    const here = hereOf(context);
    if (!here || here.test || inTestFolder(here.path)) return {};
    const confined = confinedHere(here.path, here.settings.confined);
    if (confined.length === 0) return {};
    const patterns = confined.map((entry) => ({
      entry,
      pattern: new RegExp(`\\b(?:${entry.words.map(escaped).join('|')})\\b`, 'i'),
    }));
    const look = (node: Node) => {
      const text = textOf(node);
      if (text === null || isSource(node)) return;
      const hit = patterns.find(({ pattern }) => pattern.test(text));
      if (hit) found(context, here, 'named-only-in', node.loc, hit.entry.message);
    };
    return { Literal: look, TemplateElement: look, JSXText: look };
  },
};
