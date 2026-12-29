import {
  FALLBACK_SPACE_WEATHER,
  KpPoint,
  SpaceWeatherAlert,
  SpaceWeatherSnapshot,
  StormScale,
  WindPoint,
} from '../data/solarSystem';

const SWPC_BASE = 'https://services.swpc.noaa.gov';

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5500): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

function formatShortTime(raw: string): string {
  // Handle "2026-12-26 12:00:00.000" or ISO "2026-12-26T12:00:00Z"
  const match = raw.match(/(\d{2}:\d{2})/);
  return match ? match[1] : raw.slice(-5);
}

function parseKp(raw: unknown): KpPoint[] {
  if (!Array.isArray(raw) || raw.length < 2) return [];
  const rows = Array.isArray(raw[0]) && typeof raw[0][0] === 'string' && raw[0][0].toLowerCase().includes('time')
    ? raw.slice(1)
    : raw;

  const out: KpPoint[] = [];
  for (const row of rows.slice(-16)) {
    if (Array.isArray(row) && row.length >= 2) {
      const time = formatShortTime(String(row[0] ?? ''));
      const kp = Number(row[1]);
      if (Number.isFinite(kp)) out.push({ time, kp });
    } else if (row && typeof row === 'object') {
      const r = row as Record<string, unknown>;
      const kp = Number(r.kp_index ?? r.kp);
      const time = formatShortTime(String(r.time_tag ?? ''));
      if (Number.isFinite(kp)) out.push({ time, kp });
    }
  }
  return out;
}

function parseWindAndMag(
  windRaw: unknown,
  magRaw: unknown
): { windSeries: WindPoint[]; latestBt: number; latestBz: number } {
  const windArr = Array.isArray(windRaw) ? windRaw : [];
  const magArr = Array.isArray(magRaw) ? magRaw : [];

  const sampledWind: WindPoint[] = [];
  const strideW = Math.max(1, Math.floor(windArr.length / 28));
  for (let i = Math.max(0, windArr.length - strideW * 28); i < windArr.length; i += strideW) {
    const w = windArr[i] as Record<string, unknown> | undefined;
    if (!w) continue;
    const speed = Number(w.proton_speed ?? w.speed);
    const density = Number(w.proton_density ?? w.density);
    if (!Number.isFinite(speed) || speed <= 0) continue;
    const magIdx = Math.min(magArr.length - 1, Math.round((i / Math.max(1, windArr.length - 1)) * (magArr.length - 1)));
    const m = (magArr[magIdx] as Record<string, unknown> | undefined) ?? {};
    const bt = Number(m.bt);
    const bz = Number(m.bz_gsm ?? m.bz);
    sampledWind.push({
      time: formatShortTime(String(w.time_tag ?? '')),
      speed: Math.round(speed),
      density: Number.isFinite(density) ? Number(density.toFixed(1)) : 5.0,
      bt: Number.isFinite(bt) ? Number(bt.toFixed(1)) : 6.0,
      bz: Number.isFinite(bz) ? Number(bz.toFixed(1)) : 0.0,
    });
  }

  const lastMag = (magArr[magArr.length - 1] as Record<string, unknown> | undefined) ?? {};
  const lastBt = Number(lastMag.bt);
  const lastBz = Number(lastMag.bz_gsm ?? lastMag.bz);
  return {
    windSeries: sampledWind.slice(-24),
    latestBt: Number.isFinite(lastBt) ? Number(lastBt.toFixed(1)) : FALLBACK_SPACE_WEATHER.latestBt,
    latestBz: Number.isFinite(lastBz) ? Number(lastBz.toFixed(1)) : FALLBACK_SPACE_WEATHER.latestBz,
  };
}

function parseScales(raw: unknown): StormScale[] {
  if (!raw || typeof raw !== 'object') return [];
  const root = raw as Record<string, Record<string, Record<string, unknown>>>;
  const current = root['0'];
  if (!current) return [];
  const toScale = (code: 'R' | 'S' | 'G', label: string): StormScale => {
    const entry = current[code] ?? {};
    const lvl = Number(entry.Scale);
    const level = Number.isFinite(lvl) ? lvl : 0;
    const text = String(entry.Text ?? (level === 0 ? 'Nominal' : `Level ${level}`));
    return { code, label, level, text: text.charAt(0).toUpperCase() + text.slice(1) };
  };
  return [
    toScale('R', 'Radio Blackout'),
    toScale('S', 'Solar Radiation'),
    toScale('G', 'Geomagnetic Storm'),
  ];
}

function parseAlerts(raw: unknown): SpaceWeatherAlert[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 8).map((item, idx) => {
    const r = (item ?? {}) as Record<string, unknown>;
    const rawMsg = String(r.message ?? '')
      .replace(/\r?\n+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    const compact = rawMsg.length > 220 ? `${rawMsg.slice(0, 217)}…` : rawMsg;
    return {
      id: `noaa-${idx}-${String(r.product_id ?? 'al')}`,
      issuedAt: formatShortTime(String(r.issue_datetime ?? '')) || 'Recent',
      code: String(r.product_id ?? 'SWPC'),
      message: compact || 'Space weather bulletin issued.',
    };
  });
}

/**
 * Fetches live NOAA SWPC solar wind, Kp index, R/S/G scales, and alerts.
 * Gracefully falls back to curated offline telemetry if any endpoint is unreachable.
 */
export async function fetchLiveSpaceWeather(): Promise<SpaceWeatherSnapshot> {
  const results = await Promise.allSettled([
    fetchJsonWithTimeout<unknown>(`${SWPC_BASE}/products/noaa-planetary-k-index.json`),
    fetchJsonWithTimeout<unknown>(`${SWPC_BASE}/json/rtsw/rtsw_wind_1m.json`),
    fetchJsonWithTimeout<unknown>(`${SWPC_BASE}/json/rtsw/rtsw_mag_1m.json`),
    fetchJsonWithTimeout<unknown>(`${SWPC_BASE}/products/noaa-scales.json`),
    fetchJsonWithTimeout<unknown>(`${SWPC_BASE}/products/alerts.json`),
  ]);

  const kpSeries = results[0].status === 'fulfilled' ? parseKp(results[0].value) : [];
  const windParsed =
    results[1].status === 'fulfilled'
      ? parseWindAndMag(results[1].value, results[2].status === 'fulfilled' ? results[2].value : [])
      : null;
  const scales = results[3].status === 'fulfilled' ? parseScales(results[3].value) : [];
  const alerts = results[4].status === 'fulfilled' ? parseAlerts(results[4].value) : [];

  const anyLive =
    kpSeries.length > 0 || (windParsed !== null && windParsed.windSeries.length > 0) || scales.length > 0;

  if (!anyLive) {
    return {
      ...FALLBACK_SPACE_WEATHER,
      updatedAt: `Offline Archive (${new Date().toUTCString().slice(17, 22)} UTC)`,
    };
  }

  const finalKp = kpSeries.length > 0 ? kpSeries : FALLBACK_SPACE_WEATHER.kpSeries;
  const finalWind =
    windParsed && windParsed.windSeries.length > 0 ? windParsed.windSeries : FALLBACK_SPACE_WEATHER.windSeries;
  const lastWind = finalWind[finalWind.length - 1];
  const lastKp = finalKp[finalKp.length - 1];

  return {
    source: 'live',
    updatedAt: `${new Date().toUTCString().slice(17, 22)} UTC`,
    latestKp: lastKp.kp,
    latestSpeed: lastWind.speed,
    latestDensity: lastWind.density,
    latestBt: windParsed ? windParsed.latestBt : lastWind.bt,
    latestBz: windParsed ? windParsed.latestBz : lastWind.bz,
    kpSeries: finalKp,
    windSeries: finalWind,
    scales: scales.length > 0 ? scales : FALLBACK_SPACE_WEATHER.scales,
    alerts: alerts.length > 0 ? alerts : FALLBACK_SPACE_WEATHER.alerts,
  };
}
