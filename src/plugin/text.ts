import { found, hereOf } from './here.ts';
import { exportsVisitor } from './exports.ts';
import { importVisitor, merge } from './imports.ts';
import { maxLines as maxLinesMessage, MESSAGES } from './messages.ts';
import type { Comment, Rule, Visitor } from './types.ts';

const DISABLE = /^[\s*]*(?:(?:eslint|oxlint)-disable(?:-next-line|-line)?|biome-ignore\S*)(?:\s|$)/;
const TS_DISABLE = /^[\s/*]*@ts-(?:ignore|nocheck|expect-error)\b/;
const TRIPLE_SLASH = /^\/\s*<(?:reference|amd-module|amd-dependency)\b/;

export function turnsARuleOff(comment: Comment): boolean {
  return DISABLE.test(comment.value) || TS_DISABLE.test(comment.value);
}

function isDirective(comment: Comment): boolean {
  return comment.type === 'Shebang' || (comment.type === 'Line' && TRIPLE_SLASH.test(comment.value));
}

export const noComment: Rule = {
  meta: { type: 'problem', docs: { description: 'Code carries no comments.' } },
  create(context): Visitor {
    const here = hereOf(context);
    if (!here) return {};
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (isDirective(comment) || turnsARuleOff(comment)) continue;
          const lines = comment.loc.end.line - comment.loc.start.line + 1;
          found(context, here, 'no-comment', comment.loc, MESSAGES['no-comment'], lines);
        }
      },
    };
  },
};

export const noDisable: Rule = {
  meta: { type: 'problem', docs: { description: 'No comment turns a rule off.' } },
  create(context): Visitor {
    const here = hereOf(context);
    if (!here) return {};
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (turnsARuleOff(comment)) found(context, here, 'no-disable', comment.loc, MESSAGES['no-disable']);
        }
      },
    };
  },
};

export function lineCount(lines: string[]): number {
  return lines.length > 0 && lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
}

export const maxLines: Rule = {
  meta: { type: 'problem', docs: { description: 'Files stay short enough to read.' } },
  create(context): Visitor {
    const here = hereOf(context);
    if (!here) return {};
    const limit = here.settings.maxLines;
    return {
      Program() {
        const count = lineCount(context.sourceCode.lines);
        if (count <= limit) return;
        const loc = { start: { line: limit + 1, column: 0 }, end: { line: count, column: 0 } };
        found(context, here, 'max-lines', loc, maxLinesMessage(limit), count - limit);
      },
    };
  },
};

export const graph: Rule = {
  meta: { type: 'problem', docs: { description: 'Records the import graph.' } },
  create(context): Visitor {
    const here = hereOf(context);
    if (!here) return {};
    const exports = (here.findings.exports ??= []);
    return merge(
      importVisitor(({ specifier, type, takes, passes }) => {
        const target = here.resolve(specifier);
        if (target && target !== here.path)
          here.findings.edges.push({
            to: target,
            type,
            ...(takes !== undefined && { takes }),
            ...(passes && { passes }),
          });
      }),
      exportsVisitor((name) => exports.push(name)),
    );
  },
};
