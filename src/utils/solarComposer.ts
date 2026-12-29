import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export type SolarQuality = 'auto' | 'cinema' | 'fast';
export type SolarComposerPreset = 'orrery' | 'sun' | 'planet' | 'earth';

export interface SolarComposerHandle {
  render: (quality: SolarQuality, bypassColorGrade?: boolean) => void;
  setSize: (width: number, height: number) => void;
  dispose: () => void;
}

interface PresetTuning {
  bloomStrengthAuto: number;
  bloomStrengthCinema: number;
  bloomRadius: number;
  bloomThresholdAuto: number;
  bloomThresholdCinema: number;
  flareThreshold: number;
  flareStrengthAuto: number;
  flareStrengthCinema: number;
  gradeStrength: number;
  warmTint: [number, number, number];
}

const PRESET_TUNING: Record<SolarComposerPreset, PresetTuning> = {
  orrery: {
    bloomStrengthAuto: 0.22,
    bloomStrengthCinema: 0.34,
    bloomRadius: 0.42,
    bloomThresholdAuto: 0.88,
    bloomThresholdCinema: 0.82,
    flareThreshold: 0.78,
    flareStrengthAuto: 0.30,
    flareStrengthCinema: 0.44,
    gradeStrength: 0.65,
    warmTint: [1.0, 0.71, 0.33],
  },
  sun: {
    // Tight high threshold keeps dark-orange photosphere & sunspots razor sharp
    bloomStrengthAuto: 0.14,
    bloomStrengthCinema: 0.22,
    bloomRadius: 0.32,
    bloomThresholdAuto: 0.93,
    bloomThresholdCinema: 0.89,
    flareThreshold: 0.88,
    flareStrengthAuto: 0.18,
    flareStrengthCinema: 0.28,
    gradeStrength: 0.42,
    warmTint: [1.0, 0.64, 0.24],
  },
  planet: {
    bloomStrengthAuto: 0.19,
    bloomStrengthCinema: 0.29,
    bloomRadius: 0.38,
    bloomThresholdAuto: 0.90,
    bloomThresholdCinema: 0.85,
    flareThreshold: 0.84,
    flareStrengthAuto: 0.24,
    flareStrengthCinema: 0.36,
    gradeStrength: 0.56,
    warmTint: [1.0, 0.73, 0.36],
  },
  earth: {
    // Clean high threshold protects coastlines, tactical borders & cloud texture
    bloomStrengthAuto: 0.16,
    bloomStrengthCinema: 0.25,
    bloomRadius: 0.36,
    bloomThresholdAuto: 0.91,
    bloomThresholdCinema: 0.86,
    flareThreshold: 0.85,
    flareStrengthAuto: 0.20,
    flareStrengthCinema: 0.32,
    gradeStrength: 0.48,
    warmTint: [1.0, 0.74, 0.39],
  },
};

/**
 * Custom Interstellar 70mm Panavision C-Series optical finish shader:
 * - Samples ONLY pixels above uFlareThreshold so dark-orange sunspots, NASA planet
 *   continents, oceans, and crisp coastlines suffer ZERO washout.
 * - Casts warm golden horizontal anamorphic scattering streaks from bright rims,
 *   solar flares, Gargantua photon rings, and Earth specular ocean glints.
 * - Adds a whisper-light cool-shadow / warm-highlight IMAX split-tone & micro-halation.
 */
const InterstellarFinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uFlareThreshold: { value: 0.82 },
    uFlareStrength: { value: 0.28 },
    uGradeStrength: { value: 0.55 },
    uWarmTint: { value: new THREE.Vector3(1.0, 0.72, 0.34) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexelSize;
    uniform float uFlareThreshold;
    uniform float uFlareStrength;
    uniform float uGradeStrength;
    uniform vec3 uWarmTint;
    varying vec2 vUv;

    float luma(vec3 c) {
      return dot(c, vec3(0.2126, 0.7152, 0.0722));
    }

    // Soft-knee high-pass extractor keeping midtones & dark sunspots strictly at zero
    vec3 highlightExtract(vec2 uv) {
      vec3 c = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;
      float l = luma(c);
      float w = smoothstep(uFlareThreshold, uFlareThreshold + 0.22, l);
      return c * w;
    }

    void main() {
      vec3 base = texture2D(tDiffuse, vUv).rgb;

      // 9-tap horizontal anamorphic streak (ultra-fast directional Gaussian spread)
      vec3 streak = vec3(0.0);
      if (uFlareStrength > 0.001) {
        float dx = uTexelSize.x * 6.5;
        vec3 s0 = highlightExtract(vUv) * 0.20;
        vec3 s1 = (highlightExtract(vUv + vec2(dx * 1.6, 0.0)) + highlightExtract(vUv - vec2(dx * 1.6, 0.0))) * 0.16;
        vec3 s2 = (highlightExtract(vUv + vec2(dx * 3.8, 0.0)) + highlightExtract(vUv - vec2(dx * 3.8, 0.0))) * 0.12;
        vec3 s3 = (highlightExtract(vUv + vec2(dx * 7.2, 0.0)) + highlightExtract(vUv - vec2(dx * 7.2, 0.0))) * 0.08;
        vec3 s4 = (highlightExtract(vUv + vec2(dx * 12.5, 0.0)) + highlightExtract(vUv - vec2(dx * 12.5, 0.0))) * 0.04;
        streak = (s0 + s1 + s2 + s3 + s4);

        // Subtle warm outer halation tint shifting golden near core -> burnt honey at tips
        float coreLum = luma(streak);
        vec3 honeyEdge = vec3(uWarmTint.r * 0.94, uWarmTint.g * 0.62, uWarmTint.b * 0.36);
        vec3 flareTint = mix(honeyEdge, uWarmTint, smoothstep(0.04, 0.48, coreLum));
        base += streak * flareTint * uFlareStrength;
      }

      // Whisper-light Interstellar split-tone: deep indigo space shadows, warm ivory highlights
      if (uGradeStrength > 0.001) {
        float lum = luma(base);
        vec3 shadowTint = vec3(-0.006, 0.002, 0.016);
        vec3 highlightTint = vec3(0.024, 0.012, -0.010);
        float shMask = 1.0 - smoothstep(0.0, 0.34, lum);
        float hiMask = smoothstep(0.46, 0.98, lum);
        base += (shadowTint * shMask + highlightTint * hiMask) * uGradeStrength;
      }

      gl_FragColor = vec4(clamp(base, 0.0, 1.0), 1.0);
    }
  `,
};

/**
 * Auto-quality HDR Bloom + Interstellar Golden Anamorphic Scattering Pipeline:
 * - On hardware GPUs ('auto' or 'cinema'), pairs high-threshold UnrealBloomPass with
 *   the custom InterstellarFinishShader so ONLY bright highlights cast warm golden
 *   anamorphic scattering—never washing out NASA planet details or dark-orange sunspots.
 * - On software WebGL ('auto'), 'fast' mode, or tactical vision bypass (e.g. IR/NVG/SAR),
 *   renders directly in a single pass for locked 60 FPS accuracy.
 */
export function createSolarComposer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
  isSoftwareGl: boolean,
  preset: SolarComposerPreset = 'planet'
): SolarComposerHandle {
  const tuning = PRESET_TUNING[preset];
  const bloomW = Math.max(256, Math.floor(width * 0.5));
  const bloomH = Math.max(256, Math.floor(height * 0.5));

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(bloomW, bloomH),
    tuning.bloomStrengthAuto,
    tuning.bloomRadius,
    tuning.bloomThresholdAuto
  );
  composer.addPass(bloomPass);

  const finishPass = new ShaderPass(InterstellarFinishShader);
  finishPass.uniforms.uTexelSize.value.set(1 / Math.max(1, width), 1 / Math.max(1, height));
  finishPass.uniforms.uFlareThreshold.value = tuning.flareThreshold;
  finishPass.uniforms.uFlareStrength.value = tuning.flareStrengthAuto;
  finishPass.uniforms.uGradeStrength.value = tuning.gradeStrength;
  finishPass.uniforms.uWarmTint.value.set(tuning.warmTint[0], tuning.warmTint[1], tuning.warmTint[2]);
  composer.addPass(finishPass);

  const render = (quality: SolarQuality, bypassColorGrade = false) => {
    const useComposer =
      !bypassColorGrade && (quality === 'cinema' || (quality === 'auto' && !isSoftwareGl));
    if (!useComposer) {
      renderer.render(scene, camera);
      return;
    }
    const isCinema = quality === 'cinema';
    bloomPass.strength = isCinema ? tuning.bloomStrengthCinema : tuning.bloomStrengthAuto;
    bloomPass.threshold = isCinema ? tuning.bloomThresholdCinema : tuning.bloomThresholdAuto;
    finishPass.uniforms.uFlareStrength.value = isCinema
      ? tuning.flareStrengthCinema
      : tuning.flareStrengthAuto;
    finishPass.uniforms.uGradeStrength.value = isCinema
      ? Math.min(0.85, tuning.gradeStrength * 1.28)
      : tuning.gradeStrength;
    composer.render();
  };

  const setSize = (w: number, h: number) => {
    const safeW = Math.max(1, w);
    const safeH = Math.max(1, h);
    composer.setSize(safeW, safeH);
    bloomPass.resolution.set(
      Math.max(256, Math.floor(safeW * 0.5)),
      Math.max(256, Math.floor(safeH * 0.5))
    );
    finishPass.uniforms.uTexelSize.value.set(1 / safeW, 1 / safeH);
  };

  const dispose = () => {
    bloomPass.dispose();
    finishPass.material.dispose();
    composer.dispose();
  };

  return { render, setSize, dispose };
}
