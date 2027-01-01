import { haversineKm } from './geo';

/** Offline region names, so no location is ever sent to a geocoding service. Coarse on purpose. */
const PLACES: [string, number, number][] = [
  ['Brussel', 50.85, 4.35], ['Antwerpen', 51.22, 4.4], ['Gent', 51.05, 3.72], ['Brugge', 51.21, 3.22],
  ['Leuven', 50.88, 4.7], ['Mechelen', 51.03, 4.48], ['Hasselt', 50.93, 5.34], ['Genk', 50.96, 5.5],
  ['Luik', 50.63, 5.57], ['Namen', 50.47, 4.87], ['Charleroi', 50.41, 4.44], ['Bergen', 50.45, 3.95],
  ['Doornik', 50.6, 3.39], ['Kortrijk', 50.83, 3.27], ['Oostende', 51.23, 2.91], ['Ieper', 50.85, 2.89],
  ['Aarlen', 49.68, 5.81], ['Bastenaken', 50.0, 5.72], ['Marche-en-Famenne', 50.23, 5.34], ['Dinant', 50.26, 4.91],
  ['Spa', 50.49, 5.87], ['Malmedy', 50.43, 6.03], ['Sankt Vith', 50.28, 6.12], ['Eupen', 50.63, 6.04],
  ['Turnhout', 51.32, 4.95], ['Waver', 50.72, 4.61], ['Nijvel', 50.6, 4.33], ['Halle', 50.73, 4.24],
  ['Dendermonde', 51.03, 4.1], ['Sint-Niklaas', 51.17, 4.14], ['Maastricht', 50.85, 5.69], ['Eindhoven', 51.44, 5.47],
  ['Luxemburg', 49.61, 6.13], ['Lille', 50.63, 3.06], ['Parijs', 48.86, 2.35],
];

/** Nearest known place within 40 km, else null (callers then fall back to the rounded coordinates). */
export function regionName(lat: number, lng: number): string | null {
  let best: { name: string; d: number } | null = null;
  for (const [name, plat, plng] of PLACES) {
    const d = haversineKm(lat, lng, plat, plng);
    if (d <= 40 && (!best || d < best.d)) best = { name, d };
  }
  return best?.name ?? null;
}
