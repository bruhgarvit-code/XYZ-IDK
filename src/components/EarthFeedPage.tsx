import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import { EventCategory, GlobalEvent } from '../types';
import { EVENT_LAYERS, LAYER_MAP } from '../data/events';

interface EarthFeedPageProps {
  events: GlobalEvent[];
  onLocateEvent: (evt: GlobalEvent) => void;
  onOpenSurveillance: () => void;
  onOpenCountries: () => void;
}

export const EarthFeedPage: React.FC<EarthFeedPageProps> = ({
  events,
  onLocateEvent,
  onOpenSurveillance,
  onOpenCountries,
}) => {
  const [category, setCategory] = useState<EventCategory | 'all'>('all');
  const [severity, setSeverity] = useState<'all' | 'Priority' | 'Elevated' | 'Advisory'>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(events[0]?.id ?? null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      if (category !== 'all' && e.category !== category) return false;
      if (severity !== 'all' && e.severity !== severity) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.country.toLowerCase().includes(q) ||
        e.region.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q)
      );
    });
  }, [events, category, severity, query]);

  const countsByCat = useMemo(() => {
    const map: Record<string, number> = {};
    for (const l of EVENT_LAYERS) map[l.id] = 0;
    for (const e of events) map[e.category] = (map[e.category] ?? 0) + 1;
    return map;
  }, [events]);

  const priorityCount = events.filter((e) => e.severity === 'Priority').length;
  const elevatedCount = events.filter((e) => e.severity === 'Elevated').length;

  return (
    <div className="min-h-screen bg-[#05070A] animate-fade-up">
      <div className="max-w-[1320px] mx-auto px-6 md:px-10 py-12 md:py-16">
        {/* Clean Editorial Masthead */}
        <header className="pb-10 border-b border-[#E6ECF2]/12 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-2xl">
            <p className="text-xs font-mono-tabular text-[#E5A038] tracking-[0.08em]">
              Global Digest · Unified Earth Feed
            </p>
            <h1 className="mt-3 font-display font-bold text-[clamp(2.8rem,4.8vw,4.5rem)] leading-[0.95] text-[#E6ECF2]">
              Everything happening on and around Earth, on one quiet page.
            </h1>
            <p className="mt-4 text-[16px] leading-[1.68] text-[#A5B2C1]">
              A single structured ledger spanning geopolitics, climate, maritime corridors, energy grids, tectonic stations, and orbital airspace—offline-cached and cross-linked directly to the 3D globe.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenSurveillance}
              className="px-4 py-2.5 bg-[#0F151E] border border-[#E6ECF2]/18 hover:border-[#E5A038] text-xs font-display tracking-wider uppercase text-[#E6ECF2] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Open 24/7 CCTV Globe
            </button>
            <button
              type="button"
              onClick={onOpenCountries}
              className="px-4 py-2.5 bg-[#E5A038] hover:bg-[#F2B455] text-xs font-display font-semibold tracking-wider uppercase text-[#05070A] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Browse 177 Countries
            </button>
          </div>
        </header>

        {/* Quiet Quantitative Overview Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-8 border-b border-[#E6ECF2]/10">
          <div>
            <p className="text-xs font-mono-tabular text-[#8694A4]">Active Reports</p>
            <p className="mt-1 font-display text-4xl text-[#E6ECF2] tabular-nums">{events.length}</p>
          </div>
          <div>
            <p className="text-xs font-mono-tabular text-[#8694A4]">Priority Advisories</p>
            <p className="mt-1 font-display text-4xl text-[#E5A038] tabular-nums">{priorityCount}</p>
          </div>
          <div>
            <p className="text-xs font-mono-tabular text-[#8694A4]">Elevated Watch</p>
            <p className="mt-1 font-display text-4xl text-[#EC7E70] tabular-nums">{elevatedCount}</p>
          </div>
          <div>
            <p className="text-xs font-mono-tabular text-[#8694A4]">Domains Monitored</p>
            <p className="mt-1 font-display text-4xl text-[#E6ECF2] tabular-nums">{EVENT_LAYERS.length}</p>
          </div>
        </div>

        {/* Category Composition Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 py-8 border-b border-[#E6ECF2]/10">
          {EVENT_LAYERS.map((layer) => {
            const active = category === layer.id;
            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => setCategory(active ? 'all' : layer.id)}
                className={`p-4 text-left border rounded-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#121820] border-[#E5A038]'
                    : 'bg-[#0A0E14] border-[#E6ECF2]/10 hover:border-[#E6ECF2]/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: layer.color }}
                  />
                  <span className="font-mono-tabular text-xs text-[#8694A4]">
                    {countsByCat[layer.id]}
                  </span>
                </div>
                <p className="mt-3 font-display text-lg text-[#E6ECF2] leading-tight">
                  {layer.shortLabel}
                </p>
                <p className="mt-1 text-[11px] text-[#6C7A8B] line-clamp-2">{layer.description}</p>
              </button>
            );
          })}
        </div>

        {/* Filter & Search Bar */}
        <div className="py-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E6ECF2]/10">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'Priority', 'Elevated', 'Advisory'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverity(sev)}
                className={`px-3 py-1.5 text-xs font-display tracking-wide rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                  severity === sev
                    ? 'bg-[#131A24] border-[#E5A038] text-[#E6ECF2]'
                    : 'border-[#E6ECF2]/12 text-[#8694A4] hover:text-[#E6ECF2]'
                }`}
              >
                {sev === 'all' ? 'All Severities' : sev}
              </button>
            ))}
            {category !== 'all' && (
              <button
                type="button"
                onClick={() => setCategory('all')}
                className="px-3 py-1.5 text-xs font-mono-tabular text-[#E5A038] hover:text-[#E6ECF2] cursor-pointer"
              >
                Clear category
              </button>
            )}
          </div>

          <label className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#6C7A8B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country, region, event..."
              className="w-full bg-[#0C1117] border border-[#E6ECF2]/14 focus:border-[#E5A038] pl-9 pr-3.5 py-2 text-sm text-[#E6ECF2] placeholder:text-[#5A6777] rounded-sm focus:outline-none"
            />
          </label>
        </div>

        {/* Unified Briefing List */}
        <div className="divide-y divide-[#E6ECF2]/10">
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-[#8694A4]">
              No global events match the current filter selection.
            </div>
          ) : (
            filtered.map((evt) => {
              const layer = LAYER_MAP[evt.category];
              const isOpen = expandedId === evt.id;
              return (
                <article key={evt.id} className="py-6">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : evt.id)}
                      className="flex-1 text-left cursor-pointer group"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-[#8694A4]">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: layer.color }}
                        />
                        <span className="text-[#E6ECF2]">{layer.label}</span>
                        <span aria-hidden="true">·</span>
                        <span>{evt.severity}</span>
                        <span aria-hidden="true">·</span>
                        <span>{evt.country}</span>
                        <span aria-hidden="true">·</span>
                        <span>{evt.timestamp}</span>
                      </div>
                      <h2 className="mt-2 font-display text-3xl font-medium text-[#E6ECF2] group-hover:text-[#E5A038] transition-colors leading-tight">
                        {evt.title}
                      </h2>
                      <p className="mt-2 text-[15px] leading-relaxed text-[#A5B2C1] max-w-3xl">
                        {evt.summary}
                      </p>
                    </button>

                    <div className="flex lg:flex-col items-center lg:items-end justify-between gap-3 shrink-0 lg:min-w-[180px]">
                      <div className="lg:text-right">
                        <p className="text-[11px] font-mono-tabular text-[#6C7A8B]">
                          {evt.metricLabel}
                        </p>
                        <p className="font-display text-2xl text-[#E5A038] tabular-nums">
                          {evt.metricValue}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onLocateEvent(evt)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E6ECF2]/16 hover:border-[#E5A038] text-xs font-mono-tabular text-[#E6ECF2] hover:text-[#E5A038] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Locate on Globe
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="mt-5 pt-4 border-t border-[#E6ECF2]/8 grid grid-cols-1 lg:grid-cols-12 gap-6 text-sm">
                      <div className="lg:col-span-8 leading-relaxed text-[#C2CDD9]">
                        {evt.analysis}
                      </div>
                      <div className="lg:col-span-4 space-y-1.5 font-mono-tabular text-xs text-[#8694A4]">
                        <div>
                          Region: <span className="text-[#E6ECF2]">{evt.region}</span>
                        </div>
                        <div>
                          Coordinates: <span className="text-[#E6ECF2]">{evt.coordinatesLabel}</span>
                        </div>
                        <div>
                          Updated: <span className="text-[#E6ECF2]">{evt.updatedAgo}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
