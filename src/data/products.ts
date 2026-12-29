import { DeliveryOption, EventCategory, Product, ProductCategory, ProductVariant } from '../types';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  ProductCategory.OrbitalTerminals,
  ProductCategory.AtmosphericSensors,
  ProductCategory.MaritimeBeacons,
  ProductCategory.SeismicArrays,
  ProductCategory.FieldOptics,
  ProductCategory.CartographicEditions,
];

const FINISH_VARIANTS: Record<'metal' | 'field' | 'print', ProductVariant[]> = {
  metal: [
    { id: 'obsidian', name: 'Obsidian Anodized', hex: '#28231F', metalnessLabel: 'Bead-blasted aluminum', skuSuffix: 'OBS', priceDelta: 0, inStock: true },
    { id: 'brass', name: 'Burnished Brass', hex: '#B88642', metalnessLabel: 'Unlacquered solid brass', skuSuffix: 'BRS', priceDelta: 120, inStock: true },
    { id: 'umber', name: 'Raw Umber', hex: '#634D3C', metalnessLabel: 'Hard-coat bronze finish', skuSuffix: 'UMB', priceDelta: 40, inStock: true },
    { id: 'copper', name: 'Oxidized Copper', hex: '#9E553B', metalnessLabel: 'Hand-patinated collar', skuSuffix: 'COP', priceDelta: 90, inStock: true },
  ],
  field: [
    { id: 'olive', name: 'Moss Olive', hex: '#54614C', metalnessLabel: 'Magnesium alloy coat', skuSuffix: 'OLV', priceDelta: 0, inStock: true },
    { id: 'obsidian', name: 'Basalt Black', hex: '#23201D', metalnessLabel: 'Matte non-glare shell', skuSuffix: 'BSL', priceDelta: 0, inStock: true },
    { id: 'sand', name: 'Desert Travertine', hex: '#A8947A', metalnessLabel: 'Ceramic field finish', skuSuffix: 'TRV', priceDelta: 60, inStock: true },
    { id: 'brass', name: 'Estate Brass', hex: '#B88642', metalnessLabel: 'Knurled brass accents', skuSuffix: 'BRS', priceDelta: 110, inStock: true },
  ],
  print: [
    { id: 'linen', name: 'Raw Linen & Brass', hex: '#C4B69F', metalnessLabel: 'Belgian bookcloth', skuSuffix: 'LIN', priceDelta: 0, inStock: true },
    { id: 'obsidian', name: 'Charcoal Buckram', hex: '#26221E', metalnessLabel: 'Waxed archival cloth', skuSuffix: 'BKR', priceDelta: 25, inStock: true },
    { id: 'sienna', name: 'Terracotta Cloth', hex: '#9B563E', metalnessLabel: 'Dyed cotton spine', skuSuffix: 'TER', priceDelta: 15, inStock: true },
  ],
};

export const PRODUCTS: Product[] = [
  // === 1. Orbital Terminals (4 items) ===
  {
    id: 'orbital-01',
    sku: 'MRD-OT-101',
    name: 'Helios Flat-Array Uplink',
    subtitle: 'Compact Ka-band ground terminal',
    category: ProductCategory.OrbitalTerminals,
    price: 2480,
    description:
      'Engineered for remote monitoring stations requiring uninterrupted satellite telemetry without mechanical tracking motors. Its chamfered chassis houses a 192-element phased array behind an anodized brass acoustic mesh.',
    editorialNote:
      'Field-tested above the Arctic Circle and across the Atacama plateau, Helios maintains lock in 70-knot crosswinds while drawing less power than a desk lamp.',
    image: '/src/assets/images/prod_orbital_terminal_1798199921109.jpg',
    plateShape: 'flat-dish',
    availability: 'In Stock',
    leadTime: 'Ships in 2–4 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Frequency Band', value: 'Ka / Ku Dual-Mode' },
      { label: 'Ingress Rating', value: 'IP67 Weather Sealed' },
      { label: 'Weight', value: '2.8 kg' },
      { label: 'Operating Temp', value: '-40°C to +65°C' },
      { label: 'Power Draw', value: '24 W Nominal' },
    ],
    pairedEventCategory: EventCategory.Energy,
  },
  {
    id: 'orbital-02',
    sku: 'MRD-OT-102',
    name: 'Svalbard Polar Relay Node',
    subtitle: 'High-latitude low-earth receiver',
    category: ProductCategory.OrbitalTerminals,
    price: 1890,
    description:
      'A weatherproof orbital pass receiver tuned specifically for sun-synchronous weather and Earth-observation satellites. Designed to mount directly onto aluminum expedition masts or flat shelter roofs.',
    editorialNote:
      'Built with heated coax collars so winter condensation never compromises downlink integrity during long polar nights.',
    plateShape: 'compact-terminal',
    availability: 'In Stock',
    leadTime: 'Ships in 3–5 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Pass Capture', value: 'Auto-horizon sweep' },
      { label: 'Storage Buffer', value: '512 GB NVMe' },
      { label: 'Weight', value: '1.9 kg' },
      { label: 'Mount Interface', value: '3/8" Brass Tripod' },
      { label: 'Output', value: 'Dual Gigabit PoE+' },
    ],
    pairedEventCategory: EventCategory.Aviation,
  },
  {
    id: 'orbital-03',
    sku: 'MRD-OT-103',
    name: 'Meridian Dipole Field Hub',
    subtitle: 'Portable mesh & satellite bridge',
    category: ProductCategory.OrbitalTerminals,
    price: 1340,
    description:
      'Bridges local environmental sensor clusters over long-range LoRa backhaul directly to orbital relay constellations. Houses a replaceable 48-hour LiFePO4 battery pack inside a milled alloy shell.',
    editorialNote:
      'Created for field hydrologists who need quiet, autonomous reporting across watersheds with zero cellular coverage.',
    plateShape: 'dipole-hub',
    availability: 'In Stock',
    leadTime: 'Ships in 2–4 business days',
    variants: FINISH_VARIANTS.field,
    specs: [
      { label: 'Sensor Capacity', value: 'Up to 64 LoRa nodes' },
      { label: 'Battery Runtime', value: '48 Hours autonomous' },
      { label: 'Weight', value: '1.4 kg' },
      { label: 'Encryption', value: 'AES-256 hardware key' },
      { label: 'Antenna', value: 'Folding brass dipole' },
    ],
    pairedEventCategory: EventCategory.Energy,
  },
  {
    id: 'orbital-04',
    sku: 'MRD-OT-104',
    name: 'Cortex Rack Telemetry Switch',
    subtitle: 'Redundant observatory uplink unit',
    category: ProductCategory.OrbitalTerminals,
    price: 3120,
    description:
      'A silent, fanless 1U telemetry concentrator that aggregates dual satellite dishes, fiber trunks, and local serial probes with automatic failover in under 120 milliseconds.',
    editorialNote:
      'Designed for permanent listening rooms and university observatories where mechanical hum is unacceptable.',
    plateShape: 'rack-relay',
    availability: 'Made to Order',
    leadTime: 'Ships in 10–14 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Form Factor', value: '1U Brushed Alloy' },
      { label: 'Failover Latency', value: '< 120 ms' },
      { label: 'Weight', value: '4.2 kg' },
      { label: 'Power Input', value: 'Dual Redundant AC/DC' },
      { label: 'Time Sync', value: 'GNSS Disciplined OCXO' },
    ],
    pairedEventCategory: EventCategory.Geopolitics,
  },

  // === 2. Atmospheric Sensors (4 items) ===
  {
    id: 'atmos-01',
    sku: 'MRD-AS-201',
    name: 'Chronos Barometric Chamber',
    subtitle: 'Precision analog-digital barometer',
    category: ProductCategory.AtmosphericSensors,
    price: 1620,
    description:
      'A sculptural smoked-sapphire weather cylinder pairing a traditional mechanical aneroid movement with an ultra-stable MEMS pressure transducer that logs continuous barometric trends to local flash memory.',
    editorialNote:
      'Machined from solid bronze and oxidized steel to anchor a study desk while quietly archiving every storm front that passes overhead.',
    image: '/src/assets/images/prod_atmospheric_sensor_1798199920095.jpg',
    plateShape: 'barometer',
    availability: 'In Stock',
    leadTime: 'Ships in 2–3 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Range', value: '880 to 1,080 hPa' },
      { label: 'Resolution', value: '0.01 hPa' },
      { label: 'Chamber Glass', value: 'Smoked Sapphire' },
      { label: 'Log Retention', value: '10 Years offline' },
      { label: 'Height', value: '165 mm' },
    ],
    pairedEventCategory: EventCategory.Climate,
  },
  {
    id: 'atmos-02',
    sku: 'MRD-AS-202',
    name: 'Boreal Cup Anemometer',
    subtitle: 'Heated ultrasonic wind station',
    category: ProductCategory.AtmosphericSensors,
    price: 940,
    description:
      'Three-axis acoustic wind velocity sensor free of fragile bearings or moving cups. Accurately captures squall gusts, wind shear, and laminar coastal breeze transitions year-round.',
    editorialNote:
      'Anodized dark bronze finish blends discreetly into timber roof ridges and coastal research pylons.',
    plateShape: 'anemometer',
    availability: 'In Stock',
    leadTime: 'Ships in 2–4 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Wind Range', value: '0 to 75 m/s' },
      { label: 'Sample Rate', value: '10 Hz continuous' },
      { label: 'De-Icing', value: 'Thermostatic ring' },
      { label: 'Weight', value: '0.85 kg' },
      { label: 'Interface', value: 'SDI-12 / RS-485' },
    ],
    pairedEventCategory: EventCategory.Climate,
  },
  {
    id: 'atmos-03',
    sku: 'MRD-AS-203',
    name: 'Cirrus Radiosonde Kit',
    subtitle: 'Upper-air sounding logger pack',
    category: ProductCategory.AtmosphericSensors,
    price: 780,
    description:
      'A calibrated set of three compact upper-atmosphere sounding pods capturing vertical temperature, dew-point, and wind-drift profiles up to 32 kilometers altitude.',
    editorialNote:
      'Encased in biodegradable pressed cork insulation sleeves to cushion descent and lower environmental footprint.',
    plateShape: 'radiosonde',
    availability: 'Limited Run',
    leadTime: 'Ships in 4–6 business days',
    variants: FINISH_VARIANTS.field,
    specs: [
      { label: 'Ceiling Altitude', value: '32 km' },
      { label: 'Thermal Accuracy', value: '±0.15 °C' },
      { label: 'Unit Weight', value: '140 g' },
      { label: 'Telemetry Band', value: '403 MHz UHF' },
      { label: 'Kit Contents', value: '3 Pods + Ground Key' },
    ],
    pairedEventCategory: EventCategory.Climate,
  },
  {
    id: 'atmos-04',
    sku: 'MRD-AS-204',
    name: 'Canopy Moisture Hygrometer',
    subtitle: 'Forest flux & dew-point tower probe',
    category: ProductCategory.AtmosphericSensors,
    price: 690,
    description:
      'Sintered bronze radiation shield protecting dual platinum resistance thermometers and capacitive humidity sensors tuned for rainforest and alpine mist environments.',
    editorialNote:
      'Calibrated individually in our humidity chamber with a signed archival certificate tucked inside each walnut box.',
    plateShape: 'hygrometer',
    availability: 'In Stock',
    leadTime: 'Ships in 2–4 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Humidity Range', value: '0 to 100% RH' },
      { label: 'Accuracy', value: '±0.8% RH' },
      { label: 'Shield Material', value: 'Sintered Bronze' },
      { label: 'Cable Length', value: '15 m shielded' },
      { label: 'Weight', value: '0.62 kg' },
    ],
    pairedEventCategory: EventCategory.Climate,
  },

  // === 3. Maritime Beacons (4 items) ===
  {
    id: 'maritime-01',
    sku: 'MRD-MB-301',
    name: 'Thalassa AIS Capsule',
    subtitle: 'Rugged maritime transponder beacon',
    category: ProductCategory.MaritimeBeacons,
    price: 1450,
    description:
      'Precision-milled espresso aluminum vessel beacon with dual copper sealing collars and a removable whip antenna. Tracks anchorage drift, berth ETA, and coastal vessel traffic even during complete shore outage.',
    editorialNote:
      'Pressure-tested to 50 meters immersion to survive open-deck bluewater crossings without fogging or corrosion.',
    image: '/src/assets/images/prod_maritime_beacon_1798199921909.jpg',
    plateShape: 'ais-capsule',
    availability: 'In Stock',
    leadTime: 'Ships in 2–4 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Standard', value: 'Class B+ SOTDMA AIS' },
      { label: 'Depth Rating', value: '50 m waterproof' },
      { label: 'Transmit Power', value: '5 W Dual-Channel' },
      { label: 'Body Alloy', value: '6061-T6 Marine Grade' },
      { label: 'Height (w/ Antenna)', value: '390 mm' },
    ],
    pairedEventCategory: EventCategory.Maritime,
  },
  {
    id: 'maritime-02',
    sku: 'MRD-MB-302',
    name: 'Pelagic Acoustic Hydrophone',
    subtitle: 'Subsurface vessel & current listener',
    category: ProductCategory.MaritimeBeacons,
    price: 1780,
    description:
      'Broadband piezoelectric hydrophone milled inside a titanium-bronze housing for coastal strait acoustics, propeller signature archival, and ambient reef monitoring.',
    editorialNote:
      'Supplied with a braided Kevlar lowering tether wound neatly onto a turned ash deck reel.',
    plateShape: 'hydrophone',
    availability: 'Made to Order',
    leadTime: 'Ships in 7–10 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Frequency Response', value: '10 Hz to 120 kHz' },
      { label: 'Max Depth', value: '300 m' },
      { label: 'Sensitivity', value: '-168 dB re 1V/μPa' },
      { label: 'Tether Length', value: '50 m armored' },
      { label: 'Weight', value: '1.15 kg' },
    ],
    pairedEventCategory: EventCategory.Maritime,
  },
  {
    id: 'maritime-03',
    sku: 'MRD-MB-303',
    name: 'Agulhas Drift Buoy',
    subtitle: 'Solar ocean-current surface tracker',
    category: ProductCategory.MaritimeBeacons,
    price: 2150,
    description:
      'Compact Lagrangian surface drifter reporting wave height, sea-surface temperature, and GPS vector drift across remote Southern Ocean shipping corridors.',
    editorialNote:
      'Low-profile dark bronze hemisphere reduces windage so readings faithfully reflect true subsurface current flow.',
    plateShape: 'drift-buoy',
    availability: 'Limited Run',
    leadTime: 'Ships in 5–7 business days',
    variants: FINISH_VARIANTS.field,
    specs: [
      { label: 'Mission Life', value: '24 Months solar' },
      { label: 'Position Interval', value: '15 min adjustable' },
      { label: 'Wave Accuracy', value: '±5 cm RMS' },
      { label: 'Diameter', value: '280 mm' },
      { label: 'Weight', value: '3.6 kg' },
    ],
    pairedEventCategory: EventCategory.Maritime,
  },
  {
    id: 'maritime-04',
    sku: 'MRD-MB-304',
    name: 'Strait VHF Base Transceiver',
    subtitle: 'Harbor monitoring radio console',
    category: ProductCategory.MaritimeBeacons,
    price: 1120,
    description:
      'An understated brass-dial desktop maritime VHF receiver and DSC logger designed for port watchers, harbor pilots, and coastal research outposts.',
    editorialNote:
      'Features tactile weighted tuning detents and a warm amber OLED readout engineered to preserve night vision on darkened bridges.',
    plateShape: 'vhf-transceiver',
    availability: 'In Stock',
    leadTime: 'Ships in 2–4 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Channels', value: 'All ITU / US / INT' },
      { label: 'Display', value: 'Warm Amber OLED' },
      { label: 'Audio Out', value: '3 W Front Driver' },
      { label: 'GPS Receiver', value: 'Integrated 72-ch' },
      { label: 'Dimensions', value: '185 × 122 × 68 mm' },
    ],
    pairedEventCategory: EventCategory.Maritime,
  },

  // === 4. Seismic Arrays (4 items) ===
  {
    id: 'seismic-01',
    sku: 'MRD-SA-401',
    name: 'Tecton Tri-Axis Geophone',
    subtitle: 'Field broadband seismic array',
    category: ProductCategory.SeismicArrays,
    price: 2890,
    description:
      'Six ribbed obsidian sensor cylinders balanced on a CNC-milled dark bronze three-point tripod with knurled brass leveling feet. Engineered for rapid volcanic tremor and subduction margin deployment.',
    editorialNote:
      'Braided armored jumpers isolate cable microphonics so even millimeter-scale crustal harmonics remain legible.',
    image: '/src/assets/images/prod_seismic_array_1798199923888.jpg',
    plateShape: 'geophone-tripod',
    availability: 'In Stock',
    leadTime: 'Ships in 3–5 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Natural Freq', value: '4.5 Hz tri-axial' },
      { label: 'Dynamic Range', value: '132 dB @ 250 sps' },
      { label: 'Weight', value: '3.4 kg' },
      { label: 'Feet Material', value: 'Knurled Solid Brass' },
      { label: 'Cable Rating', value: 'Braided Steel Shield' },
    ],
    pairedEventCategory: EventCategory.Seismic,
  },
  {
    id: 'seismic-02',
    sku: 'MRD-SA-402',
    name: 'Basalt Borehole Probe',
    subtitle: 'Deep-strata vibration sensor',
    category: ProductCategory.SeismicArrays,
    price: 1940,
    description:
      'Slender cylindrical triaxial sensor designed to lower cleanly into narrow bedrock boreholes up to 120 meters deep, isolating faint tectonic slip from urban surface noise.',
    editorialNote:
      'Locking bronze wedge springs seat firmly against granite or basalt walls with a single quarter-turn.',
    plateShape: 'borehole-probe',
    availability: 'Made to Order',
    leadTime: 'Ships in 10–14 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Outer Diameter', value: '48 mm' },
      { label: 'Max Bore Depth', value: '120 m' },
      { label: 'Pressure Seal', value: '20 bar titanium' },
      { label: 'Noise Floor', value: '-145 dB' },
      { label: 'Weight', value: '2.2 kg' },
    ],
    pairedEventCategory: EventCategory.Seismic,
  },
  {
    id: 'seismic-03',
    sku: 'MRD-SA-403',
    name: 'Caldera Optical Tiltmeter',
    subtitle: 'Sub-microradian ground slope meter',
    category: ProductCategory.SeismicArrays,
    price: 2350,
    description:
      'Ultra-sensitive electrolytic tiltmeter tracking minuscule magma-chamber inflation, dam crest flexing, and alpine slope creep over multi-year monitoring arcs.',
    editorialNote:
      'Mounted beneath a matte ceramic thermal dome to neutralize diurnal solar expansion errors.',
    plateShape: 'tiltmeter',
    availability: 'Limited Run',
    leadTime: 'Ships in 6–9 business days',
    variants: FINISH_VARIANTS.field,
    specs: [
      { label: 'Resolution', value: '0.1 microradian' },
      { label: 'Dynamic Span', value: '±15 arc-minutes' },
      { label: 'Thermal Drift', value: '< 1 μrad/°C' },
      { label: 'Enclosure', value: 'IP68 Anodized Pod' },
      { label: 'Weight', value: '1.7 kg' },
    ],
    pairedEventCategory: EventCategory.Seismic,
  },
  {
    id: 'seismic-04',
    sku: 'MRD-SA-404',
    name: 'Strata 24-Bit Recorder',
    subtitle: 'Portable waveform archival unit',
    category: ProductCategory.SeismicArrays,
    price: 1580,
    description:
      'Six-channel field digitizer pairing dual hot-swappable archival SD bays with hardware GPS microsecond timestamping inside a compact gasketed case.',
    editorialNote:
      'Designed to operate unattended for six months off a single solar panel and compact AGM cell.',
    plateShape: 'seismo-recorder',
    availability: 'In Stock',
    leadTime: 'Ships in 2–4 business days',
    variants: FINISH_VARIANTS.field,
    specs: [
      { label: 'ADC Depth', value: '24-bit Delta-Sigma' },
      { label: 'Channels', value: '6 Differential' },
      { label: 'Sample Rates', value: '50 to 1,000 sps' },
      { label: 'Time Accuracy', value: '±10 μs GNSS' },
      { label: 'Weight', value: '1.6 kg' },
    ],
    pairedEventCategory: EventCategory.Seismic,
  },

  // === 5. Field Optics (4 items) ===
  {
    id: 'optics-01',
    sku: 'MRD-FO-501',
    name: 'Vantage 10×42 Survey Binocular',
    subtitle: 'Magnesium-alloy field glass',
    category: ProductCategory.FieldOptics,
    price: 1290,
    description:
      'Nitrogen-purged survey binoculars milled from matte dark olive magnesium with a wide knurled brass focus drum and amber multi-coated extra-low dispersion lenses for haze-cutting dusk clarity.',
    editorialNote:
      'Balanced right at the hinge bridge for fatigue-free long-horizon tracking along mountain passes and coastal bluffs.',
    image: '/src/assets/images/prod_field_optics_1798199923950.jpg',
    plateShape: 'survey-binocular',
    availability: 'In Stock',
    leadTime: 'Ships in 1–3 business days',
    variants: FINISH_VARIANTS.field,
    specs: [
      { label: 'Magnification', value: '10×42 ED Glass' },
      { label: 'Field of View', value: '114 m @ 1,000 m' },
      { label: 'Prism Type', value: 'BaK-4 Dielectric' },
      { label: 'Chassis', value: 'Magnesium Alloy' },
      { label: 'Weight', value: '740 g' },
    ],
    pairedEventCategory: EventCategory.Aviation,
  },
  {
    id: 'optics-02',
    sku: 'MRD-FO-502',
    name: 'Nocturne Thermal Monocular',
    subtitle: 'Long-wave infrared inspection scope',
    category: ProductCategory.FieldOptics,
    price: 2640,
    description:
      'Palm-sized uncooled vanadium-oxide thermal monocular tuned for transformer hotspot diagnostics, wildfire perimeter scouting, and zero-light maritime deck watch.',
    editorialNote:
      'Custom warm-umber and monochrome iron palettes eliminate harsh neon glare during prolonged evening surveys.',
    plateShape: 'thermal-monocular',
    availability: 'In Stock',
    leadTime: 'Ships in 2–4 business days',
    variants: FINISH_VARIANTS.field,
    specs: [
      { label: 'Sensor Core', value: '640×512 12μm VOx' },
      { label: 'Thermal Sens', value: '< 25 mK NETD' },
      { label: 'Lens', value: '35 mm Germanium' },
      { label: 'Battery', value: '7 Hours USB-C' },
      { label: 'Weight', value: '410 g' },
    ],
    pairedEventCategory: EventCategory.Aviation,
  },
  {
    id: 'optics-03',
    sku: 'MRD-FO-503',
    name: 'Alidade Laser Rangefinder',
    subtitle: 'Topographic distance & azimuth unit',
    category: ProductCategory.FieldOptics,
    price: 860,
    description:
      'Combines an eye-safe 905 nm laser rangefinder with a calibrated magnetic inclinometer and brass elevation vernier to triangulate cliff faces, towers, and vessel bearings.',
    editorialNote:
      'Reads clean horizontal and slope-corrected distances in meters or yards with a subtle warm crosshair overlay.',
    plateShape: 'laser-rangefinder',
    availability: 'In Stock',
    leadTime: 'Ships in 2–4 business days',
    variants: FINISH_VARIANTS.field,
    specs: [
      { label: 'Max Range', value: '2,800 m reflective' },
      { label: 'Accuracy', value: '±0.5 m' },
      { label: 'Tilt Sensor', value: '±89° inclinometer' },
      { label: 'Optics', value: '7×25 Amber Coated' },
      { label: 'Weight', value: '235 g' },
    ],
    pairedEventCategory: EventCategory.Aviation,
  },
  {
    id: 'optics-04',
    sku: 'MRD-FO-504',
    name: 'Solstice 85mm Spotting Scope',
    subtitle: 'Angled long-range horizon telescope',
    category: ProductCategory.FieldOptics,
    price: 2190,
    description:
      'Apocromatic triplet spotting scope featuring dual-speed brass helical focusing and an Arca-Swiss machined bronze foot built for tripod-mounted ridge and harbor observation.',
    editorialNote:
      'Packs cleanly inside a waxed canvas cylinder case with room for an interchangeable wide-angle eyepiece.',
    plateShape: 'spotting-scope',
    availability: 'Limited Run',
    leadTime: 'Ships in 5–7 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Zoom Range', value: '20–60×85 mm APO' },
      { label: 'Close Focus', value: '4.5 m' },
      { label: 'Tripod Foot', value: 'Arca-Swiss Bronze' },
      { label: 'Gas Purge', value: 'Argon filled' },
      { label: 'Weight', value: '1.82 kg' },
    ],
    pairedEventCategory: EventCategory.Aviation,
  },

  // === 6. Cartographic Editions (4 items) ===
  {
    id: 'atlas-01',
    sku: 'MRD-CE-601',
    name: 'Obsidian & Brass Desk Globe',
    subtitle: 'Archival tabletop globe & linen atlas set',
    category: ProductCategory.CartographicEditions,
    price: 980,
    description:
      'Hand-mounted 30 cm obsidian lacquer sphere engraved in muted satin gold landmasses, suspended on a solid turned brass meridian arm and paired with our raw linen-bound topographic folio.',
    editorialNote:
      'Numbered first edition crafted in limited quarterly batches with current maritime choke-point and tectonic plate overlays.',
    image: '/src/assets/images/prod_cartographic_atlas_1798199924005.jpg',
    plateShape: 'table-globe',
    availability: 'In Stock',
    leadTime: 'Ships in 3–5 business days',
    variants: FINISH_VARIANTS.print,
    specs: [
      { label: 'Sphere Diameter', value: '30 cm hand-laid' },
      { label: 'Meridian Frame', value: 'Solid Brushed Brass' },
      { label: 'Atlas Folio', value: '320 pp cotton rag' },
      { label: 'Binding', value: 'Smyth-sewn linen' },
      { label: 'Weight', value: '4.6 kg boxed' },
    ],
    pairedEventCategory: EventCategory.Geopolitics,
  },
  {
    id: 'atlas-02',
    sku: 'MRD-CE-602',
    name: 'Bathymetric Relief Map Folio',
    subtitle: 'Embossed oceanic trench print set',
    category: ProductCategory.CartographicEditions,
    price: 420,
    description:
      'A collector portfolio containing six blind-debossed letterpress plates detailing the Mariana, Mid-Atlantic, Sunda, and Mediterranean seafloor topographies on heavy obsidian cotton stock.',
    editorialNote:
      'Printed with warm ochre metallic inks that shift subtly from bronze to champagne across changing daylight.',
    plateShape: 'relief-map',
    availability: 'In Stock',
    leadTime: 'Ships in 2–4 business days',
    variants: FINISH_VARIANTS.print,
    specs: [
      { label: 'Plates Included', value: '6 Folio Sheets' },
      { label: 'Sheet Size', value: '50 × 70 cm' },
      { label: 'Paper Stock', value: '450 gsm Cotton Rag' },
      { label: 'Print Method', value: 'Foil + Blind Deboss' },
      { label: 'Case', value: 'Tie-ribbon clamshell' },
    ],
    pairedEventCategory: EventCategory.Geopolitics,
  },
  {
    id: 'atlas-03',
    sku: 'MRD-CE-603',
    name: 'World Corridors Annual Atlas',
    subtitle: 'Hardcover monograph on global flows',
    category: ProductCategory.CartographicEditions,
    price: 165,
    description:
      'Our flagship 288-page annual reference volume charting subsea cables, high-voltage interconnectors, polar aviation tracks, and watershed boundaries across clean full-spread maps.',
    editorialNote:
      'Typeset in condensed grotesque headlines and warm editorial serif essays contributed by field hydrologists and cartographers.',
    plateShape: 'field-atlas',
    availability: 'In Stock',
    leadTime: 'Ships in 1–2 business days',
    variants: FINISH_VARIANTS.print,
    specs: [
      { label: 'Extent', value: '288 Pages' },
      { label: 'Dimensions', value: '245 × 330 mm' },
      { label: 'Paper', value: '140 gsm Uncoated' },
      { label: 'Cover', value: 'Embossed Bookcloth' },
      { label: 'Edition', value: '2026–2027 Annual' },
    ],
    pairedEventCategory: EventCategory.Geopolitics,
  },
  {
    id: 'atlas-04',
    sku: 'MRD-CE-604',
    name: 'Transit Bearing Compass Case',
    subtitle: 'Liquid-damped brass field compass',
    category: ProductCategory.CartographicEditions,
    price: 340,
    description:
      'Machined pocket transit compass featuring a sapphire jewel pivot, luminous warm-amber cardinal markers, and a removable declination key tucked inside a hand-stitched saddle leather sleeve.',
    editorialNote:
      'Balanced for either Northern or Southern Hemisphere dip zones at assembly.',
    plateShape: 'compass-case',
    availability: 'In Stock',
    leadTime: 'Ships in 1–3 business days',
    variants: FINISH_VARIANTS.metal,
    specs: [
      { label: 'Dial Graduation', value: '1° Engraved Ring' },
      { label: 'Pivot Bearing', value: 'Synthetic Sapphire' },
      { label: 'Case Diameter', value: '62 mm solid brass' },
      { label: 'Sleeve', value: 'Veg-tanned leather' },
      { label: 'Weight', value: '168 g' },
    ],
    pairedEventCategory: EventCategory.Geopolitics,
  },
];

export const DELIVERY_OPTIONS: DeliveryOption[] = [
  {
    id: 'standard',
    name: 'Standard Insured Freight',
    window: '5–8 business days',
    price: 0,
    description: 'Carbon-offset ground and sea consolidation with full transit valuation.',
  },
  {
    id: 'priority',
    name: 'Priority Air Dispatch',
    window: '2–3 business days',
    price: 48,
    description: 'Dedicated climate-buffered air cargo with direct customs pre-clearance.',
  },
  {
    id: 'courier',
    name: 'Direct Field Courier',
    window: 'Next business day (major hubs)',
    price: 125,
    description: 'Door-to-door hand delivery in shock-isolated Pelican transit cases.',
  },
];

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}
