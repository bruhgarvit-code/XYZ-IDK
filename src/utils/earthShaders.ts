/**
 * 60 FPS Hyper-Realistic Planetary Earth Shader (Single-Pass Direct ACES HDR):
 * - Real NASA Blue Marble + Black Marble + Topography + Water Mask + crisp Cloud Shadow projection
 * - Silk-smooth analytical ocean waves (ZERO noisy Moiré static!) + subtle current flow drift
 * - Interactive click-on-ocean spherical Ripple Simulation (4 simultaneous concentric waves)
 * - Deep sapphire bathymetry, turquoise coastal shelves, clean surf foam & silky solar glint
 * - 4 Real-Time GPU Vision Modes:
 *   0 = Normal (Photorealistic NASA orbital view)
 *   1 = Thermal IR (GOES-style infrared spectrum)
 *   2 = Night Vision (Phosphor-green optical intensifier + subtle scanlines)
 *   3 = Radar SAR (Tactical emerald coastlines + live sweeping longitudinal scan wave)
 */
export const PLANET_EARTH_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vObjNormal;

  void main() {
    vUv = uv;
    vObjNormal = normalize(normal);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const PLANET_EARTH_FRAGMENT_SHADER = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uBumpMap;
  uniform sampler2D uWaterMap;
  uniform sampler2D uCloudMap;
  uniform sampler2D uFlowMap;
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uCloudRotY;
  uniform float uCloudsEnabled;
  uniform float uBumpScale;
  uniform float uVisionMode; // 0=Normal, 1=Thermal IR, 2=Night Vision, 3=Radar SAR
  uniform vec4 uRipples[4]; // xyz = unit sphere direction, w = birth time (negative = inactive)

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vObjNormal;

  // Screen-space derivative bump mapping for crisp mountain/relief shading
  vec3 perturbNormal(vec3 N, vec3 pos, float height, float scale) {
    vec3 dPosX = dFdx(pos);
    vec3 dPosY = dFdy(pos);
    float dHx = dFdx(height);
    float dHy = dFdy(height);
    vec3 r1 = cross(dPosY, N);
    vec3 r2 = cross(N, dPosX);
    float det = dot(dPosX, r1);
    if (abs(det) < 1e-7) return N;
    vec3 surfGrad = sign(det) * (dHx * r1 + dHy * r2);
    return normalize(abs(det) * N - surfGrad * scale);
  }

  void buildTangentFrame(vec3 N, out vec3 T, out vec3 B) {
    vec3 ref = abs(N.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    T = normalize(cross(ref, N));
    B = normalize(cross(N, T));
  }

  // Smooth soft shadow projected from the real NASA cloud layer onto Earth below
  float sampleCloudShadow(vec2 uv, vec3 L, vec3 N, vec3 T, vec3 B) {
    if (uCloudsEnabled < 0.5) return 0.0;
    vec2 sunStep = vec2(dot(L, T), dot(L, B)) * 0.0065;
    float uRot = fract(uv.x - uCloudRotY / 6.2831853 + sunStep.x);
    float vClamp = clamp(uv.y + sunStep.y, 0.005, 0.995);
    float d = texture2D(uCloudMap, vec2(uRot, vClamp)).r;
    return smoothstep(0.22, 0.85, d);
  }

  // Smooth analytical Gerstner-style wave slopes (zero high-frequency noise or Moiré!)
  vec2 oceanWaveSlope(vec2 uv, vec2 flow, float t) {
    vec2 p = uv * vec2(110.0, 55.0) + flow * 0.35;
    float sx = 0.0;
    float sy = 0.0;

    // Swell 1: gentle eastward trade swell
    float a1 = p.x * 1.1 + p.y * 0.45 + t * 0.95;
    sx += cos(a1) * 0.42;
    sy += cos(a1) * 0.17;

    // Swell 2: diagonal Atlantic/Pacific cross-swell
    float a2 = p.x * -0.75 + p.y * 1.35 + t * 0.72;
    sx += cos(a2) * -0.26;
    sy += cos(a2) * 0.44;

    // Swell 3: broader rolling basin undulation
    float a3 = p.x * 0.42 + p.y * -0.58 - t * 0.55;
    sx += cos(a3) * 0.22;
    sy += cos(a3) * -0.30;

    return vec2(sx, sy) * 0.048;
  }

  // Scientific NOAA-style infrared color ramp for Thermal IR mode
  vec3 thermalRamp(float heat) {
    vec3 c0 = vec3(0.03, 0.04, 0.18); // Polar / deep cold ocean
    vec3 c1 = vec3(0.06, 0.28, 0.58); // Cool ocean
    vec3 c2 = vec3(0.10, 0.62, 0.45); // Temperate coastal
    vec3 c3 = vec3(0.92, 0.78, 0.18); // Warm landmass
    vec3 c4 = vec3(0.96, 0.30, 0.12); // Hot arid / dense city
    vec3 c5 = vec3(1.00, 0.96, 0.88); // Peak thermal anomaly
    if (heat < 0.22) return mix(c0, c1, heat / 0.22);
    if (heat < 0.42) return mix(c1, c2, (heat - 0.22) / 0.20);
    if (heat < 0.64) return mix(c2, c3, (heat - 0.42) / 0.22);
    if (heat < 0.84) return mix(c3, c4, (heat - 0.64) / 0.20);
    return mix(c4, c5, clamp((heat - 0.84) / 0.16, 0.0, 1.0));
  }

  void main() {
    vec3 geoN = normalize(vWorldNormal);
    vec3 unitDir = normalize(vObjNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    vec3 T, B;
    buildTangentFrame(geoN, T, B);

    // Core NASA satellite maps (linear space)
    vec3 dayRaw = texture2D(uDayMap, vUv).rgb;
    vec3 nightRaw = texture2D(uNightMap, vUv).rgb;
    float elev = texture2D(uBumpMap, vUv).r;
    float waterRaw = texture2D(uWaterMap, vUv).r;

    // 2-tap lightweight coastal gradient for clean shoreline edge & shelf tint
    float wmN = texture2D(uWaterMap, vec2(vUv.x, min(0.999, vUv.y + 0.0026))).r;
    float wmE = texture2D(uWaterMap, vec2(fract(vUv.x + 0.0018), vUv.y)).r;
    float shoreDelta = abs(waterRaw - wmN) + abs(waterRaw - wmE);
    float waterAvg = (waterRaw + wmN + wmE) * 0.3333;
    float shoreEdge = clamp(waterRaw * (1.0 - waterAvg) * 3.2, 0.0, 1.0);
    float shallowShelf = clamp(waterRaw * smoothstep(0.98, 0.46, waterAvg), 0.0, 1.0);

    float waterMask = smoothstep(0.32, 0.72, waterRaw);
    float landMask = 1.0 - waterMask;
    vec3 dayAlbedo = pow(max(dayRaw, vec3(0.0)), vec3(2.2));
    vec3 nightLights = pow(max(nightRaw, vec3(0.0)), vec3(1.75));
    float ndotlGeo = dot(geoN, L);
    float dayFactor = smoothstep(-0.18, 0.22, ndotlGeo);

    // Smooth interactive click-on-ocean spherical ripple impulses
    float rippleSlopeT = 0.0;
    float rippleSlopeB = 0.0;
    float rippleRing = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 rp = uRipples[i];
      if (rp.w >= 0.0) {
        float age = max(0.0, uTime - rp.w);
        if (age < 6.0) {
          vec3 rpDir = normalize(rp.xyz);
          float angDist = acos(clamp(dot(unitDir, rpDir), -1.0, 1.0));
          float front = age * 0.085;
          float band = angDist - front;
          float env = exp(-abs(band) * 44.0) * exp(-age * 0.6);
          float slope = cos(band * 200.0) * env;
          vec3 radialDir = normalize(unitDir - rpDir * dot(unitDir, rpDir) + vec3(1e-5));
          rippleSlopeT += dot(radialDir, T) * slope * 0.36;
          rippleSlopeB += dot(radialDir, B) * slope * 0.36;
          rippleRing += max(0.0, sin(band * 200.0)) * env;
        }
      }
    }

    // Crisp terrain bump normal
    vec3 landN = perturbNormal(geoN, vWorldPos, elev * landMask, uBumpScale);

    // Smooth analytical ocean normal (silky water, zero shimmering noise!)
    vec2 flow = texture2D(uFlowMap, vUv * vec2(3.5, 2.0)).rg * 2.0 - 1.0;
    vec2 wSlope = oceanWaveSlope(vUv, flow, uTime);
    vec3 waterN = normalize(geoN + T * (wSlope.x + rippleSlopeT) + B * (wSlope.y + rippleSlopeB));
    vec3 N = normalize(mix(landN, waterN, waterMask));

    float cloudShadow = sampleCloudShadow(vUv, L, geoN, T, B);
    float shadowAtten = 1.0 - cloudShadow * 0.36 * dayFactor;
    float fresnel = pow(1.0 - max(dot(geoN, V), 0.0), 3.4);

    // === MODE 1: THERMAL IR ===
    if (uVisionMode > 0.5 && uVisionMode < 1.5) {
      float latHeat = cos(vUv.y * 3.14159 - 1.5708); // warmer near equator
      float albedoWarm = dot(dayAlbedo, vec3(0.5, 0.35, 0.15));
      float cityHeat = dot(nightLights, vec3(0.5, 0.35, 0.15)) * 1.15;
      float heat = mix(0.14 + latHeat * 0.24, 0.38 + latHeat * 0.32 + albedoWarm * 0.34, landMask);
      heat += cityHeat - elev * 0.18 * landMask;
      heat -= cloudShadow * 0.14;
      vec3 irCol = thermalRamp(clamp(heat, 0.0, 1.0));
      // Subtle crisp coastline contour & ripple ring highlight
      irCol += vec3(0.9, 1.0, 0.85) * shoreDelta * 0.45;
      irCol += vec3(0.3, 0.95, 0.72) * rippleRing * waterMask * 0.8;
      // Subtle atmospheric IR rim
      irCol += vec3(0.18, 0.55, 0.92) * fresnel * 0.28;
      gl_FragColor = vec4(irCol, 1.0);
      return;
    }

    // === MODE 2: NIGHT VISION (NVG PHOSPHOR GREEN) ===
    if (uVisionMode > 1.5 && uVisionMode < 2.5) {
      float lum = dot(dayAlbedo, vec3(0.299, 0.587, 0.114));
      float diff = max(dot(N, L), 0.0);
      float baseInt = mix(0.06 + lum * 0.32, 0.18 + lum * 0.72, landMask) * (0.55 + 0.45 * diff);
      float cityGlow = dot(nightLights, vec3(0.45, 0.45, 0.1)) * 2.1;
      float nvg = clamp(baseInt * shadowAtten + cityGlow + shoreDelta * 0.5 + rippleRing * 0.9, 0.0, 1.5);
      // Gentle optical scanlines matching classic night vision goggles
      float scan = 0.91 + 0.09 * sin(gl_FragCoord.y * 1.45);
      vec3 nvgCol = vec3(0.08, 0.96, 0.48) * nvg * scan;
      nvgCol += vec3(0.32, 1.0, 0.65) * fresnel * 0.42;
      nvgCol = nvgCol / (nvgCol + vec3(0.75));
      nvgCol = pow(clamp(nvgCol, 0.0, 1.0), vec3(1.0 / 2.0));
      gl_FragColor = vec4(nvgCol, 1.0);
      return;
    }

    // === MODE 3: RADAR SAR (Tactical Coastlines + Live Longitudinal Sweep) ===
    if (uVisionMode > 2.5) {
      float sweepAng = fract(uTime * 0.14);
      float dSweep = fract(vUv.x - sweepAng + 1.0);
      float sweepLine = exp(-dSweep * 24.0);
      float sweepEdge = smoothstep(0.015, 0.0, dSweep);

      float landBase = mix(0.018, 0.055 + elev * 0.16, landMask);
      float coastLine = smoothstep(0.08, 0.36, shoreDelta) * 0.95;
      float gridU = smoothstep(0.965, 0.995, abs(sin(vUv.x * 3.14159 * 18.0)));
      float gridV = smoothstep(0.965, 0.995, abs(sin(vUv.y * 3.14159 * 9.0)));
      float latGrid = max(gridU, gridV) * 0.14;
      float urban = dot(nightLights, vec3(0.5, 0.4, 0.1)) * 1.45;

      float intensity = landBase + coastLine + latGrid + urban * (0.45 + 0.85 * sweepLine);
      intensity += (landMask * 0.24 + coastLine * 0.65) * sweepLine;
      intensity += sweepEdge * 0.38;
      intensity += rippleRing * waterMask * 1.15;

      vec3 sarCol = mix(vec3(0.01, 0.04, 0.05), vec3(0.21, 0.88, 0.52), clamp(intensity, 0.0, 1.0));
      sarCol += vec3(0.18, 0.72, 0.48) * fresnel * 0.45;
      gl_FragColor = vec4(sarCol, 1.0);
      return;
    }

    // === MODE 0: NORMAL (CLEAN HYPER-REALISTIC NASA ORBITAL VIEW) ===
    vec3 richLand = dayAlbedo * vec3(1.04, 1.06, 1.02);
    float diffuse = max(dot(landN, L), 0.0);
    vec3 litLand = richLand * (diffuse * 1.28 * shadowAtten + 0.085);

    // Deep sapphire ocean absorption + clean coastal turquoise transition
    vec3 deepOcean = mix(vec3(0.008, 0.028, 0.078), dayAlbedo * vec3(0.55, 0.88, 1.32), 0.48);
    vec3 shallowOcean = vec3(0.04, 0.24, 0.32);
    vec3 oceanBase = mix(deepOcean, shallowOcean, shallowShelf * 0.62);

    float oceanDiff = max(dot(waterN, L), 0.0);
    float oceanFres = pow(1.0 - max(dot(waterN, V), 0.0), 4.0);
    float twilightBand = exp(-pow((ndotlGeo + 0.012) * 7.2, 2.0));

    vec3 skyRefl = mix(vec3(0.02, 0.045, 0.085), vec3(0.28, 0.54, 0.86), dayFactor);
    skyRefl = mix(skyRefl, vec3(0.96, 0.52, 0.24), twilightBand * 0.62);

    vec3 litOcean = oceanBase * (oceanDiff * 1.05 * shadowAtten + 0.085);
    litOcean = mix(litOcean, skyRefl * (0.7 + 0.3 * shadowAtten), clamp(oceanFres * 0.82 + 0.04, 0.0, 0.86));

    // Clean subtle surf foam along coastlines + crisp expanding click ripples
    float foam = clamp(shoreEdge * (0.38 + 0.32 * dayFactor) + rippleRing * 0.95, 0.0, 1.0);
    vec3 foamCol = mix(vec3(0.16, 0.28, 0.36), vec3(0.88, 0.94, 0.98), dayFactor);
    litOcean = mix(litOcean, foamCol, foam * 0.68);
    // Subtle Solar Amber shimmer strictly on user-clicked ocean ripple rings
    litOcean += vec3(0.95, 0.65, 0.24) * rippleRing * 0.34;

    // Silky tight dual-lobe solar glint path across ocean waves
    vec3 H = normalize(L + V);
    float broadGlint = pow(max(dot(waterN, H), 0.0), 38.0) * 0.22;
    float tightGlint = pow(max(dot(waterN, H), 0.0), 140.0) * 0.92;
    vec3 glintTint = mix(vec3(1.05, 0.58, 0.28), vec3(1.22, 1.18, 1.10), smoothstep(-0.02, 0.25, ndotlGeo));
    litOcean += glintTint * (broadGlint + tightGlint) * smoothstep(-0.04, 0.22, ndotlGeo) * shadowAtten;

    vec3 litSurface = mix(litLand, litOcean, waterMask);

    // Subtle cool earthshine ambient on dark side so continents remain readable
    vec3 ambientNight = mix(richLand, deepOcean * 1.15, waterMask) * vec3(0.048, 0.068, 0.11);

    // Warm Rayleigh sunset band along solar terminator
    vec3 twilightGlow = vec3(1.02, 0.48, 0.16) * twilightBand * 0.24 * (0.35 + 0.65 * dayAlbedo.r);

    // NASA Black Marble city lights (crisp warm sodium amber glow)
    float nightMask = 1.0 - smoothstep(-0.18, 0.12, ndotlGeo);
    vec3 cityEmission = nightLights * vec3(1.36, 0.94, 0.52) * (nightMask * 2.35 + 0.025);

    // Crisp Interstellar Rayleigh cobalt-sapphire orbital limb scatter
    float limbSun = smoothstep(-0.38, 0.46, ndotlGeo);
    vec3 dayRim = vec3(0.22, 0.62, 1.08) * fresnel * (0.16 + 0.68 * limbSun);
    vec3 duskRim = vec3(0.96, 0.52, 0.20) * fresnel * twilightBand * 0.48;

    vec3 color = mix(ambientNight, litSurface, dayFactor) + twilightGlow + cityEmission + dayRim + duskRim;

    // Clean fast filmic tone-mapping & sRGB output directly inside shader (zero post-FX lag!)
    color = color / (color + vec3(0.84));
    color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
    gl_FragColor = vec4(color, 1.0);
  }
`;

/**
 * Razor-Sharp Real NASA Cloud Deck Shader (single clean layer, zero smudgy noise!)
 */
export const VOL_CLOUD_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  void main() {
    vUv = uv;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const VOL_CLOUD_FRAGMENT_SHADER = `
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDir;
  uniform float uOpacity;
  uniform float uVisionMode;
  varying vec2 vUv;
  varying vec3 vWorldNormal;

  void main() {
    // Keep clouds extra clean in Thermal/NVG/Radar modes so terrain telemetry stays readable
    float modeFade = uVisionMode > 2.5 ? 0.14 : uVisionMode > 0.5 ? 0.34 : 1.0;
    float density = texture2D(uCloudMap, vUv).r;
    float alpha = smoothstep(0.16, 0.86, density) * uOpacity * modeFade;
    if (alpha < 0.01) discard;

    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunDir);
    float ndotl = dot(N, L);
    float day = smoothstep(-0.18, 0.24, ndotl);
    float sunset = exp(-pow((ndotl + 0.02) * 7.8, 2.0));

    vec3 col;
    if (uVisionMode > 1.5 && uVisionMode < 2.5) {
      col = vec3(0.16, 0.85, 0.45);
    } else if (uVisionMode > 0.5 && uVisionMode < 1.5) {
      col = vec3(0.75, 0.88, 1.0);
    } else if (uVisionMode > 2.5) {
      col = vec3(0.22, 0.88, 0.56);
    } else {
      vec3 dayCol = vec3(0.95, 0.97, 1.0);
      vec3 nightCol = vec3(0.05, 0.07, 0.11);
      col = mix(nightCol, dayCol, day) + vec3(0.96, 0.54, 0.26) * sunset * 0.28;
    }

    float finalAlpha = alpha * mix(0.20, 1.0, day);
    gl_FragColor = vec4(col, finalAlpha);
  }
`;

/**
 * Clean Outer Rayleigh Atmosphere Limb Halo (smooth, no blinding blobs)
 */
export const ATMO_VERTEX_SHADER = `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const ATMO_FRAGMENT_SHADER = `
  uniform vec3 uSunDir;
  uniform float uIntensity;
  uniform float uVisionMode;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    float rim = clamp(0.68 + dot(N, V), 0.0, 1.0);
    float glow = pow(rim, 4.2);

    float sunAlign = smoothstep(-0.45, 0.55, dot(N, L));
    float twilight = exp(-pow(dot(N, L) * 4.6, 2.0));

    vec3 col;
    if (uVisionMode > 1.5) {
      col = vec3(0.18, 0.88, 0.50);
    } else if (uVisionMode > 0.5) {
      col = vec3(0.28, 0.66, 0.98);
    } else {
      vec3 blueRayleigh = vec3(0.20, 0.58, 1.08);
      vec3 warmLimb = vec3(0.98, 0.56, 0.22);
      col = mix(blueRayleigh * 0.26, blueRayleigh * 1.08, sunAlign) + warmLimb * twilight * 0.34;
    }

    float alpha = glow * mix(0.14, 0.80, sunAlign) * uIntensity;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.80));
  }
`;

/**
 * Interior Mapping Parallax Shader (GLSL ES 1.00 safe — zero inverse(mat4)!)
 */
export const INTERIOR_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vObjPos;
  varying vec3 vObjCam;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vObjPos = position;
    vec3 d = cameraPosition - modelMatrix[3].xyz;
    vObjCam = vec3(
      dot(d, modelMatrix[0].xyz),
      dot(d, modelMatrix[1].xyz),
      dot(d, modelMatrix[2].xyz)
    );
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const INTERIOR_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uSunDir;
  varying vec2 vUv;
  varying vec3 vObjPos;
  varying vec3 vObjCam;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec2 grid = vec2(6.0, 2.0);
    vec2 cell = floor(vUv * grid);
    vec2 localUv = fract(vUv * grid);
    float seed = hash21(cell);

    float bx = smoothstep(0.06, 0.10, localUv.x) * smoothstep(0.94, 0.90, localUv.x);
    float by = smoothstep(0.10, 0.15, localUv.y) * smoothstep(0.90, 0.85, localUv.y);
    float glassMask = bx * by;

    vec3 frameCol = vec3(0.22, 0.25, 0.30);

    vec2 ro = localUv * 2.0 - 1.0;
    vec3 rd = normalize(vObjPos - vObjCam);
    vec3 ray = normalize(vec3(rd.x + rd.z * 0.3, rd.y, -max(0.28, abs(rd.z) + abs(rd.x) * 0.3)));

    float depth = 1.4;
    float tBack = depth / max(-ray.z, 0.001);
    float tX = ((ray.x > 0.0 ? 1.0 : -1.0) - ro.x) / (abs(ray.x) > 0.001 ? ray.x : 0.001);
    float tY = ((ray.y > 0.0 ? 1.0 : -1.0) - ro.y) / (abs(ray.y) > 0.001 ? ray.y : 0.001);
    float tMin = min(tBack, min(max(tX, 0.0), max(tY, 0.0)));
    vec3 hit = vec3(ro, 0.0) + ray * tMin;

    vec3 roomCol = vec3(0.08, 0.10, 0.14);
    if (tMin == tBack) {
      vec2 wuv = hit.xy * 0.5 + 0.5;
      float screen = step(0.18, wuv.x) * step(wuv.x, 0.82) * step(0.28, wuv.y) * step(wuv.y, 0.72);
      float scan = 0.85 + 0.15 * sin(wuv.y * 40.0 + uTime * 2.2);
      vec3 monCol = seed > 0.5 ? vec3(0.22, 0.96, 0.58) : vec3(1.15, 0.78, 0.34);
      roomCol = mix(vec3(0.12, 0.14, 0.18), monCol * scan, screen);
    } else if (tY < tX) {
      if (ray.y > 0.0) {
        float lamp = smoothstep(0.38, 0.1, abs(hit.x));
        roomCol = mix(vec3(0.12, 0.14, 0.18), vec3(1.25, 1.12, 0.88), lamp);
      } else {
        roomCol = vec3(0.08, 0.10, 0.13);
      }
    } else {
      roomCol = vec3(0.18, 0.17, 0.16);
    }

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    vec3 finalGlass = mix(roomCol, vec3(0.35, 0.62, 0.95), clamp(fres * 0.6 + 0.05, 0.0, 0.75));
    vec3 H = normalize(normalize(uSunDir) + V);
    finalGlass += vec3(1.4, 1.3, 1.1) * pow(max(dot(N, H), 0.0), 80.0);

    gl_FragColor = vec4(mix(frameCol, finalGlass, glassMask), 1.0);
  }
`;

/**
 * GPU-driven Polar Aurora Borealis / Australis curtains & subtle orbital wisps.
 */
export const AURORA_PARTICLES_VERTEX_SHADER = `
  uniform float uTime;
  uniform vec3 uSunDir;
  attribute float aPhase;
  attribute float aSize;
  attribute float aBand;
  varying float vAlpha;
  varying float vBand;
  varying float vPhase;

  void main() {
    vBand = aBand;
    vPhase = aPhase;

    vec3 p = position;
    vec3 nDir = normalize(p);

    if (aBand < 1.5) {
      float sway = sin(aPhase * 18.0 + uTime * 0.9) * 0.010;
      float lift = 0.008 + 0.012 * (0.5 + 0.5 * sin(uTime * 0.65 + aPhase * 22.0));
      p += nDir * (lift + sway);
      float nightWeight = 1.0 - smoothstep(-0.22, 0.18, dot(nDir, normalize(uSunDir)));
      vAlpha = (0.12 + 0.48 * nightWeight) * (0.65 + 0.35 * sin(uTime * 1.3 + aPhase * 28.0));
    } else {
      float ang = uTime * 0.02 + aPhase * 6.2831;
      float c = cos(ang * 0.25), s = sin(ang * 0.25);
      p = vec3(p.x * c - p.z * s, p.y + sin(uTime * 0.28 + aPhase * 12.0) * 0.03, p.x * s + p.z * c);
      vAlpha = 0.14 + 0.16 * sin(uTime * 1.1 + aPhase * 12.0);
    }

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = clamp(aSize * (150.0 / max(-mv.z, 0.6)), 1.5, 18.0);
    gl_Position = projectionMatrix * mv;
  }
`;

export const AURORA_PARTICLES_FRAGMENT_SHADER = `
  varying float vAlpha;
  varying float vBand;
  varying float vPhase;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float soft = pow(1.0 - d, 2.5);
    vec3 col;
    if (vBand < 1.5) {
      col = mix(vec3(0.14, 0.92, 0.52), vec3(0.24, 0.58, 0.98), smoothstep(0.55, 0.98, vPhase));
    } else {
      col = vec3(0.80, 0.90, 1.0);
    }
    gl_FragColor = vec4(col, soft * vAlpha);
  }
`;

/**
 * Raymarched Signed Distance Field (SDF) precision aerospace gimbal reticle.
 */
export const SDF_RETICLE_VERTEX_SHADER = `
  varying vec3 vLocalPos;
  varying vec3 vLocalCam;
  void main() {
    vLocalPos = position;
    vec3 d = cameraPosition - modelMatrix[3].xyz;
    vLocalCam = vec3(
      dot(d, modelMatrix[0].xyz) / max(dot(modelMatrix[0].xyz, modelMatrix[0].xyz), 1e-6),
      dot(d, modelMatrix[1].xyz) / max(dot(modelMatrix[1].xyz, modelMatrix[1].xyz), 1e-6),
      dot(d, modelMatrix[2].xyz) / max(dot(modelMatrix[2].xyz, modelMatrix[2].xyz), 1e-6)
    );
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SDF_RETICLE_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec3 vLocalPos;
  varying vec3 vLocalCam;

  mat2 rot(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c);
  }

  float sdTorus(vec3 p, vec2 t) {
    vec2 q = vec2(length(p.xz) - t.x, p.y);
    return length(q) - t.y;
  }

  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  float mapSDF(vec3 p) {
    vec3 p1 = p;
    p1.xz *= rot(uTime * 0.75);
    float outerRing = sdTorus(p1, vec2(0.76, 0.022));

    vec3 p2 = p;
    p2.xy *= rot(1.5708);
    p2.yz *= rot(-uTime * 0.45);
    float innerBracket = sdTorus(p2, vec2(0.54, 0.015));

    float d = smin(outerRing, innerBracket, 0.06);
    float core = length(p) - 0.08;
    return min(d, core);
  }

  void main() {
    vec3 ro = vLocalCam;
    vec3 rd = normalize(vLocalPos - vLocalCam);
    float t = 0.0;
    bool hit = false;
    for (int i = 0; i < 32; i++) {
      vec3 p = ro + rd * t;
      float d = mapSDF(p);
      if (d < 0.005) {
        hit = true;
        break;
      }
      t += d;
      if (t > 4.0) break;
    }
    if (!hit) discard;

    vec3 p = ro + rd * t;
    vec2 e = vec2(0.006, 0.0);
    vec3 N = normalize(vec3(
      mapSDF(p + e.xyy) - mapSDF(p - e.xyy),
      mapSDF(p + e.yxy) - mapSDF(p - e.yxy),
      mapSDF(p + e.yyx) - mapSDF(p - e.yyx)
    ));
    float fres = pow(1.0 - abs(dot(N, -rd)), 2.2);
    gl_FragColor = vec4(uColor * (0.9 + fres * 1.15), 0.9);
  }
`;

/**
 * Per-Object Motion Streak Ribbon trailing fast-moving orbital craft (zero GPU lag).
 */
export const MOTION_STREAK_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const MOTION_STREAK_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float along = pow(clamp(vUv.x, 0.0, 1.0), 2.2);
    float across = sin(vUv.y * 3.1415926);
    float alpha = along * across * uOpacity;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

/**
 * Subtle Thermal Shimmer rising over active volcanic & geothermal vents.
 */
export const HEAT_HAZE_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

export const HEAT_HAZE_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uStrength;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    float edge = pow(abs(dot(normalize(vNormal), normalize(vViewPos))), 1.5);
    float vertical = sin(vUv.y * 3.1415926);
    float ripple = sin(vUv.y * 26.0 - uTime * 7.5 + sin(vUv.x * 14.0 + uTime * 3.6) * 1.3);
    float band = smoothstep(-0.1, 0.9, ripple) * edge * vertical * uStrength;
    gl_FragColor = vec4(vec3(1.1, 0.60, 0.22) * band * 0.36, band * 0.28);
  }
`;

/**
 * Crisp Twinkling Astronomical Deep-Space Starfield.
 */
export const STARFIELD_VERTEX_SHADER = `
  uniform float uTime;
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aPhase;
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    vColor = aColor;
    vTwinkle = 0.76 + 0.24 * sin(uTime * 1.6 + aPhase * 38.0);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (220.0 / max(-mvPosition.z, 1.0));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const STARFIELD_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float alpha = pow(1.0 - d * 2.0, 2.2) * vTwinkle;
    gl_FragColor = vec4(vColor, alpha * 0.88);
  }
`;
