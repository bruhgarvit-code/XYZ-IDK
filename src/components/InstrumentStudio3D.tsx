import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Layers, Pause, Play, RotateCcw, Sun } from 'lucide-react';
import { ProductCategory } from '../types';

export interface InstrumentStudio3DProps {
  category: ProductCategory;
  variantHex: string;
  productName: string;
  className?: string;
}

type LightMood = 'studio' | 'golden' | 'crisp';

// Pre-allocated scratch helpers (zero per-frame GC allocation)
const _scratchMat4 = new THREE.Matrix4();
const _scratchPos = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchScale = new THREE.Vector3(1, 1, 1);

function createBrushedMetalMaps(): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (bCtx && rCtx) {
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#686868';
    rCtx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      const wave = Math.sin(y * 0.42) * 10 + Math.sin(y * 1.9) * 5;
      const bVal = Math.max(85, Math.min(175, Math.round(128 + wave + (Math.random() - 0.5) * 18)));
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(0, y, size, 1);

      const rVal = Math.max(60, Math.min(145, Math.round(98 + (Math.random() - 0.5) * 26)));
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.fillRect(0, y, size, 1);
    }
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);

  return { bumpMap, roughnessMap };
}

function createContactShadowMap(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.34)');
    grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.08)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ExplodablePart {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  offset: THREE.Vector3;
}

/**
 * Builds a composite 7–12 part procedural PBR instrument model pivoted at bottom-center (y = 0).
 */
function buildCompositeInstrument(
  category: ProductCategory,
  mats: {
    primary: THREE.MeshStandardMaterial;
    titanium: THREE.MeshStandardMaterial;
    brass: THREE.MeshStandardMaterial;
    rubber: THREE.MeshStandardMaterial;
    glass: THREE.MeshPhysicalMaterial;
    amberGlow: THREE.MeshStandardMaterial;
  },
  disposables: Array<{ dispose: () => void }>
): { group: THREE.Group; parts: ExplodablePart[] } {
  const group = new THREE.Group();
  const parts: ExplodablePart[] = [];

  const registerPart = (obj: THREE.Object3D, offsetY: number, offsetZ = 0, offsetX = 0) => {
    group.add(obj);
    parts.push({
      obj,
      basePos: obj.position.clone(),
      offset: new THREE.Vector3(offsetX, offsetY, offsetZ),
    });
  };

  // Shared fastener bolts instanced around base ring (1 draw call, >20 items)
  const addFastenerRing = (radius: number, y: number, count: number, parent: THREE.Group) => {
    const boltGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.028, 6);
    disposables.push(boltGeo);
    const bolts = new THREE.InstancedMesh(boltGeo, mats.brass, count);
    bolts.castShadow = true;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      _scratchPos.set(Math.cos(ang) * radius, y, Math.sin(ang) * radius);
      _scratchQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -ang);
      _scratchMat4.compose(_scratchPos, _scratchQuat, _scratchScale);
      bolts.setMatrixAt(i, _scratchMat4);
    }
    bolts.instanceMatrix.needsUpdate = true;
    parent.add(bolts);
  };

  if (category === ProductCategory.OrbitalTerminals) {
    // 1. Weighted base collar
    const basePts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.68, 0),
      new THREE.Vector2(0.65, 0.08),
      new THREE.Vector2(0.46, 0.14),
      new THREE.Vector2(0.32, 0.24),
      new THREE.Vector2(0.01, 0.24),
    ];
    const baseGeo = new THREE.LatheGeometry(basePts, 48);
    const baseMesh = new THREE.Mesh(baseGeo, mats.rubber);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    disposables.push(baseGeo);
    const baseGroup = new THREE.Group();
    baseGroup.add(baseMesh);
    addFastenerRing(0.56, 0.105, 16, baseGroup);
    registerPart(baseGroup, -0.18);

    // 2. Stepped gimbal yoke
    const yokeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.46, 0.72, 0),
      new THREE.Vector3(-0.44, 0.34, 0),
      new THREE.Vector3(0, 0.24, 0),
      new THREE.Vector3(0.44, 0.34, 0),
      new THREE.Vector3(0.46, 0.72, 0),
    ]);
    const yokeGeo = new THREE.TubeGeometry(yokeCurve, 40, 0.055, 14, false);
    const yokeMesh = new THREE.Mesh(yokeGeo, mats.titanium);
    yokeMesh.castShadow = true;
    disposables.push(yokeGeo);
    registerPart(yokeMesh, 0.05);

    // 3. Parabolic lathe dish tilted upward
    const dishGroup = new THREE.Group();
    dishGroup.position.set(0, 0.78, 0);
    dishGroup.rotation.x = -0.58;
    const dishPts = [];
    for (let i = 0; i <= 14; i++) {
      const r = (i / 14) * 0.88;
      dishPts.push(new THREE.Vector2(r, r * r * 0.34));
    }
    const dishGeo = new THREE.LatheGeometry(dishPts, 56);
    const dishMesh = new THREE.Mesh(dishGeo, mats.primary);
    dishMesh.castShadow = true;
    dishMesh.receiveShadow = true;
    disposables.push(dishGeo);
    dishGroup.add(dishMesh);

    // 4. Burnished brass outer bezel rim
    const rimGeo = new THREE.TorusGeometry(0.88, 0.032, 16, 64);
    const rimMesh = new THREE.Mesh(rimGeo, mats.brass);
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = 0.88 * 0.88 * 0.34;
    rimMesh.castShadow = true;
    disposables.push(rimGeo);
    dishGroup.add(rimMesh);

    // 5. Three curved feed-horn struts
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const strutCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * 0.74, 0.19, Math.sin(ang) * 0.74),
        new THREE.Vector3(Math.cos(ang) * 0.32, 0.62, Math.sin(ang) * 0.32),
        new THREE.Vector3(Math.cos(ang) * 0.06, 0.90, Math.sin(ang) * 0.06),
      ]);
      const sg = new THREE.TubeGeometry(strutCurve, 16, 0.016, 8, false);
      disposables.push(sg);
      const sm = new THREE.Mesh(sg, mats.titanium);
      sm.castShadow = true;
      dishGroup.add(sm);
    }

    // 6. Central Ka-band feed horn + amber lock LED ring
    const hornGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.11, 0),
        new THREE.Vector2(0.09, 0.16),
        new THREE.Vector2(0.06, 0.22),
        new THREE.Vector2(0.01, 0.22),
      ],
      28
    );
    const horn = new THREE.Mesh(hornGeo, mats.brass);
    horn.position.y = 0.84;
    horn.castShadow = true;
    disposables.push(hornGeo);
    dishGroup.add(horn);

    const ledGeo = new THREE.TorusGeometry(0.098, 0.01, 10, 32);
    const led = new THREE.Mesh(ledGeo, mats.amberGlow);
    led.rotation.x = Math.PI / 2;
    led.position.y = 0.85;
    disposables.push(ledGeo);
    dishGroup.add(led);

    // 7. Instanced radial heatsink louver fins on dish rear
    const finGeo = new THREE.BoxGeometry(0.02, 0.06, 0.26);
    disposables.push(finGeo);
    const fins = new THREE.InstancedMesh(finGeo, mats.titanium, 24);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      _scratchPos.set(Math.cos(a) * 0.28, -0.025, Math.sin(a) * 0.28);
      _scratchQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -a);
      _scratchMat4.compose(_scratchPos, _scratchQuat, _scratchScale);
      fins.setMatrixAt(i, _scratchMat4);
    }
    fins.instanceMatrix.needsUpdate = true;
    dishGroup.add(fins);

    registerPart(dishGroup, 0.42);
  } else if (category === ProductCategory.FieldOptics) {
    // 1. Tripod puck base
    const baseGeo = new THREE.CylinderGeometry(0.54, 0.62, 0.14, 48);
    const baseMesh = new THREE.Mesh(baseGeo, mats.rubber);
    baseMesh.position.y = 0.07;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    disposables.push(baseGeo);
    const bGroup = new THREE.Group();
    bGroup.add(baseMesh);
    addFastenerRing(0.46, 0.145, 12, bGroup);
    registerPart(bGroup, -0.16);

    // 2. Machined elevation yoke
    const yokeGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.48, 28);
    const yokeMesh = new THREE.Mesh(yokeGeo, mats.titanium);
    yokeMesh.position.y = 0.36;
    yokeMesh.castShadow = true;
    disposables.push(yokeGeo);
    registerPart(yokeMesh, 0.02);

    // 3. Multi-ring optical barrel (LatheGeometry)
    const scopeGroup = new THREE.Group();
    scopeGroup.position.set(0, 0.72, 0);
    scopeGroup.rotation.z = Math.PI / 2;
    scopeGroup.rotation.y = 0.35;
    const pts = [
      new THREE.Vector2(0.01, -0.78),
      new THREE.Vector2(0.16, -0.78),
      new THREE.Vector2(0.16, -0.58),
      new THREE.Vector2(0.22, -0.45),
      new THREE.Vector2(0.22, 0.25),
      new THREE.Vector2(0.32, 0.56),
      new THREE.Vector2(0.34, 0.78),
      new THREE.Vector2(0.29, 0.78),
      new THREE.Vector2(0.29, 0.66),
    ];
    const barrelGeo = new THREE.LatheGeometry(pts, 48);
    const barrel = new THREE.Mesh(barrelGeo, mats.primary);
    barrel.castShadow = true;
    disposables.push(barrelGeo);
    scopeGroup.add(barrel);

    // 4. Coated objective lens element (physical glass)
    const lensGeo = new THREE.SphereGeometry(0.29, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.42);
    const lens = new THREE.Mesh(lensGeo, mats.glass);
    lens.position.y = 0.58;
    disposables.push(lensGeo);
    scopeGroup.add(lens);

    // 5. Brass focus & aperture rings
    for (const ry of [-0.34, 0.08, 0.64]) {
      const rRadius = ry > 0.5 ? 0.345 : 0.232;
      const ringGeo = new THREE.TorusGeometry(rRadius, 0.022, 12, 48);
      const ring = new THREE.Mesh(ringGeo, mats.brass);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
      disposables.push(ringGeo);
      scopeGroup.add(ring);
    }

    // 6. Instanced knurled grip ticks
    const tickGeo = new THREE.BoxGeometry(0.012, 0.14, 0.018);
    disposables.push(tickGeo);
    const knurl = new THREE.InstancedMesh(tickGeo, mats.rubber, 32);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      _scratchPos.set(Math.cos(a) * 0.235, -0.14, Math.sin(a) * 0.235);
      _scratchQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -a);
      _scratchMat4.compose(_scratchPos, _scratchQuat, _scratchScale);
      knurl.setMatrixAt(i, _scratchMat4);
    }
    knurl.instanceMatrix.needsUpdate = true;
    scopeGroup.add(knurl);

    // 7. Amber rangefinder indicator
    const indGeo = new THREE.TorusGeometry(0.165, 0.01, 10, 32);
    const ind = new THREE.Mesh(indGeo, mats.amberGlow);
    ind.rotation.x = Math.PI / 2;
    ind.position.y = -0.6;
    disposables.push(indGeo);
    scopeGroup.add(ind);

    registerPart(scopeGroup, 0.36);
  } else {
    // Precision cylindrical sensor / beacon / seismic / edition chassis (9 composite parts)
    const basePts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.64, 0),
      new THREE.Vector2(0.62, 0.09),
      new THREE.Vector2(0.50, 0.14),
      new THREE.Vector2(0.46, 0.22),
      new THREE.Vector2(0.01, 0.22),
    ];
    const baseGeo = new THREE.LatheGeometry(basePts, 48);
    const base = new THREE.Mesh(baseGeo, mats.rubber);
    base.castShadow = true;
    base.receiveShadow = true;
    disposables.push(baseGeo);
    const bGroup = new THREE.Group();
    bGroup.add(base);
    addFastenerRing(0.55, 0.11, 18, bGroup);
    registerPart(bGroup, -0.2);

    // Chamfered core housing
    const bodyGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0.22),
        new THREE.Vector2(0.44, 0.22),
        new THREE.Vector2(0.48, 0.30),
        new THREE.Vector2(0.48, 0.88),
        new THREE.Vector2(0.42, 0.96),
        new THREE.Vector2(0.01, 0.96),
      ],
      48
    );
    const body = new THREE.Mesh(bodyGeo, mats.primary);
    body.castShadow = true;
    body.receiveShadow = true;
    disposables.push(bodyGeo);
    const coreGroup = new THREE.Group();
    coreGroup.add(body);

    // Instanced heatsink cooling louvers (24 fins, 1 draw call)
    const finGeo = new THREE.BoxGeometry(0.032, 0.42, 0.08);
    disposables.push(finGeo);
    const louvers = new THREE.InstancedMesh(finGeo, mats.titanium, 24);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      _scratchPos.set(Math.cos(a) * 0.485, 0.59, Math.sin(a) * 0.485);
      _scratchQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -a);
      _scratchMat4.compose(_scratchPos, _scratchQuat, _scratchScale);
      louvers.setMatrixAt(i, _scratchMat4);
    }
    louvers.instanceMatrix.needsUpdate = true;
    coreGroup.add(louvers);

    // Twin burnished brass compression bands
    for (const y of [0.30, 0.88]) {
      const bandGeo = new THREE.TorusGeometry(0.49, 0.022, 12, 56);
      const band = new THREE.Mesh(bandGeo, mats.brass);
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
      disposables.push(bandGeo);
      coreGroup.add(band);
    }
    registerPart(coreGroup, 0.06);

    // Upper sensor dome & optical glass cap
    const capGroup = new THREE.Group();
    const collarGeo = new THREE.CylinderGeometry(0.36, 0.41, 0.14, 48);
    const collar = new THREE.Mesh(collarGeo, mats.titanium);
    collar.position.y = 1.03;
    collar.castShadow = true;
    disposables.push(collarGeo);
    capGroup.add(collar);

    const glowGeo = new THREE.TorusGeometry(0.365, 0.014, 10, 48);
    const glow = new THREE.Mesh(glowGeo, mats.amberGlow);
    glow.rotation.x = Math.PI / 2;
    glow.position.y = 1.09;
    disposables.push(glowGeo);
    capGroup.add(glow);

    const domeGeo = new THREE.SphereGeometry(0.33, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const dome = new THREE.Mesh(domeGeo, mats.glass);
    dome.position.y = 1.08;
    disposables.push(domeGeo);
    capGroup.add(dome);

    // Carry arch handle (TubeGeometry)
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 1.02, 0),
      new THREE.Vector3(-0.32, 1.38, 0),
      new THREE.Vector3(0, 1.48, 0),
      new THREE.Vector3(0.32, 1.38, 0),
      new THREE.Vector3(0.34, 1.02, 0),
    ]);
    const archGeo = new THREE.TubeGeometry(archCurve, 32, 0.022, 10, false);
    const arch = new THREE.Mesh(archGeo, mats.brass);
    arch.castShadow = true;
    disposables.push(archGeo);
    capGroup.add(arch);

    registerPart(capGroup, 0.36);
  }

  return { group, parts };
}

export const InstrumentStudio3D: React.FC<InstrumentStudio3DProps> = ({
  category,
  variantHex,
  productName,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [turntable, setTurntable] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [lightMood, setLightMood] = useState<LightMood>('studio');

  const turntableRef = useRef(turntable);
  const explodedRef = useRef(exploded);
  const lightMoodRef = useRef(lightMood);
  const primaryMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const resetCamRef = useRef<(() => void) | null>(null);

  turntableRef.current = turntable;
  explodedRef.current = exploded;
  lightMoodRef.current = lightMood;

  // Update finish swatch dynamically without recreating the WebGL context
  useEffect(() => {
    if (primaryMatRef.current) {
      primaryMatRef.current.color.set(variantHex);
    }
  }, [variantHex]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 480;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x05070a, 1);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070a);
    scene.fog = new THREE.FogExp2(0x05070a, 0.085);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    const defaultPos = new THREE.Vector3(2.8, 1.9, 3.1);
    camera.position.copy(defaultPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.65, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.8;
    controls.maxDistance = 7.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    resetCamRef.current = () => {
      camera.position.copy(defaultPos);
      controls.target.set(0, 0.65, 0);
      controls.update();
    };

    // Studio lighting: warm key + cool hemisphere fill
    const keyLight = new THREE.DirectionalLight(0xffe6c2, 2.8);
    keyLight.position.set(3.8, 5.2, 3.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 14;
    const d = 2.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0x9ec2eb, 0x141920, 0.9);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xe5a038, 1.15);
    rimLight.position.set(-3.5, 2.2, -3.2);
    scene.add(rimLight);

    // Procedural PBR textures (zero external fetches)
    const { bumpMap, roughnessMap } = createBrushedMetalMaps();
    const shadowTex = createContactShadowMap();

    const disposables: Array<{ dispose: () => void }> = [bumpMap, roughnessMap, shadowTex, envTex];

    const primaryMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(variantHex),
      metalness: 0.72,
      roughness: 0.34,
      bumpMap,
      bumpScale: 0.008,
      roughnessMap,
    });
    primaryMatRef.current = primaryMat;

    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x6f7d8f,
      metalness: 0.86,
      roughness: 0.28,
      bumpMap,
      bumpScale: 0.005,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd0a255,
      metalness: 0.92,
      roughness: 0.22,
    });

    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x181c22,
      metalness: 0.08,
      roughness: 0.86,
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4e6fa,
      metalness: 0.05,
      roughness: 0.08,
      transmission: 0.52,
      transparent: true,
      opacity: 0.88,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    const amberGlowMat = new THREE.MeshStandardMaterial({
      color: 0xe5a038,
      emissive: 0xe5a038,
      emissiveIntensity: 1.4,
      roughness: 0.3,
    });

    disposables.push(primaryMat, titaniumMat, brassMat, rubberMat, glassMat, amberGlowMat);

    // Bevelled dark obsidian studio plinth + soft radial contact shadow
    const plinthGeo = new THREE.CylinderGeometry(1.18, 1.28, 0.14, 64);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f14,
      metalness: 0.45,
      roughness: 0.62,
      bumpMap,
      bumpScale: 0.003,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.07;
    plinth.receiveShadow = true;
    scene.add(plinth);
    disposables.push(plinthGeo, plinthMat);

    const floorShadowGeo = new THREE.PlaneGeometry(2.6, 2.6);
    const floorShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const floorShadow = new THREE.Mesh(floorShadowGeo, floorShadowMat);
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.y = 0.002;
    scene.add(floorShadow);
    disposables.push(floorShadowGeo, floorShadowMat);

    const { group: instrument, parts } = buildCompositeInstrument(
      category,
      {
        primary: primaryMat,
        titanium: titaniumMat,
        brass: brassMat,
        rubber: rubberMat,
        glass: glassMat,
        amberGlow: amberGlowMat,
      },
      disposables
    );
    scene.add(instrument);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    let raf = 0;
    let disposed = false;
    let last = performance.now();
    let explodeProgress = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.06, (now - last) / 1000);
      last = now;

      if (turntableRef.current) {
        instrument.rotation.y += dt * 0.32;
      }

      const targetExplode = explodedRef.current ? 1 : 0;
      explodeProgress = THREE.MathUtils.damp(explodeProgress, targetExplode, 5.2, dt);
      for (const p of parts) {
        p.obj.position.copy(p.basePos).addScaledVector(p.offset, explodeProgress);
      }

      const mood = lightMoodRef.current;
      if (mood === 'golden') {
        keyLight.color.setHex(0xffc97d);
        keyLight.intensity = 3.1;
        rimLight.intensity = 1.65;
        hemiLight.intensity = 0.65;
      } else if (mood === 'crisp') {
        keyLight.color.setHex(0xf2f6ff);
        keyLight.intensity = 2.9;
        rimLight.intensity = 0.7;
        hemiLight.intensity = 1.1;
      } else {
        keyLight.color.setHex(0xffe6c2);
        keyLight.intensity = 2.8;
        rimLight.intensity = 1.15;
        hemiLight.intensity = 0.9;
      }

      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      primaryMatRef.current = null;
      resetCamRef.current = null;
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [category]);

  const cycleMood = () => {
    setLightMood((m) => (m === 'studio' ? 'golden' : m === 'golden' ? 'crisp' : 'studio'));
  };

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#05070A] select-none ${className}`}>
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label={`Interactive 3D inspection view of ${productName}`}
      />

      {/* Quiet hairline translucent glass bottom dock (zero backdrop-blur over WebGL) */}
      <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1 px-2 py-1 bg-[#05070A]/68 border border-[#E6ECF2]/[0.09] text-[10px] font-mono-tabular uppercase tracking-[0.12em]">
        <button
          type="button"
          onClick={() => setTurntable((t) => !t)}
          className={`inline-flex items-center gap-1 px-2 py-1 cursor-pointer transition-colors ${
            turntable ? 'text-[#E5A038]' : 'text-[#8D9CAD] hover:text-[#E6ECF2]'
          }`}
        >
          {turntable ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          Spin
        </button>
        <span className="h-3 w-px bg-[#E6ECF2]/10" aria-hidden="true" />
        <button
          type="button"
          onClick={() => setExploded((e) => !e)}
          className={`inline-flex items-center gap-1 px-2 py-1 cursor-pointer transition-colors ${
            exploded ? 'text-[#E5A038]' : 'text-[#8D9CAD] hover:text-[#E6ECF2]'
          }`}
        >
          <Layers className="w-3 h-3" />
          {exploded ? 'Assemble' : 'Explode'}
        </button>
        <span className="h-3 w-px bg-[#E6ECF2]/10" aria-hidden="true" />
        <button
          type="button"
          onClick={cycleMood}
          className="inline-flex items-center gap-1 px-2 py-1 text-[#8D9CAD] hover:text-[#E5A038] cursor-pointer transition-colors"
        >
          <Sun className="w-3 h-3" />
          {lightMood}
        </button>
        <span className="h-3 w-px bg-[#E6ECF2]/10" aria-hidden="true" />
        <button
          type="button"
          onClick={() => resetCamRef.current?.()}
          title="Reset camera"
          aria-label="Reset camera"
          className="p-1 text-[#8D9CAD] hover:text-[#E5A038] cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
