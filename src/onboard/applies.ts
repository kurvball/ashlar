import type { Loaded } from '../config.ts';
import { overlaps } from '../knowledge/areas.ts';
import { placeOf, type Place } from '../layout.ts';
import { ledgerOf } from '../ledger.ts';

type Applies = (place: Place, path: string, config: Loaded) => boolean;

const EVERY: Applies = () => true;
const inFeatures: Applies = (place) => place.role === 'features';

export const APPLIES: Readonly<Record<string, Applies>> = {
  'no-cross-process-import': (place) =>
    (place.process === 'main' || place.process === 'renderer') &&
    (place.app?.processes.main.length ?? 0) > 0 &&
    (place.app?.processes.renderer.length ?? 0) > 0,
  'shared-is-pure': (place) => place.process === 'shared',
  'public-api-only': EVERY,
  'no-effect': inFeatures,
  'no-timer': inFeatures,
  'no-dom-query': inFeatures,
  'client-only': (place) => place.role === 'features' || place.role === 'primitives',
  'no-comment': EVERY,
  'no-disable': EVERY,
  'max-lines': EVERY,
  'named-only-in': (_place, path, config) =>
    config.confined.some(
      (entry) => entry.within.length === 0 || entry.within.some((folder) => overlaps(folder, path)),
    ),
  'feature-reach': inFeatures,
};

export interface AppliedRule {
  id: string;
  applies: string;
  message: string;
}

export function rulesAt(config: Loaded, paths: readonly string[]): AppliedRule[] {
  const places = paths.map((path) => placeOf(path, config.apps));
  return ledgerOf(config)
    .filter((entry) => entry.rule && config.rules.includes(entry.id as never))
    .filter((entry) => paths.some((path, i) => (APPLIES[entry.id] ?? EVERY)(places[i]!, path, config)))
    .map((entry) => ({ id: entry.id, applies: entry.applies, message: entry.message }));
}
