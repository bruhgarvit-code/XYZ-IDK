import type { CCTVCamera } from '../data/surveillanceAndSat';

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function isHttps(url: unknown): url is string {
  return typeof url === 'string' && url.startsWith('https://');
}

export interface NearbyCameraResult extends CCTVCamera {
  distanceKm: number;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6000): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Dynamically discovers real live public DOT / municipal cameras closest to given coordinates
 * from open CORS-enabled government APIs (Caltrans, TfL London JamCams, City of Austin).
 */
export async function fetchNearbyPublicCameras(
  lat: number,
  lng: number,
  limit = 6
): Promise<NearbyCameraResult[]> {
  const candidates: Array<{
    dist: number;
    loader: () => Promise<NearbyCameraResult[]>;
  }> = [
    // Los Angeles / Southern California (Caltrans D7)
    {
      dist: haversineKm(lat, lng, 34.05, -118.24),
      loader: () => loadCaltransDistrict('7', 'Los Angeles', lat, lng, limit),
    },
    // San Francisco Bay Area (Caltrans D4)
    {
      dist: haversineKm(lat, lng, 37.77, -122.42),
      loader: () => loadCaltransDistrict('4', 'Bay Area', lat, lng, limit),
    },
    // San Diego (Caltrans D11)
    {
      dist: haversineKm(lat, lng, 32.72, -117.16),
      loader: () => loadCaltransDistrict('11', 'San Diego', lat, lng, limit),
    },
    // London (TfL JamCams)
    {
      dist: haversineKm(lat, lng, 51.507, -0.127),
      loader: () => loadLondonJamCams(lat, lng, limit),
    },
    // Austin, TX (City of Austin Mobility)
    {
      dist: haversineKm(lat, lng, 30.267, -97.743),
      loader: () => loadAustinCameras(lat, lng, limit),
    },
  ];

  // Query any open public DOT network within 320 km of the selected point
  const withinRange = candidates
    .filter((c) => c.dist <= 320)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 2);

  if (withinRange.length === 0) return [];

  const settled = await Promise.allSettled(withinRange.map((c) => c.loader()));
  const merged: NearbyCameraResult[] = [];
  for (const r of settled) {
    if (r.status === 'fulfilled') merged.push(...r.value);
  }
  return merged.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, limit);
}

interface CaltransRecord {
  cctv?: {
    index?: string;
    inService?: string;
    location?: {
      locationName?: string;
      nearbyPlace?: string;
      route?: string;
      direction?: string;
      latitude?: string;
      longitude?: string;
      elevation?: string;
    };
    imageData?: {
      streamingVideoURL?: string;
      static?: {
        currentImageURL?: string;
        referenceImage1UpdateAgoURL?: string;
        referenceImage2UpdatesAgoURL?: string;
        referenceImage3UpdatesAgoURL?: string;
        referenceImage4UpdatesAgoURL?: string;
      };
    };
  };
}

async function loadCaltransDistrict(
  district: '4' | '7' | '11',
  regionLabel: string,
  lat: number,
  lng: number,
  limit: number
): Promise<NearbyCameraResult[]> {
  const pad = district.padStart(2, '0');
  const json = (await fetchJsonWithTimeout(
    `https://cwwp2.dot.ca.gov/data/d${district}/cctv/cctvStatusD${pad}.json`
  )) as { data?: CaltransRecord[] };

  const out: NearbyCameraResult[] = [];
  for (const item of json.data ?? []) {
    const c = item.cctv;
    if (!c || c.inService !== 'true') continue;
    const clat = Number(c.location?.latitude);
    const clng = Number(c.location?.longitude);
    const snap = c.imageData?.static?.currentImageURL;
    if (!Number.isFinite(clat) || !Number.isFinite(clng) || !isHttps(snap)) continue;
    const hls = c.imageData?.streamingVideoURL;
    const archives = [
      c.imageData?.static?.referenceImage1UpdateAgoURL,
      c.imageData?.static?.referenceImage2UpdatesAgoURL,
      c.imageData?.static?.referenceImage3UpdatesAgoURL,
      c.imageData?.static?.referenceImage4UpdatesAgoURL,
    ].filter(isHttps);

    out.push({
      id: `caltrans-d${district}-${c.index ?? `${clat}-${clng}`}`,
      label: c.location?.locationName?.replace(/--/g, '·').trim() || `${regionLabel} Highway Cam`,
      city: c.location?.nearbyPlace || regionLabel,
      country: 'United States',
      kind: 'Expressway',
      corridor: c.location?.route || 'State Highway',
      lat: clat,
      lng: clng,
      elevation: c.location?.elevation ? `${c.location.elevation} m` : 'Highway grade',
      resolution: isHttps(hls) ? 'Live HLS Video' : 'Live JPEG',
      feedType: isHttps(hls) ? 'hls' : 'snapshot',
      sourceAgency: `Caltrans District ${district}`,
      streamUrl: isHttps(hls) ? hls : undefined,
      snapshotUrl: snap,
      archiveUrls: archives.length > 0 ? archives : undefined,
      refreshSeconds: 30,
      sourceUrl: 'https://quickmap.dot.ca.gov/',
      statusNote: 'Live public California DOT camera discovered near your location.',
      trafficLoad: 'Live DOT Highway Feed',
      weather: 'Live Optical Conditions',
      heading: c.location?.direction || 'Live Corridor',
      distanceKm: haversineKm(lat, lng, clat, clng),
    });
  }
  return out.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, limit);
}

interface TflJamCam {
  id?: string;
  commonName?: string;
  lat?: number;
  lon?: number;
  additionalProperties?: Array<{ key?: string; value?: string }>;
}

async function loadLondonJamCams(
  lat: number,
  lng: number,
  limit: number
): Promise<NearbyCameraResult[]> {
  const data = (await fetchJsonWithTimeout('https://api.tfl.gov.uk/Place/Type/JamCam')) as TflJamCam[];
  const out: NearbyCameraResult[] = [];
  for (const item of data ?? []) {
    if (!item.lat || !item.lon) continue;
    const props = item.additionalProperties ?? [];
    const imgUrl = props.find((p) => p.key === 'imageUrl')?.value;
    const vidUrl = props.find((p) => p.key === 'videoUrl')?.value;
    if (!isHttps(imgUrl)) continue;
    out.push({
      id: item.id || `tfl-${item.lat}-${item.lon}`,
      label: item.commonName || 'London JamCam',
      city: 'London',
      country: 'United Kingdom',
      kind: 'Intersection',
      corridor: 'TfL Road Network',
      lat: item.lat,
      lng: item.lon,
      elevation: 'Street level',
      resolution: isHttps(vidUrl) ? 'Live MP4 Loop' : 'Live JPEG',
      feedType: isHttps(vidUrl) ? 'mp4' : 'snapshot',
      sourceAgency: 'Transport for London (TfL)',
      videoUrl: isHttps(vidUrl) ? vidUrl : undefined,
      snapshotUrl: imgUrl,
      refreshSeconds: 60,
      sourceUrl: 'https://api.tfl.gov.uk/',
      statusNote: 'Live London JamCam discovered near your coordinates.',
      trafficLoad: 'Live TfL Road Feed',
      weather: 'Live Optical Conditions',
      heading: 'Greater London',
      distanceKm: haversineKm(lat, lng, item.lat, item.lon),
    });
  }
  return out.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, limit);
}

interface AustinCam {
  camera_id?: string;
  location_name?: string;
  primary_st?: string;
  camera_status?: string;
  screenshot_address?: string;
  location?: { coordinates?: [number, number] };
}

async function loadAustinCameras(
  lat: number,
  lng: number,
  limit: number
): Promise<NearbyCameraResult[]> {
  const data = (await fetchJsonWithTimeout(
    'https://data.austintexas.gov/resource/b4k4-adkb.json?camera_status=TURNED_ON&$limit=120'
  )) as AustinCam[];

  const out: NearbyCameraResult[] = [];
  for (const item of data ?? []) {
    const coords = item.location?.coordinates;
    if (!coords || coords.length < 2 || !isHttps(item.screenshot_address)) continue;
    const clng = Number(coords[0]);
    const clat = Number(coords[1]);
    if (!Number.isFinite(clat) || !Number.isFinite(clng)) continue;
    out.push({
      id: `austin-${item.camera_id ?? `${clat}-${clng}`}`,
      label: item.location_name?.trim() || 'Austin Traffic Camera',
      city: 'Austin',
      country: 'United States',
      kind: 'Intersection',
      corridor: item.primary_st?.trim() || 'Municipal Arterial',
      lat: clat,
      lng: clng,
      elevation: '165 m',
      resolution: 'Live JPEG',
      feedType: 'snapshot',
      sourceAgency: 'City of Austin Mobility',
      snapshotUrl: item.screenshot_address,
      refreshSeconds: 30,
      sourceUrl: 'https://data.austintexas.gov/',
      statusNote: 'Live Austin DOT intersection snapshot.',
      trafficLoad: 'Live Municipal Feed',
      weather: 'Live Optical Conditions',
      heading: 'Austin Metro',
      distanceKm: haversineKm(lat, lng, clat, clng),
    });
  }
  return out.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, limit);
}
