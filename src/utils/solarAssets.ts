import * as THREE from 'three';
import { PlanetSpec, SdoChannel } from '../data/solarSystem';
import {
  createBrushedTitaniumPBR,
  createContactShadowTexture,
  createSoftSmokeTexture,
  createSolarArrayPBR,
  createThermalFoilPBR,
  disposePBRSet,
} from './earthPbrAssets';
import {
  CUPOLA_INTERIOR_FRAGMENT,
  CUPOLA_INTERIOR_VERTEX,
  GARGANTUA_FRAGMENT,
  GARGANTUA_VERTEX,
  LEAF_TRANSLUCENT_FRAGMENT,
  LEAF_TRANSLUCENT_VERTEX,
  SOLAR_PARTICLE_FRAGMENT,
  SOLAR_PARTICLE_VERTEX,
  WORMHOLE_FRAGMENT,
  WORMHOLE_VERTEX,
} from './solarShaders';

export interface DisposableHandle {
  dispose: () => void;
}

/**
 * Generates a crisp astronomical twinkling starfield with a tilted Milky Way dust band.
 */
export function createDeepSpaceStarfield(count = 2800, radius = 140): {
  points: THREE.Points;
  dispose: () => void;
} {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    // 40% clustered gently along a tilted galactic band
    const inBand = i % 5 < 2;
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    let phi = Math.acos(2 * v - 1);
    if (inBand) {
      phi = Math.PI * 0.5 + (Math.random() - 0.5) * 0.42;
    }
    const r = radius * (0.72 + Math.random() * 0.35);
    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.cos(phi);
    const z = r * Math.sin(phi) * Math.sin(theta);

    // Tilt galactic plane 28 deg
    const tilt = 0.48;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y * Math.cos(tilt) - z * Math.sin(tilt);
    positions[i * 3 + 2] = y * Math.sin(tilt) + z * Math.cos(tilt);

    const temp = Math.random();
    if (temp < 0.25) color.set('#A8C9FF');
    else if (temp < 0.65) color.set('#EEF2F8');
    else if (temp < 0.88) color.set('#FFDDA8');
    else color.set('#FFC185');
    const lum = inBand ? 0.42 + Math.random() * 0.58 : 0.3 + Math.random() * 0.7;
    colors[i * 3] = color.r * lum;
    colors[i * 3 + 1] = color.g * lum;
    colors[i * 3 + 2] = color.b * lum;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.78,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  return {
    points,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Single-draw-call InstancedMesh asteroid belt, Kuiper belt, or Saturn ring ice boulders.
 */
export function createInstancedRockBelt(opts: {
  count: number;
  innerR: number;
  outerR: number;
  thickness: number;
  minScale: number;
  maxScale: number;
  color: string;
  roughness?: number;
}): { mesh: THREE.InstancedMesh; dispose: () => void } {
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color,
    roughness: opts.roughness ?? 0.86,
    metalness: 0.14,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, opts.count);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color(opts.color);
  const tint = new THREE.Color();

  for (let i = 0; i < opts.count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = opts.innerR + Math.random() * (opts.outerR - opts.innerR);
    const y = (Math.random() - 0.5) * opts.thickness;
    dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    const s = opts.minScale + Math.random() * (opts.maxScale - opts.minScale);
    dummy.scale.set(s * (0.7 + Math.random() * 0.6), s * (0.55 + Math.random() * 0.6), s * (0.7 + Math.random() * 0.6));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    const shade = 0.72 + Math.random() * 0.55;
    tint.setRGB(Math.min(1, c.r * shade), Math.min(1, c.g * shade), Math.min(1, c.b * shade));
    mesh.setColorAt(i, tint);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();

  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Multi-part composite spacecraft & Orbital Bio-Dome stations showcasing:
 * - Brushed Titanium & Gold Kapton PBR
 * - Clearcoat Photovoltaic Solar Wings
 * - Interior-Mapped Lit Cupola Windows
 * - Contact Shadow Decals
 * - Instanced Translucent Foliage (strictly inside Earth Bio-Dome & Mars Greenhouse!)
 */
export function createPlanetaryStation(
  kind: PlanetSpec['stationKind'],
  sunDir: THREE.Vector3
): {
  group: THREE.Group;
  update: (t: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const tiPbr = createBrushedTitaniumPBR(128, 2);
  const foilPbr = createThermalFoilPBR(128, 2);
  const solarPbr = createSolarArrayPBR(128, 2);
  const shadowTex = createContactShadowTexture(64);
  disposables.push(
    { dispose: () => disposePBRSet(tiPbr) },
    { dispose: () => disposePBRSet(foilPbr) },
    { dispose: () => disposePBRSet(solarPbr) },
    shadowTex
  );

  const hullMat = new THREE.MeshStandardMaterial({
    map: tiPbr.map,
    normalMap: tiPbr.normalMap,
    roughnessMap: tiPbr.roughnessMap,
    aoMap: tiPbr.aoMap,
    metalness: 0.72,
    roughness: 0.34,
  });
  const foilMat = new THREE.MeshStandardMaterial({
    map: foilPbr.map,
    normalMap: foilPbr.normalMap,
    roughnessMap: foilPbr.roughnessMap,
    metalness: 0.88,
    roughness: 0.28,
  });
  const solarMat = new THREE.MeshPhysicalMaterial({
    map: solarPbr.map,
    normalMap: solarPbr.normalMap,
    roughnessMap: solarPbr.roughnessMap,
    metalness: 0.32,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    emissive: new THREE.Color('#0E213C'),
    emissiveIntensity: 0.35,
  });
  const cupolaMat = new THREE.ShaderMaterial({
    vertexShader: CUPOLA_INTERIOR_VERTEX,
    fragmentShader: CUPOLA_INTERIOR_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uGlowColor: { value: new THREE.Color(kind === 'bio-dome' ? '#E5A038' : '#F4A938') },
    },
  });
  const shadowDecalMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });
  const strobeMat = new THREE.MeshBasicMaterial({ color: '#E5A038' });
  disposables.push(hullMat, foilMat, solarMat, cupolaMat, shadowDecalMat, strobeMat);

  const addGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  // Core spacecraft spine + interior-mapped cupola window panel
  if (kind === 'bio-dome' || kind === 'tether-hub') {
    const isEarthDome = kind === 'bio-dome';
    // Pressurized habitat deck disc with contact shadow underneath dome modules
    const baseDeck = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(0.19, 0.21, 0.036, 28)), hullMat);
    baseDeck.castShadow = true;
    baseDeck.receiveShadow = true;
    group.add(baseDeck);

    // Contact shadow decal grounding the dome canopy on the deck
    const cShadow = new THREE.Mesh(addGeo(new THREE.PlaneGeometry(0.32, 0.32)), shadowDecalMat);
    cShadow.rotation.x = -Math.PI / 2;
    cShadow.position.y = 0.02;
    group.add(cShadow);

    // Clearcoat glass biosphere dome
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: isEarthDome ? '#CBEFFF' : '#FFD9BF',
      transparent: true,
      opacity: 0.26,
      roughness: 0.06,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      depthWrite: false,
    });
    disposables.push(glassMat);
    const dome = new THREE.Mesh(
      addGeo(new THREE.SphereGeometry(isEarthDome ? 0.145 : 0.11, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      glassMat
    );
    dome.position.y = 0.016;
    group.add(dome);

    // Soil terrace ring inside Bio-Dome
    const soilMat = new THREE.MeshStandardMaterial({
      color: isEarthDome ? '#35482F' : '#6A3F2B',
      roughness: 0.9,
      metalness: 0.0,
    });
    disposables.push(soilMat);
    const soil = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(0.125, 0.125, 0.014, 20)), soilMat);
    soil.position.y = 0.024;
    group.add(soil);

    // Instanced Foliage with backlit Leaf Translucency shader (scientifically grounded inside sealed dome!)
    const leafGeo = addGeo(new THREE.ConeGeometry(0.014, 0.036, 5));
    const leafMat = new THREE.ShaderMaterial({
      vertexShader: LEAF_TRANSLUCENT_VERTEX,
      fragmentShader: LEAF_TRANSLUCENT_FRAGMENT,
      uniforms: {
        uSunDir: { value: sunDir.clone() },
        uBaseColor: { value: new THREE.Color(isEarthDome ? '#2D7B4A' : '#4C8B45') },
        uTransColor: { value: new THREE.Color(isEarthDome ? '#7BE667' : '#A6DF5E') },
      },
    });
    disposables.push(leafMat);
    const treeCount = isEarthDome ? 36 : 16;
    const foliage = new THREE.InstancedMesh(leafGeo, leafMat, treeCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeCount; i++) {
      const a = (i / treeCount) * Math.PI * 2 + Math.random() * 0.4;
      const r = 0.02 + Math.random() * (isEarthDome ? 0.095 : 0.068);
      const s = 0.65 + Math.random() * 0.75;
      dummy.position.set(Math.cos(a) * r, 0.032 + s * 0.012, Math.sin(a) * r);
      dummy.rotation.set((Math.random() - 0.5) * 0.15, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.15);
      dummy.scale.set(s, s * (0.85 + Math.random() * 0.4), s);
      dummy.updateMatrix();
      foliage.setMatrixAt(i, dummy.matrix);
    }
    foliage.instanceMatrix.needsUpdate = true;
    foliage.computeBoundingSphere();
    group.add(foliage);

    // Outer habitat torus ring + interior-mapped observation windows
    const ring = new THREE.Mesh(addGeo(new THREE.TorusGeometry(0.24, 0.018, 12, 32)), hullMat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    const cupolaBand = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(0.205, 0.205, 0.026, 20, 1, true)), cupolaMat);
    cupolaBand.position.y = 0.002;
    group.add(cupolaBand);

    // Symmetrical clearcoat photovoltaic solar wings
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(addGeo(new THREE.BoxGeometry(0.22, 0.006, 0.085)), solarMat);
      wing.position.set(side * 0.36, 0, 0);
      group.add(wing);
      const strut = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 8)), foilMat);
      strut.rotation.z = Math.PI / 2;
      strut.position.set(side * 0.24, 0, 0);
      group.add(strut);
    }
  } else {
    // Deep-space / solar / ring-shepherd probes with Kapton foil, dishes, cupola bay & clearcoat wings
    const bus = new THREE.Mesh(
      addGeo(new THREE.CylinderGeometry(0.055, 0.068, 0.11, 8)),
      kind === 'solar-probe' ? hullMat : foilMat
    );
    bus.castShadow = true;
    group.add(bus);

    const windowBand = new THREE.Mesh(addGeo(new THREE.BoxGeometry(0.072, 0.028, 0.012)), cupolaMat);
    windowBand.position.set(0, 0.015, 0.058);
    group.add(windowBand);

    if (kind === 'solar-probe') {
      // Carbon-foam thermal shield
      const shield = new THREE.Mesh(addGeo(new THREE.CylinderGeometry(0.115, 0.105, 0.02, 6)), hullMat);
      shield.position.set(0, -0.078, 0);
      group.add(shield);
    } else {
      // High-gain parabolic relay dish
      const dish = new THREE.Mesh(
        addGeo(new THREE.SphereGeometry(0.095, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42)),
        hullMat
      );
      dish.position.set(0, 0.085, 0);
      dish.rotation.x = Math.PI;
      group.add(dish);
    }

    const wingCount = kind === 'magneto-probe' ? 3 : 2;
    for (let i = 0; i < wingCount; i++) {
      const ang = (i / wingCount) * Math.PI * 2;
      const arm = new THREE.Group();
      arm.rotation.y = ang;
      const panel = new THREE.Mesh(addGeo(new THREE.BoxGeometry(0.18, 0.005, 0.062)), solarMat);
      panel.position.set(0.15, 0, 0);
      arm.add(panel);
      group.add(arm);
    }
  }

  // Phosphor-green navigation strobe beacon
  const beacon = new THREE.Mesh(addGeo(new THREE.SphereGeometry(0.012, 8, 8)), strobeMat);
  beacon.position.set(0, kind === 'bio-dome' ? 0.165 : 0.11, 0);
  group.add(beacon);

  const update = (t: number) => {
    cupolaMat.uniforms.uTime.value = t;
    beacon.visible = Math.sin(t * 5.2) > 0.25;
  };

  return {
    group,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Creates a GPU particle stream (solar wind radiating outward OR cryovolcanic geyser plumes).
 */
export function createGpuParticles(opts: {
  count: number;
  mode: 'solar-wind' | 'plume';
  color: string;
  radius: number;
  maxSize: number;
}): { points: THREE.Points; update: (t: number) => void; dispose: () => void } {
  const pos = new Float32Array(opts.count * 3);
  const seed = new Float32Array(opts.count);
  const speed = new Float32Array(opts.count);

  for (let i = 0; i < opts.count; i++) {
    const theta = Math.random() * Math.PI * 2;
    if (opts.mode === 'solar-wind') {
      const phi = Math.acos(2 * Math.random() - 1);
      const r = opts.radius * (0.4 + Math.random() * 0.6);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi) * 0.45;
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      speed[i] = 0.055 + Math.random() * 0.075;
    } else {
      const spread = opts.radius * 0.25;
      pos[i * 3] = Math.cos(theta) * spread * Math.random();
      pos[i * 3 + 1] = 0;
      pos[i * 3 + 2] = Math.sin(theta) * spread * Math.random();
      speed[i] = 0.35 + Math.random() * 0.35;
    }
    seed[i] = Math.random();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: SOLAR_PARTICLE_VERTEX,
    fragmentShader: SOLAR_PARTICLE_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      uMaxSize: { value: opts.maxSize },
      uMode: { value: opts.mode === 'solar-wind' ? 0 : 1 },
      uColor: { value: new THREE.Color(opts.color) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, mat);
  return {
    points,
    update: (t: number) => {
      mat.uniforms.uTime.value = t;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Generates soft volumetric smoke sprite cluster (used on volcanic moon Io / solar flare haze).
 */
export function createSmokePlume(color: string, count = 6): {
  group: THREE.Group;
  update: (t: number) => void;
  dispose: () => void;
} {
  const tex = createSoftSmokeTexture(64);
  const group = new THREE.Group();
  const mats: THREE.SpriteMaterial[] = [];
  const sprites: THREE.Sprite[] = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.SpriteMaterial({
      map: tex,
      color,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const s = new THREE.Sprite(m);
    mats.push(m);
    sprites.push(s);
    group.add(s);
  }
  const update = (t: number) => {
    for (let i = 0; i < sprites.length; i++) {
      const p = (t * 0.28 + i / sprites.length) % 1;
      sprites[i].position.set(Math.sin(t + i * 2.1) * 0.03 * p, p * 0.26, Math.cos(t * 0.8 + i) * 0.03 * p);
      const sc = 0.06 + p * 0.16;
      sprites[i].scale.set(sc, sc, 1);
      mats[i].opacity = Math.sin(p * Math.PI) * 0.42;
    }
  };
  return {
    group,
    update,
    dispose: () => {
      tex.dispose();
      mats.forEach((m) => m.dispose());
    },
  };
}

/**
 * Procedural Solar Disk canvas data URL used as crisp zero-404 fallback in Solar SAT
 * when live NASA SDO servers are blocked by offline/CORS policies.
 */
export function renderProceduralSdoFallback(mode: SdoChannel['fallbackMode'], size = 512): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.39;

  ctx.fillStyle = '#030407';
  ctx.fillRect(0, 0, size, size);

  const palettes: Record<SdoChannel['fallbackMode'], [string, string, string, string]> = {
    gold: ['#FFF6CC', '#F5A623', '#8E3E05', 'rgba(245,166,35,0.42)'],
    bronze: ['#FFE3B8', '#C67432', '#4D2209', 'rgba(198,116,50,0.40)'],
    red: ['#FFD5B8', '#E04D36', '#561009', 'rgba(224,77,54,0.42)'],
    mag: ['#D2D6DC', '#7E8590', '#3C4148', 'rgba(155,165,178,0.22)'],
    spot: ['#FFF5D6', '#F0B64D', '#B06A19', 'rgba(240,182,77,0.32)'],
  };
  const [inner, mid, edge, halo] = palettes[mode];

  // Outer volumetric corona halo
  const haloGrad = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 1.28);
  haloGrad.addColorStop(0, halo);
  haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.28, 0, Math.PI * 2);
  ctx.fill();

  // Main solar disk gradient
  const diskGrad = ctx.createRadialGradient(cx - r * 0.08, cy - r * 0.08, r * 0.1, cx, cy, r);
  diskGrad.addColorStop(0, inner);
  diskGrad.addColorStop(0.58, mid);
  diskGrad.addColorStop(1, edge);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = diskGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle plasma granulation cells
  for (let i = 0; i < 420; i++) {
    const a = i * 2.39996;
    const dist = Math.sqrt(i / 420) * r * 0.96;
    const x = cx + Math.cos(a) * dist;
    const y = cy + Math.sin(a) * dist;
    const cr = 5 + (i % 13);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
    ctx.beginPath();
    ctx.arc(x, y, cr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Active region sunspots / magnetic polarity pairs
  const regions = [
    { dx: -0.26, dy: -0.18, s: 1.1 },
    { dx: 0.34, dy: 0.22, s: 0.85 },
    { dx: -0.05, dy: 0.28, s: 0.65 },
  ];
  for (const reg of regions) {
    const rx = cx + reg.dx * r;
    const ry = cy + reg.dy * r;
    if (mode === 'mag') {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(rx - 10 * reg.s, ry, 11 * reg.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(15,18,24,0.82)';
      ctx.beginPath();
      ctx.arc(rx + 10 * reg.s, ry, 10 * reg.s, 0, Math.PI * 2);
      ctx.fill();
    } else if (mode === 'spot') {
      ctx.fillStyle = 'rgba(28,14,4,0.78)';
      ctx.beginPath();
      ctx.ellipse(rx, ry, 9 * reg.s, 6 * reg.s, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(65,32,8,0.45)';
      ctx.beginPath();
      ctx.ellipse(rx + 14 * reg.s, ry + 4 * reg.s, 5 * reg.s, 4 * reg.s, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const fGrad = ctx.createRadialGradient(rx, ry, 2, rx, ry, 28 * reg.s);
      fGrad.addColorStop(0, 'rgba(255,252,225,0.82)');
      fGrad.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.arc(rx, ry, 28 * reg.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Subtle limb prominence arc in EUV modes
  if (mode === 'red' || mode === 'gold') {
    ctx.strokeStyle = mode === 'red' ? 'rgba(255,140,105,0.75)' : 'rgba(255,220,120,0.68)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx + r * 0.94, cy - r * 0.25, 24, -1.2, 1.5);
    ctx.stroke();
  }

  // Crisp observatory crosshair ticks
  ctx.strokeStyle = 'rgba(229, 160, 56,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.12, cy);
  ctx.lineTo(cx - r * 1.03, cy);
  ctx.moveTo(cx + r * 1.03, cy);
  ctx.lineTo(cx + r * 1.12, cy);
  ctx.moveTo(cx, cy - r * 1.12);
  ctx.lineTo(cx, cy - r * 1.03);
  ctx.moveTo(cx, cy + r * 1.03);
  ctx.lineTo(cx, cy + r * 1.12);
  ctx.stroke();

  return canvas.toDataURL('image/png');
}

export interface InterstellarBackdropConfig {
  gargantuaPos: THREE.Vector3;
  gargantuaSize: number;
  wormholePos: THREE.Vector3;
  wormholeSize: number;
  intensity?: number;
}

/**
 * Distant Gargantua-style gravitationally lensed black hole + spherical refractive wormhole lens.
 * Runs cleanly at 60 FPS in a single background pass (zero multi-pass stalls).
 */
export function createInterstellarBackdrop(cfg: InterstellarBackdropConfig): {
  group: THREE.Group;
  update: (t: number, camera: THREE.Camera) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const intensity = cfg.intensity ?? 0.96;

  const gGeo = new THREE.PlaneGeometry(cfg.gargantuaSize, cfg.gargantuaSize);
  const gMat = new THREE.ShaderMaterial({
    vertexShader: GARGANTUA_VERTEX,
    fragmentShader: GARGANTUA_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: intensity },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  const gargantua = new THREE.Mesh(gGeo, gMat);
  gargantua.position.copy(cfg.gargantuaPos);
  gargantua.renderOrder = -3;
  group.add(gargantua);

  const wGeo = new THREE.PlaneGeometry(cfg.wormholeSize, cfg.wormholeSize);
  const wMat = new THREE.ShaderMaterial({
    vertexShader: WORMHOLE_VERTEX,
    fragmentShader: WORMHOLE_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: intensity * 0.92 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  const wormhole = new THREE.Mesh(wGeo, wMat);
  wormhole.position.copy(cfg.wormholePos);
  wormhole.renderOrder = -2;
  group.add(wormhole);

  return {
    group,
    update: (t: number, camera: THREE.Camera) => {
      gMat.uniforms.uTime.value = t;
      wMat.uniforms.uTime.value = t;
      gargantua.quaternion.copy(camera.quaternion);
      wormhole.quaternion.copy(camera.quaternion);
    },
    dispose: () => {
      gGeo.dispose();
      gMat.dispose();
      wGeo.dispose();
      wMat.dispose();
    },
  };
}

