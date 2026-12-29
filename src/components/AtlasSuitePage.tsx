import React, { useEffect, useState } from 'react';
import { BookOpen, Columns2, Map } from 'lucide-react';
import { GlobalEvent } from '../types';
import { CountryDirectoryPage } from './CountryDirectoryPage';
import { PrePostCatalogPage } from './PrePostCatalogPage';
import { GeographyCatalogPage } from './GeographyCatalogPage';

export type AtlasTab = 'countries' | 'prepost' | 'geography';

interface AtlasSuitePageProps {
  initialTab?: AtlasTab;
  initialCountryName?: string | null;
  events: GlobalEvent[];
  onLocateCoords: (lat: number, lng: number, label: string, highlightCountry?: string) => void;
}

export const AtlasSuitePage: React.FC<AtlasSuitePageProps> = ({
  initialTab = 'countries',
  initialCountryName = null,
  events,
  onLocateCoords,
}) => {
  const [tab, setTab] = useState<AtlasTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="min-h-screen bg-[#05070A] animate-fade-up">
      <div className="max-w-[1360px] mx-auto px-6 md:px-10 py-10 md:py-14 space-y-10">
        <header className="pb-6 border-b border-[#E6ECF2]/12 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <p className="text-xs font-mono-tabular text-[#E5A038] tracking-[0.08em]">
              Reference Archive &amp; Gazetteers
            </p>
            <h1 className="mt-2 font-display font-bold text-5xl md:text-6xl leading-[0.95] text-[#E6ECF2]">
              World Atlas &amp; Catalogues
            </h1>
            <p className="mt-2.5 text-sm text-[#8694A4] max-w-2xl">
              Explore dedicated introduction pages for all 177 countries, before-and-after event comparisons, and an encyclopedic catalogue of highways, expressways, roads, cities, oceans, villages, and lakes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTab('countries')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-display tracking-wider uppercase rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'countries'
                  ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-semibold'
                  : 'border-[#E6ECF2]/16 text-[#A5B2C1] hover:border-[#E6ECF2]/35'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              177 Countries
            </button>
            <button
              type="button"
              onClick={() => setTab('prepost')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-display tracking-wider uppercase rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'prepost'
                  ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-semibold'
                  : 'border-[#E6ECF2]/16 text-[#A5B2C1] hover:border-[#E6ECF2]/35'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              Pre &amp; Post Events
            </button>
            <button
              type="button"
              onClick={() => setTab('geography')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-display tracking-wider uppercase rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'geography'
                  ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-semibold'
                  : 'border-[#E6ECF2]/16 text-[#A5B2C1] hover:border-[#E6ECF2]/35'
              }`}
            >
              <Map className="w-3.5 h-3.5" />
              World Geography
            </button>
          </div>
        </header>

        {tab === 'countries' && (
          <CountryDirectoryPage
            events={events}
            initialCountryName={initialCountryName}
            onLocateCountry={(name, lat, lng) => onLocateCoords(lat, lng, name, name)}
          />
        )}

        {tab === 'prepost' && (
          <PrePostCatalogPage onLocateCoords={(lat, lng, label) => onLocateCoords(lat, lng, label)} />
        )}

        {tab === 'geography' && (
          <GeographyCatalogPage onLocateCoords={(lat, lng, label) => onLocateCoords(lat, lng, label)} />
        )}
      </div>
    </div>
  );
};
