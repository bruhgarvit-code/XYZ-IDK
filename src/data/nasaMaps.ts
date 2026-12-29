import { PlanetId } from './solarSystem';

export type PlanetLayerMode = 'visible' | 'radar' | 'thermal';
export type SunLayerMode = 'photosphere' | 'sdo-171' | 'sdo-304' | 'sdo-193' | 'sdo-hmi';

export interface SunLayerOption {
  id: SunLayerMode;
  label: string;
  shortLabel: string;
  wavelength: string;
  sdoUrl?: string;
  tintHex: string;
}

export const SUN_LAYER_OPTIONS: SunLayerOption[] = [
  {
    id: 'photosphere',
    label: 'Photosphere',
    shortLabel: 'Photo',
    wavelength: 'NASA Map',
    tintHex: '#D85A18',
  },
  {
    id: 'sdo-171',
    label: 'AIA 171 Å',
    shortLabel: '171 Å',
    wavelength: '600k K Corona',
    sdoUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0171.jpg',
    tintHex: '#E8A534',
  },
  {
    id: 'sdo-304',
    label: 'AIA 304 Å',
    shortLabel: '304 Å',
    wavelength: '50k K Chromo',
    sdoUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0304.jpg',
    tintHex: '#D64222',
  },
  {
    id: 'sdo-193',
    label: 'AIA 193 Å',
    shortLabel: '193 Å',
    wavelength: '1.2M K Plasma',
    sdoUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0193.jpg',
    tintHex: '#B67A3C',
  },
  {
    id: 'sdo-hmi',
    label: 'HMI Spots',
    shortLabel: 'HMI',
    wavelength: 'White-Light',
    sdoUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIC.jpg',
    tintHex: '#C99B66',
  },
];

export const PLANET_LAYER_OPTIONS: Array<{ id: PlanetLayerMode; label: string; desc: string }> = [
  { id: 'visible', label: 'Visible', desc: 'True-color NASA projection + bump & clouds' },
  { id: 'radar', label: 'Radar / Relief', desc: 'Topographic contour & SAR elevation shading' },
  { id: 'thermal', label: 'Thermal IR', desc: 'Infrared surface & storm heat emission' },
];

export interface PlanetTextureSpec {
  mapUrl: string;
  cloudUrl?: string;
  bumpStrength: number; // micro-relief derivative strength
  sharpness: number; // unsharp 4K-style contrast boost
  contrast: number; // gamma/contrast punch
  saturation: number;
  specStrength: number;
  specPow: number;
  atmoTint: string;
  atmoAmt: number;
  shadowLift: number;
  heatHaze: number; // subtle shimmering limb for hot inner worlds
  hasAurora: boolean;
  hasLavaNight: boolean;
  cloudOpacity: number;
  cloudDriftSpeed: number;
}

export const NASA_MOON_MAP_URL = '/textures/moon.jpg';
export const NASA_SUN_MAP_URL = '/textures/sun.jpg';

export const NASA_PLANET_MAPS: Record<Exclude<PlanetId, 'sun' | 'earth'>, PlanetTextureSpec> = {
  mercury: {
    mapUrl: '/textures/mercury.jpg',
    bumpStrength: 4.8,
    sharpness: 0.92,
    contrast: 1.18,
    saturation: 0.94,
    specStrength: 0.08,
    specPow: 16,
    atmoTint: '#9AA8B8',
    atmoAmt: 0.06,
    shadowLift: 0.025,
    heatHaze: 0.35,
    hasAurora: false,
    hasLavaNight: false,
    cloudOpacity: 0,
    cloudDriftSpeed: 0,
  },
  venus: {
    mapUrl: '/textures/venus-surface.jpg',
    cloudUrl: '/textures/venus-atmosphere.jpg',
    bumpStrength: 3.4,
    sharpness: 0.72,
    contrast: 1.14,
    saturation: 1.08,
    specStrength: 0.14,
    specPow: 18,
    atmoTint: '#E8B568',
    atmoAmt: 0.48,
    shadowLift: 0.055,
    heatHaze: 0.25,
    hasAurora: false,
    hasLavaNight: true,
    cloudOpacity: 0.62,
    cloudDriftSpeed: 0.035,
  },
  mars: {
    mapUrl: '/textures/mars.jpg',
    bumpStrength: 4.6,
    sharpness: 0.88,
    contrast: 1.16,
    saturation: 1.12,
    specStrength: 0.07,
    specPow: 14,
    atmoTint: '#E07C4A',
    atmoAmt: 0.26,
    shadowLift: 0.038,
    heatHaze: 0.08,
    hasAurora: false,
    hasLavaNight: false,
    cloudOpacity: 0,
    cloudDriftSpeed: 0,
  },
  jupiter: {
    mapUrl: '/textures/jupiter.jpg',
    bumpStrength: 1.45,
    sharpness: 0.78,
    contrast: 1.14,
    saturation: 1.16,
    specStrength: 0.06,
    specPow: 12,
    atmoTint: '#D8A97C',
    atmoAmt: 0.32,
    shadowLift: 0.06,
    heatHaze: 0,
    hasAurora: true,
    hasLavaNight: false,
    cloudOpacity: 0,
    cloudDriftSpeed: 0,
  },
  saturn: {
    mapUrl: '/textures/saturn.jpg',
    bumpStrength: 1.05,
    sharpness: 0.65,
    contrast: 1.1,
    saturation: 1.08,
    specStrength: 0.06,
    specPow: 12,
    atmoTint: '#E8D2A0',
    atmoAmt: 0.34,
    shadowLift: 0.06,
    heatHaze: 0,
    hasAurora: true,
    hasLavaNight: false,
    cloudOpacity: 0,
    cloudDriftSpeed: 0,
  },
  uranus: {
    mapUrl: '/textures/uranus.jpg',
    bumpStrength: 0.65,
    sharpness: 0.52,
    contrast: 1.16,
    saturation: 1.24,
    specStrength: 0.1,
    specPow: 20,
    atmoTint: '#7DD9E8',
    atmoAmt: 0.44,
    shadowLift: 0.075,
    heatHaze: 0,
    hasAurora: false,
    hasLavaNight: false,
    cloudOpacity: 0,
    cloudDriftSpeed: 0,
  },
  neptune: {
    mapUrl: '/textures/neptune.jpg',
    bumpStrength: 0.95,
    sharpness: 0.68,
    contrast: 1.2,
    saturation: 1.24,
    specStrength: 0.12,
    specPow: 22,
    atmoTint: '#5596FF',
    atmoAmt: 0.48,
    shadowLift: 0.07,
    heatHaze: 0,
    hasAurora: false,
    hasLavaNight: false,
    cloudOpacity: 0,
    cloudDriftSpeed: 0,
  },
};
