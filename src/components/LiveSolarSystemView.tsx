import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ArrowUpRight, ChevronDown, ChevronUp, Crosshair, Eye, EyeOff, Pause, Play, RotateCcw, Sparkles, Wind } from 'lucide-react';
import { PlanetId, PlanetSpec, SOLAR_WORLD_MAP, SOLAR_WORLDS } from '../data/solarSystem';
import {
  COMMON_WORLD_VERTEX,
  NASA_PLANET_FRAGMENT,
  PLANET_ATMO_FRAGMENT,
  PLANET_ATMO_VERTEX,
  PLANET_RING_FRAGMENT,
  PLANET_RING_VERTEX,
  SDF_RETICLE_FRAGMENT,
  SDF_RETICLE_VERTEX,
  SUN_GOD_RAYS_FRAGMENT,
  SUN_GOD_RAYS_VERTEX,
  SUN_SURFACE_FRAGMENT,
} from '../utils/solarShaders';
import { NASA_PLANET_MAPS, NASA_SUN_MAP_URL } from '../data/nasaMaps';
import {
  createDeepSpaceStarfield,
  createInstancedRockBelt,
  createInterstellarBackdrop,
} from '../utils/solarAssets';
import {
  createSolarWindSystem,
  WIND_SPEED_PRESETS,
  WindSpeedPreset,
} from '../utils/solarWind';
import { CinemaOverlay, CinemaOverlayHandle } from './CinemaOverlay';
import { createSolarComposer, SolarQuality } from '../utils/solarComposer';
import { audioSynth } from '../utils/audioSynth';

interface LiveSolarSystemViewProps {
  onOpenWorld: (planetId: PlanetId) => void;
  onOpenSolarSat: () => void;
  onOpenSolarFeed: () => void;
}

const SPEED_PRESETS = [0, 1, 5, 20, 50];
const WIND_PLANETS = SOLAR_WORLDS.filter((w) => w.id !== 'sun');
const DEFAULT_WIND_PLANETS: Partial<Record<PlanetId, boolean>> = WIND_PLANETS.reduce(
  (acc, w) => {
    acc[w.id] = true;
    return acc;
  },
  {} as Partial<Record<PlanetId, boolean>>
);

export const LiveSolarSystemView: React.FC<LiveSolarSystemViewProps> = ({
  onOpenWorld,
  onOpenSolarSat,
  onOpenSolarFeed,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const bracketRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [selectedId, setSelectedId] = useState<PlanetId | null>('saturn');
  const [speedMult, setSpeedMult] = useState<number>(1);
  const [paused, setPaused] = useState<boolean>(false);
  const [showOrbits, setShowOrbits] = useState<boolean>(true);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [showBelt, setShowBelt] = useState<boolean>(true);
  const [showWind, setShowWind] = useState<boolean>(true);
  const [showParkerSpiral, setShowParkerSpiral] = useState<boolean>(true);
  const [windPreset, setWindPreset] = useState<WindSpeedPreset>('nominal');
  const [windTargets, setWindTargets] = useState<Partial<Record<PlanetId, boolean>>>(DEFAULT_WIND_PLANETS);
  const [windDrawerOpen, setWindDrawerOpen] = useState<boolean>(true);
  const [cinemaFx, setCinemaFx] = useState<boolean>(true);
  const [quality, setQuality] = useState<SolarQuality>('auto');
  const [hudHidden, setHudHidden] = useState<boolean>(false);
  const [hoverInfo, setHoverInfo] = useState<{ name: string; sub: string; x: number; y: number } | null>(null);

  const cinemaRef = useRef<CinemaOverlayHandle>(null);
  const selectedRef = useRef<PlanetId | null>(selectedId);
  const speedRef = useRef<number>(speedMult);
  const pausedRef = useRef<boolean>(paused);
  const showOrbitsRef = useRef<boolean>(showOrbits);
  const showLabelsRef = useRef<boolean>(showLabels);
  const showBeltRef = useRef<boolean>(showBelt);
  const showWindRef = useRef<boolean>(showWind);
  const showParkerSpiralRef = useRef<boolean>(showParkerSpiral);
  const windPresetRef = useRef<WindSpeedPreset>(windPreset);
  const windTargetsRef = useRef<Partial<Record<PlanetId, boolean>>>(windTargets);
  const cinemaFxRef = useRef<boolean>(cinemaFx);
  const qualityRef = useRef<SolarQuality>(quality);
  const resetTokenRef = useRef<number>(0);

  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);
  useEffect(() => {
    speedRef.current = speedMult;
  }, [speedMult]);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    showOrbitsRef.current = showOrbits;
  }, [showOrbits]);
  useEffect(() => {
    showLabelsRef.current = showLabels;
  }, [showLabels]);
  useEffect(() => {
    showBeltRef.current = showBelt;
  }, [showBelt]);
  useEffect(() => {
    showWindRef.current = showWind;
  }, [showWind]);
  useEffect(() => {
    showParkerSpiralRef.current = showParkerSpiral;
  }, [showParkerSpiral]);
  useEffect(() => {
    windPresetRef.current = windPreset;
  }, [windPreset]);
  useEffect(() => {
    windTargetsRef.current = windTargets;
  }, [windTargets]);
  useEffect(() => {
    cinemaFxRef.current = cinemaFx;
  }, [cinemaFx]);
  useEffect(() => {
    qualityRef.current = quality;
  }, [quality]);

  // Keyboard shortcuts: Space pause/resume, R reset, H hide HUD
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (ev.code === 'Space') {
        ev.preventDefault();
        setPaused((p) => !p);
      } else if (ev.key.toLowerCase() === 'r') {
        setSelectedId(null);
        resetTokenRef.current += 1;
      } else if (ev.key.toLowerCase() === 'h') {
        setHudHidden((h) => !h);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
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
    renderer.setClearColor('#030508', 1);
    renderer.toneMapping = THREE.NoToneMapping;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 420);
    camera.position.set(16, 17, 31);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.6;
    controls.maxDistance = 88;
    controls.target.set(0, 0, 0);

    const composer = createSolarComposer(renderer, scene, camera, width, height, isSoftwareGl, 'orrery');

    // Lighting: warm central solar key + subtle starlight ambient bounce
    const sunPoint = new THREE.PointLight('#FFE8BD', 3.4, 120, 0.35);
    sunPoint.position.set(0, 0, 0);
    scene.add(sunPoint);
    const hemi = new THREE.HemisphereLight('#7AA6DC', '#1E1A16', 0.42);
    scene.add(hemi);

    const disposables: Array<{ dispose: () => void }> = [];
    const registerGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.push(g);
      return g;
    };
    const registerMat = <T extends THREE.Material>(m: T): T => {
      disposables.push(m);
      return m;
    };

    // Deep space Milky Way starfield
    const stars = createDeepSpaceStarfield(isSoftwareGl ? 1400 : 2800, 145);
    scene.add(stars.points);
    disposables.push(stars);

    // Interstellar Gargantua black hole & opposite-quadrant spherical wormhole lens (pushed clear of Sun)
    const interstellar = createInterstellarBackdrop({
      gargantuaPos: new THREE.Vector3(-58, 30, -86),
      gargantuaSize: 48,
      wormholePos: new THREE.Vector3(64, 24, -82),
      wormholeSize: 16,
      intensity: 0.78,
    });
    scene.add(interstellar.group);
    disposables.push(interstellar);

    // Asteroid belt (Mars–Jupiter) + Outer Kuiper belt ice shards
    const asteroidBelt = createInstancedRockBelt({
      count: isSoftwareGl ? 320 : 820,
      innerR: 12.6,
      outerR: 14.3,
      thickness: 0.9,
      minScale: 0.035,
      maxScale: 0.11,
      color: '#7E766E',
      roughness: 0.92,
    });
    scene.add(asteroidBelt.mesh);
    disposables.push(asteroidBelt);

    const kuiperBelt = createInstancedRockBelt({
      count: isSoftwareGl ? 240 : 620,
      innerR: 32.0,
      outerR: 38.5,
      thickness: 2.2,
      minScale: 0.04,
      maxScale: 0.14,
      color: '#7C98AD',
      roughness: 0.55,
    });
    scene.add(kuiperBelt.mesh);
    disposables.push(kuiperBelt);

    // GPU Parker spiral + 8 targeted corona-to-planet solar wind particle streams
    const solarWind = createSolarWindSystem(
      2.35,
      WIND_PLANETS.map((w) => ({ id: w.id, radius: w.orreryRadius, orbitR: w.orreryOrbitR })),
      isSoftwareGl
    );
    scene.add(solarWind.group);
    disposables.push(solarWind);
    const livePlanetPositions: Partial<Record<PlanetId, THREE.Vector3>> = {};

    // Habitable zone faint emerald reference band (0.95 – 1.37 AU mapped around Earth)
    const hzGeo = registerGeo(new THREE.RingGeometry(8.1, 10.2, 96));
    const hzMat = registerMat(
      new THREE.MeshBasicMaterial({
        color: '#E5A038',
        transparent: true,
        opacity: 0.045,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const hzRing = new THREE.Mesh(hzGeo, hzMat);
    hzRing.rotation.x = -Math.PI / 2;
    scene.add(hzRing);

    // Local NASA equirectangular texture loader (instant offline load + crisp anisotropy)
    const maxAniso = isSoftwareGl ? 1 : Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    const texLoader = new THREE.TextureLoader();
    const loadNasaTex = (url: string, isSrgb = true): THREE.Texture => {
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
    const earthDayTex = loadNasaTex('/textures/earth-blue-marble.jpg', true);
    const sunTex = loadNasaTex(NASA_SUN_MAP_URL, false);

    const orbitLines: THREE.Line[] = [];
    const hitMeshes: THREE.Mesh[] = [];

    interface BodyEntry {
      spec: PlanetSpec;
      pivot: THREE.Group;
      mesh: THREE.Mesh;
      ringMat?: THREE.ShaderMaterial;
      planetMat?: THREE.ShaderMaterial;
      trailLine?: THREE.Line;
      trailPos?: Float32Array;
      angle: number;
      worldPos: THREE.Vector3;
    }

    const bodies: BodyEntry[] = [];
    let sunMat: THREE.ShaderMaterial | null = null;
    let coronaPlane: THREE.Mesh | null = null;
    let coronaMat: THREE.ShaderMaterial | null = null;

    // Seed initial orbital angles across 360 deg so the system opens cinematically composed
    const initialAngles: Record<PlanetId, number> = {
      sun: 0,
      mercury: 0.6,
      venus: 2.35,
      earth: 0.92,
      mars: 3.45,
      jupiter: 5.2,
      saturn: 0.38,
      uranus: 4.15,
      neptune: 2.75,
    };

    // Real NASA texture bindings replace procedural noise for every world

    for (const spec of SOLAR_WORLDS) {
      const pivot = new THREE.Group();
      pivot.rotation.z = THREE.MathUtils.degToRad(spec.orbitInclinationDeg * 0.45);
      scene.add(pivot);

      const sphereGeo = registerGeo(new THREE.SphereGeometry(spec.orreryRadius, spec.id === 'sun' ? 48 : 32, spec.id === 'sun' ? 32 : 22));
      let mesh: THREE.Mesh;
      let planetMat: THREE.ShaderMaterial | undefined;
      let ringMat: THREE.ShaderMaterial | undefined;

      if (spec.id === 'sun') {
        sunMat = registerMat(
          new THREE.ShaderMaterial({
            vertexShader: COMMON_WORLD_VERTEX,
            fragmentShader: SUN_SURFACE_FRAGMENT,
            uniforms: {
              uMap: { value: sunTex },
              uSdoMap: { value: dummyTex },
              uUseSdo: { value: 0 },
              uLayerTint: { value: 0 },
              uTime: { value: 0 },
              uRipples: {
                value: [
                  new THREE.Vector4(0, 1, 0, -10),
                  new THREE.Vector4(0, 1, 0, -10),
                  new THREE.Vector4(0, 1, 0, -10),
                ],
              },
            },
          })
        );
        mesh = new THREE.Mesh(sphereGeo, sunMat);
        pivot.add(mesh);

        // Restrained dark-orange chromosphere limb glow (never veils sunspots)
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
                gl_FragColor = vec4(uColor * (0.7 + 0.35 * facing), clamp(rim * uIntensity, 0.0, 0.36));
              }
            `,
            uniforms: {
              uColor: { value: new THREE.Color('#D85814') },
              uIntensity: { value: 0.42 },
            },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.BackSide,
          })
        );
        const chromoMesh = new THREE.Mesh(sphereGeo, chromoMat);
        chromoMesh.scale.setScalar(1.07);
        pivot.add(chromoMesh);

        // Subdued ember corona halo preserving full readability of the solar disk
        coronaMat = registerMat(
          new THREE.ShaderMaterial({
            vertexShader: SUN_GOD_RAYS_VERTEX,
            fragmentShader: SUN_GOD_RAYS_FRAGMENT,
            uniforms: {
              uTime: { value: 0 },
              uColorInner: { value: new THREE.Color('#E87C22') },
              uColorOuter: { value: new THREE.Color('#7A2006') },
              uIntensity: { value: 0.34 },
            },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        coronaPlane = new THREE.Mesh(registerGeo(new THREE.PlaneGeometry(spec.orreryRadius * 3.55, spec.orreryRadius * 3.55)), coronaMat);
        pivot.add(coronaPlane);
      } else {
        // Orbit path hairline ellipse
        const orbitPts: THREE.Vector3[] = [];
        const segs = 128;
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          orbitPts.push(new THREE.Vector3(Math.cos(a) * spec.orreryOrbitR, 0, Math.sin(a) * spec.orreryOrbitR));
        }
        const orbitGeo = registerGeo(new THREE.BufferGeometry().setFromPoints(orbitPts));
        const orbitMat = registerMat(
          new THREE.LineBasicMaterial({
            color: spec.id === 'earth' ? '#E5A038' : '#5F7388',
            transparent: true,
            opacity: spec.id === 'earth' ? 0.38 : 0.22,
          })
        );
        const orbitLine = new THREE.Line(orbitGeo, orbitMat);
        pivot.add(orbitLine);
        orbitLines.push(orbitLine);

        if (spec.id === 'earth') {
          const eMat = registerMat(
            new THREE.MeshStandardMaterial({
              map: earthDayTex,
              roughness: 0.62,
              metalness: 0.08,
            })
          );
          mesh = new THREE.Mesh(sphereGeo, eMat);
        } else {
          const mapCfg = NASA_PLANET_MAPS[spec.id as Exclude<PlanetId, 'sun' | 'earth'>];
          const surfaceTex = loadNasaTex(mapCfg.mapUrl, false);
          const cloudTex = mapCfg.cloudUrl ? loadNasaTex(mapCfg.cloudUrl, false) : dummyTex;
          planetMat = registerMat(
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
                uSunDir: { value: new THREE.Vector3(-1, 0, 0) },
                uRipples: {
                  value: [
                    new THREE.Vector4(0, 1, 0, -10),
                    new THREE.Vector4(0, 1, 0, -10),
                    new THREE.Vector4(0, 1, 0, -10),
                  ],
                },
              },
            })
          );
          mesh = new THREE.Mesh(sphereGeo, planetMat);
        }

        mesh.rotation.z = THREE.MathUtils.degToRad(spec.axialTiltDeg);

        // Crisp subtle atmosphere rim for worlds with meaningful gas envelopes
        if (spec.atmosphereStrength > 0.3) {
          const atmoMat = registerMat(
            new THREE.ShaderMaterial({
              vertexShader: PLANET_ATMO_VERTEX,
              fragmentShader: PLANET_ATMO_FRAGMENT,
              uniforms: {
                uColor: { value: new THREE.Color(spec.atmosphereHex) },
                uSunDir: { value: new THREE.Vector3(-1, 0, 0) },
                uIntensity: { value: spec.atmosphereStrength * 0.72 },
              },
              transparent: true,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
              side: THREE.BackSide,
            })
          );
          const atmo = new THREE.Mesh(sphereGeo, atmoMat);
          atmo.scale.setScalar(1.12);
          mesh.add(atmo);
          mesh.userData.atmoMat = atmoMat;
        }

        // Shadow-receiving rings for Saturn & Uranus
        if (spec.hasRings && spec.ringInner && spec.ringOuter) {
          const rIn = spec.orreryRadius * spec.ringInner;
          const rOut = spec.orreryRadius * spec.ringOuter;
          const rGeo = registerGeo(new THREE.RingGeometry(rIn, rOut, 96));
          ringMat = registerMat(
            new THREE.ShaderMaterial({
              vertexShader: PLANET_RING_VERTEX,
              fragmentShader: PLANET_RING_FRAGMENT,
              uniforms: {
                uInner: { value: rIn },
                uOuter: { value: rOut },
                uPlanetRadius: { value: spec.orreryRadius },
                uPlanetCenter: { value: new THREE.Vector3() },
                uSunDir: { value: new THREE.Vector3(-1, 0, 0) },
                uTint: { value: new THREE.Color(spec.ringColor ?? '#E2D1A7') },
                uIsUranus: { value: spec.id === 'uranus' ? 1 : 0 },
              },
              transparent: true,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          const rMesh = new THREE.Mesh(rGeo, ringMat);
          rMesh.rotation.x = Math.PI / 2;
          mesh.add(rMesh);
        }

        // Velocity-aligned slipstream ribbon trail (per-object motion blur feel!)
        const trailSegs = 22;
        const trailPos = new Float32Array(trailSegs * 3);
        const trailGeo = registerGeo(new THREE.BufferGeometry());
        trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
        const trailMat = registerMat(
          new THREE.LineBasicMaterial({
            color: spec.accentHex,
            transparent: true,
            opacity: 0.48,
          })
        );
        const trailLine = new THREE.Line(trailGeo, trailMat);
        pivot.add(trailLine);

        pivot.add(mesh);

        // Generous invisible click target for effortless planet picking
        const hitGeo = registerGeo(new THREE.SphereGeometry(Math.max(spec.orreryRadius * 1.9, 0.72), 12, 10));
        const hitMat = registerMat(new THREE.MeshBasicMaterial({ visible: false }));
        const hit = new THREE.Mesh(hitGeo, hitMat);
        hit.userData.planetId = spec.id;
        mesh.add(hit);
        hitMeshes.push(hit);

        bodies.push({
          spec,
          pivot,
          mesh,
          ringMat,
          planetMat,
          trailLine,
          trailPos,
          angle: initialAngles[spec.id],
          worldPos: new THREE.Vector3(),
        });
        continue;
      }

      // Sun hit target
      const hitGeo = registerGeo(new THREE.SphereGeometry(spec.orreryRadius * 1.25, 14, 12));
      const hitMat = registerMat(new THREE.MeshBasicMaterial({ visible: false }));
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData.planetId = spec.id;
      mesh.add(hit);
      hitMeshes.push(hit);

      bodies.push({
        spec,
        pivot,
        mesh,
        angle: 0,
        worldPos: new THREE.Vector3(),
      });
    }

    // SDF 3D lock-on reticle billboard
    const sdfMat = registerMat(
      new THREE.ShaderMaterial({
        vertexShader: SDF_RETICLE_VERTEX,
        fragmentShader: SDF_RETICLE_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color('#E5A038') },
        },
        transparent: true,
        depthWrite: false,
        depthTest: false,
      })
    );
    const sdfReticle = new THREE.Mesh(registerGeo(new THREE.PlaneGeometry(1, 1)), sdfMat);
    sdfReticle.renderOrder = 20;
    scene.add(sdfReticle);

    // Raycasting for click lock-on & hover tooltip
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let isDragging = false;
    let lockActive = Boolean(selectedRef.current);

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      isDragging = false;
    };
    const onPointerMove = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6 && e.buttons > 0) {
        isDragging = true;
        lockActive = false;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0 && !isDragging) {
        const pid = hits[0].object.userData.planetId as PlanetId;
        const spec = SOLAR_WORLD_MAP[pid];
        renderer.domElement.style.cursor = 'pointer';
        setHoverInfo({
          name: spec.name,
          sub: spec.id === 'sun' ? 'G2V Star · Click to inspect' : `${spec.orbitAU.toFixed(2)} AU · Click to lock`,
          x: Math.min(rect.width - 190, Math.max(16, e.clientX - rect.left + 14)),
          y: Math.max(16, e.clientY - rect.top - 14),
        });
      } else {
        renderer.domElement.style.cursor = isDragging ? 'grabbing' : 'grab';
        setHoverInfo(null);
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (isDragging) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const pid = hits[0].object.userData.planetId as PlanetId;
        setSelectedId(pid);
        lockActive = true;
      }
    };
    const onWheel = () => {
      lockActive = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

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

    // Animation loop
    let rafId = 0;
    let simTime = 0;
    let lastNow = performance.now();
    let lastResetToken = resetTokenRef.current;
    let lastSelectedId: PlanetId | null = selectedRef.current;
    const sunDirTmp = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    const projVec = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const visualTime = now * 0.001;
      if (!pausedRef.current) {
        simTime += dt * speedRef.current;
      }

      if (resetTokenRef.current !== lastResetToken) {
        lastResetToken = resetTokenRef.current;
        lockActive = false;
        camera.position.set(16, 17, 31);
        controls.target.set(0, 0, 0);
      }
      if (selectedRef.current !== lastSelectedId) {
        lastSelectedId = selectedRef.current;
        lockActive = Boolean(lastSelectedId);
      }

      // Layer visibility sync
      orbitLines.forEach((l) => (l.visible = showOrbitsRef.current));
      hzRing.visible = showOrbitsRef.current;
      asteroidBelt.mesh.visible = showBeltRef.current;
      kuiperBelt.mesh.visible = showBeltRef.current;
      interstellar.group.visible = cinemaFxRef.current;
      interstellar.update(visualTime, camera);

      asteroidBelt.mesh.rotation.y = simTime * 0.012;
      kuiperBelt.mesh.rotation.y = simTime * 0.004;

      if (sunMat) sunMat.uniforms.uTime.value = visualTime;
      if (coronaMat && coronaPlane) {
        coronaMat.uniforms.uTime.value = visualTime;
        coronaPlane.quaternion.copy(camera.quaternion);
      }
      sdfMat.uniforms.uTime.value = visualTime;

      // Project Sun to screen space for dynamic amber anamorphic horizontal lens flare
      projVec.set(0, 0, 0).project(camera);
      const sunInFront = projVec.z < 1 && projVec.z > -1;
      const sxFlare = projVec.x * 0.5 + 0.5;
      const syFlare = -projVec.y * 0.5 + 0.5;
      const distFromEdge = Math.min(sxFlare, 1 - sxFlare, syFlare, 1 - syFlare);
      const flareVis = sunInFront ? Math.max(0, Math.min(1, (distFromEdge + 0.28) * 1.45)) * 0.42 : 0;
      cinemaRef.current?.updateFlare(sxFlare, syFlare, flareVis);

      const w = container.clientWidth || 1280;
      const h = container.clientHeight || 720;

      for (const b of bodies) {
        if (b.spec.id !== 'sun') {
          b.angle += (!pausedRef.current ? dt * b.spec.orbitSpeed * speedRef.current : 0) * 0.45;
          b.mesh.position.set(
            Math.cos(b.angle) * b.spec.orreryOrbitR,
            0,
            Math.sin(b.angle) * b.spec.orreryOrbitR
          );
          b.mesh.rotation.y += dt * b.spec.rotationSpeed * (pausedRef.current ? 0.15 : 1);

          // Velocity slipstream ribbon arc behind planet
          if (b.trailLine && b.trailPos) {
            const segs = b.trailPos.length / 3;
            const span = Math.min(0.68, 0.18 + speedRef.current * 0.012);
            for (let i = 0; i < segs; i++) {
              const a = b.angle - (i / (segs - 1)) * span;
              b.trailPos[i * 3] = Math.cos(a) * b.spec.orreryOrbitR;
              b.trailPos[i * 3 + 1] = 0;
              b.trailPos[i * 3 + 2] = Math.sin(a) * b.spec.orreryOrbitR;
            }
            (b.trailLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
            b.trailLine.visible = showOrbitsRef.current;
          }
        } else {
          b.mesh.rotation.y += dt * 0.04;
        }

        b.mesh.getWorldPosition(b.worldPos);
        if (b.spec.id !== 'sun') {
          livePlanetPositions[b.spec.id] = b.worldPos;
        }
        sunDirTmp.copy(b.worldPos).negate().normalize();
        if (b.planetMat) {
          b.planetMat.uniforms.uTime.value = visualTime;
          b.planetMat.uniforms.uSunDir.value.copy(sunDirTmp);
        }
        const atmoMat = b.mesh.userData.atmoMat as THREE.ShaderMaterial | undefined;
        if (atmoMat) {
          atmoMat.uniforms.uSunDir.value.copy(sunDirTmp);
        }
        if (b.ringMat) {
          b.ringMat.uniforms.uSunDir.value.copy(sunDirTmp);
          b.ringMat.uniforms.uPlanetCenter.value.copy(b.worldPos);
        }

        // Direct DOM projection for zero-rerender floating planet labels
        const lbl = labelRefs.current[b.spec.id];
        if (lbl) {
          if (!showLabelsRef.current) {
            lbl.style.opacity = '0';
          } else {
            projVec.copy(b.worldPos);
            projVec.y += b.spec.orreryRadius + 0.42;
            projVec.project(camera);
            if (projVec.z < 1 && projVec.x > -1.05 && projVec.x < 1.05 && projVec.y > -1.05 && projVec.y < 1.05) {
              const sx = (projVec.x * 0.5 + 0.5) * w;
              const sy = (-projVec.y * 0.5 + 0.5) * h;
              lbl.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
              lbl.style.opacity = b.spec.id === selectedRef.current ? '1' : '0.8';
            } else {
              lbl.style.opacity = '0';
            }
          }
        }
      }

      // Advance GPU Parker spiral + targeted corona-to-planet solar wind streams
      solarWind.update(
        dt,
        visualTime,
        {
          masterEnabled: showWindRef.current,
          parkerEnabled: showParkerSpiralRef.current,
          preset: windPresetRef.current,
          planetEnabled: windTargetsRef.current,
        },
        livePlanetPositions
      );

      // Smooth Lock-On Camera Tracking (skip controls.update() during active chase!)
      const activeEntry = selectedRef.current
        ? bodies.find((b) => b.spec.id === selectedRef.current) ?? null
        : null;

      if (activeEntry) {
        sdfReticle.visible = true;
        sdfReticle.position.copy(activeEntry.worldPos);
        sdfReticle.quaternion.copy(camera.quaternion);
        const sSize = Math.max(activeEntry.spec.orreryRadius * 3.1, 1.4);
        sdfReticle.scale.set(sSize, sSize, 1);

        if (lockActive) {
          const offsetScale = Math.max(activeEntry.spec.orreryRadius * 5.2, 4.2);
          desiredTarget.copy(activeEntry.worldPos);
          const radial = activeEntry.spec.id === 'sun'
            ? new THREE.Vector3(0.4, 0.35, 0.85).normalize()
            : activeEntry.spec.id === 'uranus'
            ? new THREE.Vector3(0.86, 0.32, 0.42).normalize()
            : activeEntry.worldPos.clone().normalize().add(new THREE.Vector3(0.2, 0.48, 0.35)).normalize();
          desiredCamPos.copy(activeEntry.worldPos).addScaledVector(radial, offsetScale);
          const chaseDist = camera.position.distanceTo(desiredCamPos);
          camera.position.lerp(desiredCamPos, Math.min(1, dt * 3.8));
          controls.target.lerp(desiredTarget, Math.min(1, dt * 5.2));
          camera.lookAt(controls.target);

          // Subtle cinematic FOV kick + roll banking proportional to orbital lock-on velocity
          const kick01 = Math.min(1, chaseDist / 26);
          const nextFov = THREE.MathUtils.lerp(camera.fov, 44 + kick01 * 6.5, Math.min(1, dt * 4.5));
          if (Math.abs(nextFov - camera.fov) > 0.04) {
            camera.fov = nextFov;
            camera.updateProjectionMatrix();
          }
          if (kick01 > 0.02) {
            camera.rotateZ(Math.sin(visualTime * 0.8) * kick01 * 0.032);
          }
        } else {
          const nextFov = THREE.MathUtils.lerp(camera.fov, 44, Math.min(1, dt * 4.5));
          if (Math.abs(nextFov - camera.fov) > 0.04) {
            camera.fov = nextFov;
            camera.updateProjectionMatrix();
          }
          controls.update();
        }

        // Screen-space amber targeting bracket
        if (bracketRef.current) {
          projVec.copy(activeEntry.worldPos).project(camera);
          if (projVec.z < 1) {
            const sx = (projVec.x * 0.5 + 0.5) * w;
            const sy = (-projVec.y * 0.5 + 0.5) * h;
            bracketRef.current.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%)`;
            bracketRef.current.style.opacity = '1';
          } else {
            bracketRef.current.style.opacity = '0';
          }
        }
      } else {
        sdfReticle.visible = false;
        const nextFov = THREE.MathUtils.lerp(camera.fov, 44, Math.min(1, dt * 4.0));
        if (Math.abs(nextFov - camera.fov) > 0.04) {
          camera.fov = nextFov;
          camera.updateProjectionMatrix();
        }
        if (bracketRef.current) bracketRef.current.style.opacity = '0';
        controls.update();
      }

      composer.render(qualityRef.current, !cinemaFxRef.current);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      controls.dispose();
      composer.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, []);

  const selectedSpec = selectedId ? SOLAR_WORLD_MAP[selectedId] : null;

  return (
    <section className="relative w-full h-[calc(100vh-3.5rem)] min-h-[600px] max-h-[960px] bg-[#030508] overflow-hidden select-none">
      {/* Unobstructed full-bleed 60 FPS WebGL canvas */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Interstellar 70mm Anamorphic Flare, Film Grain & Radial Vignette */}
      <CinemaOverlay ref={cinemaRef} enabled={cinemaFx} />

      {/* Direct-DOM Projected Body Labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-[5]">
        {SOLAR_WORLDS.map((w) => (
          <div
            key={w.id}
            ref={(el) => {
              labelRefs.current[w.id] = el;
            }}
            style={{ opacity: 0 }}
            className="absolute top-0 left-0 will-change-transform transition-opacity duration-150"
          >
            <span
              className={`font-mono-tabular text-[10px] uppercase tracking-[0.12em] whitespace-nowrap drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] ${
                selectedId === w.id ? 'text-[#E5A038] font-medium' : 'text-[#C8D4E2]'
              }`}
            >
              {w.id === 'sun' ? 'SOL' : w.name}
            </span>
          </div>
        ))}
      </div>

      {/* Zero-rerender Phosphor-Green Lock-On Bracket */}
      <div
        ref={bracketRef}
        style={{ opacity: 0 }}
        className="pointer-events-none absolute top-0 left-0 z-[6] w-16 h-16 will-change-transform"
        aria-hidden="true"
      >
        <span className="absolute top-0 left-0 w-3 h-3 border-t border-l border-[#E5A038]" />
        <span className="absolute top-0 right-0 w-3 h-3 border-t border-r border-[#E5A038]" />
        <span className="absolute bottom-0 left-0 w-3 h-3 border-b border-l border-[#E5A038]" />
        <span className="absolute bottom-0 right-0 w-3 h-3 border-b border-r border-[#E5A038]" />
      </div>

      {/* Hover Tooltip */}
      {hoverInfo && (
        <div
          className="pointer-events-none absolute z-20 px-2.5 py-1.5 bg-[#070B10]/95 border border-[#E5A038]/50 text-[11px] font-mono-tabular whitespace-nowrap"
          style={{ left: hoverInfo.x, top: hoverInfo.y }}
        >
          <div className="text-[#E6ECF2] font-medium">{hoverInfo.name}</div>
          <div className="text-[#E5A038] text-[10px]">{hoverInfo.sub}</div>
        </div>
      )}

      {/* Corner Editorial Title */}
      {!hudHidden && (
        <div className="pointer-events-none absolute top-6 left-6 md:left-9 z-10 max-w-sm">
          <p className="text-[11px] font-mono-tabular uppercase tracking-[0.14em] text-[#E5A038]">
            MERIDIAN // HELIOCENTRIC DECK
          </p>
          <h1 className="mt-1.5 font-display font-bold text-4xl sm:text-5xl leading-[0.94] text-[#E6ECF2]">
            Live Solar System
          </h1>
          <p className="mt-2 text-xs font-mono-tabular text-[#9AA7B6] hidden sm:block">
            Drag to orbit · Scroll to zoom · Click any world to lock on &amp; enter its 3D page
          </p>
          <div className="pointer-events-auto mt-3 flex flex-wrap items-center gap-3 text-[11px] font-mono-tabular">
            <button
              type="button"
              onClick={onOpenSolarSat}
              className="text-[#E5A038] hover:text-[#F2B455] uppercase tracking-wider cursor-pointer"
            >
              Solar SAT →
            </button>
            <button
              type="button"
              onClick={onOpenSolarFeed}
              className="text-[#9AA7B6] hover:text-[#E5A038] uppercase tracking-wider cursor-pointer"
            >
              Solar Feed →
            </button>
          </div>
        </div>
      )}

      {/* Slim Right-Side Locked Target Readout */}
      {!hudHidden && selectedSpec && (
        <aside className="absolute top-6 right-6 md:right-9 z-10 w-[264px] sm:w-[288px] bg-[#070B10]/94 border border-[#E6ECF2]/14 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular uppercase tracking-[0.12em] text-[#E5A038]">
                <Crosshair className="w-3 h-3" />
                <span>{selectedSpec.designation}</span>
              </div>
              <h2 className="mt-1 font-display text-3xl leading-none text-[#E6ECF2]">
                {selectedSpec.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-label="Unlock target"
              className="text-[10px] font-mono-tabular uppercase text-[#7B8A9B] hover:text-[#E6ECF2] cursor-pointer"
            >
              Unlock
            </button>
          </div>

          <p className="mt-2 text-xs text-[#9AA7B6] leading-relaxed">{selectedSpec.tagline}</p>

          <dl className="mt-3 pt-3 border-t border-[#E6ECF2]/10 grid grid-cols-2 gap-y-2 gap-x-3 text-[11px] font-mono-tabular">
            <div>
              <dt className="text-[#6F7F91] uppercase text-[9px]">Distance</dt>
              <dd className="text-[#E6ECF2]">{selectedSpec.id === 'sun' ? '0.00 AU' : `${selectedSpec.orbitAU.toFixed(2)} AU`}</dd>
            </div>
            <div>
              <dt className="text-[#6F7F91] uppercase text-[9px]">Radius</dt>
              <dd className="text-[#E6ECF2]">{selectedSpec.radiusKm.toLocaleString()} km</dd>
            </div>
            <div>
              <dt className="text-[#6F7F91] uppercase text-[9px]">Day</dt>
              <dd className="text-[#E6ECF2] truncate">{selectedSpec.dayLength}</dd>
            </div>
            <div>
              <dt className="text-[#6F7F91] uppercase text-[9px]">Moons</dt>
              <dd className="text-[#E6ECF2]">{selectedSpec.moonCount}</dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() => onOpenWorld(selectedSpec.id)}
            className="mt-4 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-xs font-bold tracking-[0.1em] uppercase transition-colors cursor-pointer"
          >
            Open World Page
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </aside>
      )}

      {/* Bottom Compact Control Dock */}
      {!hudHidden && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 w-[calc(100%-2rem)] max-w-[1100px] flex flex-col gap-2">
          {/* Quick Planet Jump Ribbon */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 justify-start md:justify-center">
            {SOLAR_WORLDS.map((w) => {
              const active = selectedId === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setSelectedId(w.id)}
                  className={`px-2.5 py-1 text-[10px] font-mono-tabular uppercase tracking-wider border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-semibold'
                      : 'bg-[#070B10]/90 border-[#E6ECF2]/14 text-[#9AA7B6] hover:border-[#E5A038]/60 hover:text-[#E6ECF2]'
                  }`}
                >
                  {w.id === 'sun' ? 'Sun' : w.name}
                </button>
              );
            })}
          </div>

          {/* Collapsible Solar Wind Stream & Speed Controls Drawer */}
          {windDrawerOpen && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#070B10]/94 border border-[#E5A038]/28 text-[10px] font-mono-tabular">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[#E5A038] uppercase tracking-wider mr-1 whitespace-nowrap">
                  <Wind className="w-3 h-3" />
                  Solar Wind
                </span>
                <span className="text-[#8E9CAD] whitespace-nowrap mr-1">
                  {WIND_SPEED_PRESETS[windPreset].speedKms} km/s
                </span>
                {(Object.keys(WIND_SPEED_PRESETS) as WindSpeedPreset[]).map((pid) => {
                  const p = WIND_SPEED_PRESETS[pid];
                  const active = windPreset === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => {
                        audioSynth.playTick();
                        setShowWind(true);
                        setWindPreset(pid);
                      }}
                      className={`px-2 py-0.5 border uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? pid === 'storm'
                            ? 'border-[#E85016] text-[#FFEBC2] bg-[#E85016]/20'
                            : 'border-[#E5A038] text-[#E5A038] bg-[#E5A038]/14'
                          : 'border-[#E6ECF2]/12 text-[#7B8A9B] hover:text-[#E6ECF2]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setShowWind(true);
                    setShowParkerSpiral((v) => !v);
                  }}
                  className={`px-2 py-0.5 border uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    showWind && showParkerSpiral
                      ? 'border-[#E5A038]/60 text-[#E5A038] bg-[#E5A038]/10'
                      : 'border-[#E6ECF2]/12 text-[#6B7A8C] hover:text-[#E6ECF2]'
                  }`}
                >
                  Parker Spiral
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {WIND_PLANETS.map((w) => {
                  const on = showWind && Boolean(windTargets[w.id]);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        setShowWind(true);
                        setWindTargets((prev) => ({ ...prev, [w.id]: !prev[w.id] }));
                      }}
                      className={`px-1.5 py-0.5 border uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        on
                          ? 'border-[#E5A038]/65 text-[#F5C66E] bg-[#E5A038]/12'
                          : 'border-[#E6ECF2]/10 text-[#6B7A8C] hover:text-[#E6ECF2]'
                      }`}
                    >
                      {w.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setShowWind(true);
                    setShowParkerSpiral(true);
                    setWindTargets(DEFAULT_WIND_PLANETS);
                  }}
                  className="px-1.5 py-0.5 border border-[#E6ECF2]/14 text-[#9AA7B6] hover:text-[#E6ECF2] uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer ml-1"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowParkerSpiral(false);
                    setWindTargets({});
                  }}
                  className="px-1.5 py-0.5 border border-[#E6ECF2]/14 text-[#9AA7B6] hover:text-[#E6ECF2] uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
                >
                  None
                </button>
              </div>
            </div>
          )}

          {/* Time & Layer Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#070B10]/94 border border-[#E6ECF2]/12 text-[10px] font-mono-tabular">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#E6ECF2]/16 hover:border-[#E5A038] text-[#E6ECF2] cursor-pointer"
              >
                {paused ? <Play className="w-3 h-3 text-[#E5A038]" /> : <Pause className="w-3 h-3 text-[#E5A038]" />}
                <span>{paused ? 'Play' : 'Pause'}</span>
              </button>
              <div className="flex items-center gap-1">
                {SPEED_PRESETS.filter((s) => s > 0).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setPaused(false);
                      setSpeedMult(s);
                    }}
                    className={`px-2 py-1 border cursor-pointer transition-colors ${
                      !paused && speedMult === s
                        ? 'border-[#E5A038] text-[#E5A038] bg-[#E5A038]/10'
                        : 'border-[#E6ECF2]/10 text-[#7B8A9B] hover:text-[#E6ECF2]'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: 'Orbits', on: showOrbits, toggle: () => setShowOrbits((v) => !v) },
                { label: 'Labels', on: showLabels, toggle: () => setShowLabels((v) => !v) },
                { label: 'Belts', on: showBelt, toggle: () => setShowBelt((v) => !v) },
                { label: 'Wind', on: showWind, toggle: () => setShowWind((v) => !v) },
                { label: 'Cinema FX', on: cinemaFx, toggle: () => setCinemaFx((v) => !v) },
              ].map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={t.toggle}
                  className={`px-2 py-1 border uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    t.on
                      ? 'border-[#E5A038]/55 text-[#E5A038] bg-[#E5A038]/10'
                      : 'border-[#E6ECF2]/10 text-[#6B7A8C] hover:text-[#E6ECF2]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setWindDrawerOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 border uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  windDrawerOpen
                    ? 'border-[#E5A038]/65 text-[#E5A038] bg-[#E5A038]/12'
                    : 'border-[#E6ECF2]/12 text-[#8E9CAD] hover:text-[#E6ECF2]'
                }`}
              >
                <span>
                  Streams {WIND_PLANETS.filter((w) => showWind && windTargets[w.id]).length}/{WIND_PLANETS.length}
                </span>
                {windDrawerOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  setQuality((q) => (q === 'auto' ? 'cinema' : q === 'cinema' ? 'fast' : 'auto'))
                }
                title="Cycle HDR bloom quality (Auto adapts to GPU)"
                className={`px-2 py-1 border uppercase tracking-wider cursor-pointer transition-colors ${
                  quality === 'cinema'
                    ? 'border-[#E5A038]/70 text-[#E5A038] bg-[#E5A038]/10'
                    : quality === 'auto'
                    ? 'border-[#E5A038]/55 text-[#E5A038] bg-[#E5A038]/10'
                    : 'border-[#E6ECF2]/12 text-[#8E9CAD] hover:text-[#E6ECF2]'
                }`}
              >
                Q: {quality}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  resetTokenRef.current += 1;
                }}
                title="Reset camera (R)"
                className="p-1 border border-[#E6ECF2]/12 text-[#9AA7B6] hover:text-[#E6ECF2] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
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

      {/* Restore HUD pill when hidden */}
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
  );
};

export { Sparkles };
