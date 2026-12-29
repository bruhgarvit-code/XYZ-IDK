import React from 'react';
import { X, ArrowUpRight, MapPin, Map as MapIcon, Car } from 'lucide-react';
import { CountryProfile, EventCategory, GlobalEvent, Product } from '../types';
import { LAYER_MAP } from '../data/events';
import { formatCurrency } from '../data/products';
import { StudioProductVisual } from './StudioProductVisual';
import { SeismicWaveformMonitor } from './SeismicWaveformMonitor';

interface LocationDossierProps {
  selectedEvent: GlobalEvent | null;
  selectedCountry: CountryProfile | null;
  allEvents: GlobalEvent[];
  products: Product[];
  onClose: () => void;
  onSelectEvent: (evt: GlobalEvent) => void;
  onOpenProduct: (product: Product) => void;
  onOpen2DMap?: (coords: { lat: number; lng: number; zoom: number; label: string }) => void;
  onOpenStreetView?: (coords: { lat: number; lng: number; label: string }) => void;
}

export const LocationDossier: React.FC<LocationDossierProps> = ({
  selectedEvent,
  selectedCountry,
  allEvents,
  products,
  onClose,
  onSelectEvent,
  onOpenProduct,
  onOpen2DMap,
  onOpenStreetView,
}) => {
  if (!selectedEvent && !selectedCountry) return null;

  const countryEvents = selectedCountry
    ? allEvents.filter((e) => e.countryCode === selectedCountry.code)
    : [];

  const relatedProduct = selectedEvent
    ? products.find((p) => p.id === selectedEvent.relatedProductId) ?? null
    : null;

  return (
    <aside
      aria-label="Location briefing"
      className="fixed inset-y-0 right-0 z-40 w-full max-w-[420px] bg-[#0A0E14] border-l border-[#E6ECF2]/12 shadow-2xl flex flex-col animate-drawer-in"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6ECF2]/10">
        <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#8694A4]">
          <MapPin className="w-3.5 h-3.5 text-[#E5A038]" />
          <span>
            {selectedEvent ? selectedEvent.coordinatesLabel : selectedCountry?.region}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close briefing"
          className="p-2 -mr-2 text-[#8694A4] hover:text-[#E6ECF2] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        {selectedEvent ? (
          <>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-[#8694A4]">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: LAYER_MAP[selectedEvent.category].color }}
                />
                <span className="text-[#E6ECF2]">
                  {LAYER_MAP[selectedEvent.category].label}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedEvent.severity}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedEvent.updatedAgo}</span>
              </div>

              <h3 className="mt-3 font-display text-3xl font-semibold leading-[1.06] tracking-tight text-[#E6ECF2]">
                {selectedEvent.title}
              </h3>

              <p className="mt-1.5 text-sm text-[#8694A4]">
                {selectedEvent.country} · {selectedEvent.region}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 py-4 border-y border-[#E6ECF2]/10">
              <div>
                <p className="text-xs font-mono-tabular text-[#8694A4]">
                  {selectedEvent.metricLabel}
                </p>
                <p className="mt-1 font-display text-2xl text-[#E5A038] tabular-nums">
                  {selectedEvent.metricValue}
                </p>
              </div>
              <div>
                <p className="text-xs font-mono-tabular text-[#8694A4]">Last Logged</p>
                <p className="mt-1 text-sm font-mono-tabular text-[#E6ECF2]">
                  {selectedEvent.timestamp}
                </p>
              </div>
            </div>

            <div className="space-y-3 text-[15px] leading-relaxed text-[#C2CDD9]">
              <p className="font-medium text-[#E6ECF2]">{selectedEvent.summary}</p>
              <p>{selectedEvent.analysis}</p>
            </div>

            {(onOpen2DMap || onOpenStreetView) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onOpen2DMap && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpen2DMap({
                        lat: selectedEvent.lat,
                        lng: selectedEvent.lng,
                        zoom: 12,
                        label: `${selectedEvent.country} — ${selectedEvent.title}`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <MapIcon className="w-3.5 h-3.5" />
                    Open 2D Map
                  </button>
                )}
                {onOpenStreetView && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenStreetView({
                        lat: selectedEvent.lat,
                        lng: selectedEvent.lng,
                        label: selectedEvent.country,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#E5A038]/50 text-[#E5A038] hover:bg-[#E5A038]/10 font-mono-tabular text-[11px] uppercase tracking-wider cursor-pointer"
                  >
                    <Car className="w-3.5 h-3.5" />
                    Street View
                  </button>
                )}
              </div>
            )}

            {selectedEvent.category === EventCategory.Seismic && (
              <SeismicWaveformMonitor event={selectedEvent} />
            )}

            {relatedProduct && (
              <div className="pt-5 border-t border-[#E6ECF2]/10">
                <p className="text-xs font-mono-tabular text-[#8694A4] mb-3">
                  Recommended Field Instrument
                </p>
                <button
                  type="button"
                  onClick={() => onOpenProduct(relatedProduct)}
                  className="group w-full flex items-center gap-4 p-3 bg-[#0F151E] border border-[#E6ECF2]/10 hover:border-[#E5A038]/50 transition-colors rounded-sm text-left cursor-pointer"
                >
                  <StudioProductVisual
                    product={relatedProduct}
                    className="w-24 h-18 rounded-sm shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-lg text-[#E6ECF2] leading-tight truncate">
                      {relatedProduct.name}
                    </p>
                    <p className="text-xs text-[#8694A4] truncate mt-0.5">
                      {relatedProduct.subtitle}
                    </p>
                    <p className="mt-1.5 text-sm font-mono-tabular text-[#E5A038] flex items-center gap-1">
                      {formatCurrency(relatedProduct.price)}
                      <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </p>
                  </div>
                </button>
              </div>
            )}
          </>
        ) : (
          selectedCountry && (
            <>
              <div>
                <p className="text-xs font-mono-tabular text-[#8694A4]">
                  Country Briefing · {selectedCountry.code}
                </p>
                <h3 className="mt-2 font-display text-4xl font-semibold leading-none tracking-tight text-[#E6ECF2]">
                  {selectedCountry.name}
                </h3>
                <p className="mt-2 text-sm text-[#8694A4]">
                  Capital: {selectedCountry.capital} · {selectedCountry.timezone}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 py-4 border-y border-[#E6ECF2]/10">
                <div>
                  <p className="text-xs font-mono-tabular text-[#8694A4]">Population</p>
                  <p className="mt-1 font-display text-2xl text-[#E6ECF2] tabular-nums">
                    {selectedCountry.population}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-mono-tabular text-[#8694A4]">Active Events</p>
                  <p className="mt-1 font-display text-2xl text-[#E5A038] tabular-nums">
                    {countryEvents.length}
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-[15px] leading-relaxed text-[#C2CDD9]">
                <p>{selectedCountry.briefing}</p>
                <p className="text-sm text-[#8694A4]">
                  Primary focus: <span className="text-[#E6ECF2]">{selectedCountry.keyFocus}</span>
                </p>
              </div>

              {(onOpen2DMap || onOpenStreetView) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {onOpen2DMap && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpen2DMap({
                          lat: selectedCountry.lat,
                          lng: selectedCountry.lng,
                          zoom: 6,
                          label: `${selectedCountry.capital}, ${selectedCountry.name}`,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                      <MapIcon className="w-3.5 h-3.5" />
                      Explore in 2D Map
                    </button>
                  )}
                  {onOpenStreetView && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenStreetView({
                          lat: selectedCountry.lat,
                          lng: selectedCountry.lng,
                          label: selectedCountry.capital,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#E5A038]/50 text-[#E5A038] hover:bg-[#E5A038]/10 font-mono-tabular text-[11px] uppercase tracking-wider cursor-pointer"
                    >
                      <Car className="w-3.5 h-3.5" />
                      Street View
                    </button>
                  )}
                </div>
              )}

              <div className="pt-4 border-t border-[#E6ECF2]/10 space-y-2.5">
                <p className="text-xs font-mono-tabular text-[#8694A4]">
                  Observed Activity in {selectedCountry.name}
                </p>
                {countryEvents.length > 0 ? (
                  countryEvents.map((evt) => (
                    <button
                      key={evt.id}
                      type="button"
                      onClick={() => onSelectEvent(evt)}
                      className="w-full p-3 bg-[#0F151E] border border-[#E6ECF2]/10 hover:border-[#E5A038]/50 transition-colors rounded-sm text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#8694A4]">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: LAYER_MAP[evt.category].color }}
                        />
                        <span>{LAYER_MAP[evt.category].shortLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{evt.updatedAgo}</span>
                      </div>
                      <p className="mt-1.5 font-display text-lg text-[#E6ECF2] leading-tight">
                        {evt.title}
                      </p>
                    </button>
                  ))
                ) : (
                  <p className="text-sm text-[#8694A4]">
                    No active advisories logged in this region for the current cycle.
                  </p>
                )}
              </div>
            </>
          )
        )}
      </div>
    </aside>
  );
};
