import * as THREE from 'three';

export interface ProceduralPBRSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % freq) + freq) % freq;
  const iy0 = ((y0 % freq) + freq) % freq;
  const ix1 = (ix0 + 1) % freq;
  const iy1 = (iy0 + 1) % freq;

  const a = hash2(ix0, iy0, seed);
  const b = hash2(ix1, iy0, seed);
  const c = hash2(ix0, iy1, seed);
  const d = hash2(ix1, iy1, seed);

  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbmTileable(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += tileableNoise(u, v, freq, seed + i * 19.3) * amp;
    norm += amp;
    freq *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dy = (height[yp * size + x] - height[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isSRGB: boolean,
  repeat: number,
  anisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tileable photogrammetry-grade micro-relief detail normal map blended onto
 * NASA Earth continents so mountain ranges, deserts, and urban shelves read sharply.
 */
export function createTerrainDetailNormalMap(size = 256, anisotropy = 4): THREE.CanvasTexture {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const base = fbmTileable(u, v, 6, 4, 13);
      const ridge = 1 - Math.abs(fbmTileable(u, v, 10, 3, 47) * 2 - 1);
      const grit = fbmTileable(u, v, 24, 2, 89);
      height[y * size + x] = base * 0.45 + ridge * 0.35 + grit * 0.2;
    }
  }
  const cNorm = buildNormalFromHeight(height, size, 4.6);
  return finalizeTexture(cNorm, false, 1, anisotropy);
}

/**
 * Dual-channel oceanic current flow map encoding swirling global gyres and coastal eddies.
 */
export function createOceanFlowMapTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // Latitude-biased zonal trade-wind / westerly drift blended with swirling eddy curl
    const lat = (0.5 - v) * Math.PI;
    const zonal = Math.cos(lat * 2.5) * 0.45;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const curl = fbmTileable(u, v, 4, 3, 109) * Math.PI * 2;
      const fx = Math.cos(curl) * 0.6 + zonal;
      const fy = Math.sin(curl) * 0.55;
      const len = Math.max(1, Math.hypot(fx, fy));
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(((fx / len) * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round(((fy / len) * 0.5 + 0.5) * 255);
      img.data[idx + 2] = 128;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Brushed aerospace titanium / aluminum hull PBR maps for orbital station modules & truss.
 */
export function createBrushedTitaniumPBR(size = 256, anisotropy = 4): ProceduralPBRSet {
  const height = new Float32Array(size * size);
  const cMap = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cAo = document.createElement('canvas');
  cMap.width = cRough.width = cAo.width = size;
  cMap.height = cRough.height = cAo.height = size;

  const mapCtx = cMap.getContext('2d')!;
  const roughCtx = cRough.getContext('2d')!;
  const aoCtx = cAo.getContext('2d')!;
  const mapImg = mapCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const streak = hash2(0, y, 17) * 0.65 + hash2(0, Math.floor(y / 2), 31) * 0.35;
    const panelH = y % 64 < 2;
    for (let x = 0; x < size; x++) {
      const panelV = x % 64 < 2;
      const seam = panelH || panelV;
      const rivet =
        (x % 64 === 7 || x % 64 === 57) && (y % 64 === 7 || y % 64 === 57);
      const grain = streak * 0.6 + fbmTileable(x / size, y / size, 8, 2, 41) * 0.4;
      const h = seam ? 0.14 : rivet ? 0.94 : 0.55 + grain * 0.2;
      height[y * size + x] = h;

      // Crisp off-white / light titanium flight module albedo (like ISS Destiny / Columbus hulls)
      const base = seam ? 52 : rivet ? 205 : 158 + grain * 34;
      const idx = (y * size + x) * 4;
      mapImg.data[idx] = Math.round(base * 0.96);
      mapImg.data[idx + 1] = Math.round(base * 0.98);
      mapImg.data[idx + 2] = Math.round(base * 1.02);
      mapImg.data[idx + 3] = 255;

      const rough = Math.round(seam ? 215 : 54 + grain * 60);
      roughImg.data[idx] = roughImg.data[idx + 1] = roughImg.data[idx + 2] = rough;
      roughImg.data[idx + 3] = 255;

      const ao = seam ? 115 : 235;
      aoImg.data[idx] = aoImg.data[idx + 1] = aoImg.data[idx + 2] = ao;
      aoImg.data[idx + 3] = 255;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);
  const cNorm = buildNormalFromHeight(height, size, 4.2);

  return {
    map: finalizeTexture(cMap, true, 1, anisotropy),
    normalMap: finalizeTexture(cNorm, false, 1, anisotropy),
    roughnessMap: finalizeTexture(cRough, false, 1, anisotropy),
    aoMap: finalizeTexture(cAo, false, 1, anisotropy),
  };
}

/**
 * Photovoltaic monocrystalline solar array PBR maps for clearcoat orbital solar wings.
 */
export function createSolarArrayPBR(size = 256, anisotropy = 4): ProceduralPBRSet {
  const height = new Float32Array(size * size);
  const cMap = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cAo = document.createElement('canvas');
  cMap.width = cRough.width = cAo.width = size;
  cMap.height = cRough.height = cAo.height = size;

  const mapCtx = cMap.getContext('2d')!;
  const roughCtx = cRough.getContext('2d')!;
  const aoCtx = cAo.getContext('2d')!;
  const mapImg = mapCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const cellY = y % 32;
    const majorY = y % 64 < 2;
    for (let x = 0; x < size; x++) {
      const cellX = x % 32;
      const majorX = x % 64 < 2;
      const busbar = cellY === 15 || cellY === 16 || cellX === 0 || cellX === 1 || cellY === 0;
      const trace = (cellX % 8 === 0) && !majorY;
      const cellTint = hash2(Math.floor(x / 32), Math.floor(y / 32), 63);
      const h = majorX || majorY ? 0.15 : busbar ? 0.72 : 0.56;
      height[y * size + x] = h;

      const idx = (y * size + x) * 4;
      if (majorX || majorY) {
        mapImg.data[idx] = 28;
        mapImg.data[idx + 1] = 32;
        mapImg.data[idx + 2] = 38;
      } else if (busbar) {
        // Warm copper-gold Kapton intercell busbars
        mapImg.data[idx] = 178;
        mapImg.data[idx + 1] = 136;
        mapImg.data[idx + 2] = 68;
      } else if (trace) {
        mapImg.data[idx] = 64;
        mapImg.data[idx + 1] = 88;
        mapImg.data[idx + 2] = 128;
      } else {
        // Deep amber-blue ISS silicon wafer tone
        mapImg.data[idx] = Math.round(18 + cellTint * 18);
        mapImg.data[idx + 1] = Math.round(34 + cellTint * 24);
        mapImg.data[idx + 2] = Math.round(72 + cellTint * 36);
      }
      mapImg.data[idx + 3] = 255;

      const rough = majorX || majorY ? 190 : busbar ? 95 : Math.round(32 + cellTint * 26);
      roughImg.data[idx] = roughImg.data[idx + 1] = roughImg.data[idx + 2] = rough;
      roughImg.data[idx + 3] = 255;

      const ao = majorX || majorY ? 120 : 240;
      aoImg.data[idx] = aoImg.data[idx + 1] = aoImg.data[idx + 2] = ao;
      aoImg.data[idx + 3] = 255;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);
  const cNorm = buildNormalFromHeight(height, size, 3.0);

  return {
    map: finalizeTexture(cMap, true, 2, anisotropy),
    normalMap: finalizeTexture(cNorm, false, 2, anisotropy),
    roughnessMap: finalizeTexture(cRough, false, 2, anisotropy),
    aoMap: finalizeTexture(cAo, false, 2, anisotropy),
  };
}

/**
 * Crinkled gold Kapton MLI thermal blanket PBR maps for authentic satellite buses.
 */
export function createThermalFoilPBR(size = 128, anisotropy = 4): ProceduralPBRSet {
  const height = new Float32Array(size * size);
  const cMap = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cAo = document.createElement('canvas');
  cMap.width = cRough.width = cAo.width = size;
  cMap.height = cRough.height = cAo.height = size;

  const mapCtx = cMap.getContext('2d')!;
  const roughCtx = cRough.getContext('2d')!;
  const aoCtx = cAo.getContext('2d')!;
  const mapImg = mapCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const crinkle = Math.abs(fbmTileable(u, v, 8, 4, 29) * 2 - 1);
      const fine = Math.abs(fbmTileable(u, v, 16, 2, 77) * 2 - 1);
      const h = 1 - (crinkle * 0.65 + fine * 0.35);
      height[y * size + x] = h;

      const idx = (y * size + x) * 4;
      mapImg.data[idx] = Math.round(205 + h * 42);
      mapImg.data[idx + 1] = Math.round(150 + h * 40);
      mapImg.data[idx + 2] = Math.round(48 + h * 26);
      mapImg.data[idx + 3] = 255;

      const rough = Math.round(38 + (1 - h) * 86);
      roughImg.data[idx] = roughImg.data[idx + 1] = roughImg.data[idx + 2] = rough;
      roughImg.data[idx + 3] = 255;

      const ao = Math.round(160 + h * 92);
      aoImg.data[idx] = aoImg.data[idx + 1] = aoImg.data[idx + 2] = ao;
      aoImg.data[idx + 3] = 255;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);
  const cNorm = buildNormalFromHeight(height, size, 8.0);

  return {
    map: finalizeTexture(cMap, true, 1, anisotropy),
    normalMap: finalizeTexture(cNorm, false, 1, anisotropy),
    roughnessMap: finalizeTexture(cRough, false, 1, anisotropy),
    aoMap: finalizeTexture(cAo, false, 1, anisotropy),
  };
}

/**
 * Soft radial contact shadow decal texture grounding stations, hubs, and coastal clusters.
 */
export function createContactShadowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.06,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(2, 4, 8, 0.78)');
  grad.addColorStop(0.45, 'rgba(2, 4, 8, 0.36)');
  grad.addColorStop(1, 'rgba(2, 4, 8, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft organic wisp texture for volumetric volcanic/wildfire smoke plumes and mist.
 */
export function createSoftSmokeTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 2 - 1;
      const dist = Math.sqrt(nx * nx + ny * ny);
      const radial = Math.max(0, 1 - dist);
      const wisp = fbmTileable(x / size, y / size, 4, 4, 211);
      const a = Math.pow(radial, 1.85) * (0.42 + wisp * 0.88);
      const idx = (y * size + x) * 4;
      img.data[idx] = 236;
      img.data[idx + 1] = 240;
      img.data[idx + 2] = 248;
      img.data[idx + 3] = Math.round(Math.min(1, a) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function disposePBRSet(set: ProceduralPBRSet): void {
  set.map.dispose();
  set.normalMap.dispose();
  set.roughnessMap.dispose();
  set.aoMap.dispose();
}
