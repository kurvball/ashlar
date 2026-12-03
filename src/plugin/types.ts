import type { AppLayout } from '../layout.ts';
import type { Workspace } from '../workspace.ts';

export interface Position {
  line: number;
  column: number;
}

export interface Loc {
  start: Position;
  end: Position;
}

export type Node = { type: string; loc: Loc; parent?: Node } & Record<string, any>;

export interface Comment {
  type: string;
  value: string;
  loc: Loc;
}

export interface Scope {
  type: string;
  set: Map<string, unknown>;
  upper: Scope | null;
}

export interface SourceCode {
  text: string;
  lines: string[];
  getAllComments(): Comment[];
  getScope(node: Node): Scope;
}

export interface Context {
  filename: string;
  settings: Record<string, unknown>;
  sourceCode: SourceCode;
  report(descriptor: { loc: Loc; message: string }): void;
}

export type Visitor = Record<string, (node: Node) => void>;

export interface Rule {
  meta: { type: 'problem'; docs: { description: string } };
  create(context: Context): Visitor;
}

export interface Confined {
  words: string[];
  only: string[];
  within: string[];
  message: string;
}

export interface Settings {
  root: string;
  apps: AppLayout[];
  maxLines: number;
  tests: string[];
  confined: Confined[];
  messages?: Record<string, string>;
  workspace: Workspace;
  record: string | null;
}

export interface Break {
  rule: string;
  line: number;
  column: number;
  size: number;
  message: string;
}

export interface Edge {
  to: string;
  type: boolean;
  takes?: string[] | null;
  passes?: [string, string][];
}

export interface FileFindings {
  breaks: Break[];
  edges: Edge[];
  exports?: string[];
}

export interface Findings {
  files: Record<string, FileFindings>;
}
