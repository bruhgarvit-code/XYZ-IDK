import * as THREE from 'three';
import { latLngToVector3 } from './earthTextures';
import type { ProceduralPBRSet } from './earthPbrAssets';
import {
  AURORA_PARTICLES_FRAGMENT_SHADER,
  AURORA_PARTICLES_VERTEX_SHADER,
  HEAT_HAZE_FRAGMENT_SHADER,
  HEAT_HAZE_VERTEX_SHADER,
  INTERIOR_FRAGMENT_SHADER,
  INTERIOR_VERTEX_SHADER,
  MOTION_STREAK_FRAGMENT_SHADER,
  MOTION_STREAK_VERTEX_SHADER,
  SDF_RETICLE_FRAGMENT_SHADER,
  SDF_RETICLE_VERTEX_SHADER,
} from './earthShaders';

export interface OrbitalCraftHandle {
  id: string;
  name: string;
  role: string;
  altitudeKm: number;
  velocityKms: number;
  inclinationDeg: number;
  color: string;
  root: THREE.Group;
  hitProxy: THREE.Mesh;
  orbitRadius: number;
  inclination: number;
  ascNode: number;
  speed: number;
  phase: number;
  trailMesh: THREE.Mesh;
}

export interface MaritimeLaneVessel {
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  phase: number;
  speed: number;
  scale: number;
}

export interface SmokePuff {
  sprite: THREE.Sprite;
  anchor: THREE.Vector3;
  normal: THREE.Vector3;
  tangent: THREE.Vector3;
  phase: number;
  speed: number;
  baseScale: number;
  isThermal: boolean;
}

export interface WindTurbineHandle {
  rotor: THREE.Group;
  speed: number;
}

export interface OrbitalCraftMeta {
  id: string;
  name: string;
  role: string;
  altitudeKm: number;
  velocityKms: number;
  inclinationDeg: number;
  color: string;
}

export const ORBITAL_CRAFT_CATALOG: OrbitalCraftMeta[] = [
  {
    id: 'iss-meridian',
    name: 'ISS-MERIDIAN',
    role: 'Primary Orbital Command Station',
    altitudeKm: 408,
    velocityKms: 7.66,
    inclinationDeg: 51.6,
    color: '#E5A038',
  },
  {
    id: 'sentinel-1',
    name: 'SENTINEL-01',
    role: 'Polar SAR Radar Altimeter',
    altitudeKm: 705,
    velocityKms: 7.5,
    inclinationDeg: 84.8,
    color: '#7FC7EE',
  },
  {
    id: 'sentinel-2',
    name: 'SENTINEL-02',
    role: 'Multispectral Optical Recon',
    altitudeKm: 786,
    velocityKms: 7.46,
    inclinationDeg: 75.6,
    color: '#E5A038',
  },
  {
    id: 'sentinel-3',
    name: 'SENTINEL-03',
    role: 'Equatorial Relay & Thermal',
    altitudeKm: 824,
    velocityKms: 7.44,
    inclinationDeg: 24.1,
    color: '#E5A038',
  },
];

export interface PlanetaryAssemblies {
  group: THREE.Group;
  orbitalCraft: OrbitalCraftHandle[];
  craftHitProxies: THREE.Object3D[];
  interiorUniforms: { uTime: { value: number }; uSunDir: { value: THREE.Vector3 } };
  heatUniforms: { uTime: { value: number }; uStrength: { value: number } };
  auroraUniforms: { uTime: { value: number }; uSunDir: { value: THREE.Vector3 } };
  foliageUniforms: { uTime: { value: number }; uSunDir: { value: THREE.Vector3 } };
  sdfUniforms: { uTime: { value: number }; uColor: { value: THREE.Color } };
  sdfGimbal: THREE.Mesh;
  smokePuffs: SmokePuff[];
  turbines: WindTurbineHandle[];
  cityMat: THREE.MeshStandardMaterial;
  vesselInstanced: THREE.InstancedMesh;
  wakeInstanced: THREE.InstancedMesh;
  vessels: MaritimeLaneVessel[];
  shadowCasterMats: THREE.Material[];
  foliageMat: THREE.MeshStandardMaterial;
  update: (elapsed: number, sunDir: THREE.Vector3, globeRadius: number, nightGlowWeight?: number) => void;
  setSdfTarget: (lat: number | null, lng: number | null, colorHex: string, globeRadius: number) => void;
  setVisionMode: (mode: number) => void;
  dispose: () => void;
}

// Reusable temp math objects (zero GC in render loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _nrm = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _bitan = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _m4 = new THREE.Matrix4();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildOrbitalPosition(
  orbitRadius: number,
  inclination: number,
  ascNode: number,
  angle: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const xOrb = orbitRadius * cosA;
  const zOrb = orbitRadius * sinA;

  // Tilt by orbital inclination around X
  const yInc = zOrb * Math.sin(inclination);
  const zInc = zOrb * Math.cos(inclination);

  // Rotate ascending node around Y
  const cosN = Math.cos(ascNode);
  const sinN = Math.sin(ascNode);
  out.set(xOrb * cosN - zInc * sinN, yInc, xOrb * sinN + zInc * cosN);
  return out;
}

function buildOrbitTrailRibbon(length: number, width: number, colorHex: string, opacity: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(length, width, 16, 1);
  // Shift geometry so X = 0 sits at the spacecraft tail, tapering backward to -length
  geo.translate(-length * 0.5, 0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: MOTION_STREAK_VERTEX_SHADER,
    fragmentShader: MOTION_STREAK_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  return mesh;
}

/**
 * Major world metropolitan hubs for subtle altitude-proportioned architectural micro-clusters.
 */
const CITY_HUBS: Array<{ lat: number; lng: number; density: number; heightScale: number }> = [
  { lat: 35.68, lng: 139.69, density: 28, heightScale: 1.3 }, // Tokyo
  { lat: 40.71, lng: -74.01, density: 26, heightScale: 1.4 }, // New York
  { lat: 51.51, lng: -0.13, density: 22, heightScale: 1.05 }, // London
  { lat: 48.86, lng: 2.35, density: 18, heightScale: 0.9 }, // Paris
  { lat: 25.2, lng: 55.27, density: 18, heightScale: 1.45 }, // Dubai
  { lat: 1.35, lng: 103.82, density: 18, heightScale: 1.25 }, // Singapore
  { lat: 30.04, lng: 31.24, density: 20, heightScale: 0.95 }, // Cairo
  { lat: 19.08, lng: 72.88, density: 22, heightScale: 1.15 }, // Mumbai
  { lat: 31.23, lng: 121.47, density: 26, heightScale: 1.4 }, // Shanghai
  { lat: 22.32, lng: 114.17, density: 18, heightScale: 1.35 }, // Hong Kong
  { lat: 37.57, lng: 126.98, density: 20, heightScale: 1.2 }, // Seoul
  { lat: -23.55, lng: -46.63, density: 22, heightScale: 1.15 }, // Sao Paulo
  { lat: -33.87, lng: 151.21, density: 15, heightScale: 1.05 }, // Sydney
  { lat: 34.05, lng: -118.24, density: 22, heightScale: 1.0 }, // Los Angeles
  { lat: 52.52, lng: 13.4, density: 16, heightScale: 0.9 }, // Berlin
  { lat: -26.2, lng: 28.05, density: 14, heightScale: 0.95 }, // Johannesburg
  { lat: -1.29, lng: 36.82, density: 14, heightScale: 0.85 }, // Nairobi
  { lat: 41.01, lng: 28.98, density: 18, heightScale: 1.0 }, // Istanbul
  { lat: 6.52, lng: 3.38, density: 14, heightScale: 0.85 }, // Lagos
  { lat: 28.61, lng: 77.21, density: 20, heightScale: 1.05 }, // Delhi
];

/**
 * Major biome rainforest/boreal canopy zones for subtle low-relief Instanced Foliage + Leaf Translucency.
 */
const BIOME_ZONES: Array<{ lat: number; lng: number; radiusDeg: number; count: number; tint: string }> = [
  { lat: -3.2, lng: -61.5, radiusDeg: 7.5, count: 110, tint: '#2D6B42' }, // Amazon Basin
  { lat: -0.4, lng: 21.8, radiusDeg: 5.5, count: 80, tint: '#2F653C' }, // Congo Basin
  { lat: 0.4, lng: 114.2, radiusDeg: 3.6, count: 48, tint: '#2B6E47' }, // Borneo
  { lat: 55.5, lng: -115.0, radiusDeg: 7.0, count: 82, tint: '#264F3C' }, // Boreal Canada
  { lat: 60.5, lng: 92.0, radiusDeg: 8.5, count: 90, tint: '#294D3B' }, // Siberian Taiga
];

/**
 * Verified global shipping corridors for instanced ocean vessels.
 */
const SHIPPING_CORRIDORS: Array<{ sLat: number; sLng: number; eLat: number; eLng: number; count: number }> = [
  { sLat: 35.8, sLng: -5.8, eLat: 31.2, eLng: 32.3, count: 14 }, // Mediterranean
  { sLat: 12.6, sLng: 43.3, eLat: 1.2, eLng: 103.8, count: 16 }, // Red Sea -> Singapore
  { sLat: 1.2, sLng: 103.8, eLat: 35.3, eLng: 139.8, count: 14 }, // Malacca -> Tokyo
  { sLat: 49.5, sLng: -6.0, eLat: 40.5, eLng: -73.0, count: 16 }, // North Atlantic
  { sLat: -34.5, sLng: 18.4, eLat: -22.9, eLng: -43.0, count: 10 }, // Cape -> Rio
  { sLat: 34.0, sLng: -119.5, eLat: 35.5, eLng: 140.5, count: 14 }, // Trans-Pacific
  { sLat: 51.5, sLng: 2.0, eLat: 58.0, eLng: 5.0, count: 6 }, // North Sea
];

/**
 * Real volcanic & geothermal coordinates driving volumetric smoke plumes + heat haze distortion.
 */
const THERMAL_HOTSPOTS: Array<{ lat: number; lng: number; scale: number; isVolcano: boolean }> = [
  { lat: -6.1, lng: 105.42, scale: 1.15, isVolcano: true }, // Sunda Arc / Krakatau
  { lat: 63.88, lng: -22.43, scale: 1.0, isVolcano: true }, // Reykjanes Ridge
  { lat: -0.9, lng: 36.29, scale: 0.8, isVolcano: false }, // Olkaria Rift Geothermal
  { lat: 34.95, lng: 138.58, scale: 0.72, isVolcano: true }, // Suruga / Izu Arc
];

export function createPlanetaryAssemblies(params: {
  globeRadius: number;
  titaniumPBR: ProceduralPBRSet;
  solarPBR: ProceduralPBRSet;
  foilPBR: ProceduralPBRSet;
  contactShadowTex: THREE.CanvasTexture;
  smokeTex: THREE.CanvasTexture;
  initialSunDir: THREE.Vector3;
}): PlanetaryAssemblies {
  const {
    globeRadius,
    titaniumPBR,
    solarPBR,
    foilPBR,
    contactShadowTex,
    smokeTex,
    initialSunDir,
  } = params;

  const group = new THREE.Group();
  const shadowCasterMats: THREE.Material[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const rng = seededRand(20261225);

  const interiorUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: initialSunDir.clone() },
  };
  const heatUniforms = {
    uTime: { value: 0 },
    uStrength: { value: 0.85 },
  };
  const auroraUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: initialSunDir.clone() },
  };
  const foliageUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: initialSunDir.clone() },
  };
  const sdfUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color('#E5A038') },
  };

  // Shared PBR Aerospace Materials
  const titaniumMat = new THREE.MeshStandardMaterial({
    map: titaniumPBR.map,
    normalMap: titaniumPBR.normalMap,
    roughnessMap: titaniumPBR.roughnessMap,
    aoMap: titaniumPBR.aoMap,
    metalness: 0.78,
    roughness: 0.34,
  });
  const darkTrussMat = new THREE.MeshStandardMaterial({
    color: '#46505C',
    metalness: 0.88,
    roughness: 0.42,
  });
  const foilMat = new THREE.MeshStandardMaterial({
    map: foilPBR.map,
    normalMap: foilPBR.normalMap,
    roughnessMap: foilPBR.roughnessMap,
    metalness: 0.94,
    roughness: 0.28,
  });
  // Clearcoat Photovoltaic Solar Wing Material
  const solarMat = new THREE.MeshPhysicalMaterial({
    map: solarPBR.map,
    normalMap: solarPBR.normalMap,
    roughnessMap: solarPBR.roughnessMap,
    metalness: 0.55,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    reflectivity: 0.95,
  });
  const radiatorMat = new THREE.MeshPhysicalMaterial({
    color: '#DCE4EC',
    metalness: 0.25,
    roughness: 0.24,
    clearcoat: 0.7,
    clearcoatRoughness: 0.18,
  });
  // Interior-Mapped Cupola Command Deck Windows (GLSL ES 1.00 safe!)
  const interiorMat = new THREE.ShaderMaterial({
    uniforms: interiorUniforms,
    vertexShader: INTERIOR_VERTEX_SHADER,
    fragmentShader: INTERIOR_FRAGMENT_SHADER,
  });

  shadowCasterMats.push(titaniumMat, darkTrussMat, foilMat, solarMat, radiatorMat);
  disposableMats.push(titaniumMat, darkTrussMat, foilMat, solarMat, radiatorMat, interiorMat);

  // === 1. HERO COMPOSITE ORBITAL STATION (12-part ISS-inspired Meridian Hub) ===
  const station = new THREE.Group();
  const s = 0.0115; // Refined realistic orbital silhouette scale

  const addPart = (geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number], rot?: [number, number, number]) => {
    disposableGeos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0] * s, pos[1] * s, pos[2] * s);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    station.add(mesh);
    return mesh;
  };

  // Primary integrated truss backbone
  addPart(new THREE.BoxGeometry(8.2 * s, 0.34 * s, 0.34 * s), darkTrussMat, [0, 0, 0]);
  // Central pressurized Destiny/Harmony cylindrical module + beveled Lathe endcaps
  const habPts = [
    new THREE.Vector2(0.01 * s, -2.0 * s),
    new THREE.Vector2(0.32 * s, -1.75 * s),
    new THREE.Vector2(0.42 * s, -1.35 * s),
    new THREE.Vector2(0.42 * s, 1.35 * s),
    new THREE.Vector2(0.32 * s, 1.75 * s),
    new THREE.Vector2(0.01 * s, 2.0 * s),
  ];
  addPart(new THREE.LatheGeometry(habPts, 16), titaniumMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
  // Cross science laboratories (Columbus / Kibo)
  addPart(new THREE.CylinderGeometry(0.32 * s, 0.32 * s, 2.3 * s, 14), titaniumMat, [0, 0, 0.25], [0, 0, Math.PI / 2]);
  // Gold Kapton MLI propulsion service bay
  addPart(new THREE.CylinderGeometry(0.38 * s, 0.34 * s, 0.9 * s, 14), foilMat, [0, 0, -2.2], [Math.PI / 2, 0, 0]);
  // Observation cupola module with Interior Mapping parallax lit window band!
  addPart(new THREE.CylinderGeometry(0.34 * s, 0.34 * s, 0.56 * s, 16), interiorMat, [0, -0.45, 0.45]);
  // Protective titanium bezel ring around cupola
  addPart(new THREE.TorusGeometry(0.35 * s, 0.045 * s, 8, 18), darkTrussMat, [0, -0.22, 0.45], [Math.PI / 2, 0, 0]);
  // Thermal radiator fins extending aft
  addPart(new THREE.BoxGeometry(0.85 * s, 0.05 * s, 1.85 * s), radiatorMat, [-1.4, 0.32, -1.1], [0.22, 0, 0]);
  addPart(new THREE.BoxGeometry(0.85 * s, 0.05 * s, 1.85 * s), radiatorMat, [1.4, 0.32, -1.1], [0.22, 0, 0]);
  // Four twin articulated photovoltaic solar wings (clearcoat!)
  const wingGeo = new THREE.BoxGeometry(1.15 * s, 0.03 * s, 3.65 * s);
  const wingOffsets: Array<[number, number]> = [
    [-3.65, 2.05],
    [-3.65, -2.05],
    [-2.4, 2.05],
    [-2.4, -2.05],
    [2.4, 2.05],
    [2.4, -2.05],
    [3.65, 2.05],
    [3.65, -2.05],
  ];
  for (const [wx, wz] of wingOffsets) {
    addPart(wingGeo, solarMat, [wx, 0, wz], [0.26, 0, 0]);
  }
  disposableGeos.push(wingGeo);

  // Subtle emissive navigation strobes & docking beacon (HDR Bloom triggers cleanly!)
  const strobeRedMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.35, 0.25) });
  const strobeGreenMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.2, 1.05) });
  const strobeWhiteMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.3, 1.8) });
  disposableMats.push(strobeRedMat, strobeGreenMat, strobeWhiteMat);
  const strobeGeo = new THREE.SphereGeometry(0.095 * s, 8, 8);
  disposableGeos.push(strobeGeo);
  const portLight = new THREE.Mesh(strobeGeo, strobeRedMat);
  portLight.position.set(-4.2 * s, 0.1 * s, 0);
  const stbdLight = new THREE.Mesh(strobeGeo, strobeGreenMat);
  stbdLight.position.set(4.2 * s, 0.1 * s, 0);
  const bowLight = new THREE.Mesh(strobeGeo, strobeWhiteMat);
  bowLight.position.set(0, 0.2 * s, 2.1 * s);
  station.add(portLight, stbdLight, bowLight);

  // Per-Object Motion Streak slipstream ribbon
  const stationTrail = buildOrbitTrailRibbon(0.24, 0.011, '#E5A038', 0.34);
  disposableGeos.push(stationTrail.geometry);
  disposableMats.push(stationTrail.material as THREE.Material);
  station.add(stationTrail);

  // Invisible raycastable hit proxy for instant Lock-On clicking
  const hitProxyMat = new THREE.MeshBasicMaterial({ visible: false });
  disposableMats.push(hitProxyMat);
  const stationHitGeo = new THREE.SphereGeometry(0.055, 8, 8);
  disposableGeos.push(stationHitGeo);
  const stationHitProxy = new THREE.Mesh(stationHitGeo, hitProxyMat);
  stationHitProxy.userData = { craftId: 'iss-meridian' };
  station.add(stationHitProxy);

  group.add(station);

  const craftHitProxies: THREE.Object3D[] = [stationHitProxy];
  const issMeta = ORBITAL_CRAFT_CATALOG[0];
  const orbitalCraft: OrbitalCraftHandle[] = [
    {
      ...issMeta,
      root: station,
      hitProxy: stationHitProxy,
      orbitRadius: globeRadius * 1.155,
      inclination: 0.89, // ~51° ISS inclination
      ascNode: 0.65,
      speed: 0.095,
      phase: 1.05,
      trailMesh: stationTrail,
    },
  ];

  // === 2. THREE COMPACT SENTINEL EARTH-OBSERVATION SATELLITES ===
  const satConfigs = [
    { meta: ORBITAL_CRAFT_CATALOG[1], r: 1.195, inc: 1.48, asc: 2.1, speed: 0.115, phase: 0.4 },
    { meta: ORBITAL_CRAFT_CATALOG[2], r: 1.215, inc: 1.32, asc: -0.9, speed: 0.088, phase: 2.7 },
    { meta: ORBITAL_CRAFT_CATALOG[3], r: 1.24, inc: 0.42, asc: 1.35, speed: 0.072, phase: 4.5 },
  ];
  const satBusGeo = new THREE.BoxGeometry(0.011, 0.008, 0.011);
  const satLensGeo = new THREE.CylinderGeometry(0.0028, 0.0036, 0.006, 10);
  const satWingGeo = new THREE.BoxGeometry(0.022, 0.0008, 0.0065);
  const satLedGeo = new THREE.SphereGeometry(0.0014, 6, 6);
  const satHitGeo = new THREE.SphereGeometry(0.036, 8, 8);
  disposableGeos.push(satBusGeo, satLensGeo, satWingGeo, satLedGeo, satHitGeo);

  for (const cfg of satConfigs) {
    const sat = new THREE.Group();
    const bus = new THREE.Mesh(satBusGeo, foilMat);
    bus.castShadow = true;
    const lens = new THREE.Mesh(satLensGeo, darkTrussMat);
    lens.position.set(0, -0.0065, 0);
    const wingL = new THREE.Mesh(satWingGeo, solarMat);
    wingL.position.set(-0.017, 0, 0);
    wingL.rotation.x = 0.35;
    const wingR = new THREE.Mesh(satWingGeo, solarMat);
    wingR.position.set(0.017, 0, 0);
    wingR.rotation.x = 0.35;
    const ledMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(cfg.meta.color).multiplyScalar(1.85) });
    disposableMats.push(ledMat);
    const led = new THREE.Mesh(satLedGeo, ledMat);
    led.position.set(0, 0.0055, 0);

    const trail = buildOrbitTrailRibbon(0.16, 0.0055, cfg.meta.color, 0.28);
    disposableGeos.push(trail.geometry);
    disposableMats.push(trail.material as THREE.Material);

    const satHit = new THREE.Mesh(satHitGeo, hitProxyMat);
    satHit.userData = { craftId: cfg.meta.id };
    craftHitProxies.push(satHit);

    sat.add(bus, lens, wingL, wingR, led, trail, satHit);
    group.add(sat);

    orbitalCraft.push({
      ...cfg.meta,
      root: sat,
      hitProxy: satHit,
      orbitRadius: globeRadius * cfg.r,
      inclination: cfg.inc,
      ascNode: cfg.asc,
      speed: cfg.speed,
      phase: cfg.phase,
      trailMesh: trail,
    });
  }

  // === 3. INSTANCED ARCHITECTURAL MICRO CITY CLUSTERS (with Contact Shadows & Night Glow) ===
  const totalTowers = CITY_HUBS.reduce((acc, h) => acc + h.density, 0);
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  towerGeo.translate(0, 0.5, 0); // Bottom-center pivot grounded flush on sphere!
  disposableGeos.push(towerGeo);

  const cityMat = new THREE.MeshStandardMaterial({
    color: '#A5B2C2',
    roughness: 0.32,
    metalness: 0.72,
    emissive: new THREE.Color('#FFAA48'),
    emissiveIntensity: 0.65,
  });
  shadowCasterMats.push(cityMat);
  disposableMats.push(cityMat);

  const cityMesh = new THREE.InstancedMesh(towerGeo, cityMat, totalTowers);
  cityMesh.castShadow = true;
  cityMesh.receiveShadow = true;

  const cityShadowGeo = new THREE.PlaneGeometry(0.022, 0.022);
  cityShadowGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(cityShadowGeo);
  const cityShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  disposableMats.push(cityShadowMat);
  const cityShadows = new THREE.InstancedMesh(cityShadowGeo, cityShadowMat, CITY_HUBS.length);

  let towerIdx = 0;
  CITY_HUBS.forEach((hub, hIdx) => {
    latLngToVector3(hub.lat, hub.lng, globeRadius * 1.001, _vA);
    _nrm.copy(_vA).normalize();
    _q.setFromUnitVectors(_up, _nrm);
    _scale.set(1, 1, 1);
    _m4.compose(_vA, _q, _scale);
    cityShadows.setMatrixAt(hIdx, _m4);

    for (let i = 0; i < hub.density; i++) {
      const spread = 0.25 + rng() * 0.95;
      const bear = rng() * Math.PI * 2;
      const lat = hub.lat + Math.sin(bear) * spread;
      const lng = hub.lng + Math.cos(bear) * spread * 1.2;
      latLngToVector3(lat, lng, globeRadius * 1.0005, _vA);
      _nrm.copy(_vA).normalize();
      _q.setFromUnitVectors(_up, _nrm);

      const coreBias = Math.max(0.25, 1.0 - spread * 0.65);
      const w = 0.0014 + rng() * 0.0016;
      const h = (0.0028 + rng() * 0.0095) * hub.heightScale * coreBias;
      _scale.set(w, h, w * (0.75 + rng() * 0.5));
      _m4.compose(_vA, _q, _scale);
      cityMesh.setMatrixAt(towerIdx, _m4);
      _color.setHSL(0.58 + rng() * 0.06, 0.14, 0.58 + rng() * 0.25);
      cityMesh.setColorAt(towerIdx, _color);
      towerIdx++;
    }
  });
  cityMesh.instanceMatrix.needsUpdate = true;
  if (cityMesh.instanceColor) cityMesh.instanceColor.needsUpdate = true;
  cityMesh.computeBoundingSphere();
  cityShadows.instanceMatrix.needsUpdate = true;
  cityShadows.computeBoundingSphere();
  group.add(cityMesh, cityShadows);

  // === 4. INSTANCED BIOME CANOPY FOLIAGE WITH LEAF TRANSLUCENCY (onBeforeCompile) ===
  const totalCanopy = BIOME_ZONES.reduce((acc, z) => acc + z.count, 0);
  // Refined low-relief multi-faceted canopy tuft (NOT cartoonish stacked cones!)
  const canopyGeo = new THREE.IcosahedronGeometry(1, 0);
  canopyGeo.scale(1.25, 0.36, 1.15);
  canopyGeo.translate(0, 0.16, 0);
  disposableGeos.push(canopyGeo);

  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#347A4C',
    roughness: 0.78,
    metalness: 0.02,
  });

  // Custom Leaf Translucency (backlit subsurface scatter) + subtle wind sway
  foliageMat.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTime = foliageUniforms.uTime;
    shader.uniforms.uSunDir = foliageUniforms.uSunDir;

    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           vec3 instSeed = instanceMatrix[3].xyz;
           float sway = sin(uTime * 1.4 + instSeed.x * 18.0 + instSeed.z * 14.0) * 0.04;
           transformed.x += sway * position.y;
         #endif`
      );

    shader.fragmentShader =
      `uniform vec3 uSunDir;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `vec3 leafV = normalize(vViewPosition);
         vec3 leafL = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
         float leafSSS = pow(clamp(dot(leafV, -leafL), 0.0, 1.0), 2.8);
         gl_FragColor.rgb += vec3(0.18, 0.42, 0.14) * leafSSS * 0.48;
         #include <dithering_fragment>`
      );
  };
  disposableMats.push(foliageMat);

  const canopyMesh = new THREE.InstancedMesh(canopyGeo, foliageMat, totalCanopy);
  canopyMesh.receiveShadow = true;
  let canopyIdx = 0;
  for (const zone of BIOME_ZONES) {
    for (let i = 0; i < zone.count; i++) {
      const r = Math.sqrt(rng()) * zone.radiusDeg;
      const th = rng() * Math.PI * 2;
      const lat = zone.lat + Math.sin(th) * r;
      const lng = zone.lng + Math.cos(th) * r * 1.25;
      latLngToVector3(lat, lng, globeRadius * 1.0005, _vA);
      _nrm.copy(_vA).normalize();
      _q.setFromUnitVectors(_up, _nrm);

      const sz = 0.0042 + rng() * 0.0055;
      _scale.set(sz, sz * (0.7 + rng() * 0.5), sz);
      _m4.compose(_vA, _q, _scale);
      canopyMesh.setMatrixAt(canopyIdx, _m4);

      _color.set(zone.tint);
      _color.offsetHSL((rng() - 0.5) * 0.04, (rng() - 0.5) * 0.12, (rng() - 0.5) * 0.10);
      canopyMesh.setColorAt(canopyIdx, _color);
      canopyIdx++;
    }
  }
  canopyMesh.instanceMatrix.needsUpdate = true;
  if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
  canopyMesh.computeBoundingSphere();
  group.add(canopyMesh);

  // === 5. INSTANCED MARITIME CARGO/RESEARCH VESSELS + WAKE TRAILS ===
  const vessels: MaritimeLaneVessel[] = [];
  for (const lane of SHIPPING_CORRIDORS) {
    for (let i = 0; i < lane.count; i++) {
      vessels.push({
        startLat: lane.sLat + (rng() - 0.5) * 2.2,
        startLng: lane.sLng + (rng() - 0.5) * 2.2,
        endLat: lane.eLat + (rng() - 0.5) * 2.2,
        endLng: lane.eLng + (rng() - 0.5) * 2.2,
        phase: rng(),
        speed: 0.008 + rng() * 0.012,
        scale: 0.8 + rng() * 0.55,
      });
    }
  }
  const vesselHullGeo = new THREE.BoxGeometry(0.0022, 0.0014, 0.0072);
  vesselHullGeo.translate(0, 0.0007, 0);
  const vesselMat = new THREE.MeshStandardMaterial({
    color: '#D8E2EE',
    metalness: 0.38,
    roughness: 0.45,
    emissive: new THREE.Color('#E5A038'),
    emissiveIntensity: 0.42,
  });
  const wakeGeo = new THREE.PlaneGeometry(0.0046, 0.018);
  wakeGeo.rotateX(-Math.PI / 2);
  wakeGeo.translate(0, 0.0005, -0.009);
  const wakeMat = new THREE.MeshBasicMaterial({
    color: '#CFE8FA',
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  disposableGeos.push(vesselHullGeo, wakeGeo);
  disposableMats.push(vesselMat, wakeMat);

  const vesselInstanced = new THREE.InstancedMesh(vesselHullGeo, vesselMat, vessels.length);
  const wakeInstanced = new THREE.InstancedMesh(wakeGeo, wakeMat, vessels.length);
  vesselInstanced.frustumCulled = false;
  wakeInstanced.frustumCulled = false;
  group.add(vesselInstanced, wakeInstanced);

  // === 6. WORLD DRESSING: OFFSHORE WIND TURBINES (Dogger Bank) & POLAR DISHES (Svalbard) ===
  const turbines: WindTurbineHandle[] = [];
  const mastGeo = new THREE.CylinderGeometry(0.00035, 0.0005, 0.011, 6);
  mastGeo.translate(0, 0.0055, 0);
  const bladeGeo = new THREE.BoxGeometry(0.00045, 0.006, 0.00018);
  bladeGeo.translate(0, 0.003, 0);
  const dressingMat = new THREE.MeshStandardMaterial({
    color: '#E6ECF2',
    metalness: 0.35,
    roughness: 0.28,
  });
  disposableGeos.push(mastGeo, bladeGeo);
  disposableMats.push(dressingMat);

  for (let i = 0; i < 6; i++) {
    const tLat = 54.4 + (i % 3) * 0.65;
    const tLng = 1.6 + Math.floor(i / 3) * 1.1;
    latLngToVector3(tLat, tLng, globeRadius * 1.0008, _vA);
    const tGroup = new THREE.Group();
    tGroup.position.copy(_vA);
    _nrm.copy(_vA).normalize();
    _q.setFromUnitVectors(_up, _nrm);
    tGroup.quaternion.copy(_q);

    const mast = new THREE.Mesh(mastGeo, dressingMat);
    const rotor = new THREE.Group();
    rotor.position.set(0, 0.011, 0.0008);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(bladeGeo, dressingMat);
      blade.rotation.z = (b * Math.PI * 2) / 3;
      rotor.add(blade);
    }
    tGroup.add(mast, rotor);
    group.add(tGroup);
    turbines.push({ rotor, speed: 1.8 + i * 0.18 });
  }

  // Polar Satellite Downlink Dishes at Svalbard (78.22° N, 15.63° E)
  const dishGeo = new THREE.ConeGeometry(0.0036, 0.0024, 12, 1, true);
  dishGeo.rotateX(-Math.PI * 0.35);
  disposableGeos.push(dishGeo);
  for (let i = 0; i < 3; i++) {
    latLngToVector3(78.0 + i * 0.35, 14.9 + i * 0.6, globeRadius * 1.001, _vA);
    const dishNode = new THREE.Group();
    dishNode.position.copy(_vA);
    _nrm.copy(_vA).normalize();
    _q.setFromUnitVectors(_up, _nrm);
    dishNode.quaternion.copy(_q);
    const dish = new THREE.Mesh(dishGeo, radiatorMat);
    dish.position.y = 0.003;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.001, 0.0035, 6), darkTrussMat);
    ped.position.y = 0.0017;
    disposableGeos.push(ped.geometry);
    dishNode.add(ped, dish);
    group.add(dishNode);
  }

  // === 7. VOLUMETRIC SMOKE PLUMES & HEAT HAZE DISTORTION AT ACTIVE THERMAL HOTSPOTS ===
  const smokePuffs: SmokePuff[] = [];
  const hazeGeo = new THREE.CylinderGeometry(0.012, 0.004, 0.055, 12, 1, true);
  hazeGeo.translate(0, 0.0275, 0);
  const hazeMat = new THREE.ShaderMaterial({
    uniforms: heatUniforms,
    vertexShader: HEAT_HAZE_VERTEX_SHADER,
    fragmentShader: HEAT_HAZE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  disposableGeos.push(hazeGeo);
  disposableMats.push(hazeMat);

  for (const spot of THERMAL_HOTSPOTS) {
    latLngToVector3(spot.lat, spot.lng, globeRadius * 1.002, _vA);
    const anchor = _vA.clone();
    const normal = _vA.clone().normalize();
    const tangent = new THREE.Vector3(-normal.z, 0, normal.x).normalize();

    // Localized heat haze column
    const haze = new THREE.Mesh(hazeGeo, hazeMat);
    haze.position.copy(anchor);
    _q.setFromUnitVectors(_up, normal);
    haze.quaternion.copy(_q);
    haze.scale.setScalar(spot.scale);
    group.add(haze);

    // Subtle volcanic vent ember glow
    if (spot.isVolcano) {
      const ventGeo = new THREE.CircleGeometry(0.0055 * spot.scale, 12);
      ventGeo.rotateX(-Math.PI / 2);
      const ventMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.4, 0.65, 0.16),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      disposableGeos.push(ventGeo);
      disposableMats.push(ventMat);
      const vent = new THREE.Mesh(ventGeo, ventMat);
      vent.position.copy(anchor).addScaledVector(normal, 0.0012);
      vent.quaternion.copy(_q);
      group.add(vent);
    }

    // Soft drifting volumetric smoke puffs rising from the vent
    const puffCount = spot.isVolcano ? 6 : 4;
    for (let i = 0; i < puffCount; i++) {
      const sm = new THREE.SpriteMaterial({
        map: smokeTex,
        color: spot.isVolcano ? '#9AA3AE' : '#DCE4EC',
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });
      disposableMats.push(sm);
      const sprite = new THREE.Sprite(sm);
      sprite.position.copy(anchor);
      group.add(sprite);
      smokePuffs.push({
        sprite,
        anchor,
        normal,
        tangent,
        phase: i / puffCount,
        speed: 0.18 + rng() * 0.12,
        baseScale: (spot.isVolcano ? 0.022 : 0.015) * spot.scale,
        isThermal: !spot.isVolcano,
      });
    }
  }

  // === 8. GPU PARTICLE SYSTEMS: POLAR AURORA OVALS & ORBITAL DUST WISPS ===
  const auroraCount = 520;
  const aPos = new Float32Array(auroraCount * 3);
  const aPhase = new Float32Array(auroraCount);
  const aSize = new Float32Array(auroraCount);
  const aBand = new Float32Array(auroraCount);

  for (let i = 0; i < auroraCount; i++) {
    if (i < 420) {
      const isNorth = i < 210;
      const latBase = isNorth ? 68 + rng() * 9 : -(68 + rng() * 9);
      const lng = rng() * 360 - 180;
      latLngToVector3(latBase, lng, globeRadius * (1.032 + rng() * 0.026), _vA);
      aPos[i * 3] = _vA.x;
      aPos[i * 3 + 1] = _vA.y;
      aPos[i * 3 + 2] = _vA.z;
      aPhase[i] = rng();
      aSize[i] = 0.24 + rng() * 0.36;
      aBand[i] = isNorth ? 0.0 : 1.0;
    } else {
      const r = globeRadius * (1.28 + rng() * 0.65);
      const th = rng() * Math.PI * 2;
      const ph = Math.acos(2 * rng() - 1);
      aPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      aPos[i * 3 + 1] = r * Math.cos(ph);
      aPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      aPhase[i] = rng();
      aSize[i] = 0.08 + rng() * 0.14;
      aBand[i] = 2.0;
    }
  }
  const auroraGeo = new THREE.BufferGeometry();
  auroraGeo.setAttribute('position', new THREE.BufferAttribute(aPos, 3));
  auroraGeo.setAttribute('aPhase', new THREE.BufferAttribute(aPhase, 1));
  auroraGeo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  auroraGeo.setAttribute('aBand', new THREE.BufferAttribute(aBand, 1));
  const auroraMat = new THREE.ShaderMaterial({
    uniforms: auroraUniforms,
    vertexShader: AURORA_PARTICLES_VERTEX_SHADER,
    fragmentShader: AURORA_PARTICLES_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const auroraPoints = new THREE.Points(auroraGeo, auroraMat);
  disposableGeos.push(auroraGeo);
  disposableMats.push(auroraMat);
  group.add(auroraPoints);

  // === 9. PRECISION RAYMARCHED SDF TARGET GIMBAL (locked flush over selected event) ===
  const sdfGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  const sdfMat = new THREE.ShaderMaterial({
    uniforms: sdfUniforms,
    vertexShader: SDF_RETICLE_VERTEX_SHADER,
    fragmentShader: SDF_RETICLE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide, // Raymarch volume safely even from close orbit
  });
  const sdfGimbal = new THREE.Mesh(sdfGeo, sdfMat);
  sdfGimbal.visible = false;
  sdfGimbal.renderOrder = 4;
  disposableGeos.push(sdfGeo);
  disposableMats.push(sdfMat);
  group.add(sdfGimbal);

  const setSdfTarget = (lat: number | null, lng: number | null, colorHex: string, r: number) => {
    if (lat === null || lng === null) {
      sdfGimbal.visible = false;
      return;
    }
    latLngToVector3(lat, lng, r * 1.032, sdfGimbal.position);
    _nrm.copy(sdfGimbal.position).normalize();
    _q.setFromUnitVectors(_up, _nrm);
    sdfGimbal.quaternion.copy(_q);
    sdfUniforms.uColor.value.set(colorHex);
    sdfGimbal.visible = true;
  };

  const update = (elapsed: number, sunDir: THREE.Vector3, r: number, nightGlowWeight = 0.85) => {
    interiorUniforms.uTime.value = elapsed;
    interiorUniforms.uSunDir.value.copy(sunDir);
    heatUniforms.uTime.value = elapsed;
    auroraUniforms.uTime.value = elapsed;
    auroraUniforms.uSunDir.value.copy(sunDir);
    foliageUniforms.uTime.value = elapsed;
    foliageUniforms.uSunDir.value.copy(sunDir);
    sdfUniforms.uTime.value = elapsed;

    // Gentle modulation of night-side city cluster emissive glow
    cityMat.emissiveIntensity = 0.45 + 0.55 * nightGlowWeight;

    // Advance orbital station & sentinel satellites along Keplerian paths
    for (const craft of orbitalCraft) {
      const ang = craft.phase + elapsed * craft.speed;
      buildOrbitalPosition(craft.orbitRadius, craft.inclination, craft.ascNode, ang, _vA);
      buildOrbitalPosition(craft.orbitRadius, craft.inclination, craft.ascNode, ang + 0.04, _vB);
      craft.root.position.copy(_vA);

      // Orient craft forward along velocity tangent with belly facing nadir (Earth center)
      _tan.copy(_vB).sub(_vA).normalize();
      _nrm.copy(_vA).normalize(); // local +Y radial up away from Earth
      _bitan.crossVectors(_nrm, _tan).normalize();
      _m4.makeBasis(_tan, _nrm, _bitan);
      craft.root.quaternion.setFromRotationMatrix(_m4);
    }

    // Advance instanced maritime vessels & wakes smoothly along shipping corridors
    for (let i = 0; i < vessels.length; i++) {
      const v = vessels[i];
      const t = (v.phase + elapsed * v.speed) % 1;
      const lat = v.startLat + (v.endLat - v.startLat) * t;
      const lng = v.startLng + (v.endLng - v.startLng) * t;
      const lat2 = v.startLat + (v.endLat - v.startLat) * Math.min(1, t + 0.02);
      const lng2 = v.startLng + (v.endLng - v.startLng) * Math.min(1, t + 0.02);

      latLngToVector3(lat, lng, r * 1.001, _vA);
      latLngToVector3(lat2, lng2, r * 1.001, _vB);
      _nrm.copy(_vA).normalize();
      _tan.copy(_vB).sub(_vA);
      if (_tan.lengthSq() < 1e-10) _tan.set(1, 0, 0);
      _tan.normalize();
      _bitan.crossVectors(_nrm, _tan).normalize();

      _m4.makeBasis(_bitan, _nrm, _tan);
      _q.setFromRotationMatrix(_m4);
      _scale.setScalar(v.scale);
      _m4.compose(_vA, _q, _scale);
      vesselInstanced.setMatrixAt(i, _m4);
      wakeInstanced.setMatrixAt(i, _m4);
    }
    vesselInstanced.instanceMatrix.needsUpdate = true;
    wakeInstanced.instanceMatrix.needsUpdate = true;

    // Spin Dogger Bank offshore wind turbine rotors
    for (const wt of turbines) {
      wt.rotor.rotation.z = elapsed * wt.speed;
    }

    // Drift volumetric smoke plumes upward and downwind along tangent
    for (const p of smokePuffs) {
      const life = (elapsed * p.speed + p.phase) % 1;
      const height = life * (p.isThermal ? 0.042 : 0.068);
      const drift = life * (p.isThermal ? 0.018 : 0.036);
      _vC.copy(p.anchor)
        .addScaledVector(p.normal, height)
        .addScaledVector(p.tangent, drift);
      p.sprite.position.copy(_vC);
      const sc = p.baseScale * (0.45 + life * 1.65);
      p.sprite.scale.set(sc, sc, 1);
      (p.sprite.material as THREE.SpriteMaterial).opacity =
        Math.sin(life * Math.PI) * (p.isThermal ? 0.24 : 0.38);
    }
  };

  const setVisionMode = (mode: number) => {
    if (mode === 2 || mode === 3) {
      cityMat.emissive.set(mode === 3 ? '#E5A038' : '#2EF08A');
      vesselMat.emissive.set('#E5A038');
      auroraPoints.visible = mode === 2;
    } else if (mode === 1) {
      cityMat.emissive.set('#FF6B2B');
      vesselMat.emissive.set('#FF9C38');
      auroraPoints.visible = false;
    } else {
      cityMat.emissive.set('#FFAA48');
      vesselMat.emissive.set('#E5A038');
      auroraPoints.visible = true;
    }
  };

  const dispose = () => {
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
  };

  return {
    group,
    orbitalCraft,
    craftHitProxies,
    interiorUniforms,
    heatUniforms,
    auroraUniforms,
    foliageUniforms,
    sdfUniforms,
    sdfGimbal,
    smokePuffs,
    turbines,
    cityMat,
    vesselInstanced,
    wakeInstanced,
    vessels,
    shadowCasterMats,
    foliageMat,
    update,
    setSdfTarget,
    setVisionMode,
    dispose,
  };
}
