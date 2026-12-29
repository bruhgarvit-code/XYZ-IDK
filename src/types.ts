export enum EventCategory {
  Geopolitics = 'geopolitics',
  Climate = 'climate',
  Maritime = 'maritime',
  Energy = 'energy',
  Seismic = 'seismic',
  Aviation = 'aviation',
}

export enum ProductCategory {
  OrbitalTerminals = 'Orbital Terminals',
  AtmosphericSensors = 'Atmospheric Sensors',
  MaritimeBeacons = 'Maritime Beacons',
  SeismicArrays = 'Seismic Arrays',
  FieldOptics = 'Field Optics',
  CartographicEditions = 'Cartographic Editions',
}

export interface EventLayerConfig {
  id: EventCategory;
  label: string;
  shortLabel: string;
  color: string;
  arcColor: string;
  description: string;
  ringStyle: 'solid' | 'dashed' | 'double' | 'pulse';
}

export interface GlobalEvent {
  id: string;
  title: string;
  country: string;
  countryCode: string;
  region: string;
  category: EventCategory;
  lat: number;
  lng: number;
  targetLat?: number;
  targetLng?: number;
  severity: 'Advisory' | 'Elevated' | 'Priority';
  updatedAgo: string;
  timestamp: string;
  summary: string;
  analysis: string;
  coordinatesLabel: string;
  metricLabel: string;
  metricValue: string;
  relatedProductId: string;
}

export interface CountryProfile {
  code: string;
  name: string;
  region: string;
  lat: number;
  lng: number;
  zoomDistance: number;
  capital: string;
  population: string;
  timezone: string;
  briefing: string;
  keyFocus: string;
}

export interface ProductVariant {
  id: string;
  name: string;
  hex: string;
  metalnessLabel: string;
  skuSuffix: string;
  priceDelta: number;
  inStock: boolean;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export type PlateShape =
  | 'flat-dish'
  | 'compact-terminal'
  | 'dipole-hub'
  | 'rack-relay'
  | 'barometer'
  | 'anemometer'
  | 'radiosonde'
  | 'hygrometer'
  | 'ais-capsule'
  | 'hydrophone'
  | 'drift-buoy'
  | 'vhf-transceiver'
  | 'geophone-tripod'
  | 'borehole-probe'
  | 'tiltmeter'
  | 'seismo-recorder'
  | 'survey-binocular'
  | 'thermal-monocular'
  | 'laser-rangefinder'
  | 'spotting-scope'
  | 'table-globe'
  | 'relief-map'
  | 'field-atlas'
  | 'compass-case';

export interface Product {
  id: string;
  sku: string;
  name: string;
  subtitle: string;
  category: ProductCategory;
  price: number;
  description: string;
  editorialNote: string;
  image?: string;
  plateShape: PlateShape;
  availability: 'In Stock' | 'Made to Order' | 'Limited Run';
  leadTime: string;
  variants: ProductVariant[];
  specs: ProductSpec[];
  pairedEventCategory: EventCategory;
}

export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface ShippingDetails {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  postalCode: string;
}

export interface DeliveryOption {
  id: string;
  name: string;
  window: string;
  price: number;
  description: string;
}

export interface OrderRecord {
  id: string;
  createdAt: string;
  items: Array<{
    productId: string;
    name: string;
    variantName: string;
    variantHex: string;
    unitPrice: number;
    quantity: number;
    sku: string;
  }>;
  shipping: ShippingDetails;
  delivery: DeliveryOption;
  cardLast4: string;
  subtotal: number;
  shippingCost: number;
  tax: number;
  total: number;
}
