import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  Crosshair,
  EyeOff,
  Globe2,
  Grid,
  HelpCircle,
  Map as MapIcon,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sun,
  Video,
  X,
} from 'lucide-react';
import { CountryProfile, EventCategory, GlobalEvent } from '../types';
import { COUNTRIES, EVENT_LAYERS, LAYER_MAP } from '../data/events';
import {
  buildAllCountryBordersGeometry,
  buildCountryHighlightGeometry,
  buildGraticuleGeometry,
  computeSunDirection,
  createFallbackSolidTexture,
  createProceduralDayFallback,
  latLngToVector3,
  NASA_TEXTURE_URLS,
  vector3ToLatLng,
} from '../utils/earthTextures';
import {
  createBrushedTitaniumPBR,
  createContactShadowTexture,
  createOceanFlowMapTexture,
  createSoftSmokeTexture,
  createSolarArrayPBR,
  createThermalFoilPBR,
  disposePBRSet,
} from '../utils/earthPbrAssets';
import {
  ATMO_FRAGMENT_SHADER,
  ATMO_VERTEX_SHADER,
  PLANET_EARTH_FRAGMENT_SHADER,
  PLANET_EARTH_VERTEX_SHADER,
  STARFIELD_FRAGMENT_SHADER,
  STARFIELD_VERTEX_SHADER,
  VOL_CLOUD_FRAGMENT_SHADER,
  VOL_CLOUD_VERTEX_SHADER,
} from '../utils/earthShaders';
import {
  createPlanetaryAssemblies,
  ORBITAL_CRAFT_CATALOG,
} from '../utils/earthAssemblies';
import { VISION_MODE_META, VisionMode } from './CommandPalette';
import { CinemaOverlay, CinemaOverlayHandle } from './CinemaOverlay';
import { createSolarComposer } from '../utils/solarComposer';
import { createEarthEnhancements } from '../utils/earthEnhancements';
import { audioSynth } from '../utils/audioSynth';
import {
  ButtonToProgress,
  GlidingTabs,
  HoldToDeleteButton,
  MenuFromButton,
  SkeletonHandoff,
  ToggleSquash,
} from './MotionPrimitives';

export interface GlobeCameraPin {
  id: string;
  label: string;
  city: string;
  country: string;
  kind: string;
  lat: number;
  lng: number;
}

export interface TourHotspot {
  id: string;
  name: string;
  region: string;
  note: string;
  lat: number;
  lng: number;
  distance: number;
  zoom2D: number;
}

export const GLOBAL_TOUR_HOTSPOTS: TourHotspot[] = [
  { id: 'tokyo', name: 'Tokyo Bay Corridor', region: 'Japan', note: 'Mega-city micro-clusters & Pacific shipping lane', lat: 35.65, lng: 139.75, distance: 1.72, zoom2D: 10 },
  { id: 'suez', name: 'Suez Maritime Choke', region: 'Egypt', note: 'Global vessel traffic connecting Med & Red Sea', lat: 30.58, lng: 32.34, distance: 1.76, zoom2D: 9 },
  { id: 'reykjanes', name: 'Reykjanes Ridge Vent', region: 'Iceland', note: 'Active volcanic plume & heat shimmer', lat: 63.88, lng: -22.43, distance: 1.72, zoom2D: 10 },
  { id: 'amazon', name: 'Amazon Canopy Basin', region: 'Brazil', note: 'Instanced biome canopy with solar translucency', lat: -3.2, lng: -61.5, distance: 1.95, zoom2D: 7 },
  { id: 'malacca', name: 'Strait of Malacca', region: 'Singapore', note: 'Highest-density maritime transit corridor', lat: 1.32, lng: 103.85, distance: 1.78, zoom2D: 10 },
  { id: 'dogger', name: 'Dogger Bank Offshore', region: 'North Sea', note: 'Animated offshore wind array & wave shelves', lat: 54.9, lng: 2.3, distance: 1.70, zoom2D: 9 },
  { id: 'svalbard', name: 'Svalbard Polar Station', region: 'Norway', note: 'Arctic satellite downlink dishes & aurora oval', lat: 78.22, lng: 15.63, distance: 1.82, zoom2D: 10 },
  { id: 'nyc', name: 'New York Metro Corridor', region: 'United States', note: 'Trans-Atlantic air & sea terminus', lat: 40.71, lng: -74.01, distance: 1.74, zoom2D: 11 },
];

interface EarthGlobeProps {
  mode?: 'intelligence' | 'cctv';
  events: GlobalEvent[];
  cameraPins?: GlobeCameraPin[];
  selectedCameraId?: string | null;
  onSelectCameraPin?: (pin: GlobeCameraPin) => void;
  activeLayers: Record<EventCategory, boolean>;
  onToggleLayer: (cat: EventCategory) => void;
  selectedEvent: GlobalEvent | null;
  selectedCountry: CountryProfile | null;
  onSelectEvent: (evt: GlobalEvent) => void;
  onSelectCountry: (country: CountryProfile) => void;
  onResetView: () => void;
  focusTarget: { lat: number; lng: number; distance: number; token: number } | null;
  highlightCountryName?: string | null;
  compactDock?: boolean;
  fullViewport?: boolean;
  onEnter2DMap?: (
    center: { lat: number; lng: number; zoom: number },
    label?: string,
    fromAutoZoom?: boolean
  ) => void;
  visionMode?: VisionMode;
  onSetVisionMode?: (mode: VisionMode) => void;
  lockedCraftId?: string | null;
  onLockCraft?: (craftId: string | null) => void;
  tourActive?: boolean;
  onToggleTour?: (next?: boolean) => void;
  onOpenPalette?: () => void;
}

const GLOBE_RADIUS = 1.0;
const TOUR_DWELL_SECONDS = 7.5;
const HANDOFF_DIST = 1.44;
const GAUGE_START_ALT_KM = 4200;

// Reusable module-scoped math helpers (zero per-frame GC allocation)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _spinAxis = new THREE.Vector3(0, 1, 0);
const _qDelta = new THREE.Quaternion();
const _prevCamPos = new THREE.Vector3();
const _camVel = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _sunVec = new THREE.Vector3();
const _craftPos = new THREE.Vector3();
const _craftProj = new THREE.Vector3();
const _chaseGoal = new THREE.Vector3();
const _chaseLook = new THREE.Vector3();
const _nadirDir = new THREE.Vector3();

const detectSoftwareWebGL = (): boolean => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
};

function findNearestCountry(lat: number, lng: number): CountryProfile {
  let best = COUNTRIES[0];
  let bestScore = Infinity;
  for (const c of COUNTRIES) {
    const dLat = c.lat - lat;
    let dLng = c.lng - lng;
    if (dLng > 180) dLng -= 360;
    if (dLng < -180) dLng += 360;
    const score = dLat * dLat + dLng * dLng * Math.cos((lat * Math.PI) / 180);
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

function formatCoord(lat: number, lng: number): string {
  const latStr = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}`;
  const lngStr = `${Math.abs(lng).toFixed(2)}°${lng >= 0 ? 'E' : 'W'}`;
  return `${latStr}  ${lngStr}`;
}

function formatSolarHour(h: number): string {
  const wrapped = ((h % 24) + 24) % 24;
  const hh = Math.floor(wrapped);
  const mm = Math.floor((wrapped - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} UTC`;
}

export const EarthGlobe: React.FC<EarthGlobeProps> = ({
  mode = 'intelligence',
  events,
  cameraPins = [],
  selectedCameraId = null,
  onSelectCameraPin,
  activeLayers,
  onToggleLayer,
  selectedEvent,
  selectedCountry,
  onSelectEvent,
  onSelectCountry,
  onResetView,
  focusTarget,
  highlightCountryName = null,
  compactDock = false,
  fullViewport = false,
  onEnter2DMap,
  visionMode: visionModeProp,
  onSetVisionMode,
  lockedCraftId: lockedCraftProp,
  onLockCraft,
  tourActive: tourActiveProp,
  onToggleTour,
  onOpenPalette,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const bracketRef = useRef<HTMLDivElement>(null);
  const bracketCoordRef = useRef<HTMLSpanElement>(null);
  const tourProgressRef = useRef<HTMLDivElement>(null);
  const cinemaRef = useRef<CinemaOverlayHandle>(null);

  const [webglError, setWebglError] = useState(false);
  const [globeReady, setGlobeReady] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(false);
  const [showBorders, setShowBorders] = useState(true);
  const [showClouds, setShowClouds] = useState(true);
  const [showRays, setShowRays] = useState(true);
  const [showRelief, setShowRelief] = useState(true);
  const [showStations, setShowStations] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [showOrbits, setShowOrbits] = useState(true);
  const [useLiveUtc, setUseLiveUtc] = useState(false);
  const [solarHour, setSolarHour] = useState(16.25);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [oceanPing, setOceanPing] = useState<string | null>(null);

  // Support both controlled (from App.tsx) and standalone (e.g. CCTV globe) usage
  const [internalVision, setInternalVision] = useState<VisionMode>(0);
  const [internalLock, setInternalLock] = useState<string | null>(null);
  const [internalTour, setInternalTour] = useState(false);
  const [tourIndex, setTourIndex] = useState(0);
  const [tourPaused, setTourPaused] = useState(false);

  const visionMode = visionModeProp ?? internalVision;
  const lockedCraftId = lockedCraftProp !== undefined ? lockedCraftProp : internalLock;
  const tourActive = tourActiveProp ?? internalTour;

  const setVisionMode = (m: VisionMode) => {
    if (onSetVisionMode) onSetVisionMode(m);
    else setInternalVision(m);
  };
  const setLockedCraft = (id: string | null) => {
    if (onLockCraft) onLockCraft(id);
    else setInternalLock(id);
  };
  const setTourState = (next?: boolean) => {
    if (onToggleTour) onToggleTour(next);
    else setInternalTour((p) => (next !== undefined ? next : !p));
  };

  const [cursorCoord, setCursorCoord] = useState<string>('24.00°N  18.00°E');
  const [camAltKm, setCamAltKm] = useState<number>(11150);
  const [fpsReadout, setFpsReadout] = useState<number>(60);
  const [utcNow, setUtcNow] = useState<string>(() => new Date().toISOString().slice(11, 19));

  const [hoveredLabel, setHoveredLabel] = useState<{
    text: string;
    sub: string;
    color: string;
    x: number;
    y: number;
  } | null>(null);

  const modeRef = useRef(mode);
  const eventsRef = useRef(events);
  const cameraPinsRef = useRef(cameraPins);
  const selectedCameraIdRef = useRef(selectedCameraId);
  const activeLayersRef = useRef(activeLayers);
  const onSelectEventRef = useRef(onSelectEvent);
  const onSelectCameraPinRef = useRef(onSelectCameraPin);
  const onSelectCountryRef = useRef(onSelectCountry);
  const onEnter2DMapRef = useRef(onEnter2DMap);
  const onResetViewRef = useRef(onResetView);
  const setVisionModeRef = useRef(setVisionMode);
  const setLockedCraftRef = useRef(setLockedCraft);
  const setTourStateRef = useRef(setTourState);

  const selectedEventIdRef = useRef<string | null>(null);
  const selectedEventRef = useRef<GlobalEvent | null>(null);
  const activeHighlightRef = useRef<string | null>(null);

  const showBordersRef = useRef(showBorders);
  const showCloudsRef = useRef(showClouds);
  const showRaysRef = useRef(showRays);
  const showReliefRef = useRef(showRelief);
  const showStationsRef = useRef(showStations);
  const showGridRef = useRef(showGrid);
  const showOrbitsRef = useRef(showOrbits);
  const useLiveUtcRef = useRef(useLiveUtc);
  const solarHourRef = useRef(solarHour);
  const visionModeRef = useRef<VisionMode>(visionMode);
  const lockedCraftIdRef = useRef<string | null>(lockedCraftId);
  const tourActiveRef = useRef<boolean>(tourActive);
  const tourIndexRef = useRef<number>(tourIndex);
  const tourPausedRef = useRef<boolean>(tourPaused);
  const tourTimerRef = useRef<number>(0);

  const cameraGoalRef = useRef<{ lat: number; lng: number; distance: number } | null>(null);
  const syncMarkersRef = useRef<(() => void) | null>(null);
  const refreshHighlightRef = useRef<((name: string | null) => void) | null>(null);
  const syncLayerFlagsRef = useRef<(() => void) | null>(null);
  const syncVisionRef = useRef<(() => void) | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const erodeRef = useRef<(() => void) | null>(null);
  const rebuildWfcRef = useRef<(() => void) | null>(null);

  modeRef.current = mode;
  eventsRef.current = events;
  cameraPinsRef.current = cameraPins;
  selectedCameraIdRef.current = selectedCameraId;
  activeLayersRef.current = activeLayers;
  onSelectEventRef.current = onSelectEvent;
  onSelectCameraPinRef.current = onSelectCameraPin;
  onSelectCountryRef.current = onSelectCountry;
  onEnter2DMapRef.current = onEnter2DMap;
  onResetViewRef.current = onResetView;
  setVisionModeRef.current = setVisionMode;
  setLockedCraftRef.current = setLockedCraft;
  setTourStateRef.current = setTourState;
  selectedEventIdRef.current = selectedEvent?.id ?? null;
  selectedEventRef.current = selectedEvent;
  activeHighlightRef.current = highlightCountryName ?? selectedCountry?.name ?? null;
  showBordersRef.current = showBorders;
  showCloudsRef.current = showClouds;
  showRaysRef.current = showRays;
  showReliefRef.current = showRelief;
  showStationsRef.current = showStations;
  showGridRef.current = showGrid;
  showOrbitsRef.current = showOrbits;
  useLiveUtcRef.current = useLiveUtc;
  solarHourRef.current = solarHour;
  visionModeRef.current = visionMode;
  lockedCraftIdRef.current = lockedCraftId;
  tourActiveRef.current = tourActive;
  tourIndexRef.current = tourIndex;
  tourPausedRef.current = tourPaused;

  // Auto-dismiss ocean ping badge
  useEffect(() => {
    if (!oceanPing) return;
    const t = window.setTimeout(() => setOceanPing(null), 2600);
    return () => window.clearTimeout(t);
  }, [oceanPing]);

  // Live UTC clock readout
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      setUtcNow(now.toISOString().slice(11, 19));
      if (useLiveUtcRef.current) {
        const dec = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
        setSolarHour(dec);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (focusTarget) {
      cameraGoalRef.current = {
        lat: focusTarget.lat,
        lng: focusTarget.lng,
        distance: focusTarget.distance,
      };
      if (lockedCraftIdRef.current) setLockedCraftRef.current(null);
      if (tourActiveRef.current) setTourStateRef.current(false);
    } else {
      cameraGoalRef.current = null;
    }
  }, [focusTarget]);

  // Trigger camera flight when tour starts or hotspot index changes
  useEffect(() => {
    if (!tourActive || mode !== 'intelligence') return;
    const spot = GLOBAL_TOUR_HOTSPOTS[tourIndex % GLOBAL_TOUR_HOTSPOTS.length];
    tourTimerRef.current = 0;
    if (tourProgressRef.current) tourProgressRef.current.style.transform = 'scaleX(0)';
    setTourPaused(false);
    if (controlsRef.current) controlsRef.current.autoRotate = false;
    if (lockedCraftIdRef.current) setLockedCraftRef.current(null);
    cameraGoalRef.current = { lat: spot.lat, lng: spot.lng, distance: spot.distance };
  }, [tourActive, tourIndex, mode]);

  useEffect(() => {
    syncMarkersRef.current?.();
  }, [activeLayers, events, selectedEvent, mode, cameraPins, selectedCameraId]);

  useEffect(() => {
    refreshHighlightRef.current?.(highlightCountryName ?? selectedCountry?.name ?? null);
  }, [highlightCountryName, selectedCountry]);

  useEffect(() => {
    syncLayerFlagsRef.current?.();
  }, [showBorders, showClouds, showGrid, showOrbits]);

  useEffect(() => {
    syncVisionRef.current?.();
  }, [visionMode]);

  // Keyboard shortcuts strictly scoped to Intelligence globe
  useEffect(() => {
    if (mode !== 'intelligence') return;
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;

      const k = ev.key.toLowerCase();
      if (k === 'v') {
        ev.preventDefault();
        setVisionModeRef.current(((visionModeRef.current + 1) % 4) as VisionMode);
      } else if (k === 'l') {
        ev.preventDefault();
        if (tourActiveRef.current) setTourStateRef.current(false);
        setLockedCraftRef.current(lockedCraftIdRef.current ? null : 'iss-meridian');
      } else if (k === 't') {
        ev.preventDefault();
        if (!tourActiveRef.current && lockedCraftIdRef.current) setLockedCraftRef.current(null);
        setTourStateRef.current();
      } else if (k === 'm' && onEnter2DMapRef.current && cameraRef.current) {
        ev.preventDefault();
        const { lat, lng } = vector3ToLatLng(cameraRef.current.position);
        onEnter2DMapRef.current({ lat, lng, zoom: 8 });
      } else if (k === 'r') {
        ev.preventDefault();
        setLockedCraftRef.current(null);
        setTourStateRef.current(false);
        onResetViewRef.current();
      } else if (k === 'h') {
        ev.preventDefault();
        setHudHidden((p) => !p);
      } else if (k === ' ') {
        ev.preventDefault();
        if (tourActiveRef.current) {
          setTourPaused((p) => !p);
        } else if (controlsRef.current) {
          controlsRef.current.autoRotate = !controlsRef.current.autoRotate;
        }
      } else if (ev.key === '?') {
        ev.preventDefault();
        setShortcutsOpen((p) => !p);
      } else if (ev.key === 'Escape') {
        if (shortcutsOpen) setShortcutsOpen(false);
        else if (lockedCraftIdRef.current) setLockedCraftRef.current(null);
        else if (tourActiveRef.current) setTourStateRef.current(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, shortcutsOpen]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const isIntelligence = modeRef.current === 'intelligence';
    const enableShadows = isIntelligence && !isSoftwareGl;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError(true);
      return;
    }

    // Inline ACES-like filmic + sRGB inside planet shader -> direct NoToneMapping avoids double-tonemap!
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.setClearColor(0x05070a, 1);
    renderer.shadowMap.enabled = enableShadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const handleContextRestored = () => setWebglError(false);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();

    // Lightweight Image-Based Lighting (IBL) for spacecraft metals & clearcoat solar arrays
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.04, 140);
    latLngToVector3(24, 18, 2.75, camera.position);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const composer = createSolarComposer(renderer, scene, camera, width, height, isSoftwareGl, 'earth');

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.075;
    controls.enablePan = false;
    controls.minDistance = 1.32;
    controls.maxDistance = 4.6;
    controls.rotateSpeed = 0.58;
    controls.zoomSpeed = 0.92;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 0.14;
    controlsRef.current = controls;

    let userInteractedAt = 0;
    let handoffFired = false;
    let lastWheelZoomIn = 0;

    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
      controls.autoRotate = false;
      userInteractedAt = performance.now();
      if (lockedCraftIdRef.current) setLockedCraftRef.current(null);
      if (tourActiveRef.current) setTourStateRef.current(false);
    });

    const onWheel = (ev: WheelEvent) => {
      if (ev.deltaY < 0) {
        lastWheelZoomIn = performance.now();
        userInteractedAt = performance.now();
      }
    };
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const initialSun = computeSunDirection(solarHourRef.current, new THREE.Vector3());

    // Clean Global Illumination fill + single lightweight 512px solar shadow caster (ZERO CSM lag!)
    const hemiLight = new THREE.HemisphereLight('#7CA8E0', '#101824', 0.72);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#FFF3E0', 2.5);
    sunLight.position.copy(initialSun).multiplyScalar(6);
    if (enableShadows) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(512, 512);
      sunLight.shadow.camera.near = 1.0;
      sunLight.shadow.camera.far = 12.0;
      const d = 1.55;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);

    // === PROCEDURAL PBR ASSETS (zero 404s, offline safe) ===
    const flowMapTex = createOceanFlowMapTexture(256);
    const titaniumPBR = createBrushedTitaniumPBR(256, Math.min(8, maxAniso));
    const solarPBR = createSolarArrayPBR(256, Math.min(8, maxAniso));
    const foilPBR = createThermalFoilPBR(128, Math.min(8, maxAniso));
    const contactShadowTex = createContactShadowTexture(128);
    const smokeTex = createSoftSmokeTexture(128);

    // Instant fallback textures so Earth renders immediately with zero blank flash
    const dayFallback = createProceduralDayFallback();
    const nightFallback = createFallbackSolidTexture('#000000');
    const bumpFallback = createFallbackSolidTexture('#808080');
    const waterFallback = createFallbackSolidTexture('#404040');
    const cloudFallback = createFallbackSolidTexture('#000000');
    const loadedTextures: THREE.Texture[] = [];

    // Cached offscreen water-mask pixels for instant smart ocean vs. land click detection
    let waterMaskPixels: Uint8ClampedArray | null = null;
    const WATER_W = 256;
    const WATER_H = 128;

    const sampleIsOcean = (uv: THREE.Vector2): boolean => {
      if (!waterMaskPixels) return false;
      const x = Math.max(0, Math.min(WATER_W - 1, Math.floor(uv.x * (WATER_W - 1))));
      const y = Math.max(0, Math.min(WATER_H - 1, Math.floor((1 - uv.y) * (WATER_H - 1))));
      return waterMaskPixels[(y * WATER_W + x) * 4] > 128;
    };

    // Interactive Ocean Ripple Simulation ring buffer (4 spherical impulses)
    const ripples: THREE.Vector4[] = [
      new THREE.Vector4(0, 1, 0, -100),
      new THREE.Vector4(0, 1, 0, -100),
      new THREE.Vector4(0, 1, 0, -100),
      new THREE.Vector4(0, 1, 0, -100),
    ];
    let nextRippleSlot = 0;

    // === 1. 60 FPS SINGLE-PASS PLANET EARTH SPHERE ===
    const earthGeo = new THREE.SphereGeometry(
      GLOBE_RADIUS,
      isSoftwareGl ? 64 : isIntelligence ? 96 : 72,
      isSoftwareGl ? 48 : isIntelligence ? 72 : 54
    );
    const earthMat = new THREE.ShaderMaterial({
      uniforms: {
        uDayMap: { value: dayFallback },
        uNightMap: { value: nightFallback },
        uBumpMap: { value: bumpFallback },
        uWaterMap: { value: waterFallback },
        uCloudMap: { value: cloudFallback },
        uFlowMap: { value: flowMapTex },
        uSunDir: { value: initialSun.clone() },
        uTime: { value: 0 },
        uCloudRotY: { value: 0 },
        uCloudsEnabled: { value: showCloudsRef.current ? 1.0 : 0.0 },
        uBumpScale: { value: 1.9 },
        uVisionMode: { value: visionModeRef.current },
        uRipples: { value: ripples },
      },
      vertexShader: PLANET_EARTH_VERTEX_SHADER,
      fragmentShader: PLANET_EARTH_FRAGMENT_SHADER,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    scene.add(earthMesh);

    // === 2. SINGLE RAZOR-SHARP NASA CLOUD DECK (zero doubled smudges!) ===
    const cloudGeo = new THREE.SphereGeometry(
      GLOBE_RADIUS * 1.008,
      isSoftwareGl ? 48 : 72,
      isSoftwareGl ? 32 : 52
    );
    const cloudMat = new THREE.ShaderMaterial({
      uniforms: {
        uCloudMap: { value: cloudFallback },
        uSunDir: { value: initialSun.clone() },
        uOpacity: { value: isIntelligence ? 0.56 : 0.42 },
        uVisionMode: { value: visionModeRef.current },
      },
      vertexShader: VOL_CLOUD_VERTEX_SHADER,
      fragmentShader: VOL_CLOUD_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cloudMesh.visible = showCloudsRef.current;
    scene.add(cloudMesh);

    // === 3. CLEAN OUTER RAYLEIGH ATMOSPHERE LIMB HALO ===
    const atmoGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.135, 64, 48);
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: initialSun.clone() },
        uIntensity: { value: isIntelligence ? 0.96 : 0.68 },
        uVisionMode: { value: visionModeRef.current },
      },
      vertexShader: ATMO_VERTEX_SHADER,
      fragmentShader: ATMO_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    scene.add(new THREE.Mesh(atmoGeo, atmoMat));

    // Load local real NASA satellite maps asynchronously
    const loader = new THREE.TextureLoader();
    let disposed = false;

    const loadTex = (url: string, onReady: (tex: THREE.Texture) => void, useAniso = true) => {
      loader.load(
        url,
        (tex) => {
          if (disposed) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.NoColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          if (useAniso) tex.anisotropy = Math.min(8, maxAniso);
          loadedTextures.push(tex);
          onReady(tex);
        },
        undefined,
        () => {
          // Retain clean procedural fallback offline
        }
      );
    };

    loadTex(NASA_TEXTURE_URLS.day, (tex) => {
      earthMat.uniforms.uDayMap.value = tex;
      dayFallback.dispose();
    });
    loadTex(NASA_TEXTURE_URLS.night, (tex) => {
      earthMat.uniforms.uNightMap.value = tex;
      nightFallback.dispose();
    });
    loadTex(
      NASA_TEXTURE_URLS.bump,
      (tex) => {
        earthMat.uniforms.uBumpMap.value = tex;
        bumpFallback.dispose();
      },
      false
    );
    loadTex(
      NASA_TEXTURE_URLS.water,
      (tex) => {
        earthMat.uniforms.uWaterMap.value = tex;
        waterFallback.dispose();
        // Cache tiny 256×128 water mask for instant ocean-vs-land click detection
        try {
          const img = tex.image as HTMLImageElement | HTMLCanvasElement;
          const off = document.createElement('canvas');
          off.width = WATER_W;
          off.height = WATER_H;
          const ctx = off.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, WATER_W, WATER_H);
            waterMaskPixels = ctx.getImageData(0, 0, WATER_W, WATER_H).data;
          }
        } catch {
          waterMaskPixels = null;
        }
      },
      false
    );
    loadTex(
      NASA_TEXTURE_URLS.clouds,
      (tex) => {
        earthMat.uniforms.uCloudMap.value = tex;
        cloudMat.uniforms.uCloudMap.value = tex;
        cloudFallback.dispose();
      },
      false
    );

    // === 4. ORBITAL STATION, SATELLITES, CITY CLUSTERS, FOLIAGE, VESSELS, SMOKE & AURORA ===
    const assemblies = isIntelligence
      ? createPlanetaryAssemblies({
          globeRadius: GLOBE_RADIUS,
          titaniumPBR,
          solarPBR,
          foilPBR,
          contactShadowTex,
          smokeTex,
          initialSunDir: initialSun,
        })
      : null;

    if (assemblies) {
      assemblies.group.visible = showOrbitsRef.current;
      assemblies.setVisionMode(visionModeRef.current);
      scene.add(assemblies.group);
    }

    // === 4B. ON-GLOBE EROSION, SPHERICAL CLIPMAPS, WFC BASE, RAYS, IMPOSTORS & CULLING ===
    const earthEnhancements = isIntelligence
      ? createEarthEnhancements(GLOBE_RADIUS, isSoftwareGl)
      : null;
    if (earthEnhancements) {
      scene.add(earthEnhancements.group);
      erodeRef.current = () => {
        earthEnhancements.runErosion(isSoftwareGl ? 500 : 900);
        audioSynth.playErosionPulse();
      };
      rebuildWfcRef.current = () => {
        earthEnhancements.rebuildOutpost();
        audioSynth.playTick();
      };
    }

    // === 5. CRISP HAIRLINE 3D GEOJSON COUNTRY BORDERS (177 nations, 1 draw call) ===
    const borderGeo = buildAllCountryBordersGeometry(GLOBE_RADIUS * 1.0018);
    const borderMat = new THREE.LineBasicMaterial({
      color: 0xd0dfee,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const borderLines = new THREE.LineSegments(borderGeo, borderMat);
    borderLines.visible = showBordersRef.current;
    scene.add(borderLines);

    let highlightLines: THREE.LineSegments | null = null;
    const highlightMat = new THREE.LineBasicMaterial({
      color: 0xE5A038,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const updateHighlight = (name: string | null) => {
      if (highlightLines) {
        scene.remove(highlightLines);
        highlightLines.geometry.dispose();
        highlightLines = null;
      }
      if (!name) return;
      const geo = buildCountryHighlightGeometry(name, GLOBE_RADIUS * 1.0034);
      if (geo) {
        highlightLines = new THREE.LineSegments(geo, highlightMat);
        scene.add(highlightLines);
      }
    };
    updateHighlight(activeHighlightRef.current);
    refreshHighlightRef.current = updateHighlight;

    const graticuleGeo = buildGraticuleGeometry(GLOBE_RADIUS * 1.0012, 30);
    const graticuleMat = new THREE.LineBasicMaterial({
      color: 0xE5A038,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const graticuleLines = new THREE.LineSegments(graticuleGeo, graticuleMat);
    graticuleLines.visible = showGridRef.current;
    scene.add(graticuleLines);

    syncLayerFlagsRef.current = () => {
      borderLines.visible = showBordersRef.current;
      cloudMesh.visible = showCloudsRef.current;
      earthMat.uniforms.uCloudsEnabled.value = showCloudsRef.current ? 1.0 : 0.0;
      graticuleLines.visible = showGridRef.current;
      if (assemblies) {
        assemblies.group.visible = showOrbitsRef.current;
      }
    };

    syncVisionRef.current = () => {
      const m = visionModeRef.current;
      earthMat.uniforms.uVisionMode.value = m;
      cloudMat.uniforms.uVisionMode.value = m;
      atmoMat.uniforms.uVisionMode.value = m;
      if (assemblies) assemblies.setVisionMode(m);

      if (m === 2 || m === 3) {
        borderMat.color.setHex(0xE5A038);
        borderMat.opacity = m === 3 ? 0.55 : 0.36;
        graticuleMat.opacity = m === 3 ? 0.28 : 0.16;
      } else if (m === 1) {
        borderMat.color.setHex(0xffffff);
        borderMat.opacity = 0.28;
        graticuleMat.opacity = 0.14;
      } else {
        borderMat.color.setHex(0xd0dfee);
        borderMat.opacity = 0.24;
        graticuleMat.opacity = 0.14;
      }
    };
    syncVisionRef.current();

    // === 6. TWINKLING DEEP-SPACE ASTRONOMICAL STARFIELD ===
    const starCount = isSoftwareGl ? 700 : 1800;
    const starPos = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starCols = new Float32Array(starCount * 3);
    const starPhases = new Float32Array(starCount);
    const cTmp = new THREE.Color();
    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 20 + Math.random() * 28;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const mag = Math.pow(Math.random(), 2.6);
      starSizes[i] = 1.0 + mag * 3.0;
      starPhases[i] = Math.random();
      const pick = Math.random();
      if (pick < 0.18) cTmp.setHex(0x9ec8ff);
      else if (pick < 0.30) cTmp.setHex(0xffd7a8);
      else cTmp.setHex(0xedf2f8);
      const dim = 0.36 + mag * 0.64;
      starCols[i * 3] = cTmp.r * dim;
      starCols[i * 3 + 1] = cTmp.g * dim;
      starCols[i * 3 + 2] = cTmp.b * dim;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starCols, 3));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
    const starMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: STARFIELD_VERTEX_SHADER,
      fragmentShader: STARFIELD_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.Points(starGeo, starMat));

    // === 7. MICRO SURFACE-FLUSH TACTICAL BEACONS & GREAT-CIRCLE ARCS ===
    const markersGroup = new THREE.Group();
    scene.add(markersGroup);

    const hitMeshes: THREE.Object3D[] = [];
    const animatedRings: Array<{ mesh: THREE.Mesh; phase: number; speed: number }> = [];
    const arcPackets: Array<{
      curve: THREE.QuadraticBezierCurve3;
      mesh: THREE.Mesh;
      phase: number;
      speed: number;
    }> = [];

    const clearMarkersGroup = () => {
      while (markersGroup.children.length > 0) {
        const child = markersGroup.children[0];
        markersGroup.remove(child);
        child.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) {
            if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
            else m.material.dispose();
          }
        });
      }
      hitMeshes.length = 0;
      animatedRings.length = 0;
      arcPackets.length = 0;
    };

    const buildMarkers = () => {
      clearMarkersGroup();

      if (modeRef.current === 'cctv') {
        cameraPinsRef.current.forEach((pin, idx) => {
          const isSelected = pin.id === selectedCameraIdRef.current;
          const color = isSelected ? '#E5A038' : '#E5A038';

          latLngToVector3(pin.lat, pin.lng, GLOBE_RADIUS * 1.0025, _vecA);
          const normal = _vecA.clone().normalize();
          const node = new THREE.Group();
          node.position.copy(_vecA);
          _quat.setFromUnitVectors(_up, normal);
          node.quaternion.copy(_quat);

          const core = new THREE.Mesh(
            new THREE.CircleGeometry(isSelected ? 0.011 : 0.0075, 16),
            new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
          );
          core.rotation.x = -Math.PI / 2;
          core.position.y = 0.001;
          node.add(core);

          const ringGeo = new THREE.RingGeometry(0.011, 0.0145, 28);
          ringGeo.rotateX(-Math.PI / 2);
          const waveRing = new THREE.Mesh(
            ringGeo,
            new THREE.MeshBasicMaterial({
              color,
              transparent: true,
              opacity: 0.72,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          waveRing.position.y = 0.0015;
          node.add(waveRing);
          animatedRings.push({
            mesh: waveRing,
            phase: (idx * 0.27) % 1,
            speed: isSelected ? 0.7 : 0.42,
          });

          if (isSelected) {
            const needle = new THREE.Mesh(
              new THREE.CylinderGeometry(0.0008, 0.001, 0.07, 6),
              new THREE.MeshBasicMaterial({ color: '#E5A038', transparent: true, opacity: 0.85 })
            );
            needle.position.y = 0.035;
            node.add(needle);
          }

          const hitProxy = new THREE.Mesh(
            new THREE.SphereGeometry(0.042, 8, 8),
            new THREE.MeshBasicMaterial({ visible: false })
          );
          hitProxy.position.y = 0.01;
          hitProxy.userData = { cameraPin: pin };
          node.add(hitProxy);
          hitMeshes.push(hitProxy);
          markersGroup.add(node);
        });
        return;
      }

      const visibleEvents = eventsRef.current.filter((e) => activeLayersRef.current[e.category]);
      visibleEvents.forEach((evt, idx) => {
        const layer = LAYER_MAP[evt.category];
        const isSelected = evt.id === selectedEventIdRef.current;
        const isPriority = evt.severity === 'Priority';
        const colorHex = isSelected ? '#FFFFFF' : layer.color;

        latLngToVector3(evt.lat, evt.lng, GLOBE_RADIUS * 1.0028, _vecA);
        const normal = _vecA.clone().normalize();
        const markerNode = new THREE.Group();
        markerNode.position.copy(_vecA);
        _quat.setFromUnitVectors(_up, normal);
        markerNode.quaternion.copy(_quat);

        const core = new THREE.Mesh(
          new THREE.CircleGeometry(isSelected ? 0.011 : isPriority ? 0.0085 : 0.0062, 16),
          new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide })
        );
        core.rotation.x = -Math.PI / 2;
        core.position.y = 0.001;
        markerNode.add(core);

        const ringGeo = new THREE.RingGeometry(0.01, 0.0132, 28);
        ringGeo.rotateX(-Math.PI / 2);
        const waveRing = new THREE.Mesh(
          ringGeo,
          new THREE.MeshBasicMaterial({
            color: layer.color,
            transparent: true,
            opacity: isSelected ? 0.92 : 0.65,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        waveRing.position.y = 0.0015;
        markerNode.add(waveRing);
        animatedRings.push({
          mesh: waveRing,
          phase: (idx * 0.37) % 1,
          speed: isSelected ? 0.85 : isPriority ? 0.56 : 0.36,
        });

        if (isSelected || isPriority) {
          const needleH = isSelected ? 0.08 : 0.036;
          const needle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.0007, 0.0009, needleH, 6),
            new THREE.MeshBasicMaterial({
              color: isSelected ? '#FFFFFF' : layer.color,
              transparent: true,
              opacity: isSelected ? 0.9 : 0.62,
            })
          );
          needle.position.y = needleH / 2;
          markerNode.add(needle);

          const tip = new THREE.Mesh(
            new THREE.SphereGeometry(isSelected ? 0.0052 : 0.0036, 8, 8),
            new THREE.MeshBasicMaterial({ color: isSelected ? '#FFFFFF' : layer.color })
          );
          tip.position.y = needleH;
          markerNode.add(tip);
        }

        const hitProxy = new THREE.Mesh(
          new THREE.SphereGeometry(0.038, 8, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitProxy.position.y = 0.012;
        hitProxy.userData = { event: evt };
        markerNode.add(hitProxy);
        hitMeshes.push(hitProxy);
        markersGroup.add(markerNode);

        if (evt.targetLat !== undefined && evt.targetLng !== undefined) {
          latLngToVector3(evt.lat, evt.lng, GLOBE_RADIUS * 1.003, _vecA);
          latLngToVector3(evt.targetLat, evt.targetLng, GLOBE_RADIUS * 1.003, _vecB);
          const dist = _vecA.distanceTo(_vecB);
          const mid = _vecA.clone().add(_vecB).multiplyScalar(0.5);
          const peakHeight = GLOBE_RADIUS + Math.min(0.34, dist * 0.22 + 0.04);
          mid.normalize().multiplyScalar(peakHeight);

          const curve = new THREE.QuadraticBezierCurve3(_vecA.clone(), mid, _vecB.clone());
          const pts = curve.getPoints(42);
          const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const lineMat = new THREE.LineBasicMaterial({
            color: isSelected ? '#FFFFFF' : layer.arcColor,
            transparent: true,
            opacity: isSelected ? 0.85 : 0.36,
            depthWrite: false,
          });
          markersGroup.add(new THREE.Line(lineGeo, lineMat));

          const packet = new THREE.Mesh(
            new THREE.SphereGeometry(isSelected ? 0.0064 : 0.0044, 8, 8),
            new THREE.MeshBasicMaterial({
              color: isSelected ? '#FFFFFF' : layer.color,
              transparent: true,
              opacity: 0.96,
            })
          );
          markersGroup.add(packet);
          arcPackets.push({
            curve,
            mesh: packet,
            phase: (idx * 0.31) % 1,
            speed: 0.16 + (idx % 3) * 0.04,
          });
        }
      });

      if (assemblies) {
        const sel = selectedEventRef.current;
        if (sel) {
          assemblies.setSdfTarget(sel.lat, sel.lng, LAYER_MAP[sel.category].color, GLOBE_RADIUS);
        } else {
          assemblies.setSdfTarget(null, null, '#E5A038', GLOBE_RADIUS);
        }
      }
    };

    buildMarkers();
    syncMarkersRef.current = buildMarkers;

    // === 8. RAYCASTING, SPACECRAFT LOCK-ON & SMART OCEAN VS. LAND CLICK ===
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastHoverTs = 0;
    let elapsed = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      return rect;
    };

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTs < 40) return;
      lastHoverTs = now;
      const rect = updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const data = hits[0].object.userData as {
          event?: GlobalEvent;
          cameraPin?: GlobeCameraPin;
        };
        renderer.domElement.style.cursor = 'pointer';
        if (data.cameraPin) {
          setCursorCoord(formatCoord(data.cameraPin.lat, data.cameraPin.lng));
          setHoveredLabel({
            text: data.cameraPin.label,
            sub: `${data.cameraPin.city}, ${data.cameraPin.country} · ${data.cameraPin.kind}`,
            color: '#E5A038',
            x: ev.clientX - rect.left,
            y: ev.clientY - rect.top,
          });
        } else if (data.event) {
          setCursorCoord(formatCoord(data.event.lat, data.event.lng));
          setHoveredLabel({
            text: data.event.title,
            sub: `${data.event.country} · ${data.event.metricValue}`,
            color: LAYER_MAP[data.event.category].color,
            x: ev.clientX - rect.left,
            y: ev.clientY - rect.top,
          });
        }
        return;
      }

      if (assemblies && showOrbitsRef.current) {
        const craftHits = raycaster.intersectObjects(assemblies.craftHitProxies, false);
        if (craftHits.length > 0) {
          const craftId = craftHits[0].object.userData.craftId as string;
          const meta = ORBITAL_CRAFT_CATALOG.find((c) => c.id === craftId);
          if (meta) {
            renderer.domElement.style.cursor = 'crosshair';
            setHoveredLabel({
              text: meta.name,
              sub: `Click to lock camera · ${meta.altitudeKm} km · ${meta.velocityKms.toFixed(2)} km/s`,
              color: '#E5A038',
              x: ev.clientX - rect.left,
              y: ev.clientY - rect.top,
            });
            return;
          }
        }
      }

      const earthHits = raycaster.intersectObject(earthMesh, false);
      if (earthHits.length > 0) {
        const { lat, lng } = vector3ToLatLng(earthHits[0].point);
        setCursorCoord(formatCoord(lat, lng));
      }

      renderer.domElement.style.cursor = 'grab';
      setHoveredLabel(null);
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 6) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);

      const markerHits = raycaster.intersectObjects(hitMeshes, false);
      if (markerHits.length > 0) {
        const data = markerHits[0].object.userData as {
          event?: GlobalEvent;
          cameraPin?: GlobeCameraPin;
        };
        controls.autoRotate = false;
        if (lockedCraftIdRef.current) setLockedCraftRef.current(null);
        if (data.cameraPin && onSelectCameraPinRef.current) {
          onSelectCameraPinRef.current(data.cameraPin);
          return;
        }
        if (data.event) {
          onSelectEventRef.current(data.event);
          return;
        }
      }

      if (assemblies && showOrbitsRef.current) {
        const craftHits = raycaster.intersectObjects(assemblies.craftHitProxies, false);
        if (craftHits.length > 0) {
          const craftId = craftHits[0].object.userData.craftId as string;
          controls.autoRotate = false;
          if (tourActiveRef.current) setTourStateRef.current(false);
          setLockedCraftRef.current(craftId);
          return;
        }
      }

      const earthHits = raycaster.intersectObject(earthMesh, false);
      if (earthHits.length > 0) {
        const hit = earthHits[0];
        const hitDir = hit.point.clone().normalize();
        // Always ripple water smoothly at exact click vector
        ripples[nextRippleSlot].set(hitDir.x, hitDir.y, hitDir.z, elapsed);
        nextRippleSlot = (nextRippleSlot + 1) % 4;

        if (modeRef.current === 'intelligence') {
          const { lat, lng } = vector3ToLatLng(hit.point);
          controls.autoRotate = false;
          const isOcean = hit.uv ? sampleIsOcean(hit.uv) : false;
          if (isOcean) {
            setOceanPing(`OCEAN PING · ${formatCoord(lat, lng)}`);
          } else {
            onSelectCountryRef.current(findNearestCountry(lat, lng));
          }
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    if (!isSoftwareGl) renderer.compile(scene, camera);

    let frameId = 0;
    let lastTime = performance.now();
    let lastAltTs = 0;
    let firstFrameDone = false;
    let currentFov = camera.fov;
    let bankAngle = 0;
    _prevCamPos.copy(camera.position);
    let fpsFrames = 0;
    let fpsAccum = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      // Lightweight live FPS sampler (updates React at most every 0.8s)
      fpsFrames++;
      fpsAccum += dt;
      if (fpsAccum >= 0.8) {
        setFpsReadout(Math.min(120, Math.round(fpsFrames / fpsAccum)));
        fpsFrames = 0;
        fpsAccum = 0;
      }

      // Advance Day-Night solar vector
      computeSunDirection(solarHourRef.current, _sunVec);
      earthMat.uniforms.uSunDir.value.copy(_sunVec);
      earthMat.uniforms.uTime.value = elapsed;
      cloudMat.uniforms.uSunDir.value.copy(_sunVec);
      atmoMat.uniforms.uSunDir.value.copy(_sunVec);
      starMat.uniforms.uTime.value = elapsed;
      sunLight.position.copy(_sunVec).multiplyScalar(6);

      // Quaternion-driven cloud deck rotation (zero per-frame GC allocations)
      _qDelta.setFromAxisAngle(_spinAxis, dt * 0.0075);
      cloudMesh.quaternion.multiply(_qDelta);
      earthMat.uniforms.uCloudRotY.value = elapsed * 0.0075;

      // Update orbital stations, satellites, city clusters, foliage, vessels, smoke & aurora
      if (assemblies) {
        assemblies.update(elapsed, _sunVec, GLOBE_RADIUS, 0.92);
      }

      // Auto Flyover Tour progression
      if (tourActiveRef.current && !tourPausedRef.current && modeRef.current === 'intelligence') {
        tourTimerRef.current += dt;
        const pct = Math.min(1, tourTimerRef.current / TOUR_DWELL_SECONDS);
        if (tourProgressRef.current) {
          tourProgressRef.current.style.transform = `scaleX(${pct})`;
        }
        if (tourTimerRef.current >= TOUR_DWELL_SECONDS) {
          tourTimerRef.current = 0;
          setTourIndex((i) => (i + 1) % GLOBAL_TOUR_HOTSPOTS.length);
        }
      }

      // Lock-On Chase Camera tracking selected spacecraft
      const lockedId = lockedCraftIdRef.current;
      const lockedCraft =
        lockedId && assemblies
          ? assemblies.orbitalCraft.find((c) => c.id === lockedId) ?? null
          : null;

      if (lockedCraft) {
        lockedCraft.root.getWorldPosition(_craftPos);
        _nadirDir.copy(_craftPos).normalize();
        const chaseDist = lockedCraft.id === 'iss-meridian' ? 0.28 : 0.24;
        // Position camera smoothly above & slightly aft of craft toward Earth center for epic view
        _chaseGoal.copy(_craftPos).addScaledVector(_nadirDir, chaseDist);
        _vecA.set(0, 0, -0.09).applyQuaternion(lockedCraft.root.quaternion);
        _chaseGoal.add(_vecA);
        const factor = 1 - Math.exp(-3.4 * dt);
        camera.position.lerp(_chaseGoal, factor);
        _chaseLook.copy(_craftPos).multiplyScalar(0.86);
        controls.target.lerp(_chaseLook, factor);
        camera.lookAt(controls.target);

        // Zero-rerender 60 FPS DOM targeting bracket projection
        if (bracketRef.current && container) {
          const w = container.clientWidth || 800;
          const h = container.clientHeight || 600;
          _craftProj.copy(_craftPos).project(camera);
          const sx = (_craftProj.x * 0.5 + 0.5) * w;
          const sy = (-_craftProj.y * 0.5 + 0.5) * h;
          const visible = _craftProj.z < 1 && sx > 20 && sx < w - 20 && sy > 20 && sy < h - 20;
          bracketRef.current.style.opacity = visible ? '1' : '0';
          bracketRef.current.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
          if (bracketCoordRef.current && now - lastAltTs > 180) {
            const sub = vector3ToLatLng(_craftPos);
            bracketCoordRef.current.textContent = formatCoord(sub.lat, sub.lng);
          }
        }
      } else {
        // Restore target smoothly back to Earth center after releasing lock-on
        if (controls.target.lengthSq() > 1e-6) {
          controls.target.lerp(_vecB.set(0, 0, 0), 1 - Math.exp(-5.0 * dt));
        }
        if (bracketRef.current) {
          bracketRef.current.style.opacity = '0';
        }

        // Smooth damped camera flight toward selected country/event/tour hotspot
        const goal = cameraGoalRef.current;
        if (goal) {
          latLngToVector3(goal.lat, goal.lng, goal.distance, _camGoal);
          const factor = 1 - Math.exp(-4.2 * dt);
          camera.position.lerp(_camGoal, factor);
          camera.position
            .normalize()
            .multiplyScalar(THREE.MathUtils.damp(camera.position.length(), goal.distance, 4.2, dt));
          camera.lookAt(0, 0, 0);
          if (camera.position.distanceTo(_camGoal) < 0.018) {
            cameraGoalRef.current = null;
          }
        }

        // Run OrbitControls only when free-flying (prevents minDistance snapping during ISS lock-on!)
        controls.update();
      }

      // Altitude HUD readout & deep-zoom auto-handoff into 2D Google Maps
      if (now - lastAltTs > 180) {
        lastAltTs = now;
        const dist = camera.position.length();
        const alt = Math.max(0, Math.round((dist - GLOBE_RADIUS) * 6371));
        setCamAltKm(alt);

        // Reset handoff flag whenever user zooms comfortably back out
        if (dist > 1.65) handoffFired = false;

        if (
          modeRef.current === 'intelligence' &&
          !lockedCraft &&
          onEnter2DMapRef.current &&
          !handoffFired &&
          !cameraGoalRef.current &&
          dist <= HANDOFF_DIST &&
          now - userInteractedAt < 1800 &&
          now - lastWheelZoomIn < 1200
        ) {
          handoffFired = true;
          const { lat, lng } = vector3ToLatLng(camera.position);
          onEnter2DMapRef.current({ lat, lng, zoom: 7 }, undefined, true);
        }
      }

      // Surface-flush radar pulses
      for (const r of animatedRings) {
        const t = (elapsed * r.speed + r.phase) % 1;
        r.mesh.scale.setScalar(0.8 + t * 2.5);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.74;
      }

      // Gliding signal photons along great-circle arcs
      for (const p of arcPackets) {
        const t = (elapsed * p.speed + p.phase) % 1;
        p.curve.getPointAt(t, p.mesh.position);
      }

      // Subtle zero-GC FOV kick + lateral roll banking during camera flights
      if (dt > 0.0005) {
        _camVel.subVectors(camera.position, _prevCamPos).divideScalar(dt);
        const speed = Math.min(2.8, _camVel.length());
        _prevCamPos.copy(camera.position);

        const targetFov = 36 + Math.min(5.5, speed * 2.1);
        const nextFov = THREE.MathUtils.damp(currentFov, targetFov, 5.2, dt);
        if (Math.abs(nextFov - currentFov) > 0.01) {
          currentFov = nextFov;
          camera.fov = nextFov;
          camera.updateProjectionMatrix();
        }

        _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        const lateral = _camVel.dot(_camRight);
        const targetBank = THREE.MathUtils.clamp(-lateral * 0.032, -0.055, 0.055);
        bankAngle = THREE.MathUtils.damp(bankAngle, targetBank, 5.6, dt);
        if (Math.abs(bankAngle) > 0.0004 && !lockedCraftIdRef.current) {
          camera.rotateZ(bankAngle);
        }
        audioSynth.setFlightWind(speed / 2.8);
      }

      // Project sunlit atmospheric crescent for restrained warm golden Interstellar lens flare
      const opticalActive = modeRef.current === 'intelligence' && visionModeRef.current === 0;
      if (earthEnhancements) {
        earthEnhancements.update(dt, elapsed, camera, _sunVec, {
          showRelief: showReliefRef.current,
          showRays: showRaysRef.current,
          showStations: showStationsRef.current,
          opticalActive,
        });
      }
      if (opticalActive) {
        _vecA.copy(_sunVec).multiplyScalar(GLOBE_RADIUS * 1.12).project(camera);
        const inFront = _vecA.z < 1 && _vecA.z > -1;
        const fx = _vecA.x * 0.5 + 0.5;
        const fy = -_vecA.y * 0.5 + 0.5;
        const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
        const limbVis = inFront ? Math.max(0, Math.min(1, (edge + 0.28) * 1.15)) * 0.48 : 0;
        cinemaRef.current?.updateFlare(fx, fy, limbVis);
      } else {
        cinemaRef.current?.updateFlare(0.5, 0.5, 0);
      }

      // Hardware GPUs get high-threshold golden HDR bloom + anamorphic scattering;
      // tactical sensor modes (IR/NVG/SAR) & software WebGL stay crisp single-pass.
      composer.render('auto', !opticalActive);

      if (!firstFrameDone) {
        firstFrameDone = true;
        setGlobeReady(true);
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      cameraRef.current = null;
      controlsRef.current = null;
      clearMarkersGroup();
      if (highlightLines) {
        scene.remove(highlightLines);
        highlightLines.geometry.dispose();
      }
      highlightMat.dispose();
      controls.dispose();
      composer.dispose();
      assemblies?.dispose();
      earthEnhancements?.dispose();
      erodeRef.current = null;
      rebuildWfcRef.current = null;
      audioSynth.setFlightWind(0);
      earthGeo.dispose();
      earthMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      borderGeo.dispose();
      borderMat.dispose();
      graticuleGeo.dispose();
      graticuleMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      flowMapTex.dispose();
      disposePBRSet(titaniumPBR);
      disposePBRSet(solarPBR);
      disposePBRSet(foilPBR);
      contactShadowTex.dispose();
      smokeTex.dispose();
      envTex.dispose();
      loadedTextures.forEach((t) => t.dispose());
      dayFallback.dispose();
      nightFallback.dispose();
      bumpFallback.dispose();
      waterFallback.dispose();
      cloudFallback.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="w-full h-full min-h-[420px] flex flex-col items-center justify-center bg-[#06090D] border border-[#E6ECF2]/10 p-8 text-center">
        <Globe2 className="w-10 h-10 text-[#E5A038] mb-4" strokeWidth={1.3} />
        <p className="font-display text-2xl tracking-wide text-[#E6ECF2]">
          Interactive WebGL Viewport Offline
        </p>
        <p className="text-sm text-[#9AA7B6] max-w-md mt-2">
          Your browser paused hardware acceleration. Select a monitoring location or drop directly into 2D Google Maps.
        </p>
        {onEnter2DMap && (
          <button
            type="button"
            onClick={() => onEnter2DMap({ lat: 35.6762, lng: 139.6503, zoom: 10 })}
            className="mt-5 px-4 py-2 bg-[#E5A038] text-[#05070A] font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            Open 2D Google Map
          </button>
        )}
      </div>
    );
  }

  const activeCount = Object.values(activeLayers).filter(Boolean).length;
  const activeVisionMeta = VISION_MODE_META[visionMode];
  const lockedCraftMeta = lockedCraftId
    ? ORBITAL_CRAFT_CATALOG.find((c) => c.id === lockedCraftId) ?? null
    : null;
  const currentTourSpot = GLOBAL_TOUR_HOTSPOTS[tourIndex % GLOBAL_TOUR_HOTSPOTS.length];
  const descentPct =
    mode === 'intelligence' && !lockedCraftMeta && camAltKm < GAUGE_START_ALT_KM
      ? Math.max(0, Math.min(100, ((GAUGE_START_ALT_KM - camAltKm) / (GAUGE_START_ALT_KM - 2800)) * 100))
      : null;

  return (
    <div
      className={`relative w-full h-full overflow-hidden select-none ${
        fullViewport ? 'min-h-[540px]' : 'min-h-[460px]'
      }`}
    >
      {/* Full-bleed WebGL Canvas */}
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label={mode === 'cctv' ? 'Interactive 3D CCTV camera globe' : 'Interactive 3D NASA Earth globe'}
      />

      {/* Interstellar 70mm Warm Golden Anamorphic Flare & Vignette (optical mode only) */}
      <CinemaOverlay ref={cinemaRef} enabled={mode === 'intelligence' && visionMode === 0} />

      {/* Titanium Skeleton Handoff crossfading once first Earth frame lands */}
      <SkeletonHandoff ready={globeReady} label="Rendering Earth" />

      {/* Zero-Rerender Screen-Projected Spacecraft Targeting Bracket */}
      {mode === 'intelligence' && (
        <div
          ref={bracketRef}
          style={{ opacity: 0, willChange: 'transform, opacity' }}
          className="pointer-events-none absolute top-0 left-0 z-20 transition-opacity duration-150"
        >
          <div className="relative w-16 h-16">
            <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#E5A038]" />
            <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#E5A038]" />
            <span className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#E5A038]" />
            <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#E5A038]" />
            {lockedCraftMeta && (
              <div className="absolute left-full ml-2.5 top-1/2 -translate-y-1/2 bg-[#070B10]/94 border border-[#E5A038]/55 px-2.5 py-1.5 whitespace-nowrap">
                <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#E5A038] font-medium">
                  LOCK · {lockedCraftMeta.name}
                </div>
                <div className="text-[10px] font-mono-tabular text-[#E6ECF2]">
                  {lockedCraftMeta.altitudeKm} km · {lockedCraftMeta.velocityKms.toFixed(2)} km/s
                </div>
                <span ref={bracketCoordRef} className="block text-[9px] font-mono-tabular text-[#7B8A9B] mt-0.5">
                  TRACKING
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Top-Left Vision Mode Chip (when non-normal sensor active) */}
      {mode === 'intelligence' && visionMode !== 0 && !hudHidden && (
        <div className="pointer-events-none absolute bottom-[4.5rem] left-5 md:left-8 z-10 flex items-center gap-2 px-2.5 py-1 bg-[#070B10]/92 border border-[#E5A038]/45 font-mono-tabular text-[10px] uppercase tracking-widest">
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: activeVisionMeta.color }}
          />
          <span style={{ color: activeVisionMeta.color }}>
            {activeVisionMeta.code} // {activeVisionMeta.label}
          </span>
        </div>
      )}

      {/* Smart Ocean Ping Feedback Toast */}
      {oceanPing && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 bg-[#070B10]/94 border border-[#E5A038]/60 text-[#E5A038] text-[11px] font-mono-tabular uppercase tracking-wider whitespace-nowrap animate-fade-up">
          {oceanPing}
        </div>
      )}

      {/* Altitude Descent Gauge -> Seamless 2D Google Maps Handoff */}
      {descentPct !== null && !hudHidden && (
        <div className="pointer-events-none absolute right-6 md:right-9 top-1/2 -translate-y-1/2 z-10 hidden sm:flex flex-col items-center gap-2 font-mono-tabular">
          <span className="text-[9px] uppercase tracking-widest text-[#E5A038]">2D DROP</span>
          <div className="w-1 h-28 bg-[#E6ECF2]/12 relative overflow-hidden">
            <div
              className="absolute bottom-0 left-0 right-0 bg-[#E5A038] transition-all duration-150"
              style={{ height: `${descentPct}%` }}
            />
          </div>
          <span className="text-[9px] text-[#E6ECF2]">{camAltKm.toLocaleString()} km</span>
        </div>
      )}

      {/* Lock-On Quick Release Banner */}
      {lockedCraftMeta && mode === 'intelligence' && !hudHidden && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-1.5 bg-[#070B10]/95 border border-[#E5A038]/55 text-[11px] font-mono-tabular whitespace-nowrap">
          <Crosshair className="w-3.5 h-3.5 text-[#E5A038]" />
          <span className="text-[#E6ECF2] uppercase tracking-wider">
            Tracking {lockedCraftMeta.name}
          </span>
          <span className="text-[#7B8A9B] hidden sm:inline">{lockedCraftMeta.role}</span>
          <button
            type="button"
            onClick={() => setLockedCraft(null)}
            className="text-[#E5A038] hover:text-[#E6ECF2] pl-2 border-l border-[#E6ECF2]/15 uppercase cursor-pointer"
          >
            Release
          </button>
        </div>
      )}

      {/* Global Flyover Tour Control Bar */}
      {tourActive && mode === 'intelligence' && !hudHidden && (
        <div className="absolute bottom-[4.5rem] left-1/2 -translate-x-1/2 z-20 w-[min(92vw,540px)] bg-[#070B10]/95 border border-[#E5A038]/50 overflow-hidden animate-fade-up">
          <div className="h-[2px] w-full bg-[#E6ECF2]/10">
            <div
              ref={tourProgressRef}
              className="h-full bg-[#E5A038] origin-left"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>
          <div className="px-3.5 py-2 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[#E5A038]">
                TOUR {tourIndex + 1}/{GLOBAL_TOUR_HOTSPOTS.length} · {currentTourSpot.region}
              </div>
              <div className="text-xs font-mono-tabular text-[#E6ECF2] truncate">
                {currentTourSpot.name}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Previous hotspot"
                onClick={() =>
                  setTourIndex((i) => (i - 1 + GLOBAL_TOUR_HOTSPOTS.length) % GLOBAL_TOUR_HOTSPOTS.length)
                }
                className="p-1.5 text-[#9AA7B6] hover:text-[#E6ECF2] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={tourPaused ? 'Resume tour' : 'Pause tour'}
                onClick={() => setTourPaused((p) => !p)}
                className="p-1.5 text-[#E5A038] hover:text-[#E6ECF2] cursor-pointer"
              >
                {tourPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                aria-label="Next hotspot"
                onClick={() => setTourIndex((i) => (i + 1) % GLOBAL_TOUR_HOTSPOTS.length)}
                className="p-1.5 text-[#9AA7B6] hover:text-[#E6ECF2] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              {onEnter2DMap && (
                <button
                  type="button"
                  onClick={() => {
                    setTourState(false);
                    onEnter2DMap(
                      { lat: currentTourSpot.lat, lng: currentTourSpot.lng, zoom: currentTourSpot.zoom2D },
                      currentTourSpot.name
                    );
                  }}
                  className="ml-1 px-2 py-1 text-[10px] font-mono-tabular uppercase border border-[#E5A038]/55 text-[#E5A038] hover:bg-[#E5A038] hover:text-[#05070A] transition-colors cursor-pointer"
                >
                  2D Map
                </button>
              )}
              <button
                type="button"
                aria-label="Stop tour"
                onClick={() => setTourState(false)}
                className="p-1 text-[#7B8A9B] hover:text-[#E6ECF2] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Whisper-Quiet Bottom-Right Coordinate & Altitude Line */}
      {!hudHidden && (
        <div
          className={`pointer-events-none absolute right-6 z-10 flex items-center gap-3 text-[10px] font-mono-tabular text-[#8D9CAF]/85 ${
            fullViewport ? 'bottom-5 hidden md:flex' : 'top-3.5'
          }`}
        >
          <span>{cursorCoord}</span>
          <span>{camAltKm.toLocaleString()} KM</span>
          <span className="text-[#E6ECF2]/70">{utcNow} UTC</span>
        </div>
      )}

      {/* Hover Tooltip */}
      {hoveredLabel && (
        <div
          style={{
            left: Math.max(12, Math.min(hoveredLabel.x + 14, (mountRef.current?.clientWidth ?? 900) - 275)),
            top: Math.max(12, hoveredLabel.y - 48),
          }}
          className="pointer-events-none absolute z-30 px-3 py-1.5 bg-[#070B10]/96 border border-[#E5A038]/35 shadow-xl max-w-[260px]"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-[#E6ECF2] truncate">
            <span
              className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: hoveredLabel.color }}
            />
            <span className="truncate">{hoveredLabel.text}</span>
          </div>
          <div className="text-[10px] font-mono-tabular text-[#8D9CAF] mt-0.5 truncate">
            {hoveredLabel.sub}
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Overlay (`?`) */}
      {shortcutsOpen && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#030507]/80 px-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShortcutsOpen(false);
          }}
        >
          <div className="w-full max-w-sm bg-[#070B10] border border-[#E5A038]/45 p-5 font-mono-tabular">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs uppercase tracking-[0.14em] text-[#E5A038]">
                Keyboard Shortcuts
              </span>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="text-[#7B8A9B] hover:text-[#E6ECF2] cursor-pointer"
                aria-label="Close shortcuts"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['⌘K / /', 'Command Palette search'],
                ['V', 'Cycle sensor (OPT / IR / NVG / SAR)'],
                ['L', 'Lock / unlock ISS-Meridian'],
                ['T', 'Start / stop flyover tour'],
                ['M', 'Drop straight to 2D Google Maps'],
                ['Space', 'Pause rotation or tour'],
                ['R', 'Reset orbital view'],
                ['H', 'Hide / show viewport HUD'],
                ['?', 'Toggle this shortcuts card'],
              ].map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-3 py-1 border-b border-[#E6ECF2]/8">
                  <span className="text-[#9AA7B6]">{label}</span>
                  <kbd className="px-1.5 py-0.5 text-[10px] border border-[#E5A038]/35 text-[#E5A038] shrink-0">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Centered Hairline Translucent Glass Bottom Dock */}
      {!hudHidden && (
        <div
          className={`absolute z-20 ${
            fullViewport
              ? 'bottom-6 left-1/2 -translate-x-1/2 max-w-[calc(100vw-24px)]'
              : 'bottom-3.5 left-3 right-3 sm:left-5 sm:right-auto'
          }`}
        >
          <div className="flex flex-col bg-[#05070A]/62 border border-[#E6ECF2]/[0.08] overflow-visible">
            {/* Expandable Precision Drawer (opens cleanly upward) */}
            {dockExpanded && mode === 'intelligence' && (
              <div className="px-4 py-3.5 border-b border-[#E6ECF2]/[0.07] bg-[#05070A]/82 flex flex-col gap-3 text-[11px] font-mono-tabular min-w-[280px] sm:min-w-[540px]">
                {/* On-Globe Surface & Optics Switches (Toggle Squash) */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
                  <ToggleSquash checked={showClouds} onChange={setShowClouds} label="Clouds" />
                  <ToggleSquash checked={showRays} onChange={setShowRays} label="Rays" />
                  <ToggleSquash checked={showRelief} onChange={setShowRelief} label="Relief" />
                  <ToggleSquash checked={showStations} onChange={setShowStations} label="Polar Base" />
                  <ToggleSquash checked={showOrbits} onChange={setShowOrbits} label="Orbits" />
                  <ToggleSquash checked={showBorders} onChange={setShowBorders} label="Borders" />
                  <ToggleSquash checked={showGrid} onChange={setShowGrid} label="Grid" />
                </div>

                {/* Event Categories + Solar Terminator UTC Scrubber */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#E6ECF2]/[0.06]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {EVENT_LAYERS.map((layer) => {
                      const active = activeLayers[layer.id];
                      return (
                        <button
                          key={layer.id}
                          type="button"
                          onClick={() => onToggleLayer(layer.id)}
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 border text-[10px] transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#121922] border-[#E5A038]/55 text-[#E6ECF2]'
                              : 'border-[#E6ECF2]/10 text-[#637080] hover:text-[#9AA7B6]'
                          }`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: active ? layer.color : '#384452' }}
                          />
                          {layer.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <Sun className="w-3 h-3 text-[#E5A038]" />
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={0.1}
                      value={solarHour}
                      aria-label="Solar terminator UTC hour"
                      onChange={(e) => {
                        setUseLiveUtc(false);
                        setSolarHour(parseFloat(e.target.value));
                      }}
                      className="w-24 accent-[#E5A038] cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = !useLiveUtc;
                        setUseLiveUtc(next);
                        if (next) {
                          const d = new Date();
                          setSolarHour(d.getUTCHours() + d.getUTCMinutes() / 60);
                        }
                      }}
                      className={`px-1.5 py-0.5 text-[9px] uppercase border cursor-pointer ${
                        useLiveUtc
                          ? 'border-[#E5A038] text-[#E5A038]'
                          : 'border-[#E6ECF2]/14 text-[#7B8A9B] hover:text-[#E6ECF2]'
                      }`}
                    >
                      {useLiveUtc ? 'Live Sun' : formatSolarHour(solarHour)}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Primary Minimal Dock Bar */}
            <div className="flex items-center gap-2 px-2.5 py-1.5">
              {mode === 'cctv' ? (
                <span className="inline-flex items-center gap-1.5 px-2 text-[11px] font-mono-tabular uppercase tracking-wider text-[#E5A038] whitespace-nowrap">
                  <Video className="w-3.5 h-3.5" />
                  Live CCTV Globe ({cameraPins.length})
                </span>
              ) : (
                <>
                  {/* Gliding Tab Sensor Switcher */}
                  <GlidingTabs
                    variant="segmented"
                    activeId={String(visionMode)}
                    onSelect={(id) => setVisionMode(Number(id) as VisionMode)}
                    items={VISION_MODE_META.map((vm) => ({
                      id: String(vm.id),
                      label: vm.short,
                    }))}
                  />

                  <span className="h-3.5 w-px bg-[#E6ECF2]/12 shrink-0 hidden sm:inline-block" aria-hidden="true" />

                  {/* Menu-from-Button Quick Orbital Actions */}
                  <MenuFromButton
                    dropUp
                    label="Orbit"
                    items={[
                      {
                        id: 'reset',
                        label: 'Reset View',
                        sub: 'Return to orbital framing (R)',
                        onSelect: () => {
                          setLockedCraft(null);
                          setTourState(false);
                          onResetView();
                        },
                      },
                      {
                        id: 'iss',
                        label: lockedCraftId ? 'Release ISS Lock' : 'Lock ISS-Meridian',
                        sub: 'Chase camera tracking (L)',
                        onSelect: () => setLockedCraft(lockedCraftId ? null : 'iss-meridian'),
                      },
                      {
                        id: 'tour',
                        label: tourActive ? 'Stop Flyover Tour' : 'Start Flyover Tour',
                        sub: 'Auto-orbit 8 global sites (T)',
                        onSelect: () => setTourState(),
                      },
                      {
                        id: 'wfc',
                        label: 'Regenerate Polar Base',
                        sub: 'Wave Function Collapse seed on Svalbard',
                        onSelect: () => rebuildWfcRef.current?.(),
                      },
                      ...(onEnter2DMap
                        ? [
                            {
                              id: 'map2d',
                              label: 'Open 2D Map',
                              sub: 'Street-level cartography (M)',
                              onSelect: () => {
                                const pos = cameraRef.current?.position;
                                const c = pos ? vector3ToLatLng(pos) : { lat: 35.6762, lng: 139.6503 };
                                onEnter2DMap({ lat: c.lat, lng: c.lng, zoom: 9 }, undefined, false);
                              },
                            },
                          ]
                        : []),
                    ]}
                  />

                  {/* Button-to-Progress Live Hydraulic Erosion */}
                  <ButtonToProgress
                    label="Erode"
                    runningLabel="Eroding"
                    doneLabel="Eroded"
                    durationMs={620}
                    onTrigger={() => {
                      erodeRef.current?.();
                    }}
                    className="hidden sm:inline-flex py-1 px-2.5"
                  />

                  {/* Hold-to-Delete Clear Focus / Selection Safety Control */}
                  <HoldToDeleteButton
                    label="Clear"
                    holdMs={700}
                    onConfirm={() => {
                      setLockedCraft(null);
                      setTourState(false);
                      onResetView();
                    }}
                    className="hidden md:inline-flex"
                  />

                  <span className="h-3.5 w-px bg-[#E6ECF2]/12 shrink-0" aria-hidden="true" />

                  <button
                    type="button"
                    onClick={() => {
                      audioSynth.playTick();
                      setDockExpanded((p) => !p);
                    }}
                    title="Expand globe controls"
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono-tabular uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      dockExpanded
                        ? 'border-[#E5A038]/65 text-[#E5A038] bg-[#E5A038]/12'
                        : 'border-[#E6ECF2]/12 text-[#9AA7B6] hover:text-[#E6ECF2] hover:border-[#E5A038]/40'
                    }`}
                  >
                    <span className="hidden sm:inline">Controls</span>
                    {dockExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioSynth.playTick();
                      setHudHidden(true);
                    }}
                    title="Hide HUD (H)"
                    aria-label="Hide HUD"
                    className="p-1.5 text-[#7B8A9B] hover:text-[#E5A038] cursor-pointer shrink-0"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                  </button>
                </>
              )}

              {mode === 'cctv' && (
                <button
                  type="button"
                  onClick={() => {
                    setLockedCraft(null);
                    setTourState(false);
                    onResetView();
                  }}
                  title="Reset view (R)"
                  className="p-1.5 text-[#7B8A9B] hover:text-[#E6ECF2] cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Subtle restore pill when user pressed H to hide HUD */}
      {hudHidden && mode === 'intelligence' && (
        <button
          type="button"
          onClick={() => setHudHidden(false)}
          className="absolute bottom-3 left-3 z-20 px-2.5 py-1 bg-[#070B10]/85 border border-[#E5A038]/45 text-[10px] font-mono-tabular uppercase tracking-wider text-[#E5A038] cursor-pointer"
        >
          Show HUD (H)
        </button>
      )}
    </div>
  );
};
