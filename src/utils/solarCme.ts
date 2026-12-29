import * as THREE from 'three';

export type CmeClass = 'C' | 'M' | 'X';

export type CmeDirectionPreset =
  | 'earthward'
  | 'equatorial'
  | 'north'
  | 'south'
  | 'east-limb'
  | 'west-limb';

export interface CmeDirectionSpec {
  id: CmeDirectionPreset;
  label: string;
  latDeg: number;
  lonDeg: number;
}

export const CME_DIRECTION_PRESETS: CmeDirectionSpec[] = [
  { id: 'earthward', label: 'Earthward', latDeg: 14, lonDeg: 18 },
  { id: 'equatorial', label: 'Equator', latDeg: 0, lonDeg: -12 },
  { id: 'north', label: 'North Pole', latDeg: 68, lonDeg: 22 },
  { id: 'south', label: 'South Pole', latDeg: -68, lonDeg: -22 },
  { id: 'east-limb', label: 'East Limb', latDeg: 18, lonDeg: 88 },
  { id: 'west-limb', label: 'West Limb', latDeg: -16, lonDeg: -88 },
];

export interface CmeSpec {
  cls: CmeClass;
  label: string;
  speedKms: number;
  etaHours: number;
  durationSec: number;
  archScaleMax: number;
  domeScaleMax: number;
  particleSpeed: number;
  flashStrength: number;
  colorCore: string;
  colorEdge: string;
  note: string;
}

export const CME_SPECS: Record<CmeClass, CmeSpec> = {
  C: {
    cls: 'C',
    label: 'C-Class',
    speedKms: 480,
    etaHours: 86,
    durationSec: 4.8,
    archScaleMax: 1.55,
    domeScaleMax: 1.25,
    particleSpeed: 1.55,
    flashStrength: 0.22,
    colorCore: '#F4A238',
    colorEdge: '#A8320A',
    note: 'Minor loop',
  },
  M: {
    cls: 'M',
    label: 'M-Class',
    speedKms: 1180,
    etaHours: 35,
    durationSec: 5.4,
    archScaleMax: 2.15,
    domeScaleMax: 1.75,
    particleSpeed: 2.35,
    flashStrength: 0.42,
    colorCore: '#FFC864',
    colorEdge: '#CC4210',
    note: 'Strong surge',
  },
  X: {
    cls: 'X',
    label: 'X-Class',
    speedKms: 2450,
    etaHours: 17,
    durationSec: 6.2,
    archScaleMax: 2.85,
    domeScaleMax: 2.35,
    particleSpeed: 3.35,
    flashStrength: 0.68,
    colorCore: '#FFE6A8',
    colorEdge: '#E85016',
    note: 'Extreme halo',
  },
};

export interface EffectiveCmeMetrics {
  speedKms: number;
  etaHours: number;
  tierLabel: string;
  durationSec: number;
  archScaleMax: number;
  domeScaleMax: number;
  particleSpeed: number;
  flashStrength: number;
  coreColor: string;
  edgeColor: string;
}

const _cBaseCore = new THREE.Color();
const _cBaseEdge = new THREE.Color();
const _cHotCore = new THREE.Color('#FFF4D2');
const _cHotEdge = new THREE.Color('#FF6A22');
const _cCoolCore = new THREE.Color('#DF8B2E');
const _cCoolEdge = new THREE.Color('#7D2308');

/**
 * Computes physically scaled eruption parameters for a base flare class + continuous intensity multiplier (0.25x - 2.50x).
 */
export function getEffectiveCmeMetrics(cls: CmeClass, intensity: number): EffectiveCmeMetrics {
  const spec = CME_SPECS[cls];
  const m = THREE.MathUtils.clamp(intensity, 0.25, 2.5);
  const speedKms = Math.round(THREE.MathUtils.clamp(spec.speedKms * (0.45 + 0.55 * m), 210, 4200));
  const etaHours = Math.max(8, Math.round(41500 / speedKms));

  let tierLabel: string = cls;
  if (speedKms >= 2800) tierLabel = 'X+ Halo';
  else if (speedKms >= 1800) tierLabel = 'X-Class';
  else if (speedKms >= 850) tierLabel = 'M-Class';
  else tierLabel = 'C-Class';

  // Shift plasma color temperature cooler at low intensity and white-gold at high intensity
  _cBaseCore.set(spec.colorCore);
  _cBaseEdge.set(spec.colorEdge);
  if (m >= 1) {
    const t = Math.min(1, (m - 1) / 1.5);
    _cBaseCore.lerp(_cHotCore, t * 0.65);
    _cBaseEdge.lerp(_cHotEdge, t * 0.55);
  } else {
    const t = Math.min(1, (1 - m) / 0.75);
    _cBaseCore.lerp(_cCoolCore, t * 0.6);
    _cBaseEdge.lerp(_cCoolEdge, t * 0.55);
  }

  return {
    speedKms,
    etaHours,
    tierLabel,
    durationSec: spec.durationSec * (0.85 + 0.2 * m),
    archScaleMax: spec.archScaleMax * (0.58 + 0.48 * m),
    domeScaleMax: spec.domeScaleMax * (0.58 + 0.48 * m),
    particleSpeed: spec.particleSpeed * (0.52 + 0.52 * m),
    flashStrength: Math.min(0.95, spec.flashStrength * (0.45 + 0.6 * m)),
    coreColor: `#${_cBaseCore.getHexString()}`,
    edgeColor: `#${_cBaseEdge.getHexString()}`,
  };
}

export function latLonToUnitVec(latDeg: number, lonDeg: number, out = new THREE.Vector3()): THREE.Vector3 {
  const lat = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(latDeg, -85, 85));
  const lon = THREE.MathUtils.degToRad(lonDeg);
  const cosLat = Math.cos(lat);
  return out.set(cosLat * Math.cos(lon), Math.sin(lat), cosLat * Math.sin(lon)).normalize();
}

export function unitVecToLatLon(vec: THREE.Vector3): { latDeg: number; lonDeg: number; formatted: string } {
  const n = vec.clone().normalize();
  const latDeg = Math.round(THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(n.y, -1, 1))));
  const lonDeg = Math.round(THREE.MathUtils.radToDeg(Math.atan2(n.z, n.x)));
  const formatted = `${Math.abs(latDeg)}°${latDeg >= 0 ? 'N' : 'S'} ${Math.abs(lonDeg)}°${lonDeg >= 0 ? 'E' : 'W'}`;
  return { latDeg, lonDeg, formatted };
}

export interface CmeSystemHandle {
  group: THREE.Group;
  trigger: (localNormal: THREE.Vector3, cls: CmeClass, nowSec: number, intensity?: number) => EffectiveCmeMetrics;
  setAim: (localNormal: THREE.Vector3, cls: CmeClass, intensity: number, visible: boolean) => void;
  clear: () => void;
  update: (nowSec: number) => { activeCount: number; flashBoost: number };
  dispose: () => void;
}

const ARCH_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ARCH_FRAGMENT = `
  uniform float uProgress;
  uniform float uTime;
  uniform float uBoost;
  uniform vec3 uCoreColor;
  uniform vec3 uEdgeColor;
  varying vec2 vUv;

  void main() {
    float wave = 0.62 + 0.38 * sin(vUv.x * 26.0 - uTime * 9.0 + vUv.y * 6.0);
    float crest = sin(vUv.x * 3.14159);
    float liftIn = smoothstep(0.0, 0.14, uProgress);
    float fadeOut = 1.0 - smoothstep(0.45, 1.0, uProgress);
    vec3 col = mix(uEdgeColor, uCoreColor, clamp(crest * wave * (1.15 - uProgress * 0.5), 0.0, 1.0));
    float alpha = liftIn * fadeOut * (0.35 + 0.65 * crest) * wave * (0.72 + 0.22 * uBoost);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * (1.02 + 0.35 * liftIn * fadeOut + uBoost * 0.28), clamp(alpha, 0.0, 0.95));
  }
`;

const SHOCK_DOME_VERTEX = `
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

const SHOCK_DOME_FRAGMENT = `
  uniform float uProgress;
  uniform float uTime;
  uniform float uBoost;
  uniform vec3 uCoreColor;
  uniform vec3 uEdgeColor;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float fres = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 2.1);
    float ripple = 0.7 + 0.3 * sin(vUv.y * 28.0 - uTime * 8.0 + sin(vUv.x * 18.0) * 1.4);
    float skirtFade = smoothstep(0.0, 0.36, 1.0 - vUv.y);
    float env = smoothstep(0.0, 0.16, uProgress) * (1.0 - smoothstep(0.38, 1.0, uProgress));
    vec3 col = mix(uEdgeColor, uCoreColor, clamp(fres * ripple, 0.0, 1.0));
    float alpha = env * skirtFade * (0.14 + fres * 0.78) * ripple * (0.6 + 0.22 * uBoost);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * (1.08 + uBoost * 0.24), clamp(alpha, 0.0, 0.88));
  }
`;

const EJECTA_VERTEX = `
  attribute vec3 aDir;
  attribute float aSpeed;
  attribute float aSeed;
  uniform float uProgress;
  uniform float uSpeedScale;
  uniform float uSizeScale;
  uniform float uPixelRatio;
  varying float vLife;
  varying float vSeed;

  void main() {
    vSeed = aSeed;
    float travel = uProgress * uSpeedScale * aSpeed;
    vec3 pos = aDir * travel + vec3(0.0, travel * travel * 0.12, 0.0);
    vLife = smoothstep(0.0, 0.08, uProgress) * (1.0 - smoothstep(0.32, 0.98, uProgress));
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float sz = (20.0 + aSeed * 20.0) * uSizeScale * uPixelRatio * (1.0 - uProgress * 0.35);
    gl_PointSize = clamp(sz / max(1.0, -mvPos.z), 1.0, 18.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const EJECTA_FRAGMENT = `
  uniform vec3 uCoreColor;
  uniform vec3 uEdgeColor;
  uniform float uBoost;
  varying float vLife;
  varying float vSeed;

  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r = dot(c, c);
    if (r > 1.0 || vLife < 0.01) discard;
    float glow = exp(-r * 3.1);
    vec3 col = mix(uEdgeColor, uCoreColor, clamp(vSeed * 0.65 + glow * 0.55, 0.0, 1.0));
    gl_FragColor = vec4(col * (1.15 + uBoost * 0.26), glow * vLife * 0.92);
  }
`;

const RETICLE_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RETICLE_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0 || uOpacity < 0.01) discard;
    float outerRing = smoothstep(0.86, 0.89, r) * (1.0 - smoothstep(0.92, 0.95, r));
    float innerPulseR = 0.28 + 0.16 * sin(uTime * 3.6);
    float innerRing = smoothstep(innerPulseR - 0.03, innerPulseR, r) * (1.0 - smoothstep(innerPulseR + 0.02, innerPulseR + 0.05, r));
    // Subtle orthogonal hairline ticks outside center
    float tickX = smoothstep(0.035, 0.0, abs(p.y)) * step(0.55, abs(p.x)) * step(abs(p.x), 0.96);
    float tickY = smoothstep(0.035, 0.0, abs(p.x)) * step(0.55, abs(p.y)) * step(abs(p.y), 0.96);
    float centerDot = 1.0 - smoothstep(0.04, 0.09, r);
    float alpha = clamp(outerRing * 0.9 + innerRing * 0.65 + (tickX + tickY) * 0.7 + centerDot * 0.95, 0.0, 1.0);
    gl_FragColor = vec4(uColor * 1.25, alpha * uOpacity);
  }
`;

interface CmeSlot {
  root: THREE.Group;
  arch: THREE.Mesh;
  archMat: THREE.ShaderMaterial;
  dome: THREE.Mesh;
  domeMat: THREE.ShaderMaterial;
  particles: THREE.Points;
  particleMat: THREE.ShaderMaterial;
  active: boolean;
  startSec: number;
  metrics: EffectiveCmeMetrics;
}

const MAX_SLOTS = 4;
const PARTICLE_COUNT = 260;

/**
 * Pool-based 3D Coronal Mass Ejection (CME) eruption engine for The Sun page.
 * Pre-allocates 4 simultaneous eruption slots with intensity-scaled magnetic flux-rope loops,
 * rippling bow-shock plasma domes, high-velocity GPU plasma ember cones, and an armed surface aim reticle.
 */
export function createCmeSystem(sunRadius: number, isSoftwareGl: boolean): CmeSystemHandle {
  const group = new THREE.Group();
  const slots: CmeSlot[] = [];
  const upAxis = new THREE.Vector3(0, 1, 0);
  const zAxis = new THREE.Vector3(0, 0, 1);

  const archGeo = new THREE.TorusGeometry(0.42, 0.042, 10, 36, Math.PI);
  const domeGeo = new THREE.SphereGeometry(0.55, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);

  const pCount = isSoftwareGl ? 120 : PARTICLE_COUNT;
  const particleGeo = new THREE.BufferGeometry();
  const zeros = new Float32Array(pCount * 3);
  const dirs = new Float32Array(pCount * 3);
  const speeds = new Float32Array(pCount);
  const seeds = new Float32Array(pCount);

  for (let i = 0; i < pCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const spread = Math.acos(1 - Math.random() * 0.3);
    dirs[i * 3] = Math.sin(spread) * Math.cos(theta);
    dirs[i * 3 + 1] = Math.cos(spread);
    dirs[i * 3 + 2] = Math.sin(spread) * Math.sin(theta);
    speeds[i] = 0.5 + Math.random() * 0.82;
    seeds[i] = Math.random();
  }
  particleGeo.setAttribute('position', new THREE.BufferAttribute(zeros, 3));
  particleGeo.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
  particleGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const pxRatio = isSoftwareGl ? 1 : Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.5);
  const defaultMetrics = getEffectiveCmeMetrics('M', 1);

  for (let i = 0; i < MAX_SLOTS; i++) {
    const root = new THREE.Group();
    root.visible = false;

    const archMat = new THREE.ShaderMaterial({
      vertexShader: ARCH_VERTEX,
      fragmentShader: ARCH_FRAGMENT,
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uBoost: { value: 1 },
        uCoreColor: { value: new THREE.Color('#FFC864') },
        uEdgeColor: { value: new THREE.Color('#CC4210') },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const arch = new THREE.Mesh(archGeo, archMat);
    root.add(arch);

    const domeMat = new THREE.ShaderMaterial({
      vertexShader: SHOCK_DOME_VERTEX,
      fragmentShader: SHOCK_DOME_FRAGMENT,
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uBoost: { value: 1 },
        uCoreColor: { value: new THREE.Color('#FFC864') },
        uEdgeColor: { value: new THREE.Color('#CC4210') },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = -0.18;
    root.add(dome);

    const particleMat = new THREE.ShaderMaterial({
      vertexShader: EJECTA_VERTEX,
      fragmentShader: EJECTA_FRAGMENT,
      uniforms: {
        uProgress: { value: 0 },
        uSpeedScale: { value: 2.2 },
        uSizeScale: { value: 1 },
        uBoost: { value: 1 },
        uPixelRatio: { value: pxRatio },
        uCoreColor: { value: new THREE.Color('#FFC864') },
        uEdgeColor: { value: new THREE.Color('#CC4210') },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    root.add(particles);

    group.add(root);
    slots.push({
      root,
      arch,
      archMat,
      dome,
      domeMat,
      particles,
      particleMat,
      active: false,
      startSec: -100,
      metrics: defaultMetrics,
    });
  }

  // Armed surface target reticle sitting slightly above the photosphere
  const reticleGeo = new THREE.PlaneGeometry(0.92, 0.92);
  const reticleMat = new THREE.ShaderMaterial({
    vertexShader: RETICLE_VERTEX,
    fragmentShader: RETICLE_FRAGMENT,
    uniforms: {
      uColor: { value: new THREE.Color('#FFC864') },
      uTime: { value: 0 },
      uOpacity: { value: 0.72 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const reticleMesh = new THREE.Mesh(reticleGeo, reticleMat);
  group.add(reticleMesh);

  let nextSlot = 0;

  const setAim = (localNormal: THREE.Vector3, cls: CmeClass, intensity: number, visible: boolean) => {
    const n = localNormal.clone().normalize();
    const metrics = getEffectiveCmeMetrics(cls, intensity);
    reticleMesh.visible = visible;
    reticleMesh.position.copy(n).multiplyScalar(sunRadius * 1.022);
    reticleMesh.quaternion.setFromUnitVectors(zAxis, n);
    const scale = 0.65 + THREE.MathUtils.clamp(intensity, 0.25, 2.5) * 0.36;
    reticleMesh.scale.set(scale, scale, 1);
    reticleMat.uniforms.uColor.value.set(metrics.coreColor);
    reticleMat.uniforms.uOpacity.value = 0.5 + Math.min(0.42, intensity * 0.2);
  };

  const trigger = (
    localNormal: THREE.Vector3,
    cls: CmeClass,
    nowSec: number,
    intensity = 1
  ): EffectiveCmeMetrics => {
    const slot = slots[nextSlot % MAX_SLOTS];
    nextSlot += 1;
    const clampedIntensity = THREE.MathUtils.clamp(intensity, 0.25, 2.5);
    const metrics = getEffectiveCmeMetrics(cls, clampedIntensity);
    const n = localNormal.clone().normalize();

    slot.root.position.copy(n).multiplyScalar(sunRadius * 0.96);
    slot.root.quaternion.setFromUnitVectors(upAxis, n);
    slot.root.rotateY(Math.random() * Math.PI * 2);
    slot.root.visible = true;
    slot.active = true;
    slot.startSec = nowSec;
    slot.metrics = metrics;

    const boost = Math.min(1.8, 0.6 + clampedIntensity * 0.55);

    slot.archMat.uniforms.uCoreColor.value.set(metrics.coreColor);
    slot.archMat.uniforms.uEdgeColor.value.set(metrics.edgeColor);
    slot.archMat.uniforms.uBoost.value = boost;
    slot.domeMat.uniforms.uCoreColor.value.set(metrics.coreColor);
    slot.domeMat.uniforms.uEdgeColor.value.set(metrics.edgeColor);
    slot.domeMat.uniforms.uBoost.value = boost;
    slot.particleMat.uniforms.uCoreColor.value.set(metrics.coreColor);
    slot.particleMat.uniforms.uEdgeColor.value.set(metrics.edgeColor);
    slot.particleMat.uniforms.uSpeedScale.value = metrics.particleSpeed;
    slot.particleMat.uniforms.uSizeScale.value = 0.72 + clampedIntensity * 0.28;
    slot.particleMat.uniforms.uBoost.value = boost;

    return metrics;
  };

  const clear = () => {
    for (const slot of slots) {
      slot.active = false;
      slot.root.visible = false;
    }
  };

  const update = (nowSec: number) => {
    reticleMat.uniforms.uTime.value = nowSec;

    let activeCount = 0;
    let flashBoost = 0;
    for (const slot of slots) {
      if (!slot.active) continue;
      const age = nowSec - slot.startSec;
      const progress = age / slot.metrics.durationSec;
      if (progress >= 1 || progress < 0) {
        slot.active = false;
        slot.root.visible = false;
        continue;
      }
      activeCount += 1;
      const easeOut = 1 - Math.pow(1 - progress, 2.3);

      const aScale = 0.25 + easeOut * slot.metrics.archScaleMax;
      slot.arch.scale.set(aScale * 0.95, aScale * 1.18, aScale * 0.72);
      slot.archMat.uniforms.uProgress.value = progress;
      slot.archMat.uniforms.uTime.value = nowSec;

      const dScale = 0.35 + easeOut * slot.metrics.domeScaleMax;
      slot.dome.scale.set(dScale * 1.08, dScale * 1.24, dScale * 1.08);
      slot.dome.position.y = easeOut * slot.metrics.domeScaleMax * 0.38;
      slot.domeMat.uniforms.uProgress.value = progress;
      slot.domeMat.uniforms.uTime.value = nowSec;

      slot.particleMat.uniforms.uProgress.value = progress;

      const pulse = Math.exp(-Math.pow((progress - 0.1) * 7.5, 2));
      flashBoost = Math.max(flashBoost, pulse * slot.metrics.flashStrength);
    }
    return { activeCount, flashBoost };
  };

  const dispose = () => {
    archGeo.dispose();
    domeGeo.dispose();
    particleGeo.dispose();
    reticleGeo.dispose();
    reticleMat.dispose();
    for (const slot of slots) {
      slot.archMat.dispose();
      slot.domeMat.dispose();
      slot.particleMat.dispose();
    }
  };

  return { group, trigger, setAim, clear, update, dispose };
}
