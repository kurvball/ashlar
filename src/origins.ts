import type { Edge, FileFindings } from './plugin/types.ts';

export interface Origins {
  of(file: string, name: string): string[];
  whole(file: string): string[];
}

export function originsOf(files: Record<string, FileFindings>, edges: Map<string, Edge[]>): Origins {
  const passed = (file: string) => (edges.get(file) ?? []).filter((edge) => !edge.type && edge.passes);
  const wholes = new Map<string, string[]>();

  const whole = (file: string): string[] => {
    const known = wholes.get(file);
    if (known) return known;
    const out = new Set([file]);
    wholes.set(file, [...out]);
    for (const edge of passed(file)) for (const to of whole(edge.to)) out.add(to);
    const all = [...out];
    wholes.set(file, all);
    return all;
  };

  const find = (file: string, name: string, seen: Set<string>): string[] | null => {
    const key = `${file}\0${name}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const own = files[file]?.exports;
    if (!own) return null;
    if (own.includes(name)) return [file];
    const named: string[] = [];
    const stars: Edge[] = [];
    for (const edge of passed(file))
      for (const [there, here] of edge.passes!) {
        if (here === '*') stars.push(edge);
        else if (here === name)
          named.push(
            file,
            ...(there === '*' ? whole(edge.to) : (find(edge.to, there, seen) ?? whole(edge.to))),
          );
      }
    if (named.length > 0) return named;
    if (name === 'default') return null;
    for (const edge of stars) {
      const from = find(edge.to, name, seen);
      if (from && from.length > 0) named.push(file, ...from);
    }
    return named.length > 0 ? named : null;
  };

  return {
    of: (file, name) => find(file, name, new Set()) ?? whole(file),
    whole,
  };
}
