import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import * as d3 from 'd3';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ArrowLeft, ArrowRight, ArrowUpRight, Compass, Eye, EyeOff, Grid2x2 } from 'lucide-react';
import { PlanetId, PlanetSpec, SOLAR_WORLD_MAP, SOLAR_WORLDS } from '../data/solarSystem';
import {
  COMMON_WORLD_VERTEX,
  NASA_PLANET_FRAGMENT,
  PLANET_ATMO_FRAGMENT,
  PLANET_ATMO_VERTEX,
  PLANET_RING_FRAGMENT,
  PLANET_RING_VERTEX,
  SUN_GOD_RAYS_FRAGMENT,
  SUN_GOD_RAYS_VERTEX,
  SUN_SURFACE_FRAGMENT,
} from '../utils/solarShaders';
import {
  NASA_MOON_MAP_URL,
  NASA_PLANET_MAPS,
  NASA_SUN_MAP_URL,
  PLANET_LAYER_OPTIONS,
  PlanetLayerMode,
  SUN_LAYER_OPTIONS,
  SunLayerMode,
} from '../data/nasaMaps';
import {
  createDeepSpaceStarfield,
  createGpuParticles,
  createInstancedRockBelt,
  createInterstellarBackdrop,
  createPlanetaryStation,
  createSmokePlume,
} from '../utils/solarAssets';
import { PLANET_EARTH_FRAGMENT_SHADER, PLANET_EARTH_VERTEX_SHADER } from '../utils/earthShaders';
import { createOceanFlowMapTexture } from '../utils/earthPbrAssets';
import { CinemaOverlay, CinemaOverlayHandle } from './CinemaOverlay';
import { createSolarComposer, SolarQuality } from '../utils/solarComposer';
import {
  CME_DIRECTION_PRESETS,
  CME_SPECS,
  CmeClass,
  CmeDirectionPreset,
  CmeSystemHandle,
  createCmeSystem,
  getEffectiveCmeMetrics,
  latLonToUnitVec,
  unitVecToLatLon,
} from '../utils/solarCme';
import { audioSynth } from '../utils/audioSynth';

type CameraPreset = 'overview' | 'station' | 'polar' | 'terminator';

interface PlanetWorldViewProps {
  planetId: PlanetId;
  initialGalleryMode?: boolean;
  onSelectPlanet: (id: PlanetId) => void;
  onOpenSolarLive: () => void;
  onOpenSolarSat: () => void;
}

/**
 * D3 concentric cutaway diagram of a planet or the Sun's internal layers.
 */
const InteriorCutawayChart: React.FC<{ spec: PlanetSpec }> = ({ spec }) => {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    const size = 220;
    const maxR = 96;
    const g = svg.append('g').attr('transform', `translate(${size / 2}, ${size / 2})`);

    // Sort outer -> inner
    const layers = [...spec.interior].sort((a, b) => b.radiusPct - a.radiusPct);

    layers.forEach((layer, idx) => {
      const r = (layer.radiusPct / 100) * maxR;
      g.append('circle')
        .attr('r', r)
        .attr('fill', layer.color)
        .attr('stroke', '#05070A')
        .attr('stroke-width', idx === 0 ? 1.5 : 1.2)
        .attr('opacity', 0.92);
    });

    // Subtle wedge crosshair lines framing the cutaway slice
    g.append('line')
      .attr('x1', 0)
      .attr('y1', 0)
      .attr('x2', maxR + 6)
      .attr('y2', 0)
      .attr('stroke', '#05070A')
      .attr('stroke-width', 1.5);
    g.append('line')
      .attr('x1', 0)
      .attr('y1', 0)
      .attr('x2', 0)
      .attr('y2', -maxR - 6)
      .attr('stroke', '#05070A')
      .attr('stroke-width', 1.5);
    g.append('circle')
      .attr('r', maxR + 4)
      .attr('fill', 'none')
      .attr('stroke', 'rgba(230,236,242,0.14)')
      .attr('stroke-dasharray', '3 3');
  }, [spec]);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <svg
        ref={svgRef}
        viewBox="0 0 220 220"
        className="w-[190px] h-[190px] shrink-0"
        role="img"
        aria-label={`${spec.name} internal layer cross section`}
      />
      <div className="flex-1 space-y-3 w-full">
        {spec.interior.map((layer) => (
          <div key={layer.name} className="flex items-start gap-3">
            <span
              className="mt-1.5 w-2.5 h-2.5 shrink-0 border border-[#E6ECF2]/20"
              style={{ backgroundColor: layer.color }}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-lg leading-none text-[#E6ECF2]">{layer.name}</span>
                <span className="font-mono-tabular text-[11px] text-[#E5A038] shrink-0">
                  {layer.radiusPct}% · {layer.tempLabel}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#9AA7B6] leading-relaxed">{layer.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const PlanetWorldView: React.FC<PlanetWorldViewProps> = ({
  planetId,
  initialGalleryMode = false,
  onSelectPlanet,
  onOpenSolarLive,
  onOpenSolarSat,
}) => {
  const spec = SOLAR_WORLD_MAP[planetId];
  const worldIdx = SOLAR_WORLDS.findIndex((w) => w.id === planetId);
  const prevWorld = SOLAR_WORLDS[(worldIdx - 1 + SOLAR_WORLDS.length) % SOLAR_WORLDS.length];
  const nextWorld = SOLAR_WORLDS[(worldIdx + 1) % SOLAR_WORLDS.length];

  const [galleryOpen, setGalleryOpen] = useState<boolean>(initialGalleryMode);
  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [showAtmo, setShowAtmo] = useState<boolean>(true);
  const [showMoons, setShowMoons] = useState<boolean>(true);
  const [showParticles, setShowParticles] = useState<boolean>(true);
  const [cinemaFx, setCinemaFx] = useState<boolean>(true);
  const [quality, setQuality] = useState<SolarQuality>('auto');
  const [sunLayer, setSunLayer] = useState<SunLayerMode>('photosphere');
  const [planetLayer, setPlanetLayer] = useState<PlanetLayerMode>('visible');
  const [sdoStatus, setSdoStatus] = useState<'idle' | 'loading' | 'live' | 'fallback'>('idle');
  const [cmeClass, setCmeClass] = useState<CmeClass>('M');
  const [cmeIntensity, setCmeIntensity] = useState<number>(1.0);
  const [cmeLat, setCmeLat] = useState<number>(14);
  const [cmeLon, setCmeLon] = useState<number>(18);
  const [cmeDirPreset, setCmeDirPreset] = useState<CmeDirectionPreset | 'custom'>('earthward');
  const [cmeActiveCount, setCmeActiveCount] = useState<number>(0);
  const [lastCme, setLastCme] = useState<{
    cls: CmeClass;
    coord: string;
    speedKms: number;
    etaHours: number;
    intensity: number;
  } | null>(null);
  const [hudHidden, setHudHidden] = useState<boolean>(false);

  const mountRef = useRef<HTMLDivElement>(null);
  const cinemaRef = useRef<CinemaOverlayHandle>(null);
  const cmeClassRef = useRef<CmeClass>(cmeClass);
  const cmeIntensityRef = useRef<number>(cmeIntensity);
  const cmeLatRef = useRef<number>(cmeLat);
  const cmeLonRef = useRef<number>(cmeLon);
  const hudHiddenRef = useRef<boolean>(hudHidden);
  const fireCmeRef = useRef<((cls: CmeClass, dir?: THREE.Vector3, intensity?: number) => void) | null>(null);
  const clearCmeRef = useRef<(() => void) | null>(null);
  const presetRef = useRef<CameraPreset>(preset);
  const presetTokenRef = useRef<number>(0);
  const showAtmoRef = useRef<boolean>(showAtmo);
  const showMoonsRef = useRef<boolean>(showMoons);
  const showParticlesRef = useRef<boolean>(showParticles);
  const cinemaFxRef = useRef<boolean>(cinemaFx);
  const qualityRef = useRef<SolarQuality>(quality);
  const sunLayerRef = useRef<SunLayerMode>(sunLayer);
  const planetLayerRef = useRef<PlanetLayerMode>(planetLayer);

  useEffect(() => {
    setGalleryOpen(initialGalleryMode);
  }, [initialGalleryMode]);

  useEffect(() => {
    setPreset('overview');
    presetRef.current = 'overview';
    presetTokenRef.current += 1;
    setSunLayer('photosphere');
    setPlanetLayer('visible');
    setSdoStatus('idle');
    setCmeActiveCount(0);
    setLastCme(null);
  }, [planetId]);

  useEffect(() => {
    cmeClassRef.current = cmeClass;
  }, [cmeClass]);
  useEffect(() => {
    cmeIntensityRef.current = cmeIntensity;
  }, [cmeIntensity]);
  useEffect(() => {
    cmeLatRef.current = cmeLat;
  }, [cmeLat]);
  useEffect(() => {
    cmeLonRef.current = cmeLon;
  }, [cmeLon]);
  useEffect(() => {
    hudHiddenRef.current = hudHidden;
  }, [hudHidden]);

  useEffect(() => {
    showAtmoRef.current = showAtmo;
  }, [showAtmo]);
  useEffect(() => {
    showMoonsRef.current = showMoons;
  }, [showMoons]);
  useEffect(() => {
    showParticlesRef.current = showParticles;
  }, [showParticles]);
  useEffect(() => {
    cinemaFxRef.current = cinemaFx;
  }, [cinemaFx]);
  useEffect(() => {
    qualityRef.current = quality;
  }, [quality]);
  useEffect(() => {
    sunLayerRef.current = sunLayer;
  }, [sunLayer]);
  useEffect(() => {
    planetLayerRef.current = planetLayer;
  }, [planetLayer]);

  const applyPreset = (p: CameraPreset) => {
    setPreset(p);
    presetRef.current = p;
    presetTokenRef.current += 1;
  };

  // Keyboard cycling: Left / Right arrow switches between all 9 worlds, H toggles HUD
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (galleryOpen) return;
      if (ev.key === 'ArrowRight') {
        onSelectPlanet(nextWorld.id);
      } else if (ev.key === 'ArrowLeft') {
        onSelectPlanet(prevWorld.id);
      } else if (ev.key.toLowerCase() === 'h') {
        setHudHidden((h) => !h);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [galleryOpen, nextWorld.id, onSelectPlanet, prevWorld.id]);

  // Build dedicated 60 FPS WebGL world stage whenever planetId changes
  useEffect(() => {
    if (galleryOpen) return;
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(
      String(renderer.getContext().getParameter(renderer.getContext().RENDERER) ?? '')
    );
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.setClearColor('#040609', 1);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 220);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.6;
    controls.maxDistance = 14.5;

    const composerPreset = spec.id === 'sun' ? 'sun' : spec.id === 'earth' ? 'earth' : 'planet';
    const composer = createSolarComposer(renderer, scene, camera, width, height, isSoftwareGl, composerPreset);

    const disposables: Array<{ dispose: () => void }> = [];
    const registerGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.push(g);
      return g;
    };
    const registerMat = <T extends THREE.Material>(m: T): T => {
      disposables.push(m);
      return m;
    };

    // Procedural studio IBL (RoomEnvironment) lighting spacecraft titanium & clearcoat solar arrays
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    disposables.push(envTarget, pmrem);

    // Key solar light + subtle planetary bounce hemisphere light
    const sunDir = new THREE.Vector3(0.86, 0.24, 0.45).normalize();
    const keyLight = new THREE.DirectionalLight('#FFF1D6', 2.8);
    keyLight.position.copy(sunDir).multiplyScalar(14);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(512, 512);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 28;
      const sBound = 4.5;
      keyLight.shadow.camera.left = -sBound;
      keyLight.shadow.camera.right = sBound;
      keyLight.shadow.camera.top = sBound;
      keyLight.shadow.camera.bottom = -sBound;
    }
    scene.add(keyLight);
    scene.add(new THREE.HemisphereLight('#7AA6DC', '#261D17', 0.48));

    // Twinkling Milky Way background starfield
    const stars = createDeepSpaceStarfield(isSoftwareGl ? 1000 : 2200, 95);
    scene.add(stars.points);
    disposables.push(stars);

    // Deterministic per-world Interstellar sky framing (Gargantua + opposite Wormhole)
    const angleSeed = spec.orderIndex * 0.72 + 0.35;
    const gSide = spec.orderIndex % 2 === 0 ? -1 : 1;
    const interstellar = createInterstellarBackdrop({
      gargantuaPos: new THREE.Vector3(gSide * 24 + Math.sin(angleSeed) * 6, 10 + (spec.orderIndex % 3) * 2.5, -52),
      gargantuaSize: spec.id === 'sun' ? 30 : 34,
      wormholePos: new THREE.Vector3(-gSide * 26, 7 - (spec.orderIndex % 3) * 1.8, -48),
      wormholeSize: 12.5,
      intensity: 0.94,
    });
    scene.add(interstellar.group);
    disposables.push(interstellar);

    const worldRoot = new THREE.Group();
    worldRoot.rotation.z = THREE.MathUtils.degToRad(spec.axialTiltDeg);
    scene.add(worldRoot);

    const sphereGeo = registerGeo(new THREE.SphereGeometry(spec.heroRadius, 64, 48));
    let heroMat: THREE.ShaderMaterial;
    let heroMesh: THREE.Mesh;
    let atmoMesh: THREE.Mesh | null = null;
    let coronaMesh: THREE.Mesh | null = null;
    let coronaMat: THREE.ShaderMaterial | null = null;
    let cmeSystem: CmeSystemHandle | null = null;
    let lastCmeActiveReported = 0;
    let ringBoulders: { mesh: THREE.InstancedMesh; dispose: () => void } | null = null;
    const prominenceMats: THREE.MeshBasicMaterial[] = [];

    const maxAniso = isSoftwareGl ? 1 : Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    const texLoader = new THREE.TextureLoader();
    const loadNasaTex = (url: string, isSrgb = false): THREE.Texture => {
      const tx = texLoader.load(url);
      tx.wrapS = THREE.RepeatWrapping;
      tx.wrapT = THREE.ClampToEdgeWrapping;
      tx.anisotropy = maxAniso;
      if (isSrgb) tx.colorSpace = THREE.SRGBColorSpace;
      disposables.push(tx);
      return tx;
    };
    const dummyTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    dummyTex.needsUpdate = true;
    disposables.push(dummyTex);

    const rippleUniform = [
      new THREE.Vector4(0, 1, 0, -10),
      new THREE.Vector4(0, 1, 0, -10),
      new THREE.Vector4(0, 1, 0, -10),
    ];
    let nextRippleIdx = 0;

    // Live 2026 NASA SDO texture cache for The Sun page
    const sdoTexCache: Partial<Record<SunLayerMode, THREE.Texture>> = {};
    let activeSdoLayer: SunLayerMode = 'photosphere';
    let sdoLoadingToken = 0;
    let isDisposed = false;

    if (spec.id === 'sun') {
      const sunTex = loadNasaTex(NASA_SUN_MAP_URL, false);
      heroMat = registerMat(
        new THREE.ShaderMaterial({
          vertexShader: COMMON_WORLD_VERTEX,
          fragmentShader: SUN_SURFACE_FRAGMENT,
          uniforms: {
            uMap: { value: sunTex },
            uSdoMap: { value: dummyTex },
            uUseSdo: { value: 0 },
            uLayerTint: { value: 0 },
            uTime: { value: 0 },
            uRipples: { value: rippleUniform },
          },
        })
      );
      heroMesh = new THREE.Mesh(sphereGeo, heroMat);
      worldRoot.add(heroMesh);

      // Subdued symmetric dark-orange chromosphere glow preserving visible sunspots
      const chromoMat = registerMat(
        new THREE.ShaderMaterial({
          vertexShader: PLANET_ATMO_VERTEX,
          fragmentShader: `
            uniform vec3 uColor;
            uniform float uIntensity;
            varying vec3 vNormal;
            varying vec3 vWorldPos;
            void main() {
              vec3 N = normalize(vNormal);
              vec3 V = normalize(cameraPosition - vWorldPos);
              float facing = clamp(-dot(N, V), 0.0, 1.0);
              float rim = pow(facing, 2.8);
              gl_FragColor = vec4(uColor * (0.72 + 0.35 * facing), clamp(rim * uIntensity, 0.0, 0.38));
            }
          `,
          uniforms: {
            uColor: { value: new THREE.Color('#D85814') },
            uIntensity: { value: 0.44 },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.BackSide,
        })
      );
      const chromoMesh = new THREE.Mesh(sphereGeo, chromoMat);
      chromoMesh.scale.setScalar(1.08);
      worldRoot.add(chromoMesh);

      // Delicate magnetic prominence plasma loop arches anchored to active solar latitudes
      const archConfigs = [
        { r: 0.22, tube: 0.018, phi: 0.4, theta: 0.18, tilt: 0.35, color: '#E0681C' },
        { r: 0.28, tube: 0.020, phi: 2.3, theta: -0.22, tilt: -0.42, color: '#C84810' },
        { r: 0.19, tube: 0.015, phi: 4.1, theta: 0.32, tilt: 0.22, color: '#EB882E' },
        { r: 0.25, tube: 0.017, phi: 5.3, theta: -0.15, tilt: -0.28, color: '#D65A16' },
      ];
      archConfigs.forEach((cfg) => {
        const aGeo = registerGeo(new THREE.TorusGeometry(cfg.r, cfg.tube, 10, 32, Math.PI));
        const aMat = registerMat(
          new THREE.MeshBasicMaterial({
            color: cfg.color,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        prominenceMats.push(aMat);
        const arch = new THREE.Mesh(aGeo, aMat);
        const normal = new THREE.Vector3(
          Math.cos(cfg.theta) * Math.cos(cfg.phi),
          Math.sin(cfg.theta),
          Math.cos(cfg.theta) * Math.sin(cfg.phi)
        ).normalize();
        arch.position.copy(normal).multiplyScalar(spec.heroRadius * 0.96);
        arch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
        arch.rotateY(cfg.tilt);
        heroMesh.add(arch);
      });

      // Restrained ember corona halo (zero glare veil over the solar face)
      coronaMat = registerMat(
        new THREE.ShaderMaterial({
          vertexShader: SUN_GOD_RAYS_VERTEX,
          fragmentShader: SUN_GOD_RAYS_FRAGMENT,
          uniforms: {
            uTime: { value: 0 },
            uColorInner: { value: new THREE.Color('#E87C22') },
            uColorOuter: { value: new THREE.Color('#7A2006') },
            uIntensity: { value: 0.36 },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      coronaMesh = new THREE.Mesh(registerGeo(new THREE.PlaneGeometry(spec.heroRadius * 3.6, spec.heroRadius * 3.6)), coronaMat);
      scene.add(coronaMesh);

      // Interactive 3D Coronal Mass Ejection (CME) shockwave & plasma loop system
      cmeSystem = createCmeSystem(spec.heroRadius, isSoftwareGl);
      heroMesh.add(cmeSystem.group);
      disposables.push(cmeSystem);

      fireCmeRef.current = (cls: CmeClass, customDir?: THREE.Vector3, intensity?: number) => {
        if (!cmeSystem) return;
        const nowSec = performance.now() * 0.001;
        const useIntensity = intensity ?? cmeIntensityRef.current;
        const localDir = customDir
          ? customDir.clone().normalize()
          : latLonToUnitVec(cmeLatRef.current, cmeLonRef.current);

        const metrics = cmeSystem.trigger(localDir, cls, nowSec, useIntensity);
        audioSynth.playErosionPulse();
        // Trigger matching photosphere Moreton shockwave ring right beneath the arch
        rippleUniform[nextRippleIdx % rippleUniform.length].set(localDir.x, localDir.y, localDir.z, nowSec);
        nextRippleIdx += 1;

        const { latDeg, lonDeg, formatted } = unitVecToLatLon(localDir);
        if (customDir) {
          setCmeLat(Math.max(-80, Math.min(80, latDeg)));
          setCmeLon(Math.max(-180, Math.min(180, lonDeg)));
          setCmeDirPreset('custom');
        }
        setLastCme({
          cls,
          coord: formatted,
          speedKms: metrics.speedKms,
          etaHours: metrics.etaHours,
          intensity: useIntensity,
        });
      };
      clearCmeRef.current = () => {
        cmeSystem?.clear();
        setCmeActiveCount(0);
        setLastCme(null);
      };
    } else if (spec.id === 'earth') {
      // Real NASA 4K local Earth textures + water ripples + clouds + radar/thermal modes!
      const dayMap = loadNasaTex('/textures/earth-blue-marble.jpg', false);
      const nightMap = loadNasaTex('/textures/earth-night.jpg', false);
      const bumpMap = loadNasaTex('/textures/earth-topology.png', false);
      const waterMap = loadNasaTex('/textures/earth-water.png', false);
      const cloudMap = loadNasaTex('/textures/earth-clouds.png', false);
      const flowMap = createOceanFlowMapTexture(128);
      disposables.push(flowMap);

      heroMat = registerMat(
        new THREE.ShaderMaterial({
          vertexShader: PLANET_EARTH_VERTEX_SHADER,
          fragmentShader: PLANET_EARTH_FRAGMENT_SHADER,
          uniforms: {
            uDayMap: { value: dayMap },
            uNightMap: { value: nightMap },
            uBumpMap: { value: bumpMap },
            uWaterMap: { value: waterMap },
            uCloudMap: { value: cloudMap },
            uFlowMap: { value: flowMap },
            uSunDir: { value: sunDir.clone() },
            uTime: { value: 0 },
            uCloudRotY: { value: 0 },
            uCloudsEnabled: { value: 1.0 },
            uBumpScale: { value: 0.038 },
            uVisionMode: { value: 0 },
            uRipples: {
              value: [
                new THREE.Vector4(0, 1, 0, -10),
                new THREE.Vector4(0, 1, 0, -10),
                new THREE.Vector4(0, 1, 0, -10),
                new THREE.Vector4(0, 1, 0, -10),
              ],
            },
          },
        })
      );
      heroMesh = new THREE.Mesh(sphereGeo, heroMat);
      worldRoot.add(heroMesh);

      const cloudMat = registerMat(
        new THREE.MeshBasicMaterial({
          map: cloudMap,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
      );
      const clouds = new THREE.Mesh(sphereGeo, cloudMat);
      clouds.scale.setScalar(1.012);
      heroMesh.add(clouds);
    } else {
      const mapCfg = NASA_PLANET_MAPS[spec.id as Exclude<PlanetId, 'sun' | 'earth'>];
      const surfaceTex = loadNasaTex(mapCfg.mapUrl, false);
      const cloudTex = mapCfg.cloudUrl ? loadNasaTex(mapCfg.cloudUrl, false) : dummyTex;
      heroMat = registerMat(
        new THREE.ShaderMaterial({
          vertexShader: COMMON_WORLD_VERTEX,
          fragmentShader: NASA_PLANET_FRAGMENT,
          uniforms: {
            uMap: { value: surfaceTex },
            uCloudMap: { value: cloudTex },
            uHasCloud: { value: mapCfg.cloudUrl ? 1 : 0 },
            uCloudOpacity: { value: mapCfg.cloudOpacity },
            uCloudDrift: { value: mapCfg.cloudDriftSpeed },
            uBumpStrength: { value: mapCfg.bumpStrength },
            uSharpness: { value: mapCfg.sharpness },
            uContrast: { value: mapCfg.contrast },
            uSaturation: { value: mapCfg.saturation },
            uSpecStrength: { value: mapCfg.specStrength },
            uSpecPow: { value: mapCfg.specPow },
            uAtmoTint: { value: new THREE.Color(mapCfg.atmoTint) },
            uAtmoAmt: { value: mapCfg.atmoAmt },
            uShadowLift: { value: mapCfg.shadowLift },
            uHeatHaze: { value: mapCfg.heatHaze },
            uHasAurora: { value: mapCfg.hasAurora ? 1 : 0 },
            uHasLava: { value: mapCfg.hasLavaNight ? 1 : 0 },
            uLayerMode: { value: 0 },
            uTime: { value: 0 },
            uSunDir: { value: sunDir.clone() },
            uRipples: { value: rippleUniform },
          },
        })
      );
      heroMesh = new THREE.Mesh(sphereGeo, heroMat);
      heroMesh.castShadow = true;
      heroMesh.receiveShadow = true;
      worldRoot.add(heroMesh);
    }

    // Atmosphere Fresnel shell
    if (spec.id !== 'sun' && spec.atmosphereStrength > 0.1) {
      const atmoMat = registerMat(
        new THREE.ShaderMaterial({
          vertexShader: PLANET_ATMO_VERTEX,
          fragmentShader: PLANET_ATMO_FRAGMENT,
          uniforms: {
            uColor: { value: new THREE.Color(spec.atmosphereHex) },
            uSunDir: { value: sunDir.clone() },
            uIntensity: { value: spec.atmosphereStrength * 0.92 },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.BackSide,
        })
      );
      atmoMesh = new THREE.Mesh(sphereGeo, atmoMat);
      atmoMesh.scale.setScalar(1.11);
      worldRoot.add(atmoMesh);
    }

    // Shadow-receiving rings + Instanced ice boulders for Saturn & Uranus
    if (spec.hasRings && spec.ringInner && spec.ringOuter) {
      const rIn = spec.heroRadius * spec.ringInner;
      const rOut = spec.heroRadius * spec.ringOuter;
      const rGeo = registerGeo(new THREE.RingGeometry(rIn, rOut, 128));
      const rMat = registerMat(
        new THREE.ShaderMaterial({
          vertexShader: PLANET_RING_VERTEX,
          fragmentShader: PLANET_RING_FRAGMENT,
          uniforms: {
            uInner: { value: rIn },
            uOuter: { value: rOut },
            uPlanetRadius: { value: spec.heroRadius },
            uPlanetCenter: { value: new THREE.Vector3(0, 0, 0) },
            uSunDir: { value: sunDir.clone() },
            uTint: { value: new THREE.Color(spec.ringColor ?? '#E2D1A7') },
            uIsUranus: { value: spec.id === 'uranus' ? 1 : 0 },
          },
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const rMesh = new THREE.Mesh(rGeo, rMat);
      rMesh.rotation.x = Math.PI / 2;
      worldRoot.add(rMesh);

      if (spec.id === 'saturn') {
        ringBoulders = createInstancedRockBelt({
          count: isSoftwareGl ? 220 : 540,
          innerR: rIn + 0.14,
          outerR: rOut - 0.12,
          thickness: 0.055,
          minScale: 0.008,
          maxScale: 0.024,
          color: '#E6D9B8',
          roughness: 0.32,
        });
        worldRoot.add(ringBoulders.mesh);
        disposables.push(ringBoulders);
      }
    }

    // Orbital Station / Bio-Dome / Deep-Space Probe
    const stationGroup = new THREE.Group();
    const station = createPlanetaryStation(spec.stationKind, sunDir);
    station.group.position.set(spec.heroRadius + 0.62, 0.28, 0.18);
    stationGroup.add(station.group);
    scene.add(stationGroup);
    disposables.push(station);

    // Moons + localized volcanic smoke (Io) + cryovolcanic GPU plumes (Enceladus/Europa/Triton)
    const moonGroup = new THREE.Group();
    scene.add(moonGroup);
    interface MoonEntry {
      pivot: THREE.Group;
      mesh: THREE.Mesh;
      speed: number;
      angle: number;
      orbitR: number;
      plume?: { points: THREE.Points; update: (t: number) => void };
      smoke?: { group: THREE.Group; update: (t: number) => void };
    }
    const moonEntries: MoonEntry[] = [];

    const moonTex = loadNasaTex(NASA_MOON_MAP_URL, true);
    spec.moons.forEach((m, i) => {
      const mPivot = new THREE.Group();
      mPivot.rotation.x = THREE.MathUtils.degToRad(m.inclination);
      moonGroup.add(mPivot);

      const isIcy = m.kind === 'icy' || m.kind === 'ocean';
      const mMat = registerMat(
        new THREE.MeshPhysicalMaterial({
          color: m.color,
          map: m.kind === 'rock' || m.kind === 'icy' ? moonTex : undefined,
          bumpMap: m.kind === 'rock' || m.kind === 'icy' ? moonTex : undefined,
          bumpScale: m.kind === 'rock' ? 0.032 : 0.015,
          roughness: isIcy ? 0.24 : 0.86,
          metalness: 0.06,
          clearcoat: isIcy ? 0.9 : 0,
          clearcoatRoughness: 0.16,
          emissive: m.kind === 'volcanic' ? new THREE.Color('#8A320A') : new THREE.Color('#000000'),
          emissiveIntensity: m.kind === 'volcanic' ? 0.38 : 0,
        })
      );
      const mMesh = new THREE.Mesh(registerGeo(new THREE.SphereGeometry(m.radius, 28, 20)), mMat);
      mMesh.castShadow = true;
      mMesh.receiveShadow = true;
      mPivot.add(mMesh);

      const entry: MoonEntry = {
        pivot: mPivot,
        mesh: mMesh,
        speed: m.speed,
        angle: i * 1.9 + 0.5,
        orbitR: m.orbitR,
      };

      if (m.kind === 'volcanic') {
        const smoke = createSmokePlume('#D8B55B', 5);
        mMesh.add(smoke.group);
        disposables.push(smoke);
        entry.smoke = smoke;
      } else if (m.kind === 'icy' || m.kind === 'ocean') {
        const plume = createGpuParticles({
          count: 65,
          mode: 'plume',
          color: '#BDE8FF',
          radius: m.radius * 0.8,
          maxSize: 22,
        });
        plume.points.position.y = m.radius * 0.65;
        mMesh.add(plume.points);
        disposables.push(plume);
        entry.plume = plume;
      }
      moonEntries.push(entry);
    });

    // Global heliocentric dust / solar wind particles
    const ambientParticles = createGpuParticles({
      count: spec.id === 'sun' ? 320 : 140,
      mode: 'solar-wind',
      color: spec.id === 'sun' ? '#F6B95E' : spec.atmosphereHex,
      radius: spec.heroRadius * 2.2,
      maxSize: spec.id === 'sun' ? 40 : 22,
    });
    scene.add(ambientParticles.points);
    disposables.push(ambientParticles);

    // Click-on-surface ripple / plasma wave trigger
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(heroMesh, false);
      if (hits.length > 0) {
        const localHit = heroMesh.worldToLocal(hits[0].point.clone()).normalize();
        const t = performance.now() * 0.001;
        if (spec.id === 'earth') {
          const arr = heroMat.uniforms.uRipples.value as THREE.Vector4[];
          arr[nextRippleIdx % arr.length].set(localHit.x, localHit.y, localHit.z, t);
        } else if (spec.id === 'sun' && fireCmeRef.current) {
          fireCmeRef.current(cmeClassRef.current, localHit, cmeIntensityRef.current);
        } else {
          rippleUniform[nextRippleIdx % rippleUniform.length].set(localHit.x, localHit.y, localHit.z, t);
        }
        nextRippleIdx += 1;
      }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1280;
      const h = container.clientHeight || 720;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Camera preset target math
    const getPresetPose = (p: CameraPreset): { pos: THREE.Vector3; target: THREE.Vector3 } => {
      const dist = spec.hasRings ? 6.2 : spec.id === 'sun' ? 5.2 : 4.65;
      switch (p) {
        case 'station': {
          const sPos = new THREE.Vector3();
          station.group.getWorldPosition(sPos);
          return {
            pos: sPos.clone().add(new THREE.Vector3(0.75, 0.35, 0.92)),
            target: sPos,
          };
        }
        case 'polar':
          if (spec.id === 'uranus') {
            return {
              pos: new THREE.Vector3(dist * 1.02, 0.45, 0.35),
              target: new THREE.Vector3(0, 0, 0),
            };
          }
          return {
            pos: new THREE.Vector3(0.4, dist * 0.92, dist * 0.38),
            target: new THREE.Vector3(0, 0, 0),
          };
        case 'terminator':
          return {
            pos: new THREE.Vector3(-dist * 0.52, 0.65, dist * 0.85),
            target: new THREE.Vector3(0, 0, 0),
          };
        default:
          if (spec.id === 'uranus') {
            // Diagonal elevated view facing tilted ring normal so icy rings sweep as wide 3D ellipses
            return {
              pos: new THREE.Vector3(dist * 0.86, 1.38, dist * 0.62),
              target: new THREE.Vector3(0, 0, 0),
            };
          }
          if (spec.id === 'saturn') {
            return {
              pos: new THREE.Vector3(dist * 0.42, 2.25, dist * 0.94),
              target: new THREE.Vector3(0, 0, 0),
            };
          }
          return {
            pos: new THREE.Vector3(dist * 0.38, 0.95, dist),
            target: new THREE.Vector3(0, 0, 0),
          };
      }
    };

    const initPose = getPresetPose('overview');
    camera.position.copy(initPose.pos);
    controls.target.copy(initPose.target);

    let lastPresetToken = presetTokenRef.current;
    let isTransitioning = false;
    let rafId = 0;
    let lastNow = performance.now();

    const onUserDrag = () => {
      isTransitioning = false;
    };
    controls.addEventListener('start', onUserDrag);

    const _spinAxis = new THREE.Vector3(0, 1, 0);
    const _qDelta = new THREE.Quaternion();
    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const t = now * 0.001;

      // Gimbal-free quaternion axial rotation (zero-GC)
      _qDelta.setFromAxisAngle(
        _spinAxis,
        dt * Math.abs(spec.rotationSpeed) * (spec.rotationSpeed < 0 ? -0.45 : 0.45)
      );
      heroMesh.quaternion.multiply(_qDelta).normalize();
      if (ringBoulders) ringBoulders.mesh.rotation.y += dt * 0.035;
      stationGroup.rotation.y = t * 0.065;
      station.update(t);

      // Subtle FOV kick during preset transitions
      const targetFov = isTransitioning ? 47 : 42;
      const nextFov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 4.2));
      if (Math.abs(nextFov - camera.fov) > 0.04) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }

      heroMat.uniforms.uTime.value = t;
      if (spec.id === 'earth') {
        heroMat.uniforms.uCloudRotY.value = t * 0.03;
        const pMode = planetLayerRef.current;
        heroMat.uniforms.uVisionMode.value = pMode === 'radar' ? 3 : pMode === 'thermal' ? 1 : 0;
      } else if (spec.id === 'sun') {
        const wanted = sunLayerRef.current;
        const tintIndex =
          wanted === 'sdo-171' ? 1 : wanted === 'sdo-304' ? 2 : wanted === 'sdo-193' ? 3 : wanted === 'sdo-hmi' ? 4 : 0;
        heroMat.uniforms.uLayerTint.value = tintIndex;
        if (wanted !== activeSdoLayer) {
          activeSdoLayer = wanted;
          sdoLoadingToken += 1;
          const myToken = sdoLoadingToken;
          if (wanted === 'photosphere') {
            heroMat.uniforms.uUseSdo.value = 0;
            setSdoStatus('idle');
          } else if (sdoTexCache[wanted]) {
            heroMat.uniforms.uSdoMap.value = sdoTexCache[wanted];
            heroMat.uniforms.uUseSdo.value = 0.88;
            setSdoStatus('live');
          } else {
            heroMat.uniforms.uUseSdo.value = 0;
            const opt = SUN_LAYER_OPTIONS.find((o) => o.id === wanted);
            if (opt?.sdoUrl) {
              setSdoStatus('loading');
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.onload = () => {
                if (isDisposed || myToken !== sdoLoadingToken) return;
                const sTex = new THREE.Texture(img);
                sTex.needsUpdate = true;
                sTex.minFilter = THREE.LinearFilter;
                sTex.magFilter = THREE.LinearFilter;
                disposables.push(sTex);
                sdoTexCache[wanted] = sTex;
                heroMat.uniforms.uSdoMap.value = sTex;
                heroMat.uniforms.uUseSdo.value = 0.88;
                setSdoStatus('live');
              };
              img.onerror = () => {
                if (isDisposed || myToken !== sdoLoadingToken) return;
                heroMat.uniforms.uUseSdo.value = 0;
                setSdoStatus('fallback');
              };
              img.src = opt.sdoUrl;
            }
          }
        }
      } else {
        const pMode = planetLayerRef.current;
        heroMat.uniforms.uLayerMode.value = pMode === 'radar' ? 1 : pMode === 'thermal' ? 2 : 0;
      }

      if (coronaMat && coronaMesh) {
        coronaMat.uniforms.uTime.value = t;
        coronaMesh.quaternion.copy(camera.quaternion);
      }
      if (prominenceMats.length > 0) {
        prominenceMats.forEach((m, i) => {
          m.opacity = 0.28 + 0.16 * Math.sin(t * 1.4 + i * 1.7);
        });
      }

      if (atmoMesh) atmoMesh.visible = showAtmoRef.current && planetLayerRef.current === 'visible';
      moonGroup.visible = showMoonsRef.current;
      stationGroup.visible = showMoonsRef.current;
      ambientParticles.points.visible = showParticlesRef.current;
      ambientParticles.update(t);
      // Keep The Sun uncontested with zero Gargantua/Wormhole distraction behind it
      interstellar.group.visible = cinemaFxRef.current && spec.id !== 'sun';
      interstellar.update(t, camera);

      let cmeFlashBoost = 0;
      if (cmeSystem) {
        const aimDir = latLonToUnitVec(cmeLatRef.current, cmeLonRef.current);
        cmeSystem.setAim(aimDir, cmeClassRef.current, cmeIntensityRef.current, !hudHiddenRef.current);
        const res = cmeSystem.update(t);
        cmeFlashBoost = res.flashBoost;
        if (res.activeCount !== lastCmeActiveReported) {
          lastCmeActiveReported = res.activeCount;
          setCmeActiveCount(res.activeCount);
        }
      }

      // Project bright solar limb / Sun center for subtle horizontal amber anamorphic lens flare
      const flareWorld = spec.id === 'sun' ? new THREE.Vector3(0, 0, 0) : sunDir.clone().multiplyScalar(spec.heroRadius * 1.38);
      const flareProj = flareWorld.project(camera);
      const flareInFront = flareProj.z < 1 && flareProj.z > -1;
      const fx = flareProj.x * 0.5 + 0.5;
      const fy = -flareProj.y * 0.5 + 0.5;
      const edgeFade = Math.min(fx, 1 - fx, fy, 1 - fy);
      const flareBase = flareInFront
        ? Math.max(0, Math.min(1, (edgeFade + 0.32) * (spec.id === 'sun' ? 0.36 : 0.65)))
        : 0;
      cinemaRef.current?.updateFlare(fx, fy, Math.min(1, flareBase + cmeFlashBoost * 0.55));

      for (const me of moonEntries) {
        me.angle += dt * me.speed * 0.55;
        me.mesh.position.set(Math.cos(me.angle) * me.orbitR, 0, Math.sin(me.angle) * me.orbitR);
        me.mesh.rotation.y += dt * 0.4;
        if (me.plume) {
          me.plume.points.visible = showParticlesRef.current;
          me.plume.update(t);
        }
        if (me.smoke) {
          me.smoke.group.visible = showParticlesRef.current;
          me.smoke.update(t);
        }
      }

      if (presetTokenRef.current !== lastPresetToken) {
        lastPresetToken = presetTokenRef.current;
        isTransitioning = true;
      }

      if (isTransitioning) {
        const pose = getPresetPose(presetRef.current);
        camera.position.lerp(pose.pos, Math.min(1, dt * 4.2));
        controls.target.lerp(pose.target, Math.min(1, dt * 5.0));
        camera.lookAt(controls.target);
        if (camera.position.distanceTo(pose.pos) < 0.04) {
          isTransitioning = false;
        }
      } else {
        controls.update();
      }

      const bypassGrade = !cinemaFxRef.current || planetLayerRef.current !== 'visible';
      composer.render(qualityRef.current, bypassGrade);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      isDisposed = true;
      fireCmeRef.current = null;
      clearCmeRef.current = null;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onUserDrag);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      composer.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [galleryOpen, planetId, spec]);

  const atmosphereTotal = useMemo(() => spec.atmosphere.reduce((s, g) => s + g.pct, 0) || 100, [spec]);

  if (galleryOpen) {
    return (
      <section className="max-w-[1340px] mx-auto px-6 md:px-10 py-12 md:py-16 animate-fade-up">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 pb-8 border-b border-[#E6ECF2]/10">
          <div>
            <p className="text-[11px] font-mono-tabular uppercase tracking-[0.14em] text-[#E5A038]">
              Solar System Catalog / 9 Dedicated 3D Worlds
            </p>
            <h1 className="mt-2 font-display font-bold text-5xl md:text-6xl leading-[0.94] text-[#E6ECF2]">
              Sun &amp; Planets
            </h1>
            <p className="mt-3 text-[15px] text-[#9AA7B6] max-w-xl">
              Open any world for its own dedicated interactive 3D shader stage, orbiting moons, deep-space station or Earth Bio-Dome, atmospheric breakdown, and D3 internal core cutaway.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSolarLive}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-xs font-bold tracking-[0.1em] uppercase cursor-pointer self-start md:self-auto"
          >
            Open Live Solar System
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[#E6ECF2]/10 border border-[#E6ECF2]/10">
          {SOLAR_WORLDS.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => {
                onSelectPlanet(w.id);
                setGalleryOpen(false);
              }}
              className="group p-7 bg-[#080C12] hover:bg-[#0D131B] text-left transition-colors flex flex-col justify-between gap-7 cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#7B8A9B]">
                    {w.orderIndex === 0 ? 'STAR' : `0${w.orderIndex}`} · {w.id === 'sun' ? '0.00 AU' : `${w.orbitAU.toFixed(2)} AU`}
                  </span>
                  <span
                    className="w-8 h-8 rounded-full border border-[#E6ECF2]/20 shrink-0 shadow-[inset_-6px_-6px_12px_rgba(0,0,0,0.65)]"
                    style={{
                      background: `radial-gradient(circle at 32% 32%, #FFFFFF44, ${w.accentHex} 55%, #090C11 100%)`,
                    }}
                  />
                </div>
                <h2 className="mt-5 font-display text-4xl leading-none text-[#E6ECF2] group-hover:text-[#E5A038] transition-colors">
                  {w.name}
                </h2>
                <p className="mt-1 text-[11px] font-mono-tabular text-[#E5A038]">{w.classification}</p>
                <p className="mt-3 text-sm leading-relaxed text-[#9AA7B6]">{w.tagline}</p>
              </div>
              <div className="pt-4 border-t border-[#E6ECF2]/10 flex items-center justify-between text-[11px] font-mono-tabular text-[#7B8A9B]">
                <span>{w.radiusKm.toLocaleString()} km · {w.moonCount} moons</span>
                <span className="text-[#E6ECF2] group-hover:text-[#E5A038] inline-flex items-center gap-1">
                  Enter 3D
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    );
  }

  return (
    <div className="bg-[#05070A] animate-fade-up">
      {/* FULL-BLEED 3D HERO STAGE */}
      <section className="relative w-full h-[calc(100vh-3.5rem)] min-h-[560px] max-h-[860px] bg-[#040609] border-b border-[#E6ECF2]/10 overflow-hidden select-none">
        <div ref={mountRef} className="w-full h-full" />

        {/* Interstellar 70mm Anamorphic Flare, Film Grain & Radial Vignette */}
        <CinemaOverlay ref={cinemaRef} enabled={cinemaFx} />

        {/* Corner Identity & Navigation */}
        {!hudHidden && (
          <div className="pointer-events-none absolute top-6 left-6 md:left-9 z-10 max-w-md">
            <div className="pointer-events-auto flex items-center gap-3 text-[11px] font-mono-tabular uppercase tracking-[0.12em]">
              <button
                type="button"
                onClick={() => setGalleryOpen(true)}
                className="inline-flex items-center gap-1 text-[#9AA7B6] hover:text-[#E5A038] cursor-pointer"
              >
                <Grid2x2 className="w-3 h-3" />
                All 9 Worlds
              </button>
              <span className="text-[#4A5563]">/</span>
              <span className="text-[#E5A038]">{spec.designation}</span>
            </div>
            <h1 className="mt-2 font-display font-bold text-5xl sm:text-6xl leading-[0.9] text-[#E6ECF2]">
              {spec.name}
            </h1>
            <p className="mt-2 text-xs font-mono-tabular text-[#9AA7B6] max-w-[40ch]">
              {spec.classification} · Click surface to fire ripple / shockwave
            </p>
          </div>
        )}

        {/* Right Top Compact Key Readouts + Sun CME Shockwave Trigger Console */}
        {!hudHidden && (
          <div className="pointer-events-none absolute top-6 right-6 md:right-9 z-10 flex flex-col items-end gap-2 text-right font-mono-tabular text-[11px]">
            <div className="hidden lg:block text-[#E6ECF2]">
              {spec.id === 'sun' ? 'G2V STAR' : `${spec.orbitAU.toFixed(2)} AU`} · {spec.radiusKm.toLocaleString()} KM
            </div>
            <div className="hidden lg:block text-[#9AA7B6]">
              GRAVITY {spec.gravityMs2} · {spec.meanTempC}
            </div>
            <div className="hidden lg:block text-[#E5A038] text-[10px] uppercase tracking-wider mt-0.5">
              ← → Switch World · Drag Orbit · H Hide HUD
            </div>

            {spec.id === 'sun' && (() => {
              const effective = getEffectiveCmeMetrics(cmeClass, cmeIntensity);
              return (
                <div className="pointer-events-auto mt-2 w-[264px] sm:w-[286px] bg-[#070B10]/94 border border-[#E5A038]/35 p-3 text-left">
                  <div className="flex items-center justify-between gap-2 text-[9px] uppercase tracking-[0.12em]">
                    <span className="text-[#E5A038] font-medium">CME Shockwave Studio</span>
                    <span className={cmeActiveCount > 0 ? 'text-[#E5A038]' : 'text-[#6F7F91]'}>
                      {cmeActiveCount > 0 ? `${cmeActiveCount} Active` : 'Standby'}
                    </span>
                  </div>

                  {/* Flare Class Presets */}
                  <div className="mt-2.5 grid grid-cols-3 gap-1">
                    {(['C', 'M', 'X'] as CmeClass[]).map((cls) => {
                      const info = CME_SPECS[cls];
                      const selected = cmeClass === cls;
                      return (
                        <button
                          key={cls}
                          type="button"
                          onClick={() => {
                            setCmeClass(cls);
                            setCmeIntensity(1.0);
                          }}
                          className={`px-1.5 py-1.5 border text-center uppercase tracking-wider cursor-pointer transition-colors ${
                            selected
                              ? cls === 'X'
                                ? 'border-[#E85016] bg-[#E85016]/20 text-[#FFE6A8]'
                                : 'border-[#E5A038] bg-[#E5A038]/16 text-[#E5A038]'
                              : 'border-[#E6ECF2]/14 text-[#A8B5C4] hover:border-[#E5A038]/60 hover:text-[#E6ECF2]'
                          }`}
                        >
                          <div className="text-[10px] font-semibold">{cls}-Class</div>
                          <div className="text-[8px] text-[#7B8A9B]">{info.speedKms} km/s</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Live Intensity Slider */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[9px] uppercase tracking-wider">
                      <span className="text-[#9AA7B6]">Intensity</span>
                      <span className="text-[#E5A038]">
                        {cmeIntensity.toFixed(2)}× · {effective.speedKms} km/s · ETA {effective.etaHours}h
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.25}
                      max={2.5}
                      step={0.05}
                      value={cmeIntensity}
                      onChange={(e) => setCmeIntensity(parseFloat(e.target.value))}
                      aria-label="CME Intensity"
                      className="mt-1.5 w-full h-1 bg-[#E6ECF2]/18 accent-[#E5A038] cursor-pointer"
                    />
                    <div className="mt-0.5 flex justify-between text-[8px] text-[#6F7F91]">
                      <span>0.25× Minor</span>
                      <span>{effective.tierLabel}</span>
                      <span>2.50× Halo</span>
                    </div>
                  </div>

                  {/* Direction Presets */}
                  <div className="mt-3 pt-2.5 border-t border-[#E6ECF2]/10">
                    <div className="flex items-center justify-between text-[9px] uppercase tracking-wider mb-1.5">
                      <span className="text-[#9AA7B6]">Launch Direction</span>
                      <span className="text-[#E6ECF2]">
                        {Math.abs(cmeLat)}°{cmeLat >= 0 ? 'N' : 'S'} {Math.abs(cmeLon)}°{cmeLon >= 0 ? 'E' : 'W'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {CME_DIRECTION_PRESETS.map((dp) => {
                        const active = cmeDirPreset === dp.id;
                        return (
                          <button
                            key={dp.id}
                            type="button"
                            onClick={() => {
                              setCmeLat(dp.latDeg);
                              setCmeLon(dp.lonDeg);
                              setCmeDirPreset(dp.id);
                            }}
                            className={`px-1 py-1 border text-[8.5px] uppercase tracking-wider whitespace-nowrap cursor-pointer transition-colors ${
                              active
                                ? 'border-[#E5A038]/65 text-[#E5A038] bg-[#E5A038]/12'
                                : 'border-[#E6ECF2]/12 text-[#8E9CAD] hover:text-[#E6ECF2]'
                            }`}
                          >
                            {dp.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Fine Heliographic Aim Sliders */}
                    <div className="mt-2 grid grid-cols-2 gap-2 text-[8.5px] text-[#8E9CAD]">
                      <label className="flex flex-col gap-0.5">
                        <span className="uppercase tracking-wider">Lat {cmeLat}°</span>
                        <input
                          type="range"
                          min={-80}
                          max={80}
                          step={2}
                          value={cmeLat}
                          onChange={(e) => {
                            setCmeLat(parseInt(e.target.value, 10));
                            setCmeDirPreset('custom');
                          }}
                          className="w-full h-1 bg-[#E6ECF2]/18 accent-[#E5A038] cursor-pointer"
                        />
                      </label>
                      <label className="flex flex-col gap-0.5">
                        <span className="uppercase tracking-wider">Lon {cmeLon}°</span>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={2}
                          value={cmeLon}
                          onChange={(e) => {
                            setCmeLon(parseInt(e.target.value, 10));
                            setCmeDirPreset('custom');
                          }}
                          className="w-full h-1 bg-[#E6ECF2]/18 accent-[#E5A038] cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Launch Action Row */}
                  <div className="mt-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fireCmeRef.current?.(cmeClass, undefined, cmeIntensity)}
                      className="flex-1 px-2.5 py-1.5 border border-[#E5A038] bg-[#E5A038]/18 hover:bg-[#E5A038]/28 text-[#FFE6A8] text-[10px] font-semibold uppercase tracking-[0.12em] cursor-pointer transition-colors"
                    >
                      Launch CME
                    </button>
                    {cmeActiveCount > 0 && (
                      <button
                        type="button"
                        onClick={() => clearCmeRef.current?.()}
                        className="px-2.5 py-1.5 border border-[#E6ECF2]/16 text-[#9AA7B6] hover:text-[#E6ECF2] text-[10px] uppercase tracking-wider cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <div className="mt-2 pt-2 border-t border-[#E6ECF2]/10 text-[9px] text-[#8E9CAD] leading-snug">
                    {lastCme
                      ? `Last: ${lastCme.cls} (${lastCme.intensity.toFixed(2)}×) · ${lastCme.coord} · ${lastCme.speedKms} km/s · ETA ${lastCme.etaHours}h`
                      : 'Click anywhere on the Sun or press Launch CME to fire from the reticle.'}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Bottom World Switcher & Camera Preset Rail */}
        {!hudHidden && (
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 w-[calc(100%-2rem)] max-w-[1160px] flex flex-col gap-2">
            {/* 9-World Direct Ribbon */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 justify-start md:justify-center">
              <button
                type="button"
                onClick={() => onSelectPlanet(prevWorld.id)}
                title={`Previous: ${prevWorld.name}`}
                className="p-1.5 bg-[#070B10]/90 border border-[#E6ECF2]/14 text-[#9AA7B6] hover:text-[#E6ECF2] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              {SOLAR_WORLDS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onSelectPlanet(w.id)}
                  className={`px-2.5 py-1 text-[10px] font-mono-tabular uppercase tracking-wider border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    w.id === planetId
                      ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-semibold'
                      : 'bg-[#070B10]/90 border-[#E6ECF2]/14 text-[#9AA7B6] hover:border-[#E5A038]/60 hover:text-[#E6ECF2]'
                  }`}
                >
                  {w.id === 'sun' ? 'Sun' : w.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onSelectPlanet(nextWorld.id)}
                title={`Next: ${nextWorld.name}`}
                className="p-1.5 bg-[#070B10]/90 border border-[#E6ECF2]/14 text-[#9AA7B6] hover:text-[#E6ECF2] cursor-pointer shrink-0"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Camera Presets + Layer Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#070B10]/94 border border-[#E6ECF2]/12 text-[10px] font-mono-tabular">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[#6B7A8C] uppercase mr-1">
                  <Compass className="w-3 h-3" />
                  Cam
                </span>
                {(
                  [
                    ['overview', 'Overview'],
                    ['station', spec.stationKind === 'bio-dome' ? 'Bio-Dome' : 'Station'],
                    ['polar', spec.hasRings ? 'Polar / Rings' : 'Polar'],
                    ['terminator', 'Terminator'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => applyPreset(id)}
                    className={`px-2 py-1 border uppercase tracking-wider cursor-pointer transition-colors ${
                      preset === id
                        ? 'border-[#E5A038] text-[#E5A038] bg-[#E5A038]/10'
                        : 'border-[#E6ECF2]/12 text-[#8E9CAD] hover:text-[#E6ECF2]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <span className="h-3 w-px bg-[#E6ECF2]/15 mx-1 hidden sm:inline-block" aria-hidden="true" />
                {spec.id === 'sun'
                  ? SUN_LAYER_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSunLayer(opt.id)}
                        title={`${opt.label} (${opt.wavelength})`}
                        className={`px-2 py-1 border uppercase tracking-wider cursor-pointer transition-colors ${
                          sunLayer === opt.id
                            ? 'border-[#E5A038] text-[#E5A038] bg-[#E5A038]/12'
                            : 'border-[#E6ECF2]/12 text-[#8E9CAD] hover:text-[#E6ECF2]'
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    ))
                  : PLANET_LAYER_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPlanetLayer(opt.id)}
                        title={opt.desc}
                        className={`px-2 py-1 border uppercase tracking-wider cursor-pointer transition-colors ${
                          planetLayer === opt.id
                            ? 'border-[#E5A038] text-[#E5A038] bg-[#E5A038]/12'
                            : 'border-[#E6ECF2]/12 text-[#8E9CAD] hover:text-[#E6ECF2]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                {spec.id === 'sun' && sunLayer !== 'photosphere' && sdoStatus !== 'idle' && (
                  <span
                    className={`text-[9px] uppercase tracking-wider ml-1 ${
                      sdoStatus === 'live'
                        ? 'text-[#E5A038]'
                        : sdoStatus === 'loading'
                        ? 'text-[#E5A038]'
                        : 'text-[#8E9CAD]'
                    }`}
                  >
                    {sdoStatus === 'live' ? 'Live SDO' : sdoStatus === 'loading' ? 'Loading…' : 'NASA Fallback'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {spec.id !== 'sun' && (
                  <button
                    type="button"
                    onClick={() => setShowAtmo((v) => !v)}
                    className={`px-2 py-1 border uppercase tracking-wider cursor-pointer ${
                      showAtmo ? 'border-[#E5A038]/55 text-[#E5A038]' : 'border-[#E6ECF2]/12 text-[#6B7A8C]'
                    }`}
                  >
                    Atmo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowMoons((v) => !v)}
                  className={`px-2 py-1 border uppercase tracking-wider cursor-pointer ${
                    showMoons ? 'border-[#E5A038]/55 text-[#E5A038]' : 'border-[#E6ECF2]/12 text-[#6B7A8C]'
                  }`}
                >
                  Moons &amp; Craft
                </button>
                <button
                  type="button"
                  onClick={() => setShowParticles((v) => !v)}
                  className={`px-2 py-1 border uppercase tracking-wider cursor-pointer ${
                    showParticles ? 'border-[#E5A038]/55 text-[#E5A038]' : 'border-[#E6ECF2]/12 text-[#6B7A8C]'
                  }`}
                >
                  Particles
                </button>
                <button
                  type="button"
                  onClick={() => setCinemaFx((v) => !v)}
                  className={`px-2 py-1 border uppercase tracking-wider cursor-pointer ${
                    cinemaFx ? 'border-[#E5A038]/70 text-[#E5A038] bg-[#E5A038]/10' : 'border-[#E6ECF2]/12 text-[#6B7A8C]'
                  }`}
                >
                  Cinema FX
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setQuality((q) => (q === 'auto' ? 'cinema' : q === 'cinema' ? 'fast' : 'auto'))
                  }
                  title="Cycle HDR bloom quality (Auto adapts to GPU)"
                  className={`px-2 py-1 border uppercase tracking-wider cursor-pointer ${
                    quality === 'cinema'
                      ? 'border-[#E5A038]/70 text-[#E5A038] bg-[#E5A038]/10'
                      : quality === 'auto'
                      ? 'border-[#E5A038]/55 text-[#E5A038]'
                      : 'border-[#E6ECF2]/12 text-[#8E9CAD]'
                  }`}
                >
                  Q: {quality}
                </button>
                <button
                  type="button"
                  onClick={() => setHudHidden(true)}
                  title="Hide HUD (H)"
                  className="p-1 border border-[#E6ECF2]/12 text-[#9AA7B6] hover:text-[#E6ECF2] cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {hudHidden && (
          <button
            type="button"
            onClick={() => setHudHidden(false)}
            className="absolute bottom-5 right-6 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#070B10]/92 border border-[#E5A038]/50 text-[#E5A038] text-[10px] font-mono-tabular uppercase tracking-wider cursor-pointer"
          >
            <Eye className="w-3 h-3" />
            Show HUD (H)
          </button>
        )}
      </section>

      {/* BELOW-FOLD SCIENTIFIC DOSSIER */}
      <section className="max-w-[1340px] mx-auto px-6 md:px-10 py-14 md:py-20 space-y-16">
        {/* Editorial Intro + Orbital Spec Ledger */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pb-14 border-b border-[#E6ECF2]/10">
          <div className="lg:col-span-7">
            <p className="text-[11px] font-mono-tabular uppercase tracking-[0.14em] text-[#E5A038]">
              Planetary Dossier · {spec.designation}
            </p>
            <h2 className="mt-2 font-display text-4xl md:text-5xl text-[#E6ECF2] leading-[0.96]">
              {spec.tagline}
            </h2>
            <p className="mt-4 text-[16px] leading-relaxed text-[#A8B5C4] max-w-2xl">
              {spec.description}
            </p>
            <div className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-[11px] font-mono-tabular text-[#7B8A9B]">
              {spec.realismTags.map((tag, i) => (
                <React.Fragment key={tag}>
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <span className="text-[#C8D4E2]">{tag}</span>
                </React.Fragment>
              ))}
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenSolarLive}
                className="text-xs font-mono-tabular uppercase tracking-wider text-[#E5A038] border-b border-[#E5A038]/50 hover:border-[#E5A038] pb-0.5 cursor-pointer"
              >
                View in Live Solar System →
              </button>
              {spec.id === 'sun' && (
                <button
                  type="button"
                  onClick={onOpenSolarSat}
                  className="text-xs font-mono-tabular uppercase tracking-wider text-[#E5A038] border-b border-[#E5A038]/50 hover:border-[#E5A038] pb-0.5 cursor-pointer"
                >
                  Open Live NASA Solar SAT →
                </button>
              )}
            </div>
          </div>

          <dl className="lg:col-span-5 grid grid-cols-2 gap-x-6 gap-y-5 font-mono-tabular border-t lg:border-t-0 lg:border-l border-[#E6ECF2]/10 pt-6 lg:pt-0 lg:pl-8">
            {[
              ['Orbital Period', spec.orbitalPeriod],
              ['Rotation / Day', spec.dayLength],
              ['Surface Gravity', spec.gravityMs2],
              ['Escape Velocity', spec.escapeVelocityKms],
              ['Temperature Range', spec.tempRangeC],
              ['Estimated Mass', spec.massLabel],
              ['Axial Tilt', `${spec.axialTiltDeg}°`],
              ['Confirmed Moons', String(spec.moonCount)],
            ].map(([label, val]) => (
              <div key={label}>
                <dt className="text-[10px] uppercase tracking-wider text-[#6E7F91]">{label}</dt>
                <dd className="mt-1 text-sm text-[#E6ECF2]">{val}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Internal Cutaway (D3) + Atmospheric Composition */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 pb-14 border-b border-[#E6ECF2]/10">
          <div className="lg:col-span-7">
            <p className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#E5A038] mb-2">
              Internal Structure / D3 Radial Cross-Section
            </p>
            <h3 className="font-display text-3xl text-[#E6ECF2] mb-6">Planetary Core Layers</h3>
            <InteriorCutawayChart spec={spec} />
          </div>

          <div className="lg:col-span-5">
            <p className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#E5A038] mb-2">
              Spectral Composition
            </p>
            <h3 className="font-display text-3xl text-[#E6ECF2] mb-6">
              {spec.id === 'sun' ? 'Photosphere Chemistry' : 'Atmosphere Mix'}
            </h3>
            <div className="space-y-4">
              {spec.atmosphere.map((g) => (
                <div key={g.gas}>
                  <div className="flex items-baseline justify-between text-xs font-mono-tabular mb-1.5">
                    <span className="text-[#E6ECF2]">
                      {g.gas} <span className="text-[#6F7F91]">({g.formula})</span>
                    </span>
                    <span className="text-[#E5A038]">{g.pct.toFixed(g.pct < 1 ? 2 : 1)}%</span>
                  </div>
                  <div className="h-2 bg-[#121820] overflow-hidden">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${Math.max(2, (g.pct / atmosphereTotal) * 100)}%`,
                        backgroundColor: g.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-8 pt-6 border-t border-[#E6ECF2]/10">
              <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#E5A038]">
                Orbiting Hardware Dressed in 3D
              </div>
              <div className="mt-1 font-display text-2xl text-[#E6ECF2]">{spec.stationName}</div>
              <p className="mt-1 text-xs text-[#9AA7B6] leading-relaxed">{spec.stationNote}</p>
            </div>
          </div>
        </div>

        {/* Notable Moons + Active Missions */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-6">
            <h3 className="font-display text-3xl text-[#E6ECF2] mb-5">
              {spec.moons.length > 0 ? 'Rendered Moons & Plumes' : 'Key Surface & Orbital Notes'}
            </h3>
            <div className="divide-y divide-[#E6ECF2]/10 border-t border-b border-[#E6ECF2]/10">
              {spec.moons.length > 0
                ? spec.moons.map((m) => (
                    <div key={m.name} className="py-4 flex items-start gap-4">
                      <span
                        className="mt-1 w-4 h-4 rounded-full shrink-0 border border-[#E6ECF2]/20"
                        style={{ backgroundColor: m.color }}
                      />
                      <div>
                        <div className="flex items-baseline gap-2.5">
                          <span className="font-display text-2xl leading-none text-[#E6ECF2]">{m.name}</span>
                          <span className="text-[10px] font-mono-tabular uppercase text-[#E5A038]">{m.kind}</span>
                        </div>
                        <p className="mt-1 text-xs text-[#9AA7B6] leading-relaxed">{m.note}</p>
                      </div>
                    </div>
                  ))
                : spec.highlights.map((h) => (
                    <div key={h} className="py-4 text-sm text-[#A8B5C4] leading-relaxed">
                      {h}
                    </div>
                  ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <h3 className="font-display text-3xl text-[#E6ECF2] mb-5">Spacecraft &amp; Missions</h3>
            <div className="divide-y divide-[#E6ECF2]/10 border-t border-b border-[#E6ECF2]/10">
              {spec.missions.map((ms) => (
                <div key={ms.name} className="py-4 flex items-start justify-between gap-4">
                  <div>
                    <div className="font-display text-2xl leading-none text-[#E6ECF2]">{ms.name}</div>
                    <p className="mt-1 text-xs text-[#9AA7B6] leading-relaxed">{ms.note}</p>
                  </div>
                  <div className="text-right font-mono-tabular text-[10px] shrink-0">
                    <div className={ms.status === 'Active' ? 'text-[#E5A038]' : 'text-[#E5A038]'}>{ms.status}</div>
                    <div className="text-[#6F7F91] mt-0.5">{ms.agency}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
