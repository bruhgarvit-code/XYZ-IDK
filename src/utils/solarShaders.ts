/**
 * 60 FPS GLSL ES 1.00 Solar System Shaders (Single-Pass Direct ACES HDR)
 * - ZERO EffectComposer / HalfFloatType / inverse(mat4) stalls
 * - Crisp photosphere plasma, volumetric corona, analytical god rays, bespoke planets,
 *   shadow-receiving rings, Earth-ready atmosphere, SDF reticle, particles & velocity trails.
 */

const GLSL_NOISE_LIB = `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);
    float nxy0 = mix(nx00, nx10, f.y);
    float nxy1 = mix(nx01, nx11, f.y);
    return mix(nxy0, nxy1, f.z);
  }

  float fbm3(vec3 p) {
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      sum += noise3(p) * amp;
      p = p * 2.03 + vec3(13.7, 7.1, 19.3);
      amp *= 0.5;
    }
    return sum;
  }

  vec3 acesFilm(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }
`;

export const COMMON_WORLD_VERTEX = `
  varying vec2 vUv;
  varying vec3 vObjPos;
  varying vec3 vObjNormal;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vObjPos = position;
    vObjNormal = normalize(normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

/**
 * 1. NASA-Projected Dark-Orange Solar Photosphere (Crisp Sunspots & Zero Whiteout)
 *    Wraps local equirectangular /textures/sun.jpg and optionally blends a live 2026
 *    NASA SDO disk projection (AIA 171 / 304 / 193 / HMI) onto the camera-facing hemisphere.
 */
export const SUN_SURFACE_FRAGMENT = `
  uniform sampler2D uMap;
  uniform sampler2D uSdoMap;
  uniform float uUseSdo; // 0.0 = NASA equirectangular sun.jpg, 1.0 = live SDO disk blend
  uniform float uTime;
  uniform vec4 uRipples[3]; // xyz = obj dir, w = birth time (<0 inactive)
  uniform float uLayerTint; // 0=photo, 1=171, 2=304, 3=193, 4=HMI

  varying vec2 vUv;
  varying vec3 vObjNormal;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  ${GLSL_NOISE_LIB}

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 d = normalize(vObjNormal);
    float ndv = max(dot(N, V), 0.0);

    // Subtle slow differential solar drift across NASA equirectangular map
    float drift = uTime * 0.0045;
    vec2 uv = vec2(fract(vUv.x + drift), vUv.y);
    vec2 texel = vec2(1.0 / 2048.0, 1.0 / 1024.0) * 1.6;

    vec3 c0 = texture2D(uMap, uv).rgb;
    vec3 cx1 = texture2D(uMap, vec2(fract(uv.x + texel.x), uv.y)).rgb;
    vec3 cx2 = texture2D(uMap, vec2(fract(uv.x - texel.x), uv.y)).rgb;
    vec3 cy1 = texture2D(uMap, vec2(uv.x, clamp(uv.y + texel.y, 0.001, 0.999))).rgb;
    vec3 cy2 = texture2D(uMap, vec2(uv.x, clamp(uv.y - texel.y, 0.001, 0.999))).rgb;
    vec3 blur = (cx1 + cx2 + cy1 + cy2) * 0.25;

    // 4K-style unsharp contrast boost to sharpen real NASA granulation & filaments
    vec3 photo = clamp(c0 + (c0 - blur) * 1.45, 0.0, 1.0);
    // Decode approx sRGB -> linear
    photo = pow(photo, vec3(2.2));
    float lum = dot(photo, vec3(0.299, 0.587, 0.114));

    // Authentic subtle dark active-region sunspot groups (crisp umbra + warm penumbra)
    float belt = exp(-pow((abs(d.y) - 0.24) * 5.6, 2.0));
    float spotNoise = fbm3(d * 6.5 + vec3(uTime * 0.006, 0.4, 1.9));
    float penumbra = smoothstep(0.66, 0.74, spotNoise) * belt;
    float umbra = smoothstep(0.73, 0.79, spotNoise) * belt;
    float faculae = smoothstep(0.58, 0.66, spotNoise) * (1.0 - penumbra) * belt;

    // Rich dark burnt-orange -> fiery amber -> warm copper palette (KEEPS detail well below bloom wash!)
    vec3 deepEmber = vec3(0.16, 0.028, 0.004);
    vec3 darkOrange = vec3(0.56, 0.135, 0.012);
    vec3 midAmber = vec3(0.95, 0.34, 0.042);
    vec3 brightGold = vec3(1.22, 0.62, 0.16);

    float heat = clamp(pow(lum, 1.38) * 1.28, 0.0, 1.0);
    vec3 col = mix(deepEmber, darkOrange, smoothstep(0.05, 0.38, heat));
    col = mix(col, midAmber, smoothstep(0.32, 0.72, heat));
    col = mix(col, brightGold, smoothstep(0.68, 0.98, heat));

    // Crisp sunspots & subtle bright faculae
    col = mix(col, vec3(0.20, 0.04, 0.005), penumbra * 0.72);
    col = mix(col, vec3(0.035, 0.006, 0.002), umbra * 0.92);
    col += vec3(0.92, 0.48, 0.12) * faculae * 0.32;

    // If a live 2026 NASA SDO disk texture is selected & loaded, project onto front hemisphere
    if (uUseSdo > 0.01) {
      vec3 viewNormal = normalize((viewMatrix * vec4(N, 0.0)).xyz);
      vec2 sdoUv = viewNormal.xy * 0.455 + 0.5;
      float insideDisk = smoothstep(0.47, 0.39, length(viewNormal.xy * 0.46));
      vec3 sdoCol = pow(clamp(texture2D(uSdoMap, sdoUv).rgb, 0.0, 1.0), vec3(2.05));
      col = mix(col, sdoCol * 0.92, uUseSdo * clamp(insideDisk * 1.15, 0.0, 1.0));
    } else if (uLayerTint > 0.5) {
      // Offline fallback colorization matching each requested NASA SDO wavelength
      if (uLayerTint < 1.5) {
        col = mix(vec3(0.10, 0.04, 0.005), vec3(1.12, 0.68, 0.14), pow(heat, 1.25));
      } else if (uLayerTint < 2.5) {
        col = mix(vec3(0.12, 0.015, 0.006), vec3(1.05, 0.22, 0.05), pow(heat, 1.15));
      } else if (uLayerTint < 3.5) {
        col = mix(vec3(0.08, 0.04, 0.015), vec3(0.94, 0.58, 0.24), pow(heat, 1.2));
      } else {
        float hmi = clamp(0.12 + heat * 0.78 - umbra * 0.75 - penumbra * 0.35, 0.0, 1.0);
        col = vec3(hmi * 1.02, hmi * 0.78, hmi * 0.48);
      }
    }

    // Click-triggered incandescent plasma shockwave ring
    float flareRing = 0.0;
    for (int i = 0; i < 3; i++) {
      vec4 rp = uRipples[i];
      if (rp.w >= 0.0) {
        float age = max(0.0, uTime - rp.w);
        if (age < 4.5) {
          float ang = acos(clamp(dot(d, normalize(rp.xyz)), -1.0, 1.0));
          float band = ang - age * 0.34;
          flareRing += exp(-abs(band) * 34.0) * exp(-age * 0.72);
        }
      }
    }
    col += vec3(1.15, 0.62, 0.18) * flareRing * 0.75;

    // Authentic solar limb darkening + very restrained fiery edge rim
    float limbDark = 0.44 + 0.56 * pow(ndv, 0.62);
    float edgeGlow = pow(1.0 - ndv, 3.6) * 0.34;
    col = col * limbDark + vec3(0.95, 0.28, 0.03) * edgeGlow;

    // Calibrated exposure strictly under HDR bloom whiteout ceiling
    col = acesFilm(col * 0.88);
    col = pow(clamp(col, 0.0, 0.89), vec3(1.0 / 2.2));
    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * 2. Restrained Ember Solar Corona (Zero glare veil covering the Sun's face!)
 */
export const SUN_GOD_RAYS_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SUN_GOD_RAYS_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uColorInner;
  uniform vec3 uColorOuter;
  uniform float uIntensity;
  varying vec2 vUv;

  ${GLSL_NOISE_LIB}

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float t = uTime * 0.05;
    vec2 dir = p / max(0.0001, r);
    float wisp = fbm3(vec3(dir * 2.1 + vec2(t, -t * 0.6), r * 2.4 - t * 0.7));
    float softStreamer = 0.8 + 0.32 * wisp;

    // Gentle low-opacity limb corona fading smoothly outward (never blows out the disk)
    float innerCorona = exp(-r * 5.2) * 0.48;
    float midCorona = exp(-r * 3.1) * 0.24 * softStreamer;
    float outerHaze = pow(max(0.0, 1.0 - r), 3.2) * 0.12 * softStreamer;

    float glow = (innerCorona + midCorona + outerHaze) * uIntensity;
    float edgeFade = smoothstep(1.0, 0.62, r);
    vec3 col = mix(uColorOuter, uColorInner, smoothstep(0.72, 0.22, r));

    gl_FragColor = vec4(col * glow, clamp(glow * edgeFade * 0.56, 0.0, 0.42));
  }
`;

/**
 * 3. Bespoke Multi-Planet Procedural PBR Shader
 * uKind: 1=Mercury, 2=Venus, 4=Mars, 5=Jupiter, 6=Saturn, 7=Uranus, 8=Neptune
 */
export const PROCEDURAL_PLANET_FRAGMENT = `
  uniform float uKind;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec4 uRipples[3]; // click shock/dust/ice ripples

  varying vec2 vUv;
  varying vec3 vObjNormal;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  ${GLSL_NOISE_LIB}

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 d = normalize(vObjNormal);

    float lat = d.y;
    float lon = atan(d.z, d.x);
    float ndl = dot(N, L);
    float diff = max(ndl, 0.0);
    float ndv = max(dot(N, V), 0.0);
    float fres = pow(1.0 - ndv, 3.2);
    float twilight = exp(-pow((ndl + 0.04) * 5.8, 2.0));

    // Shared click ripple wave ring
    float rippleRing = 0.0;
    for (int i = 0; i < 3; i++) {
      vec4 rp = uRipples[i];
      if (rp.w >= 0.0) {
        float age = max(0.0, uTime - rp.w);
        if (age < 4.5) {
          float ang = acos(clamp(dot(d, normalize(rp.xyz)), -1.0, 1.0));
          float band = ang - age * 0.24;
          rippleRing += exp(-abs(band) * 42.0) * exp(-age * 0.72);
        }
      }
    }

    vec3 albedo = vec3(0.5);
    vec3 emissive = vec3(0.0);
    float specStrength = 0.08;
    float specPow = 18.0;
    vec3 atmoTint = vec3(0.5);
    float atmoAmt = 0.22;
    float shadowLift = 0.045;

    if (uKind < 1.5) {
      // === MERCURY: cratered regolith + glossy polar water-ice reflections ===
      float base = fbm3(d * 4.2);
      float ridge = 1.0 - abs(fbm3(d * 9.5 + 3.0) * 2.0 - 1.0);
      float craters = smoothstep(0.52, 0.26, noise3(d * 14.0)) * 0.55;
      float detail = fbm3(d * 20.0) * 0.2;
      float tone = clamp(base * 0.65 + ridge * 0.22 + detail - craters * 0.35, 0.0, 1.0);
      albedo = mix(vec3(0.22, 0.20, 0.19), vec3(0.58, 0.55, 0.52), tone);
      // Reflective polar crater ice
      float polar = smoothstep(0.84, 0.96, abs(lat));
      float icePockets = smoothstep(0.56, 0.78, noise3(d * 16.0)) * polar;
      albedo = mix(albedo, vec3(0.86, 0.93, 0.98), icePockets * 0.85);
      specStrength = mix(0.04, 0.85, icePockets);
      specPow = mix(10.0, 90.0, icePockets);
      shadowLift = 0.015;
      atmoAmt = 0.05;
      atmoTint = vec3(0.65, 0.7, 0.76);
      // Hard crater terminator shading
      diff = smoothstep(0.0, 0.92, diff);
    } else if (uKind < 2.5) {
      // === VENUS: flowing sulfuric clouds + subtle night-side volcanic fissures ===
      float drift = uTime * 0.045;
      float swirl = fbm3(vec3(d.x * 2.2 + drift, d.y * 5.8, d.z * 2.2 - drift));
      float bands = 0.5 + 0.5 * sin(lat * 11.0 + swirl * 5.2 + drift * 2.4);
      float wisps = fbm3(d * 6.5 + vec3(drift * 1.4, swirl * 1.2, 0.0));
      albedo = mix(vec3(0.68, 0.44, 0.20), vec3(0.95, 0.82, 0.56), clamp(bands * 0.6 + wisps * 0.4, 0.0, 1.0));
      // Subtle volcanic ember cracks peeking beneath night cloud cover
      float crack = smoothstep(0.76, 0.86, 1.0 - abs(fbm3(d * 7.2) * 2.0 - 1.0));
      float nightMask = smoothstep(0.08, -0.35, ndl);
      emissive = vec3(0.95, 0.28, 0.06) * crack * nightMask * 0.42;
      specStrength = 0.14;
      specPow = 16.0;
      atmoTint = vec3(0.96, 0.74, 0.40);
      atmoAmt = 0.52;
      shadowLift = 0.05;
    } else if (uKind < 4.5) {
      // === MARS: iron oxide canyons, dark basalt plains, bright polar ice caps ===
      float continent = fbm3(d * 3.0 + vec3(1.2, 0.4, -0.8));
      float canyon = 1.0 - abs(fbm3(d * 6.8 + vec3(2.4, -1.1, 0.9)) * 2.0 - 1.0);
      float dust = fbm3(d * 14.0 + vec3(uTime * 0.015, 0.0, 0.0));
      vec3 basalt = vec3(0.28, 0.14, 0.10);
      vec3 ochre = vec3(0.72, 0.31, 0.16);
      vec3 sand = vec3(0.86, 0.52, 0.31);
      albedo = mix(basalt, ochre, smoothstep(0.28, 0.58, continent));
      albedo = mix(albedo, sand, smoothstep(0.58, 0.85, dust * 0.6 + continent * 0.4));
      // Equatorial Valles Marineris scar
      float scar = exp(-pow((lat + 0.14) * 14.0, 2.0)) * smoothstep(0.45, 0.82, canyon) * smoothstep(-0.6, 0.6, sin(lon + 0.4));
      albedo *= (1.0 - scar * 0.45);
      // Polar ice caps
      float capN = smoothstep(0.85, 0.94, abs(lat) + fbm3(d * 9.0) * 0.07);
      albedo = mix(albedo, vec3(0.94, 0.92, 0.90), capN);
      atmoTint = vec3(0.88, 0.48, 0.28);
      atmoAmt = 0.28;
      specStrength = mix(0.05, 0.25, capN);
      shadowLift = 0.032;
    } else if (uKind < 5.5) {
      // === JUPITER: counter-flowing zonal belts, Great Red Spot, polar auroras ===
      float t = uTime * 0.032;
      float turb = fbm3(vec3(d.x * 3.8 + t, d.y * 12.0, d.z * 3.8 - t));
      float flowLon = lon + t * (sin(lat * 10.0) * 0.45) + (turb - 0.5) * 0.35;
      float b1 = sin(lat * 18.0 + turb * 2.2);
      float b2 = cos(lat * 32.0 - turb * 1.6);
      float band = clamp(0.5 + b1 * 0.32 + b2 * 0.18, 0.0, 1.0);
      vec3 cream = vec3(0.90, 0.83, 0.72);
      vec3 rust = vec3(0.68, 0.41, 0.24);
      vec3 slate = vec3(0.50, 0.46, 0.42);
      albedo = mix(rust, cream, smoothstep(0.22, 0.78, band));
      albedo = mix(albedo, slate, smoothstep(0.62, 0.92, abs(lat)));
      // Great Red Spot around lat -0.35
      vec2 sp = vec2(atan(sin(flowLon - 0.9), cos(flowLon - 0.9)) * 1.25, (lat + 0.35) * 2.95);
      float rSpot = length(sp);
      float spotSwirl = sin(atan(sp.y, sp.x) * 2.0 + rSpot * 18.0 - uTime * 0.45) * 0.15;
      float spotMask = smoothstep(0.46, 0.16, rSpot);
      albedo = mix(albedo, vec3(0.76, 0.27, 0.16) + spotSwirl * 0.12, spotMask * 0.88);
      // Permanent polar cyan-emerald aurora ovals
      float oval = exp(-pow((abs(lat) - 0.915) * 28.0, 2.0));
      float arc = 0.55 + 0.45 * sin(lon * 6.0 + uTime * 0.9);
      emissive = vec3(0.22, 0.88, 0.95) * oval * arc * 0.95;
      atmoTint = vec3(0.84, 0.66, 0.48);
      atmoAmt = 0.36;
      shadowLift = 0.055;
    } else if (uKind < 6.5) {
      // === SATURN: silky pale gold bands & hexagonal polar haze ===
      float t = uTime * 0.024;
      float haze = fbm3(vec3(d.x * 3.0 + t, d.y * 14.0, d.z * 3.0 - t));
      float band = 0.5 + 0.36 * sin(lat * 20.0 + haze * 1.1) + 0.14 * cos(lat * 38.0);
      albedo = mix(vec3(0.68, 0.58, 0.40), vec3(0.92, 0.85, 0.66), clamp(band, 0.0, 1.0));
      // Cool north polar hexagon tint
      float hexZone = smoothstep(0.80, 0.95, lat);
      albedo = mix(albedo, vec3(0.44, 0.56, 0.56), hexZone * 0.72);
      atmoTint = vec3(0.92, 0.84, 0.62);
      atmoAmt = 0.38;
      shadowLift = 0.055;
    } else if (uKind < 7.5) {
      // === URANUS: JWST-inspired aquamarine methane haze + silky polar brightening ===
      float t = uTime * 0.015;
      float mist = fbm3(d * 4.2 + vec3(t, 0.0, -t * 0.5));
      float fineBand = 0.5 + 0.22 * sin(lat * 14.0 + mist * 0.95) + 0.10 * cos(lat * 26.0);
      float polarCap = smoothstep(0.32, 0.92, abs(lat));
      vec3 deepCyan = vec3(0.28, 0.64, 0.78);
      vec3 aqua = vec3(0.54, 0.84, 0.91);
      vec3 frostPolar = vec3(0.82, 0.95, 0.98);
      albedo = mix(deepCyan, aqua, clamp(fineBand, 0.0, 1.0));
      albedo = mix(albedo, frostPolar, polarCap * 0.52);
      // Subtle methane cirrus wisps
      float wisp = smoothstep(0.68, 0.88, fbm3(vec3(lon * 2.4 + t * 1.4, lat * 10.0, 0.8)));
      albedo = mix(albedo, vec3(0.88, 0.97, 1.0), wisp * 0.28);
      atmoTint = vec3(0.58, 0.92, 0.98);
      atmoAmt = 0.62;
      shadowLift = 0.07;
    } else {
      // === NEPTUNE: supersonic cobalt bands + luminous white methane cirrus ===
      float t = uTime * 0.05;
      float turb = fbm3(vec3(d.x * 3.5 + t, d.y * 10.0, d.z * 3.5 - t * 0.7));
      float band = 0.5 + 0.4 * sin(lat * 16.0 + turb * 2.1);
      albedo = mix(vec3(0.08, 0.20, 0.58), vec3(0.24, 0.48, 0.90), clamp(band, 0.0, 1.0));
      // Great Dark Spot
      vec2 dp = vec2(atan(sin(lon + 0.6 + t * 0.2), cos(lon + 0.6 + t * 0.2)) * 1.4, (lat + 0.24) * 3.2);
      float darkSpot = smoothstep(0.42, 0.14, length(dp));
      albedo = mix(albedo, vec3(0.04, 0.10, 0.34), darkSpot * 0.72);
      // High-altitude supersonic white methane cirrus streaks
      float streak = smoothstep(0.72, 0.88, fbm3(vec3(lon * 2.2 + t * 1.8, lat * 16.0, 1.2)));
      albedo = mix(albedo, vec3(0.84, 0.92, 1.0), streak * 0.78);
      atmoTint = vec3(0.34, 0.62, 1.0);
      atmoAmt = 0.56;
      shadowLift = 0.06;
    }

    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), specPow) * specStrength * smoothstep(-0.02, 0.2, ndl);
    vec3 skyBounce = atmoTint * shadowLift;
    vec3 col = albedo * (diff * 1.22 + skyBounce) + vec3(1.0, 0.96, 0.88) * spec;
    col += atmoTint * fres * atmoAmt * (0.35 + 0.65 * smoothstep(-0.25, 0.4, ndl));
    col += mix(atmoTint, vec3(0.98, 0.62, 0.28), 0.45) * twilight * atmoAmt * 0.36;
    col += emissive;
    col += mix(atmoTint, vec3(0.21, 0.83, 0.49), 0.5) * rippleRing * 1.15;

    col = acesFilm(col);
    col = pow(col, vec3(1.0 / 2.2));
    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * 3b. NASA Equirectangular Photo-Mapped PBR Planet Shader
 * - Wraps real 2K NASA/SolarSystemScope equirectangular textures
 * - Real-time 4K-style unsharp contrast + derivative micro-relief bump normals
 * - Optional swirling cloud deck (Venus sulfuric clouds)
 * - Night-side volcanic cracks (Venus) & cyan-emerald polar auroras (Jupiter/Saturn)
 * - Heat haze shimmer on hot inner worlds (Mercury/Venus)
 * - Switchable scientific layers: 0=Visible, 1=Radar/Relief SAR, 2=Thermal IR
 */
export const NASA_PLANET_FRAGMENT = `
  uniform sampler2D uMap;
  uniform sampler2D uCloudMap;
  uniform float uHasCloud;
  uniform float uCloudOpacity;
  uniform float uCloudDrift;
  uniform float uBumpStrength;
  uniform float uSharpness;
  uniform float uContrast;
  uniform float uSaturation;
  uniform float uSpecStrength;
  uniform float uSpecPow;
  uniform vec3 uAtmoTint;
  uniform float uAtmoAmt;
  uniform float uShadowLift;
  uniform float uHeatHaze;
  uniform float uHasAurora;
  uniform float uHasLava;
  uniform float uLayerMode; // 0=Visible, 1=Radar/Relief, 2=Thermal IR
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec4 uRipples[3];

  varying vec2 vUv;
  varying vec3 vObjNormal;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  ${GLSL_NOISE_LIB}

  float lumOf(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  void main() {
    vec3 geomN = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 d = normalize(vObjNormal);
    float ndv = max(dot(geomN, V), 0.0);
    float fres = pow(1.0 - ndv, 3.0);

    // Subtle atmospheric heat-haze UV shimmer near hot inner-world limb (Mercury/Venus)
    vec2 uv = vUv;
    if (uHeatHaze > 0.01) {
      float hazeWave = sin(vUv.y * 92.0 + uTime * 3.1) * cos(vUv.x * 64.0 - uTime * 2.2);
      uv.x = fract(uv.x + hazeWave * fres * 0.0022 * uHeatHaze);
    }

    vec2 texel = vec2(1.0 / 2048.0, 1.0 / 1024.0) * 1.4;
    vec3 c0 = texture2D(uMap, uv).rgb;
    vec3 cL = texture2D(uMap, vec2(fract(uv.x - texel.x), uv.y)).rgb;
    vec3 cR = texture2D(uMap, vec2(fract(uv.x + texel.x), uv.y)).rgb;
    vec3 cD = texture2D(uMap, vec2(uv.x, clamp(uv.y - texel.y, 0.001, 0.999))).rgb;
    vec3 cU = texture2D(uMap, vec2(uv.x, clamp(uv.y + texel.y, 0.001, 0.999))).rgb;
    vec3 blur = (cL + cR + cD + cU) * 0.25;

    // 4K-style unsharp micro-contrast boost
    vec3 sharp = clamp(c0 + (c0 - blur) * uSharpness, 0.0, 1.0);
    vec3 lin = pow(max(sharp, vec3(0.0)), vec3(2.2));

    // Contrast & saturation tuning in linear space
    float l0 = lumOf(lin);
    lin = mix(vec3(l0), lin, uSaturation);
    lin = pow(clamp(lin, 0.0, 1.0), vec3(uContrast));

    // Derive tangent-space relief normal directly from real NASA map luminance gradients
    float dU = (lumOf(cR) - lumOf(cL)) * (uLayerMode > 0.5 && uLayerMode < 1.5 ? uBumpStrength * 1.85 : uBumpStrength);
    float dV = (lumOf(cU) - lumOf(cD)) * (uLayerMode > 0.5 && uLayerMode < 1.5 ? uBumpStrength * 1.85 : uBumpStrength);
    vec3 upRef = abs(geomN.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(upRef, geomN));
    vec3 B = normalize(cross(geomN, T));
    vec3 N = normalize(geomN - (T * dU + B * dV));

    float ndl = dot(N, L);
    float diff = max(ndl, 0.0);
    float geomNdl = dot(geomN, L);
    float twilight = exp(-pow((geomNdl + 0.04) * 5.6, 2.0));

    // Optional swirling NASA cloud deck (Venus sulfuric clouds)
    float cloudMask = 0.0;
    vec3 cloudCol = vec3(0.0);
    if (uHasCloud > 0.5 && uLayerMode < 0.5) {
      vec2 cuv = vec2(fract(vUv.x + uTime * uCloudDrift * 0.14), vUv.y);
      cloudCol = pow(clamp(texture2D(uCloudMap, cuv).rgb, 0.0, 1.0), vec3(2.1));
      cloudMask = clamp(lumOf(cloudCol) * uCloudOpacity, 0.0, 0.85);
    }

    vec3 albedo = mix(lin, cloudCol * 1.06, cloudMask);
    vec3 emissive = vec3(0.0);

    // Night-side volcanic fissure glow (Venus) peeking beneath sulfuric cloud cover
    if (uHasLava > 0.5) {
      float crack = smoothstep(0.75, 0.86, 1.0 - abs(fbm3(d * 8.0) * 2.0 - 1.0));
      float nightMask = smoothstep(0.06, -0.35, geomNdl);
      emissive += vec3(0.95, 0.28, 0.05) * crack * nightMask * 0.55;
    }

    // Polar cyan-emerald aurora ovals on gas giants (Jupiter & Saturn)
    float lat = d.y;
    float lon = atan(d.z, d.x);
    if (uHasAurora > 0.5 && uLayerMode < 0.5) {
      float oval = exp(-pow((abs(lat) - 0.90) * 26.0, 2.0));
      float arc = 0.5 + 0.5 * sin(lon * 6.0 + uTime * 0.85);
      emissive += vec3(0.18, 0.88, 0.95) * oval * arc * 0.65;
    }

    // Click ripple wave ring
    float rippleRing = 0.0;
    for (int i = 0; i < 3; i++) {
      vec4 rp = uRipples[i];
      if (rp.w >= 0.0) {
        float age = max(0.0, uTime - rp.w);
        if (age < 4.5) {
          float ang = acos(clamp(dot(d, normalize(rp.xyz)), -1.0, 1.0));
          float band = ang - age * 0.24;
          rippleRing += exp(-abs(band) * 42.0) * exp(-age * 0.72);
        }
      }
    }

    vec3 col = vec3(0.0);
    if (uLayerMode < 0.5) {
      // === MODE 0: VISIBLE NASA PHOTO + PBR + CLOUDS + NIGHT EMISSION ===
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), uSpecPow) * uSpecStrength * smoothstep(-0.02, 0.2, geomNdl);
      vec3 skyBounce = uAtmoTint * uShadowLift;
      col = albedo * (diff * 1.32 + skyBounce) + vec3(1.0, 0.96, 0.90) * spec;
      col += uAtmoTint * fres * uAtmoAmt * (0.35 + 0.65 * smoothstep(-0.25, 0.4, geomNdl));
      col += mix(uAtmoTint, vec3(0.98, 0.60, 0.26), 0.45) * twilight * uAtmoAmt * 0.34;
      col += emissive;
    } else if (uLayerMode < 1.5) {
      // === MODE 1: RADAR / RELIEF SAR (High-gain topography + contour scanlines) ===
      float elev = clamp(lumOf(sharp) * 1.2, 0.0, 1.0);
      float ridgeLight = 0.25 + 1.05 * max(dot(N, normalize(vec3(0.65, 0.45, 0.62))), 0.0);
      float contour = smoothstep(0.92, 0.98, abs(sin(elev * 34.0)));
      float scan = 0.9 + 0.1 * sin(vUv.y * 220.0 - uTime * 4.0);
      vec3 sarDark = vec3(0.04, 0.09, 0.16);
      vec3 sarMid = vec3(0.28, 0.56, 0.78);
      vec3 sarHi = vec3(0.84, 0.95, 1.0);
      col = mix(sarDark, sarMid, smoothstep(0.08, 0.62, elev)) * ridgeLight * scan;
      col = mix(col, sarHi, smoothstep(0.68, 0.96, elev) * 0.72 + contour * 0.32);
      col += vec3(0.21, 0.83, 0.49) * fres * 0.38;
    } else {
      // === MODE 2: THERMAL INFRARED (False-color heat & storm emission) ===
      float sunHeat = smoothstep(-0.35, 0.9, geomNdl) * 0.42;
      float latHeat = (1.0 - abs(lat)) * 0.22;
      float stormHeat = clamp(pow(lumOf(sharp), 0.9) * 0.62 + sunHeat * 0.5 + latHeat, 0.0, 1.0);
      if (uHasLava > 0.5) stormHeat = clamp(stormHeat + emissive.r * 0.45, 0.0, 1.0);
      vec3 t0 = vec3(0.06, 0.03, 0.24);
      vec3 t1 = vec3(0.46, 0.08, 0.48);
      vec3 t2 = vec3(0.92, 0.26, 0.10);
      vec3 t3 = vec3(1.18, 0.78, 0.20);
      vec3 t4 = vec3(1.32, 1.24, 0.88);
      col = mix(t0, t1, smoothstep(0.0, 0.30, stormHeat));
      col = mix(col, t2, smoothstep(0.26, 0.56, stormHeat));
      col = mix(col, t3, smoothstep(0.52, 0.82, stormHeat));
      col = mix(col, t4, smoothstep(0.78, 1.0, stormHeat));
      col += vec3(1.0, 0.56, 0.22) * fres * 0.26;
    }

    col += mix(uAtmoTint, vec3(0.21, 0.83, 0.49), 0.5) * rippleRing * 1.1;

    col = acesFilm(col);
    col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
    gl_FragColor = vec4(col, 1.0);
  }
`;


/**
 * 4. Shadow-Receiving Planetary Ring Shader (Saturn & Uranus)
 * Renders crisp Cassini gap, optical ice banding, and analytical planet umbra shadow!
 */
export const PLANET_RING_VERTEX = `
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PLANET_RING_FRAGMENT = `
  uniform float uInner;
  uniform float uOuter;
  uniform float uPlanetRadius;
  uniform vec3 uPlanetCenter;
  uniform vec3 uSunDir;
  uniform vec3 uTint;
  uniform float uIsUranus;

  varying vec3 vLocalPos;
  varying vec3 vWorldPos;

  void main() {
    float r = length(vLocalPos.xy);
    float t = clamp((r - uInner) / max(0.0001, uOuter - uInner), 0.0, 1.0);
    if (t <= 0.0 || t >= 1.0) discard;

    float density = 0.0;
    vec3 col = uTint;

    if (uIsUranus > 0.5) {
      // Frosted translucent icy concentric rings (JWST-inspired soft ice bands, never a dark dash!)
      float shimmer = 0.82 + 0.18 * sin(t * 78.0);
      float epsilon = smoothstep(0.76, 0.82, t) * (1.0 - smoothstep(0.87, 0.92, t)) * 0.72;
      float innerDust = smoothstep(0.06, 0.18, t) * (1.0 - smoothstep(0.56, 0.72, t)) * 0.24 * shimmer;
      float midRing1 = smoothstep(0.28, 0.31, t) * (1.0 - smoothstep(0.35, 0.38, t)) * 0.42;
      float midRing2 = smoothstep(0.52, 0.55, t) * (1.0 - smoothstep(0.60, 0.63, t)) * 0.38;
      float outerSheen = smoothstep(0.92, 0.95, t) * (1.0 - smoothstep(0.98, 1.0, t)) * 0.32;
      density = clamp(innerDust + midRing1 + midRing2 + epsilon + outerSheen, 0.0, 0.78);
      col = mix(vec3(0.64, 0.86, 0.92), vec3(0.90, 0.97, 1.0), smoothstep(0.2, 0.9, t));
    } else {
      // Rich Saturn C / B / Cassini Division / A / Encke gap
      float fine = 0.78 + 0.14 * sin(t * 95.0) + 0.08 * cos(t * 240.0);
      float cRing = smoothstep(0.0, 0.10, t) * (1.0 - smoothstep(0.20, 0.23, t)) * 0.28;
      float bRing = smoothstep(0.21, 0.25, t) * (1.0 - smoothstep(0.56, 0.59, t)) * 0.92;
      float cassini = 1.0 - (smoothstep(0.56, 0.585, t) * (1.0 - smoothstep(0.635, 0.66, t))) * 0.92;
      float aRing = smoothstep(0.64, 0.67, t) * (1.0 - smoothstep(0.94, 0.99, t)) * 0.68;
      float encke = 1.0 - (smoothstep(0.85, 0.858, t) * (1.0 - smoothstep(0.872, 0.88, t))) * 0.78;
      density = clamp((cRing + bRing + aRing) * fine * cassini * encke, 0.0, 0.96);
      col = mix(vec3(0.58, 0.50, 0.38), uTint * 1.08, bRing);
      col = mix(col, vec3(0.82, 0.76, 0.66), aRing * 0.65);
    }

    // Analytical spherical shadow umbra cast by the planet onto its own rings
    vec3 toRing = vWorldPos - uPlanetCenter;
    vec3 L = normalize(uSunDir);
    float proj = dot(toRing, L);
    float shadow = 1.0;
    if (proj < 0.0) {
      vec3 perp = toRing - L * proj;
      float dist = length(perp);
      shadow = smoothstep(uPlanetRadius * 0.94, uPlanetRadius * 1.05, dist);
    }

    // Subtle soft inner edge fade
    float edgeFade = smoothstep(0.0, 0.03, t) * smoothstep(1.0, 0.95, t);
    vec3 finalCol = col * (0.14 + 0.92 * shadow);
    gl_FragColor = vec4(finalCol, density * edgeFade * 0.92);
  }
`;

/**
 * 5. Crisp Fresnel Atmosphere Rim Shell
 */
export const PLANET_ATMO_VERTEX = `
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PLANET_ATMO_FRAGMENT = `
  uniform vec3 uColor;
  uniform vec3 uSunDir;
  uniform float uIntensity;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    float rim = pow(max(0.0, 0.72 - dot(N, V)), 3.2);
    float sun = smoothstep(-0.35, 0.55, dot(N, L));
    float alpha = clamp(rim * uIntensity * (0.28 + 0.82 * sun), 0.0, 0.85);
    gl_FragColor = vec4(uColor * (0.65 + 0.65 * sun), alpha);
  }
`;

/**
 * 6. Interior-Mapped Observation Cupola Windows (Zero inverse(mat4), GLSL ES 1.00 safe)
 */
export const CUPOLA_INTERIOR_VERTEX = `
  varying vec2 vUv;
  varying vec3 vLocalView;
  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vec3 worldView = cameraPosition - worldPos.xyz;
    vec3 lx = normalize(modelMatrix[0].xyz);
    vec3 ly = normalize(modelMatrix[1].xyz);
    vec3 lz = normalize(modelMatrix[2].xyz);
    vLocalView = vec3(dot(worldView, lx), dot(worldView, ly), dot(worldView, lz));
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const CUPOLA_INTERIOR_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uGlowColor;
  varying vec2 vUv;
  varying vec3 vLocalView;

  void main() {
    vec2 cell = fract(vUv * vec2(4.0, 2.0)) * 2.0 - 1.0;
    vec3 V = normalize(vLocalView);
    vec2 roomUv = cell - V.xy * 0.28 / max(0.35, abs(V.z));
    float backWall = smoothstep(0.95, 0.45, max(abs(roomUv.x), abs(roomUv.y)));
    float desk = smoothstep(-0.32, -0.38, roomUv.y) * step(abs(roomUv.x), 0.82);
    float consoleBlink = 0.55 + 0.45 * sin(uTime * 2.2 + floor(vUv.x * 4.0) * 3.1);
    vec3 warmBay = mix(vec3(0.08, 0.14, 0.22), uGlowColor * 0.92, backWall * 0.65 + desk * 0.3);
    warmBay += vec3(0.21, 0.83, 0.49) * step(0.84, abs(roomUv.y + 0.12)) * consoleBlink * 0.35;
    float frame = step(0.88, max(abs(cell.x), abs(cell.y)));
    vec3 col = mix(warmBay, vec3(0.08, 0.10, 0.13), frame);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * 7. Translucent Foliage Shader (used ONLY inside Earth Bio-Dome & Mars Greenhouse!)
 */
export const LEAF_TRANSLUCENT_VERTEX = `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vec4 mvPos = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mvPos = instanceMatrix * mvPos;
    #endif
    vec4 wp = modelMatrix * mvPos;
    vWorldPos = wp.xyz;
    vec3 wn = normal;
    #ifdef USE_INSTANCING
      wn = mat3(instanceMatrix) * wn;
    #endif
    vWorldNormal = normalize(mat3(modelMatrix) * wn);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const LEAF_TRANSLUCENT_FRAGMENT = `
  uniform vec3 uSunDir;
  uniform vec3 uBaseColor;
  uniform vec3 uTransColor;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    float diff = max(dot(N, L), 0.0);
    // Backlit subsurface leaf translucency when viewed toward the solar key
    float back = pow(clamp(dot(V, -L), 0.0, 1.0), 2.5);
    float wrap = max(0.0, (dot(N, L) + 0.45) / 1.45);
    vec3 col = uBaseColor * (0.28 + 0.85 * wrap + 0.25 * diff) + uTransColor * back * 0.75;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * 8. GPU Particles (Solar Wind Streams, Cryovolcanic Plumes, Comet Dust)
 */
export const SOLAR_PARTICLE_VERTEX = `
  attribute float aSeed;
  attribute float aSpeed;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMaxSize;
  uniform float uMode; // 0 = radial outward solar wind, 1 = localized fountain plume
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vSeed = aSeed;
    vec3 pos = position;
    float cycle = fract(aSeed + uTime * aSpeed);

    if (uMode < 0.5) {
      // Outward heliospheric solar wind expansion
      float r = length(pos);
      vec3 dir = normalize(pos + vec3(1e-5));
      float expanded = mix(2.7, 34.0, cycle);
      pos = dir * mix(r, expanded, 0.88);
      vAlpha = sin(cycle * 3.14159) * 0.55;
    } else {
      // Cryovolcanic / volcanic rising geyser plume
      pos = pos * (1.0 + cycle * 2.2) + vec3(0.0, cycle * 0.95, 0.0);
      vAlpha = sin(cycle * 3.14159) * 0.72;
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp((uMaxSize * uPixelRatio) / max(1.0, -mvPos.z), 1.0, 18.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const SOLAR_PARTICLE_FRAGMENT = `
  uniform vec3 uColor;
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r = dot(c, c);
    if (r > 1.0) discard;
    float glow = exp(-r * 3.2);
    vec3 col = uColor * (0.8 + 0.4 * vSeed);
    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

/**
 * 9. SDF 3D Lock-On Gimbal Reticle
 */
export const SDF_RETICLE_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SDF_RETICLE_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float ang = atan(p.y, p.x);

    float outer = smoothstep(0.025, 0.0, abs(r - 0.86));
    float dashes = smoothstep(0.15, 0.45, sin(ang * 4.0 + uTime * 0.9));
    float inner = smoothstep(0.018, 0.0, abs(r - 0.68)) * smoothstep(0.4, 0.6, cos(ang * 8.0 - uTime * 0.5));
    float crossX = smoothstep(0.014, 0.0, abs(p.y)) * step(0.68, abs(p.x)) * step(abs(p.x), 0.98);
    float crossY = smoothstep(0.014, 0.0, abs(p.x)) * step(0.68, abs(p.y)) * step(abs(p.y), 0.98);

    float alpha = clamp(outer * dashes * 0.9 + inner * 0.55 + (crossX + crossY) * 0.8, 0.0, 1.0);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

/**
 * 10. Gargantua-Style Black Hole (Analytical Event Horizon + Bent Einstein Halos + Doppler Disk)
 */
export const GARGANTUA_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const GARGANTUA_FRAGMENT = `
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;

  ${GLSL_NOISE_LIB}

  void main() {
    // Centered coordinates tilted gently like IMAX Gargantua framing
    vec2 p = (vUv - 0.5) * 2.25;
    float tilt = -0.17;
    float ct = cos(tilt);
    float st = sin(tilt);
    p = vec2(p.x * ct - p.y * st, p.x * st + p.y * ct);

    float r = length(p);
    if (r > 1.12) discard;

    float t = uTime * 0.16;
    float ang = atan(p.y, p.x);

    // 1. Razor-sharp obsidian event horizon shadow
    float shadowR = 0.21;
    float horizonMask = smoothstep(shadowR - 0.008, shadowR + 0.014, r);

    // 2. Relativistic photon sphere ring hugging the event horizon
    float photonRing = exp(-pow((r - shadowR - 0.01) * 44.0, 2.0));
    float innerHalo = exp(-pow((r - shadowR - 0.028) * 16.0, 2.0)) * 0.55;

    // 3. Gravitationally lensed upper & lower Einstein arcs (bent backside of accretion disk!)
    vec2 pArc = vec2(p.x * 0.86, p.y * 1.12);
    float rArc = length(pArc);
    float arcAng = atan(pArc.y, pArc.x);
    float arcNoise = fbm3(vec3(cos(arcAng) * 3.0 + t * 0.9, rArc * 16.0 - t * 0.45, sin(arcAng) * 3.0));
    float arcStreaks = 0.52 + 0.48 * sin(rArc * 56.0 + arcNoise * 5.2 - t * 2.6);
    float upperLowerBand = smoothstep(0.08, 0.45, abs(p.y) / max(0.08, r));
    float bentDisk = exp(-pow((rArc - shadowR - 0.095) * 9.5, 2.0)) * upperLowerBand * (0.62 + 0.38 * arcStreaks);
    // Faint secondary outer Einstein arch
    float outerArch = exp(-pow((rArc - shadowR - 0.22) * 11.5, 2.0)) * upperLowerBand * arcNoise * 0.36;

    // 4. Horizontal swirling equatorial accretion disk slicing across front of shadow
    vec2 pDisk = vec2(p.x, p.y * 8.4);
    float rDisk = length(pDisk);
    float dAng = atan(pDisk.y, pDisk.x);
    float diskFlow = fbm3(vec3(rDisk * 7.5 - t * 0.7, cos(dAng) * 2.6, sin(dAng) * 2.6 + t * 0.45));
    float diskRings = 0.55 + 0.45 * sin(rDisk * 42.0 + diskFlow * 6.5 - t * 3.2);
    float eqBand = exp(-pow(p.y * 18.0, 2.0));
    float eqInner = smoothstep(0.18, 0.25, rDisk);
    float eqOuter = smoothstep(1.06, 0.34, rDisk);
    float diskEnergy = eqBand * eqInner * eqOuter * (0.58 + 0.42 * diskRings) * (0.72 + 0.45 * diskFlow);

    // Subtle secondary wide soft horizontal dust plane
    float dustPlane = exp(-pow(p.y * 7.8, 2.0)) * smoothstep(1.08, 0.22, r) * (0.28 + 0.22 * diskFlow);

    // 5. Doppler beaming asymmetry: approaching left side hotter & brighter ivory-gold
    float doppler = mix(1.42, 0.62, smoothstep(-0.62, 0.62, p.x));
    float diskHot = clamp((diskEnergy * 1.38 + dustPlane * 0.45) * doppler, 0.0, 2.2);
    float arcHot = clamp((bentDisk * 1.15 + outerArch * 0.65) * mix(1.22, 0.78, smoothstep(-0.5, 0.5, p.x)), 0.0, 1.8);

    // Combine front disk cleanly across the black hole shadow while keeping top/bottom shadow crisp
    float totalGlow = max(horizonMask * (arcHot + innerHalo * 0.85), diskHot) + photonRing * 1.35 * doppler;

    vec3 deepAmber = vec3(0.76, 0.28, 0.06);
    vec3 goldPlasma = vec3(1.42, 0.78, 0.22);
    vec3 ivoryCore = vec3(2.15, 1.78, 1.18);

    vec3 col = mix(deepAmber, goldPlasma, smoothstep(0.12, 0.65, totalGlow));
    col = mix(col, ivoryCore, smoothstep(0.72, 1.55, totalGlow));

    // Faint warm outer scattering haze
    float haze = exp(-r * 2.55) * 0.28;
    col += vec3(0.95, 0.54, 0.16) * haze;

    // Fade outer edge to zero so no plane seam ever shows
    float edgeFade = smoothstep(1.10, 0.68, r);
    // Solidify pure black inside shadow behind the foreground accretion band
    float shadowAlpha = (1.0 - horizonMask) * smoothstep(shadowR + 0.01, shadowR - 0.02, r);
    float glowAlpha = clamp((totalGlow * 0.92 + haze) * edgeFade, 0.0, 1.0);
    float alpha = clamp(max(shadowAlpha * 0.96, glowAlpha) * uIntensity, 0.0, 1.0);

    vec3 finalCol = mix(vec3(0.004, 0.003, 0.006), col, clamp(glowAlpha * 1.45, 0.0, 1.0));
    finalCol = acesFilm(finalCol);
    finalCol = pow(finalCol, vec3(1.0 / 2.2));
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

/**
 * 11. Interstellar Refractive Spherical Wormhole Lens
 * Curved crystalline Einstein sphere magnifying a warped warm-indigo galaxy beyond.
 */
export const WORMHOLE_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const WORMHOLE_FRAGMENT = `
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;

  ${GLSL_NOISE_LIB}

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float t = uTime * 0.09;
    float sphereR = 0.62;
    float outerHalo = exp(-abs(r - sphereR) * 14.0) * 0.72 * smoothstep(1.0, 0.62, r);

    if (r > sphereR) {
      // Warped gravitational starfield halo outside the wormhole boundary
      float ang = atan(p.y, p.x);
      float streak = smoothstep(0.66, 0.96, sin(ang * 19.0 + r * 12.0 - t * 2.0)) * exp(-abs(r - sphereR) * 10.0);
      vec3 rimCol = mix(vec3(0.45, 0.64, 0.92), vec3(0.98, 0.76, 0.42), 0.42 + 0.35 * sin(ang * 2.0 + t));
      float a = clamp((outerHalo + streak * 0.38) * smoothstep(0.98, 0.64, r) * uIntensity, 0.0, 0.85);
      gl_FragColor = vec4(rimCol * (0.85 + streak * 0.6), a);
      return;
    }

    // Inside the spherical crystal lens: gravitational magnification & warped distant galaxy
    float nd = r / sphereR;
    float z = sqrt(max(0.0, 1.0 - nd * nd));
    vec2 refr = p / max(0.32, z + 0.42);
    float swirl = fbm3(vec3(refr * 2.4 + vec2(t, -t * 0.6), t * 0.2));
    float neb = fbm3(vec3(refr * 4.2 + swirl * 1.4, t * 0.35));

    // Distant warm gold & deep sapphire galaxy streaks seen through the throat
    float band = exp(-pow((refr.y + refr.x * 0.38 + (swirl - 0.5) * 0.35) * 3.8, 2.0));
    vec3 deepSpace = vec3(0.03, 0.06, 0.14);
    vec3 blueDust = vec3(0.24, 0.44, 0.78);
    vec3 amberCore = vec3(1.18, 0.76, 0.34);

    vec3 inside = mix(deepSpace, blueDust, neb * 0.85);
    inside = mix(inside, amberCore, band * smoothstep(0.28, 0.82, neb) * 0.92);

    // Pinpoint bent stars drifting slowly inside the lens
    float star = pow(noise3(vec3(refr * 22.0, t * 0.1)), 18.0) * 1.9;
    inside += vec3(0.96, 0.92, 0.85) * star;

    // Fresnel crystalline Einstein edge highlight
    float rim = pow(nd, 4.6);
    vec3 rimTint = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.80, 0.48), 0.5 + 0.5 * sin(atan(p.y, p.x) * 2.0 - t));
    inside += rimTint * rim * 1.25;

    inside = acesFilm(inside);
    inside = pow(inside, vec3(1.0 / 2.2));
    gl_FragColor = vec4(inside, clamp((0.88 + rim * 0.12) * uIntensity, 0.0, 1.0));
  }
`;

