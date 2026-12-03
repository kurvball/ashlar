import { writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { placeOf, tidy, type Place } from '../layout.ts';
import { makeResolver, type Resolve } from '../resolve.ts';
import type { Context, FileFindings, Findings, Loc, Settings } from './types.ts';

interface Env {
  settings: Settings;
  resolve: Resolve;
  files: Map<string, FileFindings>;
  places: Map<string, Place>;
}

export interface Here {
  settings: Settings;
  path: string;
  test: boolean;
  place: Place;
  findings: FileFindings;
  resolve: (specifier: string) => string | null;
  placeOf: (path: string) => Place;
}

const envs = new Map<string, Env>();

function write(env: Env, target: string) {
  const findings: Findings = { files: Object.fromEntries(env.files) };
  writeFileSync(target, JSON.stringify(findings));
}

function envOf(settings: Settings): Env {
  const key = `${settings.root}\0${settings.record ?? ''}`;
  let env = envs.get(key);
  if (!env) {
    const made: Env = {
      settings,
      resolve: makeResolver(settings.root, settings.workspace),
      files: new Map(),
      places: new Map(),
    };
    envs.set(key, made);
    const target = settings.record;
    if (target) process.once('exit', () => write(made, target));
    env = made;
  }
  return env;
}

export function hereOf(context: Context): Here | null {
  const settings = context.settings.ashlar as Settings | undefined;
  if (!settings) return null;
  const env = envOf(settings);
  const path = tidy(relative(settings.root, context.filename));
  if (path.startsWith('..')) return null;
  let findings = env.files.get(path);
  if (!findings) {
    findings = { breaks: [], edges: [] };
    env.files.set(path, findings);
  }
  const placeAt = (target: string): Place => {
    let place = env.places.get(target);
    if (!place) {
      place = placeOf(target, env.settings.apps);
      env.places.set(target, place);
    }
    return place;
  };
  return {
    settings,
    path,
    test: settings.tests.some((suffix) => path.endsWith(suffix)),
    place: placeAt(path),
    findings,
    resolve: (specifier) => env.resolve(path, specifier),
    placeOf: placeAt,
  };
}

export function found(context: Context, here: Here, rule: string, loc: Loc, message: string, size = 1) {
  const said = here.settings.messages?.[rule] ?? message;
  context.report({ loc, message: said });
  here.findings.breaks.push({
    rule,
    line: loc.start.line,
    column: loc.start.column + 1,
    size,
    message: said,
  });
}
