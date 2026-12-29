import * as THREE from 'three';

/* ── 1. Deterministic Seeded PRNG ──────────────────────────────────────────── */
export function createRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iy: number, seed: number): number {
  let n = ix * 374761393 + iy * 668265263 + seed * 1442695041;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number, seed: number, octaves = 5): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(x * freq, y * freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return val / norm;
}

/* ── 2. Procedural Heightfield + Sediment Buffer ───────────────────────────── */
export interface TerrainField {
  size: number;
  seed: number;
  height: Float32Array;
  sediment: Float32Array;
  erodedIterations: number;
}

export function generateTerrainField(size = 128, seed = 42): TerrainField {
  const height = new Float32Array(size * size);
  const sediment = new Float32Array(size * size);

  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const nz = z / size;
      const cx = nx - 0.5;
      const cz = nz - 0.5;
      const dist = Math.hypot(cx, cz);

      // Ridged mountain belt encircling a flattened central outpost basin
      const ridgeRaw = 1 - Math.abs(fbm2D(nx * 4.5, nz * 4.5, seed, 5) * 2 - 1);
      const ridge = ridgeRaw * ridgeRaw;
      const detail = fbm2D(nx * 10.5, nz * 10.5, seed + 97, 4) * 0.22;
      const basinFlat = Math.min(1, Math.max(0, (dist - 0.14) / 0.22));
      const rimFalloff = 1 - Math.min(1, Math.max(0, (dist - 0.42) / 0.12)) * 0.45;

      const h = (0.12 + ridge * 0.72 * basinFlat + detail * (0.4 + 0.6 * basinFlat)) * rimFalloff;
      height[z * size + x] = Math.max(0, Math.min(1, h));
    }
  }

  return { size, seed, height, sediment, erodedIterations: 0 };
}

/* ── 3. Droplet-Based Hydraulic Erosion Solver ─────────────────────────────── */
export function runHydraulicErosion(field: TerrainField, droplets = 1600): TerrainField {
  const { size, height, sediment } = field;
  const rng = createRng(field.seed + field.erodedIterations * 17 + 7);
  const inertia = 0.28;
  const sedimentCapFactor = 3.6;
  const minCap = 0.008;
  const erodeSpeed = 0.34;
  const depositSpeed = 0.32;
  const evaporateSpeed = 0.024;
  const gravity = 4.2;
  const maxSteps = 44;

  for (let d = 0; d < droplets; d++) {
    let posX = 2 + rng() * (size - 4);
    let posY = 2 + rng() * (size - 4);
    let dirX = 0;
    let dirY = 0;
    let speed = 1;
    let water = 1;
    let carry = 0;

    for (let step = 0; step < maxSteps; step++) {
      const ix = Math.floor(posX);
      const iy = Math.floor(posY);
      if (ix < 1 || ix >= size - 2 || iy < 1 || iy >= size - 2) break;

      const fx = posX - ix;
      const fy = posY - iy;
      const idx = iy * size + ix;

      const hNW = height[idx];
      const hNE = height[idx + 1];
      const hSW = height[idx + size];
      const hSE = height[idx + size + 1];

      // Gradient & current bilinear height
      const gradX = (hNE - hNW) * (1 - fy) + (hSE - hSW) * fy;
      const gradY = (hSW - hNW) * (1 - fx) + (hSE - hNE) * fx;
      const curH = hNW * (1 - fx) * (1 - fy) + hNE * fx * (1 - fy) + hSW * (1 - fx) * fy + hSE * fx * fy;

      dirX = dirX * inertia - gradX * (1 - inertia);
      dirY = dirY * inertia - gradY * (1 - inertia);
      const len = Math.hypot(dirX, dirY);
      if (len < 1e-5) {
        const a = rng() * Math.PI * 2;
        dirX = Math.cos(a);
        dirY = Math.sin(a);
      } else {
        dirX /= len;
        dirY /= len;
      }

      posX += dirX;
      posY += dirY;
      if (posX < 1 || posX >= size - 2 || posY < 1 || posY >= size - 2) break;

      const nix = Math.floor(posX);
      const niy = Math.floor(posY);
      const nfx = posX - nix;
      const nfy = posY - niy;
      const nidx = niy * size + nix;
      const newH =
        height[nidx] * (1 - nfx) * (1 - nfy) +
        height[nidx + 1] * nfx * (1 - nfy) +
        height[nidx + size] * (1 - nfx) * nfy +
        height[nidx + size + 1] * nfx * nfy;

      const deltaH = newH - curH;
      const cap = Math.max(-deltaH * speed * water * sedimentCapFactor, minCap);

      if (carry > cap || deltaH > 0) {
        const dep = deltaH > 0 ? Math.min(deltaH, carry) : (carry - cap) * depositSpeed;
        carry -= dep;
        height[idx] = Math.min(1, height[idx] + dep * (1 - fx) * (1 - fy));
        height[idx + 1] = Math.min(1, height[idx + 1] + dep * fx * (1 - fy));
        height[idx + size] = Math.min(1, height[idx + size] + dep * (1 - fx) * fy);
        height[idx + size + 1] = Math.min(1, height[idx + size + 1] + dep * fx * fy);
        sediment[idx] = Math.min(1, sediment[idx] + dep * 6.5);
      } else {
        const er = Math.min((cap - carry) * erodeSpeed, -deltaH);
        const w0 = (1 - fx) * (1 - fy);
        const w1 = fx * (1 - fy);
        const w2 = (1 - fx) * fy;
        const w3 = fx * fy;
        height[idx] = Math.max(0, height[idx] - er * w0);
        height[idx + 1] = Math.max(0, height[idx + 1] - er * w1);
        height[idx + size] = Math.max(0, height[idx + size] - er * w2);
        height[idx + size + 1] = Math.max(0, height[idx + size + 1] - er * w3);
        carry += er;
      }

      speed = Math.sqrt(Math.max(0.05, speed * speed + deltaH * gravity));
      water *= 1 - evaporateSpeed;
    }
  }

  field.erodedIterations += droplets;
  return field;
}

/* ── 4. Height + Sediment DataTexture + Baked AO Lightmap ──────────────────── */
export function buildTerrainTextures(field: TerrainField): {
  heightTex: THREE.DataTexture;
  lightmapTex: THREE.DataTexture;
} {
  const { size, height, sediment } = field;
  const hData = new Uint8Array(size * size * 4);
  const aoData = new Uint8Array(size * size * 4);

  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const idx = z * size + x;
      const h = height[idx];
      const s = Math.min(1, sediment[idx]);

      const hL = height[z * size + Math.max(0, x - 1)];
      const hR = height[z * size + Math.min(size - 1, x + 1)];
      const hD = height[Math.max(0, z - 1) * size + x];
      const hU = height[Math.min(size - 1, z + 1) * size + x];

      const slope = Math.min(1, Math.hypot(hR - hL, hU - hD) * 7.5);
      // Simple moisture estimate from low basins + sediment channels
      const moist = Math.max(0, Math.min(1, s * 1.4 + (1 - h) * 0.25));

      const o = idx * 4;
      hData[o] = Math.round(h * 255);
      hData[o + 1] = Math.round(s * 255);
      hData[o + 2] = Math.round(slope * 255);
      hData[o + 3] = Math.round(moist * 255);

      // Baked Ambient Occlusion & concavity skylight irradiance
      let occ = 0;
      const radii = [2, 5];
      for (const rad of radii) {
        const avgNeighbors =
          (height[z * size + Math.max(0, x - rad)] +
            height[z * size + Math.min(size - 1, x + rad)] +
            height[Math.max(0, z - rad) * size + x] +
            height[Math.min(size - 1, z + rad) * size + x]) *
          0.25;
        occ += Math.max(0, avgNeighbors - h) * (rad === 2 ? 3.8 : 2.1);
      }
      const ao = Math.max(0.28, Math.min(1, 1 - occ));
      // Soft baked sky irradiance tinting recesses cool slate, ridges warm ivory
      aoData[o] = Math.round(Math.min(255, ao * (242 + (1 - ao) * -28)));
      aoData[o + 1] = Math.round(Math.min(255, ao * 238));
      aoData[o + 2] = Math.round(Math.min(255, ao * (232 + (1 - ao) * 20)));
      aoData[o + 3] = 255;
    }
  }

  const heightTex = new THREE.DataTexture(hData, size, size, THREE.RGBAFormat);
  heightTex.wrapS = THREE.ClampToEdgeWrapping;
  heightTex.wrapT = THREE.ClampToEdgeWrapping;
  heightTex.magFilter = THREE.LinearFilter;
  heightTex.minFilter = THREE.LinearFilter;
  heightTex.needsUpdate = true;

  const lightmapTex = new THREE.DataTexture(aoData, size, size, THREE.RGBAFormat);
  lightmapTex.wrapS = THREE.ClampToEdgeWrapping;
  lightmapTex.wrapT = THREE.ClampToEdgeWrapping;
  lightmapTex.magFilter = THREE.LinearFilter;
  lightmapTex.minFilter = THREE.LinearFilter;
  lightmapTex.colorSpace = THREE.SRGBColorSpace;
  lightmapTex.needsUpdate = true;

  return { heightTex, lightmapTex };
}

export function sampleTerrainHeight(field: TerrainField, wx: number, wz: number, worldSpan: number, heightScale: number): number {
  const u = wx / worldSpan + 0.5;
  const v = wz / worldSpan + 0.5;
  const fx = Math.max(0, Math.min(field.size - 1.001, u * (field.size - 1)));
  const fz = Math.max(0, Math.min(field.size - 1.001, v * (field.size - 1)));
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const s = field.size;
  const h00 = field.height[iz * s + ix];
  const h10 = field.height[iz * s + ix + 1];
  const h01 = field.height[(iz + 1) * s + ix];
  const h11 = field.height[(iz + 1) * s + ix + 1];
  const top = h00 + (h10 - h00) * tx;
  const bot = h01 + (h11 - h01) * tx;
  return (top + (bot - top) * tz) * heightScale;
}

/* ── 5. Concentric Geometry Clipmap Ring Builder ───────────────────────────── */
export function createClipmapRingGeometry(innerHalf: number, outerHalf: number, segments = 40): THREE.BufferGeometry {
  // Creates a seamless square terrain ring or solid center block depending on innerHalf === 0
  if (innerHalf <= 0) {
    const g = new THREE.PlaneGeometry(outerHalf * 2, outerHalf * 2, segments, segments);
    g.rotateX(-Math.PI / 2);
    return g;
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const step = (outerHalf * 2) / segments;
  let vBase = 0;

  const pushStrip = (x0: number, x1: number, z0: number, z1: number, nx: number, nz: number) => {
    const start = vBase;
    for (let iz = 0; iz <= nz; iz++) {
      for (let ix = 0; ix <= nx; ix++) {
        const x = x0 + ((x1 - x0) * ix) / nx;
        const z = z0 + ((z1 - z0) * iz) / nz;
        positions.push(x, 0, z);
        uvs.push(x / (outerHalf * 2) + 0.5, z / (outerHalf * 2) + 0.5);
        vBase++;
      }
    }
    const stride = nx + 1;
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = start + iz * stride + ix;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  };

  const sideSegs = Math.max(4, Math.round((outerHalf - innerHalf) / step));
  pushStrip(-outerHalf, outerHalf, -outerHalf, -innerHalf, segments, sideSegs);
  pushStrip(-outerHalf, outerHalf, innerHalf, outerHalf, segments, sideSegs);
  pushStrip(-outerHalf, -innerHalf, -innerHalf, innerHalf, sideSegs, Math.max(8, Math.round((innerHalf * 2) / step)));
  pushStrip(innerHalf, outerHalf, -innerHalf, innerHalf, sideSegs, Math.max(8, Math.round((innerHalf * 2) / step)));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/* ── 6. Mesh Quantization (Int16 Normalized Vertex Packing) ────────────────── */
export interface QuantizedGeometryInfo {
  originalBytes: number;
  quantizedBytes: number;
  ratioPct: number;
}

export function quantizeBufferGeometryPositions(geo: THREE.BufferGeometry): QuantizedGeometryInfo {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;
  let maxAbs = 0.0001;
  for (let i = 0; i < arr.length; i++) {
    const a = Math.abs(arr[i]);
    if (a > maxAbs) maxAbs = a;
  }

  // Pack Float32 into Int16 quantized buffer then store scale metadata on geometry
  const packed = new Int16Array(arr.length);
  const dequant = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    const q = Math.max(-32767, Math.min(32767, Math.round((arr[i] / maxAbs) * 32767)));
    packed[i] = q;
    dequant[i] = (q / 32767) * maxAbs;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(dequant, 3));
  geo.userData.quantizedScale = maxAbs;
  geo.userData.quantizedPackedBytes = packed.byteLength;
  geo.computeBoundingSphere();
  geo.computeBoundingBox();

  return {
    originalBytes: arr.byteLength,
    quantizedBytes: packed.byteLength,
    ratioPct: Math.round((packed.byteLength / arr.byteLength) * 100),
  };
}

/* ── 7. Procedural Aerospace Trim Sheet Texture ────────────────────────────── */
export function createTrimSheetTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181E26';
  ctx.fillRect(0, 0, size, size);

  // Band 1: Brushed dark titanium armor plates + rivets
  const grad1 = ctx.createLinearGradient(0, 0, 0, size * 0.28);
  grad1.addColorStop(0, '#27313E');
  grad1.addColorStop(0.5, '#1D252F');
  grad1.addColorStop(1, '#121820');
  ctx.fillStyle = grad1;
  ctx.fillRect(0, 0, size, size * 0.28);
  ctx.strokeStyle = 'rgba(230,236,242,0.16)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= size; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size * 0.28);
    ctx.stroke();
    ctx.fillStyle = 'rgba(230,236,242,0.28)';
    ctx.fillRect(x + 8, 12, 4, 4);
    ctx.fillRect(x + 8, size * 0.24, 4, 4);
  }

  // Band 2: Solar Amber hazard chevron trim strip
  ctx.fillStyle = '#12171D';
  ctx.fillRect(0, size * 0.28, size, size * 0.14);
  ctx.fillStyle = '#E5A038';
  for (let x = -size; x < size * 2; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, size * 0.42);
    ctx.lineTo(x + 18, size * 0.42);
    ctx.lineTo(x + 40, size * 0.28);
    ctx.lineTo(x + 22, size * 0.28);
    ctx.closePath();
    ctx.fill();
  }

  // Band 3: Recessed louver radiator vents
  ctx.fillStyle = '#0D1218';
  ctx.fillRect(0, size * 0.42, size, size * 0.26);
  for (let y = size * 0.44; y < size * 0.67; y += 12) {
    ctx.fillStyle = '#242D39';
    ctx.fillRect(10, y, size - 20, 6);
    ctx.fillStyle = 'rgba(229,160,56,0.18)';
    ctx.fillRect(10, y + 6, size - 20, 1.5);
  }

  // Band 4: Photovoltaic cell array grid
  ctx.fillStyle = '#0D1520';
  ctx.fillRect(0, size * 0.68, size, size * 0.32);
  ctx.strokeStyle = 'rgba(229,160,56,0.45)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= size; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, size * 0.68);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  for (let y = size * 0.68; y <= size; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/* ── 8. Billboard Impostor Silhouette Texture ──────────────────────────────── */
export function createImpostorTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Crisp distant basalt spire / relay silhouette with warm Solar Amber beacon tip
  const cx = size / 2;
  const grad = ctx.createLinearGradient(0, size * 0.14, 0, size);
  grad.addColorStop(0, '#3C4654');
  grad.addColorStop(0.55, '#1B212A');
  grad.addColorStop(1, '#090C10');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - 28, size);
  ctx.lineTo(cx - 18, size * 0.48);
  ctx.lineTo(cx - 4, size * 0.18);
  ctx.lineTo(cx + 3, size * 0.18);
  ctx.lineTo(cx + 15, size * 0.52);
  ctx.lineTo(cx + 28, size);
  ctx.closePath();
  ctx.fill();

  // Crossbar antenna dish
  ctx.fillStyle = '#4B5768';
  ctx.fillRect(cx - 16, size * 0.3, 32, 3);
  ctx.fillStyle = '#E5A038';
  ctx.beginPath();
  ctx.arc(cx, size * 0.16, 4.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ── 9. Entropy-Driven Wave Function Collapse (WFC) Outpost Solver ─────────── */
export type WfcTile = 'empty' | 'pad' | 'corridor' | 'dome' | 'solar' | 'relay';

export interface WfcPlacement {
  gx: number;
  gz: number;
  tile: WfcTile;
  rotY: number;
}

const WFC_RULES: Record<WfcTile, WfcTile[]> = {
  empty: ['empty', 'solar', 'pad', 'relay', 'corridor'],
  pad: ['empty', 'corridor'],
  corridor: ['corridor', 'dome', 'pad', 'solar', 'empty'],
  dome: ['corridor', 'solar', 'relay'],
  solar: ['solar', 'empty', 'corridor', 'dome'],
  relay: ['empty', 'dome'],
};

const ALL_WFC_TILES: WfcTile[] = ['empty', 'pad', 'corridor', 'dome', 'solar', 'relay'];

export function solveWfcOutpost(gridSize = 7, seed = 101): WfcPlacement[] {
  const rng = createRng(seed);
  const total = gridSize * gridSize;
  const cells: Set<WfcTile>[] = Array.from({ length: total }, () => new Set(ALL_WFC_TILES));
  const collapsed: Array<WfcTile | null> = Array(total).fill(null);

  const idxOf = (x: number, z: number) => z * gridSize + x;

  const propagate = (startX: number, startZ: number) => {
    const queue: Array<[number, number]> = [[startX, startZ]];
    while (queue.length > 0) {
      const [cx, cz] = queue.shift()!;
      const allowedFromHere = new Set<WfcTile>();
      for (const t of cells[idxOf(cx, cz)]) {
        for (const a of WFC_RULES[t]) allowedFromHere.add(a);
      }
      const dirs: Array<[number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dx, dz] of dirs) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= gridSize || nz < 0 || nz >= gridSize) continue;
        const nSet = cells[idxOf(nx, nz)];
        let changed = false;
        for (const cand of Array.from(nSet)) {
          if (!allowedFromHere.has(cand) && nSet.size > 1) {
            nSet.delete(cand);
            changed = true;
          }
        }
        if (changed) queue.push([nx, nz]);
      }
    }
  };

  // Anchor a central habitation dome so every outpost reads cohesively
  const mid = Math.floor(gridSize / 2);
  cells[idxOf(mid, mid)] = new Set(['dome']);
  collapsed[idxOf(mid, mid)] = 'dome';
  propagate(mid, mid);

  for (let step = 0; step < total; step++) {
    let bestIdx = -1;
    let bestEntropy = Infinity;
    for (let i = 0; i < total; i++) {
      if (collapsed[i] !== null) continue;
      const e = cells[i].size + rng() * 0.25;
      if (e < bestEntropy) {
        bestEntropy = e;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;

    const options = Array.from(cells[bestIdx]);
    // Bias weighted selection toward realistic outpost composition
    const weights: Record<WfcTile, number> = {
      empty: 2.2,
      pad: 0.75,
      corridor: 1.8,
      dome: 0.7,
      solar: 1.25,
      relay: 0.6,
    };
    const sum = options.reduce((acc, t) => acc + weights[t], 0);
    let pick = rng() * sum;
    let chosen: WfcTile = options[0];
    for (const t of options) {
      pick -= weights[t];
      if (pick <= 0) {
        chosen = t;
        break;
      }
    }

    collapsed[bestIdx] = chosen;
    cells[bestIdx] = new Set([chosen]);
    propagate(bestIdx % gridSize, Math.floor(bestIdx / gridSize));
  }

  const out: WfcPlacement[] = [];
  for (let z = 0; z < gridSize; z++) {
    for (let x = 0; x < gridSize; x++) {
      const tile = collapsed[idxOf(x, z)] ?? 'empty';
      if (tile === 'empty') continue;
      out.push({
        gx: x - mid,
        gz: z - mid,
        tile,
        rotY: Math.floor(rng() * 4) * (Math.PI / 2),
      });
    }
  }
  return out;
}

/* ── 10. Generic Zero-GC Object Pool ───────────────────────────────────────── */
export interface ObjectPool<T> {
  items: T[];
  acquire: () => T;
  activeCount: () => number;
}

export function createObjectPool<T>(size: number, factory: (index: number) => T, isActive: (item: T) => boolean): ObjectPool<T> {
  const items = Array.from({ length: size }, (_, i) => factory(i));
  let cursor = 0;
  return {
    items,
    acquire: () => {
      const item = items[cursor % size];
      cursor += 1;
      return item;
    },
    activeCount: () => items.reduce((c, it) => c + (isActive(it) ? 1 : 0), 0),
  };
}

/* ── 11. Quaternion Flight Orientation & Roll Banking Helper ───────────────── */
const _qYaw = new THREE.Quaternion();
const _qPitch = new THREE.Quaternion();
const _qRoll = new THREE.Quaternion();
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);

export function computeBankedFlightQuaternion(
  yawRad: number,
  pitchRad: number,
  bankRollRad: number,
  out = new THREE.Quaternion()
): THREE.Quaternion {
  _qYaw.setFromAxisAngle(_axisY, yawRad);
  _qPitch.setFromAxisAngle(_axisX, pitchRad);
  _qRoll.setFromAxisAngle(_axisZ, bankRollRad);
  return out.copy(_qYaw).multiply(_qPitch).multiply(_qRoll).normalize();
}
