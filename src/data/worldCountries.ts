import type { Geometry, Position } from 'geojson';
import { getWorldCountryFeatures } from '../utils/earthTextures';
import { COUNTRIES } from './events';

export interface WorldCountryRecord {
  id: string;
  name: string;
  region: string;
  hemisphere: string;
  lat: number;
  lng: number;
  approxAreaIndex: number;
  silhouettePath: string;
  capital: string;
  population: string;
  timezone: string;
  keyFocus: string;
  overview: string;
  strategicContext: string;
  infrastructureNote: string;
  environmentNote: string;
}

function collectCoords(geom: Geometry, out: Position[]) {
  if (geom.type === 'Polygon') {
    for (const ring of geom.coordinates) {
      for (const p of ring) out.push(p);
    }
  } else if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates) {
      for (const ring of poly) {
        for (const p of ring) out.push(p);
      }
    }
  }
}

function inferRegion(lat: number, lng: number): string {
  if (lat < -60) return 'Antarctic';
  if (lng < -30) {
    if (lat >= 23) return 'North America';
    if (lat >= 7) return 'Central America & Caribbean';
    return 'South America';
  }
  if (lng < 26) {
    if (lat >= 35) return 'Europe';
    return 'Africa';
  }
  if (lng < 60) {
    if (lat >= 41) return 'Europe & Eurasia';
    if (lat >= 12) return 'Middle East';
    return 'East & Southern Africa';
  }
  if (lng < 105) {
    if (lat >= 42) return 'Central & North Asia';
    if (lat >= 5) return 'South Asia';
    return 'Southeast Asia';
  }
  if (lng < 155) {
    if (lat >= 20) return 'East Asia';
    if (lat >= -11) return 'Southeast Asia';
    return 'Oceania';
  }
  return 'Oceania & Pacific';
}

function normalizeLngSpan(coords: Position[]): { minLng: number; maxLng: number; wrapped: boolean } {
  let rawMin = Infinity;
  let rawMax = -Infinity;
  for (const [lng] of coords) {
    if (lng < rawMin) rawMin = lng;
    if (lng > rawMax) rawMax = lng;
  }
  if (rawMax - rawMin <= 200) {
    return { minLng: rawMin, maxLng: rawMax, wrapped: false };
  }
  // Handle antimeridian-crossing countries (e.g. Russia, Fiji, USA)
  let sMin = Infinity;
  let sMax = -Infinity;
  for (const [lng] of coords) {
    const shifted = lng < 0 ? lng + 360 : lng;
    if (shifted < sMin) sMin = shifted;
    if (shifted > sMax) sMax = shifted;
  }
  return { minLng: sMin, maxLng: sMax, wrapped: true };
}

function buildSilhouette(geom: Geometry): {
  path: string;
  lat: number;
  lng: number;
  areaScore: number;
} {
  const coords: Position[] = [];
  collectCoords(geom, coords);
  if (coords.length === 0) {
    return { path: '', lat: 0, lng: 0, areaScore: 0 };
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [, lat] of coords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  const { minLng, maxLng, wrapped } = normalizeLngSpan(coords);
  const lngSpan = Math.max(0.4, maxLng - minLng);
  const latSpan = Math.max(0.4, maxLat - minLat);

  const W = 240;
  const H = 160;
  const pad = 16;
  const scale = Math.min((W - pad * 2) / lngSpan, (H - pad * 2) / latSpan);
  const drawW = lngSpan * scale;
  const drawH = latSpan * scale;
  const offsetX = (W - drawW) / 2;
  const offsetY = (H - drawH) / 2;

  const project = (lng: number, lat: number): [number, number] => {
    const adjLng = wrapped && lng < 0 ? lng + 360 : lng;
    return [
      offsetX + (adjLng - minLng) * scale,
      offsetY + (maxLat - lat) * scale,
    ];
  };

  let d = '';
  const appendRing = (ring: Position[]) => {
    if (ring.length < 2) return;
    ring.forEach(([lng, lat], i) => {
      const [x, y] = project(lng, lat);
      d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)} `;
    });
    d += 'Z ';
  };

  if (geom.type === 'Polygon') {
    geom.coordinates.forEach(appendRing);
  } else if (geom.type === 'MultiPolygon') {
    geom.coordinates.forEach((poly) => poly.forEach(appendRing));
  }

  const centerLat = (minLat + maxLat) / 2;
  let centerLng = (minLng + maxLng) / 2;
  if (centerLng > 180) centerLng -= 360;

  return {
    path: d.trim(),
    lat: Number(centerLat.toFixed(2)),
    lng: Number(centerLng.toFixed(2)),
    areaScore: Number((lngSpan * latSpan * Math.max(0.2, Math.cos((centerLat * Math.PI) / 180))).toFixed(1)),
  };
}

function estimateTimezone(lng: number): string {
  const offset = Math.round(lng / 15);
  return offset >= 0 ? `UTC+${offset}` : `UTC${offset}`;
}

let cachedList: WorldCountryRecord[] | null = null;

export function getAllWorldCountries(): WorldCountryRecord[] {
  if (cachedList) return cachedList;

  const fc = getWorldCountryFeatures();
  const curatedByName = new Map(COUNTRIES.map((c) => [c.name.toLowerCase(), c]));

  const list: WorldCountryRecord[] = fc.features
    .map((feat, idx) => {
      const name = String(
        (feat.properties as { name?: string } | null)?.name ?? `Territory ${idx + 1}`
      );
      const id = String(feat.id ?? idx);
      const { path, lat, lng, areaScore } = buildSilhouette(feat.geometry);
      const region = inferRegion(lat, lng);
      const hemisphere = `${lat >= 0 ? 'Northern' : 'Southern'} · ${lng >= 0 ? 'Eastern' : 'Western'}`;

      const curated =
        curatedByName.get(name.toLowerCase()) ??
        (name === 'United States of America' ? curatedByName.get('united states') : undefined);

      const zone = curated?.timezone ?? estimateTimezone(lng);
      const capital = curated?.capital ?? 'Primary Seat (See Regional Index)';
      const population = curated?.population ?? 'Included in Regional Census';
      const keyFocus =
        curated?.keyFocus ??
        (Math.abs(lat) > 55
          ? 'High-latitude climate & polar transit corridors'
          : Math.abs(lat) < 20
            ? 'Equatorial atmospheric & maritime trade corridors'
            : 'Regional logistics, terrain & weather telemetry');

      const overview =
        curated?.briefing ??
        `${name} occupies a ${region} corridor centered near ${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(1)}° ${lng >= 0 ? 'E' : 'W'}. Meridian tracks national boundary geometry directly from offline cartographic vectors to support resilient dossier access without external map servers.`;

      const strategicContext = `Located within the ${hemisphere} hemisphere quadrant, ${name} interfaces with ${region} overland highway networks, air-corridor flight tracks, and regional weather basins.`;
      const infrastructureNote = `Primary reference time zone ${zone}. Satellite downlink visibility and surface road telemetry coverage are indexed against neighboring regional hubs.`;
      const environmentNote = `Latitudinal profile around ${Math.abs(lat).toFixed(1)}° shapes seasonal solar insolation, barometric trough frequency, and coastal or inland terrain runoff.`;

      return {
        id,
        name,
        region,
        hemisphere,
        lat: curated?.lat ?? lat,
        lng: curated?.lng ?? lng,
        approxAreaIndex: areaScore,
        silhouettePath: path,
        capital,
        population,
        timezone: zone,
        keyFocus,
        overview,
        strategicContext,
        infrastructureNote,
        environmentNote,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  cachedList = list;
  return list;
}

export const WORLD_REGIONS = [
  'All Regions',
  'North America',
  'Central America & Caribbean',
  'South America',
  'Europe',
  'Europe & Eurasia',
  'Middle East',
  'Africa',
  'East & Southern Africa',
  'Central & North Asia',
  'South Asia',
  'Southeast Asia',
  'East Asia',
  'Oceania',
  'Oceania & Pacific',
  'Antarctic',
];
