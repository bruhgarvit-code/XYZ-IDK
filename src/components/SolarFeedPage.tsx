import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, RefreshCw, Search } from 'lucide-react';
import {
  CURATED_SOLAR_FEED,
  FALLBACK_SPACE_WEATHER,
  PlanetId,
  SOLAR_WORLD_MAP,
  SolarFeedItem,
  SpaceWeatherSnapshot,
} from '../data/solarSystem';
import { fetchLiveSpaceWeather } from '../utils/solarWeather';

interface SolarFeedPageProps {
  onOpenWorld: (planetId: PlanetId) => void;
  onOpenSolarSat: () => void;
  onOpenSolarLive: () => void;
}

const FEED_CATEGORIES: Array<'All' | SolarFeedItem['category']> = [
  'All',
  'Flares',
  'CME & Wind',
  'Planetary',
  'Missions',
];

export const SolarFeedPage: React.FC<SolarFeedPageProps> = ({
  onOpenWorld,
  onOpenSolarSat,
  onOpenSolarLive,
}) => {
  const [category, setCategory] = useState<'All' | SolarFeedItem['category']>('All');
  const [query, setQuery] = useState('');
  const [weather, setWeather] = useState<SpaceWeatherSnapshot>(FALLBACK_SPACE_WEATHER);
  const [loading, setLoading] = useState(true);

  const loadAlerts = async () => {
    setLoading(true);
    const snap = await fetchLiveSpaceWeather();
    setWeather(snap);
    setLoading(false);
  };

  useEffect(() => {
    void loadAlerts();
  }, []);

  const combinedItems = useMemo<SolarFeedItem[]>(() => {
    const liveItems: SolarFeedItem[] = weather.alerts.map((al) => {
      const lower = al.message.toLowerCase();
      const cat: SolarFeedItem['category'] =
        lower.includes('flare') || lower.includes('x-ray') || lower.includes('radio')
          ? 'Flares'
          : 'CME & Wind';
      const severity: SolarFeedItem['severity'] =
        lower.includes('warning') || lower.includes('storm')
          ? 'Watch'
          : lower.includes('watch') || lower.includes('alert')
            ? 'Advisory'
            : 'Info';
      return {
        id: al.id,
        category: cat,
        title: `NOAA SWPC Bulletin · ${al.code}`,
        summary: al.message,
        timestamp: al.issuedAt,
        severity,
        planetId: lower.includes('geomagnetic') || lower.includes('k-index') ? 'earth' : 'sun',
        metric: weather.source === 'live' ? 'Live NOAA' : 'Archive',
        source: weather.source === 'live' ? 'services.swpc.noaa.gov' : 'Offline Archive',
      };
    });
    return [...liveItems, ...CURATED_SOLAR_FEED];
  }, [weather]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return combinedItems.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      const worldName = SOLAR_WORLD_MAP[item.planetId].name.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        worldName.includes(q)
      );
    });
  }, [category, combinedItems, query]);

  return (
    <section className="max-w-[1340px] mx-auto px-6 md:px-10 py-12 md:py-16 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#E6ECF2]/10">
        <div>
          <p className="text-[11px] font-mono-tabular uppercase tracking-[0.14em] text-[#E5A038]">
            Solar Feed // Heliocentric &amp; Space-Weather Ledger
          </p>
          <h1 className="mt-2 font-display font-bold text-5xl md:text-6xl leading-[0.94] text-[#E6ECF2]">
            Unified Solar Feed
          </h1>
          <p className="mt-3 text-[15px] text-[#9AA7B6] max-w-2xl">
            Live NOAA SWPC alerts merged with curated briefings across solar flares, coronal hole streams, planetary weather, and deep-space missions. Select any entry to jump straight to its 3D world page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void loadAlerts()}
            className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#E6ECF2]/18 hover:border-[#E5A038] text-xs font-mono-tabular uppercase tracking-wider text-[#E6ECF2] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#E5A038] ${loading ? 'animate-spin' : ''}`} />
            Sync NOAA
          </button>
          <button
            type="button"
            onClick={onOpenSolarSat}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-xs font-bold tracking-[0.1em] uppercase cursor-pointer"
          >
            Open Solar SAT
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="py-6 border-b border-[#E6ECF2]/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {FEED_CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-1.5 text-[11px] font-mono-tabular uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-medium'
                    : 'border-[#E6ECF2]/14 text-[#9AA7B6] hover:border-[#E5A038]/60 hover:text-[#E6ECF2]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <label className="relative w-full md:w-72 shrink-0">
          <Search className="w-4 h-4 text-[#7B8A9B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search flares, planets, missions..."
            aria-label="Search solar feed"
            className="w-full bg-[#0B0F14] border border-[#E6ECF2]/14 focus:border-[#E5A038] pl-9 pr-3.5 py-2 text-sm text-[#E6ECF2] placeholder:text-[#637080] focus:outline-none"
          />
        </label>
      </div>

      {/* Compact Live Metric Bar */}
      <div className="py-3.5 border-b border-[#E6ECF2]/10 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono-tabular text-[#8A99A8]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className={weather.source === 'live' ? 'text-[#E5A038]' : 'text-[#E5A038]'}>
            {weather.source === 'live' ? 'LIVE NOAA SWPC' : 'OFFLINE ARCHIVE'}
          </span>
          <span>Kp {weather.latestKp.toFixed(1)}</span>
          <span>Wind {weather.latestSpeed} km/s</span>
          <span>Bz {weather.latestBz > 0 ? `+${weather.latestBz.toFixed(1)}` : weather.latestBz.toFixed(1)} nT</span>
        </div>
        <button
          type="button"
          onClick={onOpenSolarLive}
          className="text-[#E6ECF2] hover:text-[#E5A038] uppercase tracking-wider cursor-pointer"
        >
          Open Live Solar System →
        </button>
      </div>

      {/* Editorial Ledger List */}
      <div className="divide-y divide-[#E6ECF2]/10 border-b border-[#E6ECF2]/10">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-sm font-mono-tabular text-[#7B8A9B]">
            No solar briefings match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          filtered.map((item) => {
            const world = SOLAR_WORLD_MAP[item.planetId];
            return (
              <article
                key={item.id}
                className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6 items-start hover:bg-[#090D13] px-2 -mx-2 transition-colors"
              >
                <div className="md:col-span-2 font-mono-tabular text-[11px]">
                  <div className="text-[#E5A038] uppercase tracking-wider">{item.category}</div>
                  <div className="text-[#6F7F91] mt-1">{item.timestamp}</div>
                </div>

                <div className="md:col-span-7">
                  <button
                    type="button"
                    onClick={() => onOpenWorld(item.planetId)}
                    className="text-left font-display text-2xl md:text-3xl leading-tight text-[#E6ECF2] hover:text-[#E5A038] transition-colors cursor-pointer"
                  >
                    {item.title}
                  </button>
                  <p className="mt-2 text-sm text-[#9AA7B6] leading-relaxed">{item.summary}</p>
                  <div className="mt-2.5 text-[10px] font-mono-tabular text-[#6F7F91]">
                    Source: {item.source} · {item.severity}
                  </div>
                </div>

                <div className="md:col-span-3 flex md:flex-col items-center md:items-end justify-between gap-2 font-mono-tabular text-[11px]">
                  <span className="text-[#E6ECF2]">{item.metric}</span>
                  <button
                    type="button"
                    onClick={() => onOpenWorld(item.planetId)}
                    className="inline-flex items-center gap-1 text-[#E5A038] hover:text-[#E6ECF2] uppercase tracking-wider cursor-pointer"
                  >
                    Inspect {world.name}
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
};
