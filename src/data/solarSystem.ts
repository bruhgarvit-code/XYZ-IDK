export type PlanetId =
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune';

export interface PlanetMoon {
  name: string;
  orbitR: number;
  radius: number;
  speed: number;
  inclination: number;
  color: string;
  kind: 'rock' | 'icy' | 'volcanic' | 'haze' | 'ocean';
  note: string;
}

export interface AtmosphereGas {
  gas: string;
  formula: string;
  pct: number;
  color: string;
}

export interface InteriorLayer {
  name: string;
  radiusPct: number; // outer radius percentage (0..100), sorted outer -> inner
  color: string;
  tempLabel: string;
  desc: string;
}

export interface PlanetSpec {
  id: PlanetId;
  orderIndex: number; // 0 = Sun, 1..8 = planets
  name: string;
  designation: string;
  classification: string;
  tagline: string;
  description: string;
  radiusKm: number;
  orreryRadius: number; // stylized 3D radius in Live Solar System
  heroRadius: number; // hero radius in PlanetWorldView
  orbitAU: number;
  orreryOrbitR: number;
  orbitSpeed: number; // rad/s at 1x speed
  orbitInclinationDeg: number;
  axialTiltDeg: number;
  rotationSpeed: number;
  orbitalPeriod: string;
  dayLength: string;
  gravityMs2: string;
  escapeVelocityKms: string;
  meanTempC: string;
  tempRangeC: string;
  massLabel: string;
  moonCount: number;
  accentHex: string;
  atmosphereHex: string;
  atmosphereStrength: number;
  hasRings?: boolean;
  ringInner?: number;
  ringOuter?: number;
  ringColor?: string;
  shaderKind:
    | 'sun'
    | 'mercury'
    | 'venus'
    | 'earth'
    | 'mars'
    | 'jupiter'
    | 'saturn'
    | 'uranus'
    | 'neptune';
  stationKind:
    | 'solar-probe'
    | 'polar-relay'
    | 'aerostat-orbiter'
    | 'bio-dome'
    | 'tether-hub'
    | 'magneto-probe'
    | 'ring-shepherd'
    | 'ice-relay'
    | 'deep-voyager';
  stationName: string;
  stationNote: string;
  moons: PlanetMoon[];
  atmosphere: AtmosphereGas[];
  interior: InteriorLayer[];
  facts: Array<{ label: string; value: string }>;
  highlights: string[];
  missions: Array<{ name: string; agency: string; status: 'Active' | 'Completed' | 'En Route'; note: string }>;
  realismTags: string[];
}

export const SOLAR_WORLDS: PlanetSpec[] = [
  {
    id: 'sun',
    orderIndex: 0,
    name: 'The Sun',
    designation: 'SOL / G2V STAR',
    classification: 'Yellow Dwarf Main-Sequence Star',
    tagline: 'Radiative powerhouse driving every orbit, aurora, and geomagnetic storm in the system.',
    description:
      'Containing 99.86% of the Solar System’s mass, Sol fuses roughly 600 million metric tons of hydrogen every second in its 15-million-kelvin core. Convection cells larger than continents boil across the photosphere, twisting magnetic loops into coronal flares and solar wind streams.',
    radiusKm: 696340,
    orreryRadius: 2.35,
    heroRadius: 1.55,
    orbitAU: 0,
    orreryOrbitR: 0,
    orbitSpeed: 0,
    orbitInclinationDeg: 0,
    axialTiltDeg: 7.25,
    rotationSpeed: 0.08,
    orbitalPeriod: '230 Myr (Galactic)',
    dayLength: '25.4 d (Equator)',
    gravityMs2: '274.0 m/s²',
    escapeVelocityKms: '617.7 km/s',
    meanTempC: '5,505 °C (Surface)',
    tempRangeC: '3,700 °C – 15M °C',
    massLabel: '1.989 × 10³⁰ kg',
    moonCount: 0,
    accentHex: '#F4A938',
    atmosphereHex: '#FF9E2C',
    atmosphereStrength: 1.25,
    shaderKind: 'sun',
    stationKind: 'solar-probe',
    stationName: 'Helios-P Carbon Shield Probe',
    stationNote: 'Carbon-foam thermal shield craft dipping through the outer corona along a grazing perihelion arc.',
    moons: [],
    atmosphere: [
      { gas: 'Hydrogen', formula: 'H₂', pct: 73.46, color: '#F4A938' },
      { gas: 'Helium', formula: 'He', pct: 24.85, color: '#E2713A' },
      { gas: 'Oxygen & Carbon', formula: 'O / C', pct: 1.06, color: '#F9D67A' },
      { gas: 'Neon & Iron', formula: 'Ne / Fe', pct: 0.63, color: '#B45330' },
    ],
    interior: [
      { name: 'Corona & Chromosphere', radiusPct: 100, color: '#F59E0B', tempLabel: '1.5M K', desc: 'Superheated magnetized plasma extending millions of km outward.' },
      { name: 'Convective Zone', radiusPct: 86, color: '#EA580C', tempLabel: '2M K', desc: 'Boiling plasma columns carry thermal energy to the photosphere.' },
      { name: 'Radiative Zone', radiusPct: 62, color: '#FACC15', tempLabel: '7M K', desc: 'Photons scatter through dense ionized gas for ~170,000 years.' },
      { name: 'Fusion Core', radiusPct: 28, color: '#FEF3C7', tempLabel: '15M K', desc: 'Proton-proton nuclear fusion converting mass directly into energy.' },
    ],
    facts: [
      { label: 'Solar Constant', value: '1,361 W/m²' },
      { label: 'Luminosity', value: '3.828 × 10²⁶ W' },
      { label: 'Magnetic Cycle', value: '11 Years' },
      { label: 'Spectral Class', value: 'G2V' },
    ],
    highlights: [
      'Click the photosphere to trigger a localized plasma shockwave ring across granulation cells.',
      'Volumetric multi-shell corona and analytical radial god rays mimic EUV observatory bloom at 60 FPS.',
      'Rising flare heat-haze distortion columns and GPU solar wind ejecta radiate continuously from active latitudes.',
    ],
    missions: [
      { name: 'Parker Solar Probe', agency: 'NASA', status: 'Active', note: 'Closest human-made object to touch the solar corona.' },
      { name: 'Solar Orbiter', agency: 'ESA / NASA', status: 'Active', note: 'Imaging polar magnetic fields and wind origin zones.' },
      { name: 'SDO Observatory', agency: 'NASA', status: 'Active', note: 'Feeds live AIA/HMI solar disk imagery every 15 minutes.' },
    ],
    realismTags: ['Emissive Photosphere', 'God Rays', 'Volumetric Corona', 'Heat Haze', 'GPU Particles', 'Solar Probe PBR'],
  },
  {
    id: 'mercury',
    orderIndex: 1,
    name: 'Mercury',
    designation: 'SOL-I / TERRESTRIAL',
    classification: 'Silicate Rocky Planet',
    tagline: 'Crater-scarred iron core world locked between blistering noon heat and polar shadow ice.',
    description:
      'Orbiting closer to Sol than any other planet, Mercury races around the Sun at 47.4 km/s. Its ultra-thin exosphere cannot retain heat, producing the wildest diurnal temperature swings in the Solar System—yet permanently shadowed polar craters shelter reflective water-ice mirrors.',
    radiusKm: 2439.7,
    orreryRadius: 0.34,
    heroRadius: 1.25,
    orbitAU: 0.39,
    orreryOrbitR: 4.5,
    orbitSpeed: 0.48,
    orbitInclinationDeg: 7.0,
    axialTiltDeg: 0.03,
    rotationSpeed: 0.14,
    orbitalPeriod: '87.97 Earth days',
    dayLength: '58.65 Earth days',
    gravityMs2: '3.70 m/s²',
    escapeVelocityKms: '4.25 km/s',
    meanTempC: '167 °C',
    tempRangeC: '-180 °C to +430 °C',
    massLabel: '3.301 × 10²³ kg',
    moonCount: 0,
    accentHex: '#B6ACA1',
    atmosphereHex: '#A7B5C2',
    atmosphereStrength: 0.14,
    shaderKind: 'mercury',
    stationKind: 'polar-relay',
    stationName: 'Bepi-Relay Polar Orbiter',
    stationNote: 'Thermal-shielded relay satellite skimming the terminator to scan permanently shadowed polar ice.',
    moons: [],
    atmosphere: [
      { gas: 'Oxygen (Exosphere)', formula: 'O₂', pct: 42, color: '#8BB2D9' },
      { gas: 'Sodium', formula: 'Na', pct: 29, color: '#E5A038' },
      { gas: 'Hydrogen', formula: 'H₂', pct: 22, color: '#C8CFD6' },
      { gas: 'Helium & Potassium', formula: 'He / K', pct: 7, color: '#908882' },
    ],
    interior: [
      { name: 'Cratered Silicate Crust', radiusPct: 100, color: '#7C756E', tempLabel: '-180 to 430 °C', desc: 'Basaltic regolith fractured by lobate scarps from planetary cooling.' },
      { name: 'Thin Silicate Mantle', radiusPct: 92, color: '#9E6E4E', tempLabel: '1,100 °C', desc: 'Unusually thin shell wrapping an oversized metallic core.' },
      { name: 'Molten Outer Iron Core', radiusPct: 82, color: '#D97724', tempLabel: '2,000 °C', desc: 'Sustains Mercury’s faint offset global magnetosphere.' },
      { name: 'Solid Inner Iron Core', radiusPct: 40, color: '#F3C88B', tempLabel: '2,400 °C', desc: 'Dense crystalline iron-nickel heart comprising ~85% of planet radius.' },
    ],
    facts: [
      { label: 'Core Fraction', value: '~85% radius' },
      { label: 'Orbital Velocity', value: '47.36 km/s' },
      { label: 'Eccentricity', value: '0.2056' },
      { label: 'Largest Basin', value: 'Caloris (1,550 km)' },
    ],
    highlights: [
      'Specular polar ice crater glints catch grazing solar rays near the terminator.',
      'High-relief procedural regolith and scarps emulate orbital laser altimetry scans.',
      'Day-night cycle exhibits razor-sharp solar terminator contrast with zero atmospheric scattering haze.',
    ],
    missions: [
      { name: 'BepiColombo', agency: 'ESA / JAXA', status: 'En Route', note: 'Dual-orbiter mission mapping surface chemistry and magnetosphere.' },
      { name: 'MESSENGER', agency: 'NASA', status: 'Completed', note: 'Confirmed water ice in permanently shadowed polar craters.' },
    ],
    realismTags: ['Regolith Normal Relief', 'Polar Ice Reflections', 'Hard Terminator', 'Thermal Foil PBR', 'Velocity Trail'],
  },
  {
    id: 'venus',
    orderIndex: 2,
    name: 'Venus',
    designation: 'SOL-II / TERRESTRIAL',
    classification: 'Super-Greenhouse Terrestrial',
    tagline: 'Super-rotating sulfuric cloud bands shrouding volcanic plains glowing beneath 92 bar pressure.',
    description:
      'Often called Earth’s twin in mass and radius, Venus hides beneath a crushing carbon dioxide atmosphere and opaque clouds of sulfuric acid. Super-rotating jet streams whip the upper deck around the globe every four Earth days while basaltic plains simmer hot enough to melt lead.',
    radiusKm: 6051.8,
    orreryRadius: 0.52,
    heroRadius: 1.32,
    orbitAU: 0.72,
    orreryOrbitR: 6.4,
    orbitSpeed: 0.34,
    orbitInclinationDeg: 3.39,
    axialTiltDeg: 177.36,
    rotationSpeed: -0.07,
    orbitalPeriod: '224.7 Earth days',
    dayLength: '243.0 d (Retrograde)',
    gravityMs2: '8.87 m/s²',
    escapeVelocityKms: '10.36 km/s',
    meanTempC: '464 °C',
    tempRangeC: '450 °C – 475 °C',
    massLabel: '4.867 × 10²⁴ kg',
    moonCount: 0,
    accentHex: '#E8B872',
    atmosphereHex: '#F3C784',
    atmosphereStrength: 0.92,
    shaderKind: 'venus',
    stationKind: 'aerostat-orbiter',
    stationName: 'Cloud-Deck Aerostat Relay',
    stationNote: 'High-altitude titanium observatory monitoring sulfuric cloud eddies and thermal lightning.',
    moons: [],
    atmosphere: [
      { gas: 'Carbon Dioxide', formula: 'CO₂', pct: 96.5, color: '#E8B872' },
      { gas: 'Nitrogen', formula: 'N₂', pct: 3.4, color: '#C8A17A' },
      { gas: 'Sulfur Dioxide', formula: 'SO₂', pct: 0.1, color: '#F5E095' },
    ],
    interior: [
      { name: 'Sulfuric Cloud Deck', radiusPct: 100, color: '#DFC18A', tempLabel: '464 °C (surface)', desc: 'Opaque acid cloud bands driven by super-rotating winds.' },
      { name: 'Basaltic Volcanic Crust', radiusPct: 91, color: '#8C4D27', tempLabel: '470 °C', desc: 'Resurfaced by massive lava plains and shield volcanoes.' },
      { name: 'Silicate Mantle', radiusPct: 80, color: '#C45B2A', tempLabel: '1,900 °C', desc: 'Convecting hot rock driving volcanic resurfacing.' },
      { name: 'Iron-Nickel Core', radiusPct: 50, color: '#F4A24E', tempLabel: '4,800 °C', desc: 'Metallic core likely lacking strong dynamo convection.' },
    ],
    facts: [
      { label: 'Surface Pressure', value: '92.0 bar' },
      { label: 'Rotation Direction', value: 'Retrograde' },
      { label: 'Cloud Top Speed', value: '360 km/h' },
      { label: 'Albedo', value: '0.76 (Brightest)' },
    ],
    highlights: [
      'Flow-mapped dual-layer sulfuric clouds swirl across the day-night terminator.',
      'Subtle subsurface volcanic ember fissures glow dimly across the night hemisphere.',
      'Heat-haze rim refraction emphasizes Venus’s dense greenhouse limb scatter.',
    ],
    missions: [
      { name: 'Akatsuki', agency: 'JAXA', status: 'Active', note: 'Tracking super-rotating upper-cloud thermal waves.' },
      { name: 'VERITAS', agency: 'NASA', status: 'En Route', note: 'High-resolution radar topography and emissivity mapping.' },
    ],
    realismTags: ['Volumetric Clouds', 'Flow Maps + Mist', 'Emissive Magma', 'Heat Haze', 'Retrograde Cycle'],
  },
  {
    id: 'earth',
    orderIndex: 3,
    name: 'Earth',
    designation: 'SOL-III / OCEAN WORLD',
    classification: 'Biosphere Terrestrial Planet',
    tagline: 'Living ocean world pairing NASA Blue Marble textures with an orbital Bio-Dome habitat.',
    description:
      'Orbiting inside Sol’s habitable zone, Earth is the only known world sustaining liquid surface oceans, plate tectonics, a shielding magnetosphere, and a thriving oxygen-rich biosphere. Its orbital ring hosts Meridian’s pressurized Bio-Dome cupola with sunlit botanical terrariums and interior-mapped observation bays.',
    radiusKm: 6371.0,
    orreryRadius: 0.56,
    heroRadius: 1.35,
    orbitAU: 1.0,
    orreryOrbitR: 8.6,
    orbitSpeed: 0.26,
    orbitInclinationDeg: 0.0,
    axialTiltDeg: 23.44,
    rotationSpeed: 0.22,
    orbitalPeriod: '365.25 days',
    dayLength: '23h 56m',
    gravityMs2: '9.81 m/s²',
    escapeVelocityKms: '11.19 km/s',
    meanTempC: '15 °C',
    tempRangeC: '-89 °C to +56 °C',
    massLabel: '5.972 × 10²⁴ kg',
    moonCount: 1,
    accentHex: '#E5A038',
    atmosphereHex: '#59A8F2',
    atmosphereStrength: 0.95,
    shaderKind: 'earth',
    stationKind: 'bio-dome',
    stationName: 'Orbital Bio-Dome & Cupola',
    stationNote: 'Pressurized botanical ring housing instanced translucent foliage, contact-shadowed terraces, and interior-mapped labs.',
    moons: [
      {
        name: 'Luna',
        orbitR: 2.38,
        radius: 0.16,
        speed: 0.36,
        inclination: 5.14,
        color: '#C2C6CC',
        kind: 'rock',
        note: 'Stabilizes Earth’s 23.4° axial tilt and drives planetary ocean tides.',
      },
    ],
    atmosphere: [
      { gas: 'Nitrogen', formula: 'N₂', pct: 78.08, color: '#59A8F2' },
      { gas: 'Oxygen', formula: 'O₂', pct: 20.95, color: '#E5A038' },
      { gas: 'Argon', formula: 'Ar', pct: 0.93, color: '#94A3B8' },
      { gas: 'Carbon Dioxide', formula: 'CO₂', pct: 0.04, color: '#E5A038' },
    ],
    interior: [
      { name: 'Crust & Oceans', radiusPct: 100, color: '#2F6DA3', tempLabel: '15 °C', desc: 'Tectonic plates draped beneath 71% liquid saltwater cover.' },
      { name: 'Silicate Mantle', radiusPct: 92, color: '#B4532A', tempLabel: '1,300–3,700 °C', desc: 'Slowly convecting rock powering continents and volcanism.' },
      { name: 'Liquid Outer Core', radiusPct: 55, color: '#EA8D2C', tempLabel: '4,400 °C', desc: 'Churning molten iron generating Earth’s protective magnetic field.' },
      { name: 'Solid Inner Core', radiusPct: 19, color: '#FDE68A', tempLabel: '5,400 °C', desc: 'Pressurized iron-nickel sphere hotter than the Sun’s surface.' },
    ],
    facts: [
      { label: 'Ocean Coverage', value: '71.0%' },
      { label: 'Axial Tilt', value: '23.44°' },
      { label: 'Magnetic Field', value: '25–65 µT' },
      { label: 'Orbital Speed', value: '29.78 km/s' },
    ],
    highlights: [
      'Real NASA Blue Marble, Black Marble night cities, clouds, topography, and coastal water shader.',
      'Select “Station / Bio-Dome” camera preset to inspect instanced translucent foliage and interior-mapped observation windows.',
      'Click oceans directly on the globe to generate live concentric ripple simulations.',
    ],
    missions: [
      { name: 'ISS / Meridian Deck', agency: 'International', status: 'Active', note: 'Continuously crewed orbital microgravity observatory.' },
      { name: 'NOAA GOES-19 / 18', agency: 'NOAA', status: 'Active', note: 'Geostationary full-disk weather imagery linked in CCTV & Sat.' },
    ],
    realismTags: ['Water Shader + Ripples', 'Instanced Foliage', 'Leaf Translucency', 'Interior Mapping', 'Contact Shadows', 'Clearcoat Dome'],
  },
  {
    id: 'mars',
    orderIndex: 4,
    name: 'Mars',
    designation: 'SOL-IV / TERRESTRIAL',
    classification: 'Iron-Oxide Desert Planet',
    tagline: 'Canyon-carved ochre desert hosting Olympus Mons, polar dry ice, and an orbital greenhouse hub.',
    description:
      'Mars preserves ancient riverbeds, shield volcanoes three times taller than Everest, and the 4,000-kilometer Valles Marineris rift. Thin carbon dioxide air carries rust-colored dust across sweeping terminator horizons while polar caps expand and sublimate with every Martian season.',
    radiusKm: 3389.5,
    orreryRadius: 0.42,
    heroRadius: 1.28,
    orbitAU: 1.52,
    orreryOrbitR: 11.1,
    orbitSpeed: 0.2,
    orbitInclinationDeg: 1.85,
    axialTiltDeg: 25.19,
    rotationSpeed: 0.21,
    orbitalPeriod: '687.0 Earth days',
    dayLength: '24h 37m (Sol)',
    gravityMs2: '3.72 m/s²',
    escapeVelocityKms: '5.03 km/s',
    meanTempC: '-65 °C',
    tempRangeC: '-143 °C to +35 °C',
    massLabel: '6.417 × 10²³ kg',
    moonCount: 2,
    accentHex: '#E06C46',
    atmosphereHex: '#D8825B',
    atmosphereStrength: 0.45,
    shaderKind: 'mars',
    stationKind: 'tether-hub',
    stationName: 'Phobos-Class Tether & Greenhouse Hub',
    stationNote: 'Low-orbit supply node combining Kapton-wrapped truss modules with a compact translucent hydroponic bay.',
    moons: [
      {
        name: 'Phobos',
        orbitR: 1.98,
        radius: 0.08,
        speed: 0.86,
        inclination: 1.09,
        color: '#9B8778',
        kind: 'rock',
        note: 'Innermost irregular moon orbiting faster than Mars rotates.',
      },
      {
        name: 'Deimos',
        orbitR: 2.52,
        radius: 0.06,
        speed: 0.42,
        inclination: 0.93,
        color: '#A9998C',
        kind: 'rock',
        note: 'Small outer moon coated in smooth low-albedo regolith.',
      },
    ],
    atmosphere: [
      { gas: 'Carbon Dioxide', formula: 'CO₂', pct: 95.32, color: '#E06C46' },
      { gas: 'Nitrogen', formula: 'N₂', pct: 2.7, color: '#A59E96' },
      { gas: 'Argon', formula: 'Ar', pct: 1.6, color: '#8391A1' },
      { gas: 'Oxygen & Water', formula: 'O₂ / H₂O', pct: 0.38, color: '#7BB5D8' },
    ],
    interior: [
      { name: 'Iron-Oxide Crust', radiusPct: 100, color: '#A94F2D', tempLabel: '-65 °C', desc: 'Thick rigid basaltic crust dyed rust-red by iron oxide dust.' },
      { name: 'Silicate Mantle', radiusPct: 86, color: '#C76835', tempLabel: '1,200 °C', desc: 'Dormant mantle responsible for monumental shield volcanoes.' },
      { name: 'Liquid Iron-Sulfur Core', radiusPct: 54, color: '#F09A3A', tempLabel: '2,000 °C', desc: 'Light-element enriched molten core confirmed by InSight quakes.' },
    ],
    facts: [
      { label: 'Tallest Peak', value: 'Olympus Mons (21.9 km)' },
      { label: 'Surface Pressure', value: '0.006 bar' },
      { label: 'Sol Length', value: '24h 37m 22s' },
      { label: 'Axial Tilt', value: '25.19°' },
    ],
    highlights: [
      'Click the surface to send a low-gravity dust shockwave ring radiating from canyon basins.',
      'Warm dust limb scatter shifts into cool indigo twilight across Mars’s subtle terminator.',
      'Orbiting tether hub includes interior-mapped bay lights and a small backlit hydroponic greenhouse module.',
    ],
    missions: [
      { name: 'Perseverance & Ingenuity', agency: 'NASA', status: 'Active', note: 'Sampling ancient Jezero Crater lake-bed sediments.' },
      { name: 'Mars Reconnaissance Orbiter', agency: 'NASA', status: 'Active', note: 'HiRISE sub-meter orbital imagery and relay network.' },
    ],
    realismTags: ['Dust Mist Limb', 'Relief Shading', 'Greenhouse Module', 'Interior Mapping', 'Contact Shadows'],
  },
  {
    id: 'jupiter',
    orderIndex: 5,
    name: 'Jupiter',
    designation: 'SOL-V / GAS GIANT',
    classification: 'Hydrogen-Helium Gas Giant',
    tagline: 'Colossal striped giant commanded by the Great Red Spot, polar auroras, and volcanic moons.',
    description:
      'More than twice as massive as all other planets combined, Jupiter spins once every ten hours—whipping ammonia clouds into sweeping counter-flowing jet bands and centuries-old storms. Its intense magnetosphere lights up permanent ultraviolet auroras while squeezing Io into perpetual volcanic eruption.',
    radiusKm: 69911,
    orreryRadius: 1.28,
    heroRadius: 1.52,
    orbitAU: 5.2,
    orreryOrbitR: 15.8,
    orbitSpeed: 0.11,
    orbitInclinationDeg: 1.3,
    axialTiltDeg: 3.13,
    rotationSpeed: 0.38,
    orbitalPeriod: '11.86 Earth years',
    dayLength: '9h 55m',
    gravityMs2: '24.79 m/s²',
    escapeVelocityKms: '59.5 km/s',
    meanTempC: '-110 °C',
    tempRangeC: '-145 °C (clouds) to 20,000 °C',
    massLabel: '1.898 × 10²⁷ kg',
    moonCount: 95,
    accentHex: '#D99E6A',
    atmosphereHex: '#C99C76',
    atmosphereStrength: 0.72,
    shaderKind: 'jupiter',
    stationKind: 'magneto-probe',
    stationName: 'Juno-Class Magnetosphere Probe',
    stationNote: 'Three-wing solar explorer diving over Jupiter’s intense cyan-violet polar aurora ovals.',
    moons: [
      {
        name: 'Io',
        orbitR: 2.15,
        radius: 0.11,
        speed: 0.72,
        inclination: 0.05,
        color: '#E7C854',
        kind: 'volcanic',
        note: 'Most volcanically active world in the Solar System with sulfur smoke plumes.',
      },
      {
        name: 'Europa',
        orbitR: 2.55,
        radius: 0.1,
        speed: 0.5,
        inclination: 0.47,
        color: '#CFD8DC',
        kind: 'ocean',
        note: 'Mirror-smooth fractured water-ice crust sheltering a global subsurface ocean.',
      },
      {
        name: 'Ganymede',
        orbitR: 2.98,
        radius: 0.14,
        speed: 0.34,
        inclination: 0.2,
        color: '#9F9890',
        kind: 'icy',
        note: 'Largest moon in the Solar System—bigger than Mercury and magnetized.',
      },
      {
        name: 'Callisto',
        orbitR: 3.45,
        radius: 0.13,
        speed: 0.24,
        inclination: 0.2,
        color: '#766F6A',
        kind: 'rock',
        note: 'Heavily cratered ancient ice-rock world far outside peak radiation belts.',
      },
    ],
    atmosphere: [
      { gas: 'Hydrogen', formula: 'H₂', pct: 89.8, color: '#D99E6A' },
      { gas: 'Helium', formula: 'He', pct: 10.2, color: '#A98A74' },
    ],
    interior: [
      { name: 'Ammonia Cloud Deck', radiusPct: 100, color: '#D4A578', tempLabel: '-145 °C', desc: 'Counter-flowing zonal bands, festoons, and the Great Red Spot.' },
      { name: 'Liquid Molecular Hydrogen', radiusPct: 84, color: '#9E7761', tempLabel: '5,000 °C', desc: 'Crushing pressure gradually transitions gas into dense fluid.' },
      { name: 'Metallic Hydrogen', radiusPct: 60, color: '#5A7188', tempLabel: '12,000 °C', desc: 'Electrically conductive ocean powering a giant magnetosphere.' },
      { name: 'Fuzzy Heavy Core', radiusPct: 24, color: '#E2A85C', tempLabel: '20,000 °C', desc: 'Dilute rock and ice core roughly 15–20 Earth masses.' },
    ],
    facts: [
      { label: 'Great Red Spot', value: '16,350 km wide' },
      { label: 'Confirmed Moons', value: '95' },
      { label: 'Rotation Period', value: '9h 55m 30s' },
      { label: 'Mass Ratio', value: '317.8 × Earth' },
    ],
    highlights: [
      'Swirling zonal flow-map shaders drive counter-rotating bands and the Great Red Spot vortex.',
      'Io emits volumetric sulfur smoke wisps while Europa shows glassy specular ice sheen.',
      'Polar cyan-emerald auroral ovals shimmer gently across high latitudes.',
    ],
    missions: [
      { name: 'Juno', agency: 'NASA', status: 'Active', note: 'Mapping polar cyclones, gravity field, and deep water abundance.' },
      { name: 'Europa Clipper', agency: 'NASA', status: 'En Route', note: 'Ice-penetrating radar surveying Europa’s subsurface ocean.' },
    ],
    realismTags: ['Zonal Flow Maps', 'Volumetric Clouds', 'Polar Aurora Emissive', 'Io Volcanic Smoke', 'Europa Ice Sheen'],
  },
  {
    id: 'saturn',
    orderIndex: 6,
    name: 'Saturn',
    designation: 'SOL-VI / RINGED GIANT',
    classification: 'Ringed Gas Giant',
    tagline: 'Pale-gold hydrogen giant framed by shadow-casting water-ice rings and Enceladus plumes.',
    description:
      'Saturn’s razor-thin ring system spans 282,000 kilometers yet averages barely 10 meters thick, composed of billions of tumbling water-ice boulders sculpted into crisp divisions by shepherd moons. On Saturn itself, a serene amber-cream haze crowns a fast hexagonal jet stream at the north pole.',
    radiusKm: 58232,
    orreryRadius: 1.05,
    heroRadius: 1.38,
    orbitAU: 9.58,
    orreryOrbitR: 20.6,
    orbitSpeed: 0.075,
    orbitInclinationDeg: 2.49,
    axialTiltDeg: 26.73,
    rotationSpeed: 0.34,
    orbitalPeriod: '29.45 Earth years',
    dayLength: '10h 33m',
    gravityMs2: '10.44 m/s²',
    escapeVelocityKms: '35.5 km/s',
    meanTempC: '-140 °C',
    tempRangeC: '-178 °C to +11,700 °C',
    massLabel: '5.683 × 10²⁶ kg',
    moonCount: 146,
    accentHex: '#E5CFA0',
    atmosphereHex: '#E8D5A8',
    atmosphereStrength: 0.68,
    hasRings: true,
    ringInner: 1.32,
    ringOuter: 2.52,
    ringColor: '#E1CEA8',
    shaderKind: 'saturn',
    stationKind: 'ring-shepherd',
    stationName: 'Cassini-Class Ring Shepherd',
    stationNote: 'Gold-foil deep-space relay skimming above the Cassini Division with backlit ice particle wakes.',
    moons: [
      {
        name: 'Enceladus',
        orbitR: 2.72,
        radius: 0.085,
        speed: 0.58,
        inclination: 0.02,
        color: '#DCEAF2',
        kind: 'icy',
        note: 'High-albedo icy moon erupting live cryovolcanic water-ice geysers into the E-ring.',
      },
      {
        name: 'Titan',
        orbitR: 3.55,
        radius: 0.14,
        speed: 0.25,
        inclination: 0.35,
        color: '#D59C49',
        kind: 'haze',
        note: 'Dense orange nitrogen haze hiding liquid methane lakes and organic dunes.',
      },
    ],
    atmosphere: [
      { gas: 'Hydrogen', formula: 'H₂', pct: 96.3, color: '#E5CFA0' },
      { gas: 'Helium', formula: 'He', pct: 3.25, color: '#C5B18C' },
      { gas: 'Methane & Ammonia', formula: 'CH₄ / NH₃', pct: 0.45, color: '#9BA5A8' },
    ],
    interior: [
      { name: 'Ammonia Haze Deck', radiusPct: 100, color: '#E3D0A3', tempLabel: '-140 °C', desc: 'Muted gold bands with a persistent north-polar hexagon jet.' },
      { name: 'Liquid Hydrogen Layer', radiusPct: 80, color: '#B49A74', tempLabel: '4,200 °C', desc: 'Low bulk density—less dense than liquid water overall.' },
      { name: 'Metallic Hydrogen', radiusPct: 50, color: '#637C8E', tempLabel: '8,500 °C', desc: 'Generates Saturn’s nearly axisymmetric magnetic field.' },
      { name: 'Rock-Ice Core', radiusPct: 22, color: '#C49562', tempLabel: '11,700 °C', desc: 'Diffuse heavy-element core roughly 9–22 Earth masses.' },
    ],
    facts: [
      { label: 'Ring Span', value: '282,000 km' },
      { label: 'Ring Thickness', value: '~10 meters' },
      { label: 'Confirmed Moons', value: '146' },
      { label: 'Mean Density', value: '0.687 g/cm³' },
    ],
    highlights: [
      'Analytical planet-on-ring shadow umbra carves a razor-clean dark arc across the ice bands.',
      'Instanced ring ice boulders orbit in sync around the Cassini Division in a single draw call.',
      'Enceladus vents shimmering GPU cryovolcanic geyser plumes along its southern hemisphere.',
    ],
    missions: [
      { name: 'Cassini-Huygens', agency: 'NASA / ESA', status: 'Completed', note: '13-year study of rings, Enceladus plumes, and Titan landing.' },
      { name: 'Dragonfly', agency: 'NASA', status: 'En Route', note: 'Nuclear rotorcraft destined to fly across Titan’s nitrogen air.' },
    ],
    realismTags: ['Shadow-Mapped Rings', 'Instanced Ice Boulders', 'Cryovolcanic Plumes', 'Clearcoat Ice', 'Global Illumination'],
  },
  {
    id: 'uranus',
    orderIndex: 7,
    name: 'Uranus',
    designation: 'SOL-VII / ICE GIANT',
    classification: 'Sideways-Tilted Ice Giant',
    tagline: 'Aquamarine methane ice giant rolling sideways along its orbit inside delicate vertical rings.',
    description:
      'Knocked onto a 97.8-degree axial tilt early in Solar System history, Uranus literally rolls around Sol on its side—giving each pole 42 uninterrupted years of sunlight followed by 42 years of darkness. Methane gas absorbs red wavelengths, leaving a crisp pale-cyan shell wrapped in faint narrow charcoal rings.',
    radiusKm: 25362,
    orreryRadius: 0.78,
    heroRadius: 1.32,
    orbitAU: 19.2,
    orreryOrbitR: 25.0,
    orbitSpeed: 0.048,
    orbitInclinationDeg: 0.77,
    axialTiltDeg: 97.77,
    rotationSpeed: -0.24,
    orbitalPeriod: '84.02 Earth years',
    dayLength: '17h 14m',
    gravityMs2: '8.69 m/s²',
    escapeVelocityKms: '21.3 km/s',
    meanTempC: '-195 °C',
    tempRangeC: '-224 °C to 5,000 °C',
    massLabel: '8.681 × 10²⁵ kg',
    moonCount: 28,
    accentHex: '#7DD3DC',
    atmosphereHex: '#8DE2E8',
    atmosphereStrength: 0.85,
    hasRings: true,
    ringInner: 1.48,
    ringOuter: 1.98,
    ringColor: '#90B8C2',
    shaderKind: 'uranus',
    stationKind: 'ice-relay',
    stationName: 'Uranus Polar Ice Relay',
    stationNote: 'RTG-powered deep-space relay monitoring Uranus’s tilted 59° offset magnetic field.',
    moons: [
      {
        name: 'Titania',
        orbitR: 2.42,
        radius: 0.1,
        speed: 0.34,
        inclination: 0.34,
        color: '#B8C4CC',
        kind: 'icy',
        note: 'Largest Uranian moon sliced by 1,500 km icy rift valleys.',
      },
      {
        name: 'Oberon',
        orbitR: 2.95,
        radius: 0.095,
        speed: 0.24,
        inclination: 0.06,
        color: '#A7A6AC',
        kind: 'rock',
        note: 'Darkened ice-rock outer moon speckled with bright crater ejecta.',
      },
    ],
    atmosphere: [
      { gas: 'Hydrogen', formula: 'H₂', pct: 82.5, color: '#7DD3DC' },
      { gas: 'Helium', formula: 'He', pct: 15.2, color: '#9CC1CA' },
      { gas: 'Methane', formula: 'CH₄', pct: 2.3, color: '#3FA4BA' },
    ],
    interior: [
      { name: 'Methane Ice Mist', radiusPct: 100, color: '#84D4DC', tempLabel: '-195 °C', desc: 'Serene aquamarine cloud canopy absorbing solar red light.' },
      { name: 'Superionic Water-Ammonia Mantle', radiusPct: 80, color: '#2F7F99', tempLabel: '2,500 °C', desc: 'Dense hot ionic fluid comprising 80% of planetary mass.' },
      { name: 'Silicate-Nickel Core', radiusPct: 24, color: '#7A8594', tempLabel: '5,000 °C', desc: 'Compact rocky core buried under extreme ice pressure.' },
    ],
    facts: [
      { label: 'Axial Tilt', value: '97.77° (Sideways)' },
      { label: 'Coldest Temp', value: '-224 °C' },
      { label: 'Season Length', value: '42 Earth years' },
      { label: 'Confirmed Moons', value: '28' },
    ],
    highlights: [
      'True 97.8° axial tilt renders delicate translucent ring bands nearly perpendicular to the ecliptic.',
      'Soft methane mist scattering wraps the aquamarine limb in a realistic atmospheric halo.',
      'Clearcoat glassy highlights trace shadowed icy moon crusts circling the pole.',
    ],
    missions: [
      { name: 'Voyager 2', agency: 'NASA', status: 'Completed', note: 'Only spacecraft to fly past Uranus (January 1986).' },
      { name: 'Uranus Orbiter Concept', agency: 'NASA Decadal', status: 'En Route', note: 'Top-priority future flagship targeting rings and ocean moons.' },
    ],
    realismTags: ['Vertical Tilted Rings', 'Methane Mist Shader', 'Shadowed Umbra', 'Clearcoat Icy Moons', 'Velocity Trails'],
  },
  {
    id: 'neptune',
    orderIndex: 8,
    name: 'Neptune',
    designation: 'SOL-VIII / ICE GIANT',
    classification: 'Supersonic Ice Giant',
    tagline: 'Deep cobalt frontier swept by 2,100 km/h methane winds and Triton’s nitrogen geysers.',
    description:
      'Orbiting thirty times farther from Sol than Earth, Neptune radiates more than twice the heat it absorbs from the faint Sun. Internal warmth whips stark white methane cirrus clouds across an azure-cobalt atmosphere at supersonic speeds while Triton orbits backward above dark nitrogen plumes.',
    radiusKm: 24622,
    orreryRadius: 0.76,
    heroRadius: 1.32,
    orbitAU: 30.07,
    orreryOrbitR: 29.0,
    orbitSpeed: 0.036,
    orbitInclinationDeg: 1.77,
    axialTiltDeg: 28.32,
    rotationSpeed: 0.27,
    orbitalPeriod: '164.8 Earth years',
    dayLength: '16h 06m',
    gravityMs2: '11.15 m/s²',
    escapeVelocityKms: '23.5 km/s',
    meanTempC: '-200 °C',
    tempRangeC: '-218 °C to 5,400 °C',
    massLabel: '1.024 × 10²⁶ kg',
    moonCount: 16,
    accentHex: '#4F82E8',
    atmosphereHex: '#5B98FF',
    atmosphereStrength: 0.92,
    shaderKind: 'neptune',
    stationKind: 'deep-voyager',
    stationName: 'Deep-Space Relay Voyager-M',
    stationNote: 'Long-boom RTG dish craft relaying faint Kuiper frontier telemetry back across 30 AU.',
    moons: [
      {
        name: 'Triton',
        orbitR: 2.48,
        radius: 0.115,
        speed: -0.32, // Retrograde captured Kuiper object
        inclination: 23.0,
        color: '#C7CDD4',
        kind: 'icy',
        note: 'Captured Kuiper belt moon orbiting retrograde with active nitrogen geysers.',
      },
    ],
    atmosphere: [
      { gas: 'Hydrogen', formula: 'H₂', pct: 80.0, color: '#4F82E8' },
      { gas: 'Helium', formula: 'He', pct: 19.0, color: '#6E9BE8' },
      { gas: 'Methane', formula: 'CH₄', pct: 1.5, color: '#2759C9' },
    ],
    interior: [
      { name: 'Cobalt Methane Deck', radiusPct: 100, color: '#3767D4', tempLabel: '-200 °C', desc: 'Fastest planetary winds in the Solar System crowned by white cirrus.' },
      { name: 'Ionic Ice Mantle', radiusPct: 79, color: '#234C8D', tempLabel: '2,800 °C', desc: 'Superheated water, ammonia, and methane diamond-rain ocean.' },
      { name: 'Rocky Core', radiusPct: 26, color: '#687382', tempLabel: '5,400 °C', desc: 'Iron, nickel, and silicate core ~1.2× Earth mass.' },
    ],
    facts: [
      { label: 'Peak Winds', value: '2,100 km/h' },
      { label: 'Solar Distance', value: '30.07 AU' },
      { label: 'Internal Heat', value: '2.6× absorbed' },
      { label: 'Light Delay', value: '4h 10m one-way' },
    ],
    highlights: [
      'Deep cobalt flow-map bands streak with luminous white methane cirrus wisps.',
      'Triton executes a physically accurate retrograde inclined orbit while venting mist plumes.',
      'High-contrast twilight scatter and deep-space Voyager-class relay dress the Kuiper frontier.',
    ],
    missions: [
      { name: 'Voyager 2', agency: 'NASA', status: 'Completed', note: 'Captured Great Dark Spot and Triton geysers in August 1989.' },
    ],
    realismTags: ['Supersonic Flow Maps', 'Methane Cirrus', 'Retrograde Triton', 'Cryo Mist Particles', 'Voyager Dish PBR'],
  },
];

export const SOLAR_WORLD_MAP: Record<PlanetId, PlanetSpec> = SOLAR_WORLDS.reduce(
  (acc, world) => {
    acc[world.id] = world;
    return acc;
  },
  {} as Record<PlanetId, PlanetSpec>
);

export interface SdoChannel {
  id: string;
  label: string;
  wavelength: string;
  tempLabel: string;
  url: string;
  tintHex: string;
  accentHex: string;
  desc: string;
  fallbackMode: 'gold' | 'bronze' | 'red' | 'mag' | 'spot';
}

export const NASA_SDO_CHANNELS: SdoChannel[] = [
  {
    id: 'aia-171',
    label: 'AIA 171 Å',
    wavelength: '17.1 nm EUV',
    tempLabel: '600,000 K',
    url: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0171.jpg',
    tintHex: '#F4A938',
    accentHex: '#FBD27A',
    desc: 'Quiet corona and arched magnetic coronal loops tracing active sunspot complexes.',
    fallbackMode: 'gold',
  },
  {
    id: 'aia-193',
    label: 'AIA 193 Å',
    wavelength: '19.3 nm EUV',
    tempLabel: '1.25M K',
    url: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0193.jpg',
    tintHex: '#C97B42',
    accentHex: '#E5A038',
    desc: 'Hot corona and dark coronal holes where high-speed solar wind escapes toward Earth.',
    fallbackMode: 'bronze',
  },
  {
    id: 'aia-304',
    label: 'AIA 304 Å',
    wavelength: '30.4 nm EUV',
    tempLabel: '50,000 K',
    url: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0304.jpg',
    tintHex: '#D95D47',
    accentHex: '#F5917A',
    desc: 'Chromosphere and eruptive filaments/prominences lifting plasma from the solar limb.',
    fallbackMode: 'red',
  },
  {
    id: 'hmi-mag',
    label: 'HMI Magnetogram',
    wavelength: '617.3 nm Polarized',
    tempLabel: 'Magnetic Polarity',
    url: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMII.jpg',
    tintHex: '#8E9AA8',
    accentHex: '#E6ECF2',
    desc: 'Line-of-sight photospheric magnetic flux revealing positive (white) and negative (black) poles.',
    fallbackMode: 'mag',
  },
  {
    id: 'hmi-int',
    label: 'HMI Intensitygram',
    wavelength: '617.3 nm Visible',
    tempLabel: '5,778 K',
    url: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIC.jpg',
    tintHex: '#E29E3E',
    accentHex: '#FCE3B2',
    desc: 'Continuum white-light solar disk tracking visible umbra/penumbra sunspot groups.',
    fallbackMode: 'spot',
  },
];

export interface SolarFeedItem {
  id: string;
  category: 'Flares' | 'CME & Wind' | 'Planetary' | 'Missions';
  title: string;
  summary: string;
  timestamp: string;
  severity: 'Watch' | 'Advisory' | 'Info';
  planetId: PlanetId;
  metric: string;
  source: string;
}

export const CURATED_SOLAR_FEED: SolarFeedItem[] = [
  {
    id: 'sf-ar3942',
    category: 'Flares',
    title: 'Active Region Magnetic Shear Monitoring',
    summary:
      'Complex beta-gamma-delta sunspot cluster rotating across the central meridian with elevated M-class flare potential monitored across AIA 171 and 193 Å bands.',
    timestamp: 'Updated Cycle 25',
    severity: 'Watch',
    planetId: 'sun',
    metric: 'M-Class Watch',
    source: 'Meridian Solar Archive',
  },
  {
    id: 'sf-ch-stream',
    category: 'CME & Wind',
    title: 'Equatorial Coronal Hole High-Speed Stream',
    summary:
      'Dark EUV coronal hole visible in 193 Å channels projects sustained solar wind flow above 520 km/s, elevating high-latitude aurora probability.',
    timestamp: 'Rolling 24h',
    severity: 'Advisory',
    planetId: 'earth',
    metric: '520+ km/s',
    source: 'SWPC Baseline',
  },
  {
    id: 'sf-parker',
    category: 'Missions',
    title: 'Parker Solar Probe Inner Heliosphere Pass',
    summary:
      'Carbon-foam thermal shield maintains room-temperature payload bay while sampling Alfvenic switchbacks inside the outer solar corona.',
    timestamp: 'Active Mission',
    severity: 'Info',
    planetId: 'sun',
    metric: '692,000 km/h',
    source: 'NASA Heliophysics',
  },
  {
    id: 'sf-jupiter-aurora',
    category: 'Planetary',
    title: 'Jovian Polar Aurora & Io Plasma Torus',
    summary:
      'Sulfur-rich ejecta from Io’s active calderas feeds Jupiter’s magnetosphere, driving permanent ultraviolet auroral ovals thousands of times brighter than Earth’s.',
    timestamp: 'Orbital Watch',
    severity: 'Info',
    planetId: 'jupiter',
    metric: 'UV Oval',
    source: 'Juno Telemetry Digest',
  },
  {
    id: 'sf-saturn-ring',
    category: 'Planetary',
    title: 'Saturn Equinox Grazing Ring Plane Shadow',
    summary:
      'Low solar elevation casts elongated planet-umbra arcs across the A and B rings while Enceladus cryovolcanic plumes replenish the outer E-ring haze.',
    timestamp: 'Seasonal Brief',
    severity: 'Info',
    planetId: 'saturn',
    metric: '26.7° Tilt',
    source: 'Outer Planets Ledger',
  },
  {
    id: 'sf-mars-dust',
    category: 'Planetary',
    title: 'Mars Terminator Dust Optical Depth Cycle',
    summary:
      'Seasonal warming near perihelion lifts fine iron-oxide dust over Valles Marineris, gently diffusing golden dusk light along the high-altitude rim.',
    timestamp: 'Sol Cycle',
    severity: 'Info',
    planetId: 'mars',
    metric: 'Tau 0.42',
    source: 'MRO Weather Digest',
  },
  {
    id: 'sf-europa-clipper',
    category: 'Missions',
    title: 'Europa Clipper Deep-Space Cruise Calibration',
    summary:
      'Magnetometer booms and ice-penetrating radar arrays prepare for multi-flyby reconnaissance of Europa’s fractured ice shell and salty subsurface ocean.',
    timestamp: 'En Route',
    severity: 'Info',
    planetId: 'jupiter',
    metric: '5.2 AU Sector',
    source: 'JPL Mission Brief',
  },
  {
    id: 'sf-bepi',
    category: 'Missions',
    title: 'BepiColombo Inner-System Gravity Assist Sequence',
    summary:
      'Dual mercury orbiters tighten orbital energy across solar-heated inner trajectories toward high-resolution polar ice crater mapping.',
    timestamp: 'En Route',
    severity: 'Info',
    planetId: 'mercury',
    metric: '0.39 AU Sector',
    source: 'ESA / JAXA Brief',
  },
  {
    id: 'sf-venus-clouds',
    category: 'Planetary',
    title: 'Venusian Super-Rotating Sulfuric Deck Wave',
    summary:
      'Stationary gravity waves anchored above highland Aphrodite Terra pulse across the 4-day super-rotating upper cloud layer.',
    timestamp: 'Atmospheric Brief',
    severity: 'Info',
    planetId: 'venus',
    metric: '360 km/h Deck',
    source: 'Akatsuki Digest',
  },
  {
    id: 'sf-neptune-triton',
    category: 'Planetary',
    title: 'Neptune Supersonic Methane Cirrus & Triton Drift',
    summary:
      'Internal heat flux drives 2,100 km/h equatorial jet streams while captured moon Triton orbits backward above the dark Kuiper frontier.',
    timestamp: 'Frontier Note',
    severity: 'Info',
    planetId: 'neptune',
    metric: '30.1 AU',
    source: 'Deep-Space Archive',
  },
  {
    id: 'sf-uranus-tilt',
    category: 'Planetary',
    title: 'Uranus Polar Solstice Transition Study',
    summary:
      'Extreme 97.8° axial tilt brings polar latitudes under uninterrupted decades of faint solar irradiance framed by vertical charcoal rings.',
    timestamp: 'Decadal Note',
    severity: 'Info',
    planetId: 'uranus',
    metric: '97.8° Tilt',
    source: 'Ice Giant Working Group',
  },
];

export interface KpPoint {
  time: string;
  kp: number;
}

export interface WindPoint {
  time: string;
  speed: number;
  density: number;
  bz: number;
  bt: number;
}

export interface StormScale {
  code: 'R' | 'S' | 'G';
  label: string;
  level: number;
  text: string;
}

export interface SpaceWeatherAlert {
  id: string;
  issuedAt: string;
  code: string;
  message: string;
}

export interface SpaceWeatherSnapshot {
  source: 'live' | 'fallback';
  updatedAt: string;
  latestKp: number;
  latestSpeed: number;
  latestDensity: number;
  latestBt: number;
  latestBz: number;
  kpSeries: KpPoint[];
  windSeries: WindPoint[];
  scales: StormScale[];
  alerts: SpaceWeatherAlert[];
}

export const FALLBACK_SPACE_WEATHER: SpaceWeatherSnapshot = {
  source: 'fallback',
  updatedAt: 'Offline Archive Snapshot',
  latestKp: 3.3,
  latestSpeed: 468,
  latestDensity: 5.4,
  latestBt: 7.2,
  latestBz: -2.1,
  kpSeries: [
    { time: '00:00', kp: 2.3 },
    { time: '03:00', kp: 2.7 },
    { time: '06:00', kp: 3.0 },
    { time: '09:00', kp: 2.6 },
    { time: '12:00', kp: 3.7 },
    { time: '15:00', kp: 4.0 },
    { time: '18:00', kp: 3.3 },
    { time: '21:00', kp: 3.3 },
  ],
  windSeries: Array.from({ length: 24 }, (_, idx) => {
    const wave = Math.sin(idx * 0.42) * 32 + Math.cos(idx * 0.2) * 18;
    const speed = Math.round(455 + wave + idx * 0.7);
    const density = Number((4.8 + Math.sin(idx * 0.55) * 1.4).toFixed(1));
    const bt = Number((6.4 + Math.cos(idx * 0.35) * 1.6).toFixed(1));
    const bz = Number((-1.2 + Math.sin(idx * 0.65) * 2.8).toFixed(1));
    return {
      time: `${String(idx).padStart(2, '0')}:00`,
      speed,
      density,
      bt,
      bz,
    };
  }),
  scales: [
    { code: 'R', label: 'Radio Blackout', level: 0, text: 'Nominal' },
    { code: 'S', label: 'Solar Radiation', level: 0, text: 'Nominal' },
    { code: 'G', label: 'Geomagnetic Storm', level: 1, text: 'Minor Watch' },
  ],
  alerts: [
    {
      id: 'fb-1',
      issuedAt: 'Archive Reference',
      code: 'WARK04',
      message: 'Geomagnetic K-index of 4 expected under intermittent coronal hole high-speed wind stream.',
    },
    {
      id: 'fb-2',
      issuedAt: 'Archive Reference',
      code: 'SUMPX',
      message: 'Solar activity remains low to moderate with isolated C-class and occasional M-class x-ray events.',
    },
  ],
};
