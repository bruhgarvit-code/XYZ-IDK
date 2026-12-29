import * as THREE from 'three';
import {
  buildTerrainTextures,
  createImpostorTexture,
  createObjectPool,
  createTrimSheetTexture,
  generateTerrainField,
  quantizeBufferGeometryPositions,
  runHydraulicErosion,
  sampleTerrainHeight,
  solveWfcOutpost,
  TerrainField,
} from './surfaceEngine';

export interface EarthEnhancementsState {
  showRelief: boolean;
  showRays: boolean;
  showStations: boolean;
  opticalActive: boolean;
}

export interface EarthEnhancementsStats {
  wfcModules: number;
  erodedDrops: number;
  culledNodes: number;
  quantRatioPct: number;
  poolActive: number;
}

export interface EarthEnhancementsHandle {
  group: THREE.Group;
  runErosion: (drops?: number) => EarthEnhancementsStats;
  rebuildOutpost: (seed?: number) => EarthEnhancementsStats;
  update: (
    dt: number,
    elapsed: number,
    camera: THREE.PerspectiveCamera,
    sunDir: THREE.Vector3,
    state: EarthEnhancementsState
  ) => EarthEnhancementsStats;
  dispose: () => void;
}

const CREPUSCULAR_LIMB_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CREPUSCULAR_LIMB_FRAGMENT = `
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0 || r < 0.34 || uIntensity < 0.01) discard;
    float ang = atan(p.y, p.x);
    float shafts =
      pow(clamp(0.5 + 0.5 * sin(ang * 18.0 + uTime * 0.09), 0.0, 1.0), 3.4) * 0.58 +
      pow(clamp(0.5 + 0.5 * cos(ang * 29.0 - uTime * 0.06), 0.0, 1.0), 4.6) * 0.42;
    float ring = smoothstep(0.34, 0.52, r) * (1.0 - smoothstep(0.56, 1.0, r));
    // Restrict crepuscular scatter gently to the warm solar limb
    float alpha = shafts * ring * uIntensity * 0.24;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(vec3(0.98, 0.72, 0.34) * 1.18, alpha);
  }
`;

const SPHERICAL_CLIPMAP_VERTEX = `
  uniform sampler2D uHeightMap;
  uniform float uReliefScale;
  uniform float uRadius;
  uniform float uPatchArc;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vSphereNormal;
  varying float vHeight;
  varying float vSediment;
  varying float vSlope;

  void main() {
    vUv = uv;
    vec4 hSample = texture2D(uHeightMap, uv);
    float h = hSample.r;
    vHeight = h;
    vSediment = hSample.g;
    vSlope = hSample.b;

    // Curve flat clipmap patch smoothly onto Earth's spherical shell
    vec2 p = (uv - 0.5) * 2.0;
    float radialFade = 1.0 - smoothstep(0.62, 0.98, length(p));
    vec3 localDir = normalize(vec3(p.x * uPatchArc, p.y * uPatchArc, 1.0));
    float disp = h * uReliefScale * radialFade;
    vec3 displaced = localDir * (uRadius + disp);

    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = wp.xyz;
    vSphereNormal = normalize(mat3(modelMatrix) * localDir);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SPHERICAL_CLIPMAP_FRAGMENT = `
  uniform sampler2D uHeightMap;
  uniform sampler2D uLightMap;
  uniform vec3 uSunDir;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vSphereNormal;
  varying float vHeight;
  varying float vSediment;
  varying float vSlope;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float radial = length(p);
    float edgeMask = 1.0 - smoothstep(0.58, 0.98, radial);
    if (edgeMask < 0.01 || uOpacity < 0.01) discard;

    // Slope, elevation & hydraulic sediment texture splatting
    vec3 basalt = vec3(0.11, 0.125, 0.145);
    vec3 highland = vec3(0.29, 0.24, 0.19);
    vec3 siltAmber = vec3(0.64, 0.42, 0.17);
    vec3 glacier = vec3(0.86, 0.90, 0.94);

    float rockMask = smoothstep(0.26, 0.65, vSlope);
    float siltMask = clamp(vSediment * 1.65, 0.0, 1.0);
    float snowMask = smoothstep(0.58, 0.85, vHeight) * (1.0 - rockMask * 0.45);

    vec3 albedo = mix(highland, basalt, rockMask);
    albedo = mix(albedo, siltAmber, siltMask * (1.0 - rockMask * 0.3));
    albedo = mix(albedo, glacier, snowMask);

    vec3 bakedAo = texture2D(uLightMap, vUv).rgb;
    vec3 L = normalize(uSunDir);
    float ndl = max(dot(normalize(vSphereNormal), L), 0.0);
    vec3 col = albedo * bakedAo * (0.14 + ndl * 1.18);

    // Subtle warm golden terminator rim glow (zero negative pow base)
    float tTerm = (dot(normalize(vSphereNormal), L) + 0.02) * 8.0;
    float twi = exp(-(tTerm * tTerm));
    col += vec3(0.95, 0.58, 0.22) * twi * 0.18;

    col = col / (col + vec3(0.84));
    col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
    gl_FragColor = vec4(col, edgeMask * uOpacity * 0.80);
  }
`;

function latLngNormal(latDeg: number, lngDeg: number): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - latDeg);
  const theta = THREE.MathUtils.degToRad(lngDeg + 180);
  return new THREE.Vector3(
    -Math.sin(phi) * Math.cos(theta),
    Math.cos(phi),
    Math.sin(phi) * Math.sin(theta)
  ).normalize();
}

/**
 * Integrates hydraulic erosion, spherical geometry clipmaps, texture splatting,
 * WFC modular surface stations (trim sheets + baked AO + InstancedMesh batching),
 * mesh quantization, THREE.LOD, billboard impostors, object pooling, crepuscular rays,
 * and frustum + planetary horizon occlusion culling directly onto the Earth globe.
 */
export function createEarthEnhancements(
  globeRadius: number,
  isSoftwareGl: boolean
): EarthEnhancementsHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // ── 1. Crepuscular Limb God Rays ───────────────────────────────────────────
  const raysMat = new THREE.ShaderMaterial({
    vertexShader: CREPUSCULAR_LIMB_VERTEX,
    fragmentShader: CREPUSCULAR_LIMB_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.72 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const raysGeo = new THREE.PlaneGeometry(globeRadius * 3.1, globeRadius * 3.1);
  const raysMesh = new THREE.Mesh(raysGeo, raysMat);
  group.add(raysMesh);
  disposables.push(raysGeo, raysMat);

  // ── 2. Procedural Hydraulic Erosion Field + Baked AO Lightmap ──────────────
  let field: TerrainField = generateTerrainField(96, 42);
  runHydraulicErosion(field, isSoftwareGl ? 600 : 1200);
  let { heightTex, lightmapTex } = buildTerrainTextures(field);

  // ── 3. Concentric Spherical Geometry Clipmap Relief Patches ────────────────
  // Anchor on Himalayan/Tibetan Ridge (30N, 86E) & Andes (-22S, -68W)
  const clipmapMat = new THREE.ShaderMaterial({
    vertexShader: SPHERICAL_CLIPMAP_VERTEX,
    fragmentShader: SPHERICAL_CLIPMAP_FRAGMENT,
    uniforms: {
      uHeightMap: { value: heightTex },
      uLightMap: { value: lightmapTex },
      uSunDir: { value: new THREE.Vector3(1, 0.2, 0.5).normalize() },
      uReliefScale: { value: 0.026 },
      uRadius: { value: globeRadius * 1.0018 },
      uPatchArc: { value: 0.24 },
      uOpacity: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(clipmapMat);

  const patchGeoInner = new THREE.PlaneGeometry(1, 1, isSoftwareGl ? 20 : 32, isSoftwareGl ? 20 : 32);
  const patchGeoOuter = new THREE.PlaneGeometry(1, 1, isSoftwareGl ? 12 : 20, isSoftwareGl ? 12 : 20);
  disposables.push(patchGeoInner, patchGeoOuter);

  const zAxis = new THREE.Vector3(0, 0, 1);
  const clipmapAnchors: Array<{
    group: THREE.Group;
    normal: THREE.Vector3;
    sphere: THREE.Sphere;
    lod: THREE.LOD;
  }> = [];

  [
    { lat: 30, lng: 86 },
    { lat: -22, lng: -68 },
  ].forEach((loc) => {
    const n = latLngNormal(loc.lat, loc.lng);
    const holder = new THREE.Group();
    holder.quaternion.setFromUnitVectors(zAxis, n);
    const lod = new THREE.LOD();
    lod.addLevel(new THREE.Mesh(patchGeoInner, clipmapMat), 0);
    lod.addLevel(new THREE.Mesh(patchGeoOuter, clipmapMat), 2.35);
    holder.add(lod);
    group.add(holder);
    clipmapAnchors.push({
      group: holder,
      normal: n,
      sphere: new THREE.Sphere(n.clone().multiplyScalar(globeRadius), 0.28),
      lod,
    });
  });

  // ── 4. WFC Modular Surface Outpost (Trim Sheets + Batching + Quantization) ─
  const trimTex = createTrimSheetTexture(256);
  disposables.push(trimTex);
  const outpostMat = new THREE.MeshStandardMaterial({
    map: trimTex,
    roughness: 0.44,
    metalness: 0.68,
    emissive: new THREE.Color('#E5A038'),
    emissiveIntensity: 0.08,
  });
  disposables.push(outpostMat);

  const padGeo = new THREE.CylinderGeometry(0.0085, 0.0095, 0.0022, 8);
  const corridorGeo = new THREE.BoxGeometry(0.015, 0.0036, 0.0046);
  const domeGeo = new THREE.SphereGeometry(0.0068, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const solarGeo = new THREE.BoxGeometry(0.012, 0.0006, 0.0055);
  const relayGeo = new THREE.CylinderGeometry(0.0006, 0.0014, 0.022, 6);
  const q1 = quantizeBufferGeometryPositions(domeGeo);
  const q2 = quantizeBufferGeometryPositions(padGeo);
  quantizeBufferGeometryPositions(corridorGeo);
  const quantRatioPct = Math.round((q1.ratioPct + q2.ratioPct) * 0.5);
  disposables.push(padGeo, corridorGeo, domeGeo, solarGeo, relayGeo);

  // Anchor Svalbard Research Complex (78.22N, 15.63E) flush on Earth via Quaternion
  const stationNormal = latLngNormal(78.22, 15.63);
  const stationGroup = new THREE.Group();
  stationGroup.position.copy(stationNormal).multiplyScalar(globeRadius * 1.0025);
  stationGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), stationNormal);
  group.add(stationGroup);

  const stationSphere = new THREE.Sphere(stationNormal.clone().multiplyScalar(globeRadius), 0.14);
  let instancedOutpost: THREE.InstancedMesh[] = [];
  let wfcModules = 0;

  const buildWfcOutpost = (seed: number) => {
    instancedOutpost.forEach((m) => {
      stationGroup.remove(m);
      m.dispose();
    });
    instancedOutpost = [];
    const placements = solveWfcOutpost(7, seed);
    wfcModules = placements.length;

    const spacing = 0.0155;
    const dummy = new THREE.Object3D();
    const buckets: Record<string, typeof placements> = {
      pad: [],
      corridor: [],
      dome: [],
      solar: [],
      relay: [],
    };
    for (const p of placements) buckets[p.tile].push(p);

    const addBatch = (list: typeof placements, geo: THREE.BufferGeometry, yOff: number, tiltX = 0) => {
      if (list.length === 0) return;
      const inst = new THREE.InstancedMesh(geo, outpostMat, list.length);
      list.forEach((p, idx) => {
        const x = p.gx * spacing;
        const z = p.gz * spacing;
        const localRelief = sampleTerrainHeight(field, x * 180, z * 180, 120, 0.0025);
        dummy.position.set(x, localRelief + yOff, z);
        dummy.rotation.set(tiltX, p.rotY, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      stationGroup.add(inst);
      instancedOutpost.push(inst);
    };

    addBatch(buckets.pad, padGeo, 0.001);
    addBatch(buckets.corridor, corridorGeo, 0.0018);
    addBatch(buckets.dome, domeGeo, 0.0005);
    addBatch(buckets.solar, solarGeo, 0.006, 0.35);
    addBatch(buckets.relay, relayGeo, 0.011);
  };
  buildWfcOutpost(101);

  // ── 5. Distant Orbital Relay Billboard Impostors ───────────────────────────
  const impostorTex = createImpostorTexture(128);
  disposables.push(impostorTex);
  const impMat = new THREE.SpriteMaterial({
    map: impostorTex,
    transparent: true,
    alphaTest: 0.12,
    depthWrite: false,
  });
  disposables.push(impMat);

  const relayImpostors: Array<{ sprite: THREE.Sprite; angle: number; radius: number; incl: number; sphere: THREE.Sphere }> = [];
  for (let i = 0; i < 6; i++) {
    const sprite = new THREE.Sprite(impMat);
    sprite.scale.set(0.036, 0.042, 1);
    group.add(sprite);
    relayImpostors.push({
      sprite,
      angle: (i / 6) * Math.PI * 2,
      radius: globeRadius * 1.18,
      incl: (i % 2 === 0 ? 1 : -1) * 0.42,
      sphere: new THREE.Sphere(new THREE.Vector3(), 0.06),
    });
  }

  // ── 6. Zero-GC Object Pool for Atmospheric Erosion Pulse Motes ─────────────
  const moteGeo = new THREE.SphereGeometry(0.0045, 5, 5);
  const moteMat = new THREE.MeshBasicMaterial({ color: '#F2B455', transparent: true, opacity: 0.72 });
  disposables.push(moteGeo, moteMat);
  const motePool = createObjectPool(
    isSoftwareGl ? 24 : 44,
    () => {
      const m = new THREE.Mesh(moteGeo, moteMat);
      m.visible = false;
      group.add(m);
      return { mesh: m, life: 0, maxLife: 1.5, dir: new THREE.Vector3(), speed: 0.08 };
    },
    (it) => it.life > 0
  );

  const spawnPoolBurst = (count: number) => {
    const anchor = clipmapAnchors[0].normal;
    for (let i = 0; i < count; i++) {
      const p = motePool.acquire();
      p.life = 1;
      p.maxLife = 1.2 + Math.random() * 1.1;
      p.dir
        .copy(anchor)
        .add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5))
        .normalize();
      p.mesh.position.copy(p.dir).multiplyScalar(globeRadius * 1.015);
      p.speed = 0.03 + Math.random() * 0.07;
      p.mesh.visible = true;
    }
  };

  // Pre-allocated culling scratch objects (zero per-frame GC)
  const _frustum = new THREE.Frustum();
  const _projScreen = new THREE.Matrix4();
  const _camDir = new THREE.Vector3();
  let lastCulled = 0;

  const statsSnapshot = (): EarthEnhancementsStats => ({
    wfcModules,
    erodedDrops: field.erodedIterations,
    culledNodes: lastCulled,
    quantRatioPct,
    poolActive: motePool.activeCount(),
  });

  const runErosion = (drops = 900): EarthEnhancementsStats => {
    runHydraulicErosion(field, drops);
    const next = buildTerrainTextures(field);
    heightTex.dispose();
    lightmapTex.dispose();
    heightTex = next.heightTex;
    lightmapTex = next.lightmapTex;
    clipmapMat.uniforms.uHeightMap.value = heightTex;
    clipmapMat.uniforms.uLightMap.value = lightmapTex;
    spawnPoolBurst(isSoftwareGl ? 16 : 30);
    return statsSnapshot();
  };

  const rebuildOutpost = (seed = Math.floor(Math.random() * 900) + 100): EarthEnhancementsStats => {
    buildWfcOutpost(seed);
    spawnPoolBurst(12);
    return statsSnapshot();
  };

  const update = (
    dt: number,
    elapsed: number,
    camera: THREE.PerspectiveCamera,
    sunDir: THREE.Vector3,
    state: EarthEnhancementsState
  ): EarthEnhancementsStats => {
    camera.updateMatrixWorld();
    _projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreen);
    _camDir.copy(camera.position).normalize();

    let culled = 0;

    // Update Crepuscular Rays on the sunlit limb
    raysMesh.visible = state.showRays && state.opticalActive;
    if (raysMesh.visible) {
      raysMesh.position.copy(sunDir).multiplyScalar(globeRadius * 0.42);
      raysMesh.quaternion.copy(camera.quaternion);
      raysMat.uniforms.uTime.value = elapsed;
      const limbFactor = 1 - Math.abs(_camDir.dot(sunDir)) * 0.45;
      raysMat.uniforms.uIntensity.value = Math.max(0.28, limbFactor);
    }

    // Update Spherical Geometry Clipmap Relief Patches with Frustum + Horizon Occlusion Culling
    clipmapMat.uniforms.uSunDir.value.copy(sunDir);
    clipmapMat.uniforms.uOpacity.value = state.showRelief && state.opticalActive ? 1 : 0;
    for (const anchor of clipmapAnchors) {
      const visibleSide = anchor.normal.dot(_camDir) > -0.18;
      const inFrustum = _frustum.intersectsSphere(anchor.sphere);
      const show = state.showRelief && state.opticalActive && visibleSide && inFrustum;
      anchor.group.visible = show;
      if (!show) culled += 1;
      else anchor.lod.update(camera);
    }

    // Frustum + Planetary Horizon Occlusion Culling for WFC Outpost
    const stationFront = stationNormal.dot(_camDir) > -0.1;
    const stationInView = _frustum.intersectsSphere(stationSphere);
    stationGroup.visible = state.showStations && stationFront && stationInView;
    if (!stationGroup.visible) culled += 1;

    // Orbiting Relay Billboard Impostors
    for (const rel of relayImpostors) {
      rel.angle += dt * 0.14;
      const x = Math.cos(rel.angle) * rel.radius;
      const z = Math.sin(rel.angle) * rel.radius;
      const y = Math.sin(rel.angle * 1.3 + rel.incl) * rel.radius * 0.24;
      rel.sprite.position.set(x, y, z);
      rel.sphere.center.set(x, y, z);
      const farEnough = camera.position.distanceTo(rel.sprite.position) > 1.4;
      const front = rel.sprite.position.dot(_camDir) > -globeRadius * 0.25;
      const show = state.showStations && farEnough && front && _frustum.intersectsSphere(rel.sphere);
      rel.sprite.visible = show;
      if (!show) culled += 1;
    }

    // Step zero-GC object-pooled motes
    for (const p of motePool.items) {
      if (p.life <= 0) continue;
      p.life -= dt / p.maxLife;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.addScaledVector(p.dir, p.speed * dt);
      p.mesh.scale.setScalar(Math.max(0.1, p.life));
    }

    lastCulled = culled;
    return statsSnapshot();
  };

  const dispose = () => {
    heightTex.dispose();
    lightmapTex.dispose();
    instancedOutpost.forEach((m) => m.dispose());
    disposables.forEach((d) => d.dispose());
  };

  return { group, runErosion, rebuildOutpost, update, dispose };
}
