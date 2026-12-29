import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import {
  GEOGRAPHY_CATALOG,
  GEOGRAPHY_CATEGORIES,
  GeographyCategory,
} from '../data/geographyCatalog';

interface GeographyCatalogPageProps {
  onLocateCoords: (lat: number, lng: number, label: string) => void;
}

export const GeographyCatalogPage: React.FC<GeographyCatalogPageProps> = ({
  onLocateCoords,
}) => {
  const [selectedCat, setSelectedCat] = useState<GeographyCategory | 'all'>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GEOGRAPHY_CATALOG.filter((entry) => {
      if (selectedCat !== 'all' && entry.category !== selectedCat) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.country.toLowerCase().includes(q) ||
        entry.region.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q)
      );
    });
  }, [selectedCat, search]);

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#E6ECF2]/10">
        <div>
          <p className="text-xs font-mono-tabular text-[#E5A038]">
            Global Terrain &amp; Corridor Gazetteer
          </p>
          <h2 className="mt-2 font-display text-4xl font-semibold text-[#E6ECF2]">
            Highways, Expressways, Roads, Cities, Oceans, Villages &amp; Lakes
          </h2>
          <p className="mt-2 text-sm text-[#8694A4] max-w-2xl">
            Curated encyclopedic index of landmark transport corridors, urban hubs, basins, alpine settlements, and inland freshwater bodies worldwide.
          </p>
        </div>

        <label className="relative w-full lg:w-72 shrink-0">
          <Search className="w-4 h-4 text-[#6C7A8B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search corridors, lakes, cities..."
            className="w-full bg-[#0C1117] border border-[#E6ECF2]/16 focus:border-[#E5A038] pl-9 pr-3.5 py-2 text-sm text-[#E6ECF2] placeholder:text-[#5A6777] rounded-sm focus:outline-none"
          />
        </label>
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedCat('all')}
          className={`px-3.5 py-2 text-xs font-display tracking-wider uppercase rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
            selectedCat === 'all'
              ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-semibold'
              : 'border-[#E6ECF2]/14 text-[#A5B2C1] hover:border-[#E6ECF2]/35'
          }`}
        >
          All ({GEOGRAPHY_CATALOG.length})
        </button>
        {GEOGRAPHY_CATEGORIES.map((cat) => {
          const count = GEOGRAPHY_CATALOG.filter((g) => g.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(cat)}
              className={`px-3.5 py-2 text-xs font-display tracking-wider uppercase rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
                selectedCat === cat
                  ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-semibold'
                  : 'border-[#E6ECF2]/14 text-[#A5B2C1] hover:border-[#E6ECF2]/35'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Gazetteer Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((entry) => (
          <article
            key={entry.id}
            className="p-5 bg-[#0A0E14] border border-[#E6ECF2]/10 hover:border-[#E5A038]/45 rounded-sm transition-colors flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#8694A4]">
                <span className="text-[#E5A038]">{entry.category}</span>
                <span>{entry.country}</span>
              </div>
              <h3 className="mt-2 font-display text-2xl text-[#E6ECF2] leading-tight">
                {entry.name}
              </h3>
              <p className="mt-1 text-xs font-mono-tabular text-[#6C7A8B]">
                {entry.region} · {Math.abs(entry.lat).toFixed(2)}°{entry.lat >= 0 ? 'N' : 'S'},{' '}
                {Math.abs(entry.lng).toFixed(2)}°{entry.lng >= 0 ? 'E' : 'W'}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[#A5B2C1]">{entry.summary}</p>
            </div>

            <div className="pt-4 border-t border-[#E6ECF2]/8 flex items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-mono-tabular text-[#6C7A8B]">
                  {entry.primaryMetricLabel}
                </p>
                <p className="font-display text-xl text-[#E6ECF2] tabular-nums">
                  {entry.primaryMetricValue}
                </p>
                <p className="text-[11px] text-[#6C7A8B]">{entry.secondaryMetric}</p>
              </div>
              <button
                type="button"
                onClick={() => onLocateCoords(entry.lat, entry.lng, entry.name)}
                className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#E6ECF2]/16 hover:border-[#E5A038] text-xs font-mono-tabular text-[#E6ECF2] hover:text-[#E5A038] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                Locate
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
