import * as THREE from 'three';
import { PlanetId } from '../data/solarSystem';

export type WindSpeedPreset = 'quiet' | 'nominal' | 'fast' | 'storm';

export interface WindPresetSpec {
  id: WindSpeedPreset;
  label: string;
  speedKms: number;
  flowRate: number;
  spiralTwist: number;
  coreColor: string;
  edgeColor: string;
  opacity: number;
}

export const WIND_SPEED_PRESETS: Record<WindSpeedPreset, WindPresetSpec> = {
  quiet: {
    id: 'quiet',
    label: 'Quiet',
    speedKms: 320,
    flowRate: 0.46,
    spiralTwist: 1.55,
    coreColor: '#E3AD5E',
    edgeColor: '#7C4218',
    opacity: 0.62,
  },
  nominal: {
    id: 'nominal',
    label: 'Nominal',
    speedKms: 480,
    flowRate: 0.88,
    spiralTwist: 1.08,
    coreColor: '#F5C66E',
    edgeColor: '#B55118',
    opacity: 0.78,
  },
  fast: {
    id: 'fast',
    label: 'Fast',
    speedKms: 760,
    flowRate: 1.48,
    spiralTwist: 0.68,
    coreColor: '#FFD98E',
    edgeColor: '#DA621D',
    opacity: 0.9,
  },
  storm: {
    id: 'storm',
    label: 'Storm',
    speedKms: 1200,
    flowRate: 2.35,
    spiralTwist: 0.38,
    coreColor: '#FFEDC2',
    edgeColor: '#EE5D1D',
    opacity: 1.0,
  },
};

export interface WindTargetSpec {
  id: PlanetId;
  radius: number;
  orbitR: number;
}

export interface SolarWindState {
  masterEnabled: boolean;
  parkerEnabled: boolean;
  preset: WindSpeedPreset;
  planetEnabled: Partial<Record<PlanetId, boolean>>;
}

export interface SolarWindHandle {
  group: THREE.Group;
  update: (
    dt: number,
    visualTime: number,
    state: SolarWindState,
    planetPositions: Partial<Record<PlanetId, THREE.Vector3>>
  ) => void;
  dispose: () => void;
}

// Reusable scratch vectors to guarantee zero per-frame GC allocation
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _coreTarget = new THREE.Color();
const _edgeTarget = new THREE.Color();

const PARKER_VERTEX = `
  attribute float aPhase;
  attribute float aArm;
  attribute float aSpread;
  attribute float aLat;
  attribute float aSpeedSeed;
  attribute float aSizeSeed;

  uniform float uTime;
  uniform float uFlowPhase;
  uniform float uSpiralTwist;
  uniform float uSunRadius;
  uniform float uMaxRadius;
  uniform float uPixelRatio;

  varying float vNormR;
  varying float vSeed;

  void main() {
    vSeed = aSizeSeed;
    float p = fract(aPhase + uFlowPhase * (0.14 + 0.08 * aSpeedSeed));
    float r = mix(uSunRadius * 1.04, uMaxRadius, p);
    // Archimedean Parker spiral curve lagging opposite solar spin
    float angle = aArm - (r - uSunRadius) * uSpiralTwist * 0.068 + uTime * 0.08 + aSpread * 0.28;
    float waveY = sin(r * 0.42 - uFlowPhase * 2.1 + aSizeSeed * 6.28318) * (0.16 + p * 0.45);
    float y = aLat * (0.35 + r * 0.085) + waveY;

    vec3 pos = vec3(cos(angle) * r, y, sin(angle) * r);
    vNormR = p;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float sizePx = (14.0 + aSizeSeed * 20.0) * uPixelRatio * (0.75 + 0.55 * (1.0 - p));
    gl_PointSize = clamp(sizePx / max(1.0, -mvPos.z), 1.0, 9.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PARKER_FRAGMENT = `
  uniform vec3 uCoreColor;
  uniform vec3 uEdgeColor;
  uniform float uOpacity;

  varying float vNormR;
  varying float vSeed;

  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float d = dot(c, c);
    if (d > 1.0 || uOpacity < 0.005) discard;
    float falloff = exp(-d * 3.4);
    float radialEnv = smoothstep(0.0, 0.1, vNormR) * (1.0 - smoothstep(0.68, 1.0, vNormR));
    vec3 col = mix(uEdgeColor, uCoreColor, clamp((1.0 - vNormR) * 0.72 + vSeed * 0.38, 0.0, 1.0));
    float alpha = falloff * radialEnv * uOpacity * (0.32 + 0.36 * vSeed);
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col * 1.18, alpha);
  }
`;

const STREAM_PARTICLE_VERTEX = `
  attribute float aAlong;
  attribute float aCross;
  attribute float aLat;
  attribute float aSpeedSeed;
  attribute float aSizeSeed;

  uniform vec3 uTargetPos;
  uniform float uSunRadius;
  uniform float uFlowPhase;
  uniform float uSpiralTwist;
  uniform float uPixelRatio;

  varying float vT;
  varying float vSeed;

  void main() {
    vSeed = aSizeSeed;
    float dist = max(length(uTargetPos), uSunRadius + 0.5);
    vec3 dir = uTargetPos / dist;
    vec3 perp = vec3(-dir.z, 0.0, dir.x);

    // Particles race along the curved corona-to-planet corridor
    float speedAdj = mix(1.0, 0.42, clamp((dist - 4.5) / 26.0, 0.0, 1.0));
    float t = fract(aAlong + uFlowPhase * (0.34 + 0.16 * aSpeedSeed) * speedAdj);
    vT = t;

    vec3 startPos = dir * (uSunRadius * 1.03);
    vec3 basePos = mix(startPos, uTargetPos, t);

    // Parker-spiral lateral bow peaking mid-corridor, clamped neatly onto both endpoints
    float bow = sin(t * 3.14159265);
    float spiralLag = uSpiralTwist * min(dist * 0.105, 2.8) * bow;
    float width = 0.08 + bow * (0.22 + dist * 0.02);
    float flutter = sin(t * 14.0 - uFlowPhase * 4.2 + aSizeSeed * 6.28318) * 0.06 * bow;
    vec3 pos = basePos + perp * (spiralLag + aCross * width + flutter) + vec3(0.0, aLat * width * 0.65, 0.0);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float sz = (18.0 + aSizeSeed * 24.0) * uPixelRatio * (0.8 + 0.35 * sin(t * 3.14159265));
    gl_PointSize = clamp(sz / max(1.0, -mvPos.z), 1.2, 11.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STREAM_PARTICLE_FRAGMENT = `
  uniform vec3 uCoreColor;
  uniform vec3 uEdgeColor;
  uniform float uOpacity;

  varying float vT;
  varying float vSeed;

  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float d = dot(c, c);
    if (d > 1.0 || uOpacity < 0.005) discard;
    float glow = exp(-d * 2.85);
    float env = smoothstep(0.0, 0.12, vT) * (1.0 - smoothstep(0.84, 1.0, vT));
    // Hot golden near corona, cooling subtly toward outer orbit then bright at impact
    float heat = clamp((1.0 - vT) * 0.7 + vSeed * 0.35 + smoothstep(0.76, 0.96, vT) * 0.25, 0.0, 1.0);
    vec3 col = mix(uEdgeColor, uCoreColor, heat);
    float alpha = glow * env * uOpacity * (0.58 + 0.35 * vSeed);
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col * 1.28, alpha);
  }
`;

const STREAM_RIBBON_VERTEX = `
  attribute float aSegT;
  uniform vec3 uTargetPos;
  uniform float uSunRadius;
  uniform float uSpiralTwist;
  varying float vT;

  void main() {
    vT = aSegT;
    float dist = max(length(uTargetPos), uSunRadius + 0.5);
    vec3 dir = uTargetPos / dist;
    vec3 perp = vec3(-dir.z, 0.0, dir.x);
    vec3 startPos = dir * (uSunRadius * 1.03);
    float bow = sin(aSegT * 3.14159265);
    float spiralLag = uSpiralTwist * min(dist * 0.105, 2.8) * bow;
    vec3 pos = mix(startPos, uTargetPos, aSegT) + perp * spiralLag;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const STREAM_RIBBON_FRAGMENT = `
  uniform vec3 uCoreColor;
  uniform vec3 uEdgeColor;
  uniform float uOpacity;
  uniform float uFlowPhase;
  varying float vT;

  void main() {
    if (uOpacity < 0.005) discard;
    float pulse = 0.62 + 0.38 * sin(vT * 22.0 - uFlowPhase * 5.8);
    float env = smoothstep(0.0, 0.1, vT) * (1.0 - smoothstep(0.92, 1.0, vT));
    vec3 col = mix(uEdgeColor, uCoreColor, clamp((1.0 - vT) * 0.55 + pulse * 0.45, 0.0, 1.0));
    gl_FragColor = vec4(col * 1.15, env * pulse * uOpacity * 0.42);
  }
`;

const BOW_SHOCK_VERTEX = `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BOW_SHOCK_FRAGMENT = `
  uniform vec3 uCoreColor;
  uniform vec3 uEdgeColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec2 vUv;

  void main() {
    if (uOpacity < 0.005) discard;
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float fres = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 1.9);
    float skirt = smoothstep(0.0, 0.45, 1.0 - vUv.y);
    float shimmer = 0.72 + 0.28 * sin(vUv.x * 20.0 - uTime * 6.0);
    vec3 col = mix(uEdgeColor, uCoreColor, clamp(fres * shimmer, 0.0, 1.0));
    float alpha = fres * skirt * shimmer * uOpacity * 0.78;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col * 1.32, alpha);
  }
`;

interface PlanetStreamEntry {
  id: PlanetId;
  orbitR: number;
  points: THREE.Points;
  pointsMat: THREE.ShaderMaterial;
  ribbon: THREE.Line;
  ribbonMat: THREE.ShaderMaterial;
  bowShock: THREE.Mesh;
  bowMat: THREE.ShaderMaterial;
  opacity: number;
}

/**
 * GPU-driven Solar Wind engine featuring:
 * 1. Global Archimedean Parker spiral radiating from the Sun's corona past Neptune.
 * 2. 8 live-tracking curved plasma stream corridors targeting each planet's real-time orbit.
 * 3. Sunward magnetospheric bow-shock crescents illuminating active target planets.
 */
export function createSolarWindSystem(
  sunRadius: number,
  targets: WindTargetSpec[],
  isSoftwareGl: boolean
): SolarWindHandle {
  const group = new THREE.Group();
  const pxRatio = isSoftwareGl
    ? 1
    : Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.5);

  const disposables: Array<{ dispose: () => void }> = [];

  // ── 1. Global Archimedean Parker Spiral Field ────────────────────────────────
  const parkerCount = isSoftwareGl ? 720 : 1800;
  const parkerArms = 6;
  const pPos = new Float32Array(parkerCount * 3);
  const pPhase = new Float32Array(parkerCount);
  const pArm = new Float32Array(parkerCount);
  const pSpread = new Float32Array(parkerCount);
  const pLat = new Float32Array(parkerCount);
  const pSpeed = new Float32Array(parkerCount);
  const pSize = new Float32Array(parkerCount);

  for (let i = 0; i < parkerCount; i++) {
    const armIndex = i % parkerArms;
    pPhase[i] = Math.random();
    pArm[i] = (armIndex / parkerArms) * Math.PI * 2;
    pSpread[i] = (Math.random() - 0.5) * 2.2;
    pLat[i] = (Math.random() - 0.5) * 2.0;
    pSpeed[i] = Math.random();
    pSize[i] = Math.random();
  }

  const parkerGeo = new THREE.BufferGeometry();
  parkerGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  parkerGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));
  parkerGeo.setAttribute('aArm', new THREE.BufferAttribute(pArm, 1));
  parkerGeo.setAttribute('aSpread', new THREE.BufferAttribute(pSpread, 1));
  parkerGeo.setAttribute('aLat', new THREE.BufferAttribute(pLat, 1));
  parkerGeo.setAttribute('aSpeedSeed', new THREE.BufferAttribute(pSpeed, 1));
  parkerGeo.setAttribute('aSizeSeed', new THREE.BufferAttribute(pSize, 1));
  disposables.push(parkerGeo);

  const initialPreset = WIND_SPEED_PRESETS.nominal;
  const parkerMat = new THREE.ShaderMaterial({
    vertexShader: PARKER_VERTEX,
    fragmentShader: PARKER_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uFlowPhase: { value: 0 },
      uSpiralTwist: { value: initialPreset.spiralTwist },
      uSunRadius: { value: sunRadius },
      uMaxRadius: { value: 33.5 },
      uPixelRatio: { value: pxRatio },
      uCoreColor: { value: new THREE.Color(initialPreset.coreColor) },
      uEdgeColor: { value: new THREE.Color(initialPreset.edgeColor) },
      uOpacity: { value: initialPreset.opacity },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(parkerMat);

  const parkerPoints = new THREE.Points(parkerGeo, parkerMat);
  parkerPoints.frustumCulled = false;
  group.add(parkerPoints);

  // ── 2. Shared Stream Ribbon & Bow-Shock Geometries ───────────────────────────
  const ribbonSegs = 28;
  const ribbonPos = new Float32Array(ribbonSegs * 3);
  const ribbonT = new Float32Array(ribbonSegs);
  for (let i = 0; i < ribbonSegs; i++) {
    ribbonT[i] = i / (ribbonSegs - 1);
  }
  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonPos, 3));
  ribbonGeo.setAttribute('aSegT', new THREE.BufferAttribute(ribbonT, 1));
  disposables.push(ribbonGeo);

  const bowGeo = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
  disposables.push(bowGeo);

  const streamParticleCount = isSoftwareGl ? 56 : 120;
  const streams: PlanetStreamEntry[] = [];

  for (const tgt of targets) {
    const sPos = new Float32Array(streamParticleCount * 3);
    const sAlong = new Float32Array(streamParticleCount);
    const sCross = new Float32Array(streamParticleCount);
    const sLat = new Float32Array(streamParticleCount);
    const sSpeed = new Float32Array(streamParticleCount);
    const sSize = new Float32Array(streamParticleCount);

    for (let i = 0; i < streamParticleCount; i++) {
      sAlong[i] = Math.random();
      // Gaussian-like focus along corridor center
      sCross[i] = (Math.random() + Math.random() - 1.0) * 1.15;
      sLat[i] = (Math.random() + Math.random() - 1.0) * 1.0;
      sSpeed[i] = Math.random();
      sSize[i] = Math.random();
    }

    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('aAlong', new THREE.BufferAttribute(sAlong, 1));
    sGeo.setAttribute('aCross', new THREE.BufferAttribute(sCross, 1));
    sGeo.setAttribute('aLat', new THREE.BufferAttribute(sLat, 1));
    sGeo.setAttribute('aSpeedSeed', new THREE.BufferAttribute(sSpeed, 1));
    sGeo.setAttribute('aSizeSeed', new THREE.BufferAttribute(sSize, 1));
    disposables.push(sGeo);

    const pointsMat = new THREE.ShaderMaterial({
      vertexShader: STREAM_PARTICLE_VERTEX,
      fragmentShader: STREAM_PARTICLE_FRAGMENT,
      uniforms: {
        uTargetPos: { value: new THREE.Vector3(tgt.orbitR, 0, 0) },
        uSunRadius: { value: sunRadius },
        uFlowPhase: { value: 0 },
        uSpiralTwist: { value: initialPreset.spiralTwist },
        uPixelRatio: { value: pxRatio },
        uCoreColor: { value: new THREE.Color(initialPreset.coreColor) },
        uEdgeColor: { value: new THREE.Color(initialPreset.edgeColor) },
        uOpacity: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposables.push(pointsMat);

    const points = new THREE.Points(sGeo, pointsMat);
    points.frustumCulled = false;
    group.add(points);

    const ribbonMat = new THREE.ShaderMaterial({
      vertexShader: STREAM_RIBBON_VERTEX,
      fragmentShader: STREAM_RIBBON_FRAGMENT,
      uniforms: {
        uTargetPos: { value: new THREE.Vector3(tgt.orbitR, 0, 0) },
        uSunRadius: { value: sunRadius },
        uSpiralTwist: { value: initialPreset.spiralTwist },
        uCoreColor: { value: new THREE.Color(initialPreset.coreColor) },
        uEdgeColor: { value: new THREE.Color(initialPreset.edgeColor) },
        uOpacity: { value: 0 },
        uFlowPhase: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposables.push(ribbonMat);

    const ribbon = new THREE.Line(ribbonGeo, ribbonMat);
    ribbon.frustumCulled = false;
    group.add(ribbon);

    const bowMat = new THREE.ShaderMaterial({
      vertexShader: BOW_SHOCK_VERTEX,
      fragmentShader: BOW_SHOCK_FRAGMENT,
      uniforms: {
        uCoreColor: { value: new THREE.Color(initialPreset.coreColor) },
        uEdgeColor: { value: new THREE.Color(initialPreset.edgeColor) },
        uOpacity: { value: 0 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    disposables.push(bowMat);

    const bowShock = new THREE.Mesh(bowGeo, bowMat);
    const bowR = Math.max(tgt.radius * 1.48, 0.56);
    bowShock.scale.set(bowR, bowR * 0.96, bowR);
    group.add(bowShock);

    streams.push({
      id: tgt.id,
      orbitR: tgt.orbitR,
      points,
      pointsMat,
      ribbon,
      ribbonMat,
      bowShock,
      bowMat,
      opacity: 0,
    });
  }

  let flowPhase = 0;
  let currentFlowRate = initialPreset.flowRate;
  let currentSpiralTwist = initialPreset.spiralTwist;
  let currentParkerOpacity = initialPreset.opacity;
  const currentCore = new THREE.Color(initialPreset.coreColor);
  const currentEdge = new THREE.Color(initialPreset.edgeColor);

  const update = (
    dt: number,
    visualTime: number,
    state: SolarWindState,
    planetPositions: Partial<Record<PlanetId, THREE.Vector3>>
  ) => {
    const preset = WIND_SPEED_PRESETS[state.preset];
    const damp = 1 - Math.exp(-dt * 4.5);

    currentFlowRate = THREE.MathUtils.lerp(currentFlowRate, preset.flowRate, damp);
    currentSpiralTwist = THREE.MathUtils.lerp(currentSpiralTwist, preset.spiralTwist, damp);
    _coreTarget.set(preset.coreColor);
    _edgeTarget.set(preset.edgeColor);
    currentCore.lerp(_coreTarget, damp);
    currentEdge.lerp(_edgeTarget, damp);

    flowPhase += dt * currentFlowRate;

    const parkerTarget = state.masterEnabled && state.parkerEnabled ? preset.opacity : 0;
    currentParkerOpacity = THREE.MathUtils.lerp(currentParkerOpacity, parkerTarget, damp);
    parkerPoints.visible = currentParkerOpacity > 0.01;
    parkerMat.uniforms.uTime.value = visualTime;
    parkerMat.uniforms.uFlowPhase.value = flowPhase;
    parkerMat.uniforms.uSpiralTwist.value = currentSpiralTwist;
    parkerMat.uniforms.uCoreColor.value.copy(currentCore);
    parkerMat.uniforms.uEdgeColor.value.copy(currentEdge);
    parkerMat.uniforms.uOpacity.value = currentParkerOpacity;

    for (const st of streams) {
      const targetPos = planetPositions[st.id];
      const enabled = state.masterEnabled && Boolean(state.planetEnabled[st.id]) && Boolean(targetPos);
      const goalOpacity = enabled ? preset.opacity : 0;
      st.opacity = THREE.MathUtils.lerp(st.opacity, goalOpacity, damp);

      const vis = st.opacity > 0.01 && Boolean(targetPos);
      st.points.visible = vis;
      st.ribbon.visible = vis;
      st.bowShock.visible = vis;

      if (!targetPos || !vis) continue;

      st.pointsMat.uniforms.uTargetPos.value.copy(targetPos);
      st.pointsMat.uniforms.uFlowPhase.value = flowPhase;
      st.pointsMat.uniforms.uSpiralTwist.value = currentSpiralTwist;
      st.pointsMat.uniforms.uCoreColor.value.copy(currentCore);
      st.pointsMat.uniforms.uEdgeColor.value.copy(currentEdge);
      st.pointsMat.uniforms.uOpacity.value = st.opacity;

      st.ribbonMat.uniforms.uTargetPos.value.copy(targetPos);
      st.ribbonMat.uniforms.uSpiralTwist.value = currentSpiralTwist;
      st.ribbonMat.uniforms.uCoreColor.value.copy(currentCore);
      st.ribbonMat.uniforms.uEdgeColor.value.copy(currentEdge);
      st.ribbonMat.uniforms.uOpacity.value = st.opacity;
      st.ribbonMat.uniforms.uFlowPhase.value = flowPhase;

      // Orient sunward bow-shock crescent directly facing the Sun
      _dir.copy(targetPos).negate().normalize();
      st.bowShock.position.copy(targetPos).addScaledVector(_dir, 0.04);
      st.bowShock.quaternion.setFromUnitVectors(_up, _dir);
      st.bowMat.uniforms.uCoreColor.value.copy(currentCore);
      st.bowMat.uniforms.uEdgeColor.value.copy(currentEdge);
      st.bowMat.uniforms.uOpacity.value = st.opacity * (0.65 + 0.35 * Math.min(1, currentFlowRate * 0.6));
      st.bowMat.uniforms.uTime.value = visualTime;
    }
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return { group, update, dispose };
}
