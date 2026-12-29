import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Globe2, Search } from 'lucide-react';
import { getAllWorldCountries, WORLD_REGIONS, WorldCountryRecord } from '../data/worldCountries';
import { GlobalEvent } from '../types';
import { LAYER_MAP } from '../data/events';

interface CountryDirectoryPageProps {
  onLocateCountry: (name: string, lat: number, lng: number) => void;
  events: GlobalEvent[];
  initialCountryName?: string | null;
}

export const CountryDirectoryPage: React.FC<CountryDirectoryPageProps> = ({
  onLocateCountry,
  events,
  initialCountryName = null,
}) => {
  const countries = useMemo(() => getAllWorldCountries(), []);
  const [region, setRegion] = useState('All Regions');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (!initialCountryName) return null;
    const found = countries.find(
      (c) => c.name.toLowerCase() === initialCountryName.toLowerCase()
    );
    return found?.id ?? null;
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return countries.filter((c) => {
      if (region !== 'All Regions' && c.region !== region) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q) ||
        c.capital.toLowerCase().includes(q)
      );
    });
  }, [countries, region, search]);

  const selectedCountry: WorldCountryRecord | null = selectedId
    ? countries.find((c) => c.id === selectedId) ?? null
    : null;

  if (selectedCountry) {
    const idx = countries.findIndex((c) => c.id === selectedCountry.id);
    const prevCountry = countries[(idx - 1 + countries.length) % countries.length];
    const nextCountry = countries[(idx + 1) % countries.length];
    const relatedEvents = events.filter(
      (e) =>
        e.country.toLowerCase() === selectedCountry.name.toLowerCase() ||
        selectedCountry.name.toLowerCase().includes(e.country.toLowerCase()) ||
        e.country.toLowerCase().includes(selectedCountry.name.toLowerCase())
    );

    return (
      <div className="space-y-10 animate-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#E6ECF2]/10">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="inline-flex items-center gap-2 text-xs font-mono-tabular text-[#8694A4] hover:text-[#E6ECF2] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            All {countries.length} Countries
          </button>

          <div className="flex items-center gap-3 text-xs font-mono-tabular">
            <button
              type="button"
              onClick={() => setSelectedId(prevCountry.id)}
              className="inline-flex items-center gap-1 text-[#8694A4] hover:text-[#E6ECF2] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {prevCountry.name}
            </button>
            <span className="text-[#2B3747]">/</span>
            <button
              type="button"
              onClick={() => setSelectedId(nextCountry.id)}
              className="inline-flex items-center gap-1 text-[#8694A4] hover:text-[#E6ECF2] cursor-pointer"
            >
              {nextCountry.name}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Dedicated Country Introduction Sheet */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Vector Map Plate computed from real offline GeoJSON */}
          <div className="lg:col-span-5 space-y-4">
            <div className="aspect-[4/3] w-full studio-plate border border-[#E6ECF2]/12 rounded-sm flex flex-col items-center justify-center p-6 relative">
              <div className="w-full flex items-center justify-between text-[10px] font-mono-tabular text-[#8694A4] absolute top-4 px-5">
                <span>ISO {selectedCountry.id}</span>
                <span>{selectedCountry.hemisphere}</span>
              </div>
              <svg viewBox="0 0 240 160" className="w-full h-full max-h-[240px]">
                <path
                  d={selectedCountry.silhouettePath}
                  fill="rgba(229, 160, 56, 0.22)"
                  stroke="#E6ECF2"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="w-full flex items-center justify-between text-[10px] font-mono-tabular text-[#6C7A8B] absolute bottom-4 px-5">
                <span>
                  {Math.abs(selectedCountry.lat).toFixed(2)}° {selectedCountry.lat >= 0 ? 'N' : 'S'}
                </span>
                <span>
                  {Math.abs(selectedCountry.lng).toFixed(2)}° {selectedCountry.lng >= 0 ? 'E' : 'W'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onLocateCountry(selectedCountry.name, selectedCountry.lat, selectedCountry.lng)
              }
              className="w-full py-3 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-sm font-semibold tracking-wider uppercase rounded-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Globe2 className="w-4 h-4" />
              Focus {selectedCountry.name} on 3D Globe
            </button>
          </div>

          {/* Editorial Introduction Copy */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <p className="text-xs font-mono-tabular text-[#E5A038]">
                Country Introduction · {selectedCountry.region}
              </p>
              <h2 className="mt-2 font-display text-5xl md:text-6xl font-bold leading-[0.95] text-[#E6ECF2]">
                {selectedCountry.name}
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-y border-[#E6ECF2]/10">
              <div>
                <p className="text-[11px] font-mono-tabular text-[#6C7A8B]">Capital / Seat</p>
                <p className="mt-1 text-sm text-[#E6ECF2]">{selectedCountry.capital}</p>
              </div>
              <div>
                <p className="text-[11px] font-mono-tabular text-[#6C7A8B]">Population</p>
                <p className="mt-1 text-sm font-mono-tabular text-[#E6ECF2]">
                  {selectedCountry.population}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-mono-tabular text-[#6C7A8B]">Time Reference</p>
                <p className="mt-1 text-sm font-mono-tabular text-[#E6ECF2]">
                  {selectedCountry.timezone}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-mono-tabular text-[#6C7A8B]">Entry Index</p>
                <p className="mt-1 text-sm font-mono-tabular text-[#E5A038]">
                  {String(idx + 1).padStart(3, '0')} / {countries.length}
                </p>
              </div>
            </div>

            <div className="space-y-4 text-[16px] leading-[1.7] text-[#C2CDD9]">
              <p>{selectedCountry.overview}</p>
              <p>{selectedCountry.strategicContext}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-[#E6ECF2]/10">
              <div>
                <h3 className="font-display text-xl text-[#E6ECF2]">Infrastructure &amp; Transit</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8694A4]">
                  {selectedCountry.infrastructureNote}
                </p>
              </div>
              <div>
                <h3 className="font-display text-xl text-[#E6ECF2]">Environment &amp; Climate</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8694A4]">
                  {selectedCountry.environmentNote}
                </p>
              </div>
            </div>

            {relatedEvents.length > 0 && (
              <div className="pt-5 border-t border-[#E6ECF2]/10 space-y-3">
                <h3 className="font-display text-xl text-[#E6ECF2]">
                  Active Events in {selectedCountry.name}
                </h3>
                <div className="space-y-2">
                  {relatedEvents.map((evt) => (
                    <div
                      key={evt.id}
                      className="p-3.5 bg-[#0C1117] border border-[#E6ECF2]/10 rounded-sm flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: LAYER_MAP[evt.category].color }}
                        />
                        <div className="min-w-0">
                          <p className="font-display text-lg text-[#E6ECF2] truncate">{evt.title}</p>
                          <p className="text-xs font-mono-tabular text-[#8694A4]">
                            {LAYER_MAP[evt.category].shortLabel} · {evt.metricValue}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onLocateCountry(selectedCountry.name, evt.lat, evt.lng)}
                        className="text-xs font-mono-tabular text-[#E5A038] hover:text-[#E6ECF2] whitespace-nowrap cursor-pointer"
                      >
                        View
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-[#E6ECF2]/10">
        <div>
          <p className="text-xs font-mono-tabular text-[#E5A038]">
            Offline Vector Atlas · {countries.length} Nations &amp; Territories
          </p>
          <h2 className="mt-2 font-display text-4xl font-semibold text-[#E6ECF2]">
            World Country Introduction Directory
          </h2>
          <p className="mt-2 text-sm text-[#8694A4] max-w-2xl">
            Every sovereign country and territory indexed directly from cartographic polygon vectors. Select any entry to open its dedicated introduction page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by region"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="bg-[#0C1117] border border-[#E6ECF2]/16 px-3 py-2 text-xs font-serif text-[#E6ECF2] rounded-sm focus:outline-none focus:border-[#E5A038]"
          >
            {WORLD_REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <label className="relative w-60">
            <Search className="w-3.5 h-3.5 text-[#6C7A8B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find any country..."
              className="w-full bg-[#0C1117] border border-[#E6ECF2]/16 focus:border-[#E5A038] pl-8 pr-3 py-2 text-xs text-[#E6ECF2] placeholder:text-[#5A6777] rounded-sm focus:outline-none"
            />
          </label>
        </div>
      </div>

      <p className="text-xs font-mono-tabular text-[#6C7A8B]">
        Showing {filtered.length} of {countries.length} introduction pages
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {filtered.map((country) => (
          <button
            key={country.id}
            type="button"
            onClick={() => {
              setSelectedId(country.id);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="group p-4 bg-[#0A0E14] border border-[#E6ECF2]/10 hover:border-[#E5A038]/60 rounded-sm text-left transition-colors flex flex-col cursor-pointer"
          >
            <div className="h-24 w-full flex items-center justify-center mb-3 bg-[#06090D] rounded-sm border border-[#E6ECF2]/6">
              <svg viewBox="0 0 240 160" className="w-full h-full p-2">
                <path
                  d={country.silhouettePath}
                  fill="rgba(229, 160, 56, 0.20)"
                  stroke="#E5A038"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                  className="group-hover:fill-[rgba(229,160,56,0.38)] transition-colors"
                />
              </svg>
            </div>
            <p className="text-[10px] font-mono-tabular text-[#6C7A8B] truncate">
              {country.region}
            </p>
            <h3 className="mt-0.5 font-display text-xl text-[#E6ECF2] group-hover:text-[#E5A038] transition-colors truncate">
              {country.name}
            </h3>
            <p className="mt-1 text-[11px] font-mono-tabular text-[#8694A4]">
              {Math.abs(country.lat).toFixed(1)}°{country.lat >= 0 ? 'N' : 'S'} ·{' '}
              {Math.abs(country.lng).toFixed(1)}°{country.lng >= 0 ? 'E' : 'W'}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
};
