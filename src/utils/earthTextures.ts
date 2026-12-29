import * as THREE from 'three';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry, Position } from 'geojson';
import worldAtlas from 'world-atlas/countries-110m.json';

export const NASA_TEXTURE_URLS = {
  day: '/textures/earth-blue-marble.jpg',
  night: '/textures/earth-night.jpg',
  bump: '/textures/earth-topology.png',
  water: '/textures/earth-water.png',
  clouds: '/textures/earth-clouds.png',
} as const;

let cachedFeatures: FeatureCollection<Geometry> | null = null;

export function getWorldCountryFeatures(): FeatureCollection<Geometry> {
  if (cachedFeatures) return cachedFeatures;
  const topology = worldAtlas as unknown as Topology<{
    countries: GeometryCollection<{ name?: string }>;
  }>;
  cachedFeatures = feature(topology, topology.objects.countries) as FeatureCollection<Geometry>;
  return cachedFeatures;
}

export function latLngToVector3(
  lat: number,
  lng: number,
  radius: number,
  out = new THREE.Vector3()
): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  out.x = -radius * Math.sin(phi) * Math.cos(theta);
  out.y = radius * Math.cos(phi);
  out.z = radius * Math.sin(phi) * Math.sin(theta);
  return out;
}

export function vector3ToLatLng(v: THREE.Vector3): { lat: number; lng: number } {
  const r = v.length() || 1;
  const lat = 90 - Math.acos(THREE.MathUtils.clamp(v.y / r, -1, 1)) * (180 / Math.PI);
  const theta = Math.atan2(v.z, -v.x);
  let lng = (theta * 180) / Math.PI - 180;
  if (lng < -180) lng += 360;
  if (lng > 180) lng -= 360;
  return { lat, lng };
}

function appendRingSegments(ring: Position[], radius: number, out: number[], tmpA: THREE.Vector3, tmpB: THREE.Vector3) {
  if (ring.length < 2) return;
  for (let i = 0; i < ring.length - 1; i++) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[i + 1];
    if (Math.abs(lon2 - lon1) > 180) continue;
    latLngToVector3(lat1, lon1, radius, tmpA);
    latLngToVector3(lat2, lon2, radius, tmpB);
    out.push(tmpA.x, tmpA.y, tmpA.z, tmpB.x, tmpB.y, tmpB.z);
  }
}

function appendGeometrySegments(
  geometry: Geometry,
  radius: number,
  out: number[],
  tmpA: THREE.Vector3,
  tmpB: THREE.Vector3
) {
  if (geometry.type === 'Polygon') {
    for (const ring of geometry.coordinates) {
      appendRingSegments(ring, radius, out, tmpA, tmpB);
    }
  } else if (geometry.type === 'MultiPolygon') {
    for (const polygon of geometry.coordinates) {
      for (const ring of polygon) {
        appendRingSegments(ring, radius, out, tmpA, tmpB);
      }
    }
  }
}

/**
 * Builds a single batched THREE.BufferGeometry containing crisp 3D hairline borders
 * for all 177 world countries hugging the Earth sphere.
 */
export function buildAllCountryBordersGeometry(radius: number): THREE.BufferGeometry {
  const countries = getWorldCountryFeatures();
  const positions: number[] = [];
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();

  for (const feat of countries.features) {
    if (feat.geometry) {
      appendGeometrySegments(feat.geometry, radius, positions, tmpA, tmpB);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a raised 3D hairline border highlight geometry for a single selected country.
 */
export function buildCountryHighlightGeometry(
  countryName: string,
  radius: number
): THREE.BufferGeometry | null {
  const target = countryName.trim().toLowerCase();
  if (!target) return null;

  const countries = getWorldCountryFeatures();
  const positions: number[] = [];
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();

  for (const feat of countries.features) {
    const fname = String((feat.properties as { name?: string } | null)?.name ?? '').toLowerCase();
    if (fname && (fname === target || fname.includes(target) || target.includes(fname))) {
      if (feat.geometry) {
        appendGeometrySegments(feat.geometry, radius, positions, tmpA, tmpB);
      }
    }
  }

  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a razor-thin spherical lat/lng graticule cage for orbital coordinate context.
 */
export function buildGraticuleGeometry(radius: number, stepDeg = 30): THREE.BufferGeometry {
  const positions: number[] = [];
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const segStep = 3;

  // Parallels
  for (let lat = -60; lat <= 60; lat += stepDeg) {
    for (let lng = -180; lng < 180; lng += segStep) {
      latLngToVector3(lat, lng, radius, tmpA);
      latLngToVector3(lat, lng + segStep, radius, tmpB);
      positions.push(tmpA.x, tmpA.y, tmpA.z, tmpB.x, tmpB.y, tmpB.z);
    }
  }

  // Meridians
  for (let lng = -180; lng < 180; lng += stepDeg) {
    for (let lat = -84; lat < 84; lat += segStep) {
      latLngToVector3(lat, lng, radius, tmpA);
      latLngToVector3(lat + segStep, lng, radius, tmpB);
      positions.push(tmpA.x, tmpA.y, tmpA.z, tmpB.x, tmpB.y, tmpB.z);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Instant procedural fallback textures so the globe never flashes black while NASA textures decode
 * or if rendered offline before precache settles.
 */
export function createFallbackSolidTexture(hex: string): THREE.DataTexture {
  const c = new THREE.Color(hex);
  const data = new Uint8Array([
    Math.round(c.r * 255),
    Math.round(c.g * 255),
    Math.round(c.b * 255),
    255,
  ]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralDayFallback(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#1B2F44');
  grad.addColorStop(0.5, '#091A2E');
  grad.addColorStop(1, '#1A2D42');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const countries = getWorldCountryFeatures();
  const project = (lon: number, lat: number): [number, number] => [
    ((lon + 180) / 360) * w,
    ((90 - lat) / 180) * h,
  ];
  const drawRing = (ring: Position[]) => {
    if (ring.length < 2) return;
    let prev = ring[0][0];
    const [sx, sy] = project(ring[0][0], ring[0][1]);
    ctx.moveTo(sx, sy);
    for (let i = 1; i < ring.length; i++) {
      const [lon, lat] = ring[i];
      const [x, y] = project(lon, lat);
      if (Math.abs(lon - prev) > 180) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      prev = lon;
    }
  };

  ctx.beginPath();
  for (const feat of countries.features) {
    const g = feat.geometry;
    if (!g) continue;
    if (g.type === 'Polygon') g.coordinates.forEach(drawRing);
    else if (g.type === 'MultiPolygon') g.coordinates.forEach((p) => p.forEach(drawRing));
  }
  ctx.fillStyle = '#24342F';
  ctx.fill('evenodd');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Computes unit sun direction vector from UTC decimal hours (0–24) and current day of year.
 */
export function computeSunDirection(utcHours: number, out = new THREE.Vector3()): THREE.Vector3 {
  const now = new Date();
  const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 0));
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86_400_000);
  // Solar declination varies between -23.44° and +23.44°
  const declDeg = 23.44 * Math.sin(((dayOfYear - 81) / 365) * Math.PI * 2);
  // Solar longitude: subsolar point at 12:00 UTC is 0° longitude
  const subsolarLng = -((utcHours - 12) * 15);
  return latLngToVector3(declDeg, subsolarLng, 1, out).normalize();
}
