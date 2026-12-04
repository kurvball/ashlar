import { placeOf, unitOf, type AppLayout } from './layout.ts';

export function areaWarnings(apps: readonly AppLayout[], files: readonly string[]): string[] {
  const all = [...apps];
  return all.flatMap((app, index) => {
    if (app.areas.length === 0) return [];
    const main = files.filter((file) => {
      const place = placeOf(file, all);
      return place.app === app && place.process === 'main';
    });
    if (main.length === 0 || main.some((file) => unitOf(file, app.areas) !== null)) return [];
    const patterns = app.areas.map((area) => `\`${area}\``).join(', ');
    return [
      `apps[${index}] (${app.root || '.'}): none of its ${main.length} main-side files is in a service area, so ` +
        `public-api-only counts nothing there. Its areas, ${patterns}, match none of them. Name them in ` +
        "`areas`, such as `areas: ['*']` for each folder of the app's root, or give `areas: []` to say it has none.",
    ];
  });
}
