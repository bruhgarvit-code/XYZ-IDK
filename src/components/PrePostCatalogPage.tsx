import React, { useState } from 'react';
import { Globe2 } from 'lucide-react';
import { PRE_POST_EVENTS } from '../data/surveillanceAndSat';

interface PrePostCatalogPageProps {
  onLocateCoords: (lat: number, lng: number, label: string) => void;
}

export const PrePostCatalogPage: React.FC<PrePostCatalogPageProps> = ({ onLocateCoords }) => {
  const [selectedId, setSelectedId] = useState(PRE_POST_EVENTS[0].id);
  const [slider, setSlider] = useState(50);

  const active = PRE_POST_EVENTS.find((item) => item.id === selectedId) ?? PRE_POST_EVENTS[0];

  return (
    <div className="space-y-10 animate-fade-up">
      <div className="pb-6 border-b border-[#E6ECF2]/10">
        <p className="text-xs font-mono-tabular text-[#E5A038]">
          Temporal Comparison Archive
        </p>
        <h2 className="mt-2 font-display text-4xl font-semibold text-[#E6ECF2]">
          Pre &amp; Post Events Catalogue
        </h2>
        <p className="mt-2 text-sm text-[#8694A4] max-w-2xl">
          Drag the comparison divider across any orbital or ground frame to contrast baseline conditions before an event against post-event shifts.
        </p>
      </div>

      {/* Featured Interactive Before / After Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-3">
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-sm border border-[#E6ECF2]/14 select-none bg-[#0A0E14]">
            {/* Post-Event Full Base Layer */}
            <img
              src={active.postImage}
              alt={`${active.title} post-event`}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
              style={{ filter: active.postFilter }}
            />

            {/* Pre-Event Clipped Layer */}
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - slider}% 0 0)` }}
            >
              <img
                src={active.preImage}
                alt={`${active.title} pre-event`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                style={{ filter: active.preFilter }}
              />
            </div>

            {/* Vertical hairline divider */}
            <div
              className="absolute inset-y-0 w-px bg-[#E6ECF2] shadow-xl pointer-events-none"
              style={{ left: `${slider}%` }}
            >
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-[#0A0E14] border border-[#E5A038] flex items-center justify-center text-[10px] font-mono-tabular text-[#E6ECF2]">
                ↔
              </div>
            </div>

            {/* Crisp Corner Date Stamps */}
            <div className="absolute top-3 left-3 px-2.5 py-1 bg-[#05070A]/82 text-[11px] font-mono-tabular text-[#E6ECF2] rounded-sm border border-[#E6ECF2]/12">
              PRE · {active.preDate}
            </div>
            <div className="absolute top-3 right-3 px-2.5 py-1 bg-[#05070A]/82 text-[11px] font-mono-tabular text-[#E5A038] rounded-sm border border-[#E5A038]/40">
              POST · {active.postDate}
            </div>

            {/* Accessible full-surface range control */}
            <input
              type="range"
              min={4}
              max={96}
              value={slider}
              onChange={(e) => setSlider(Number(e.target.value))}
              aria-label="Compare pre-event and post-event imagery"
              className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
            />
          </div>

          <div className="flex items-center justify-between text-xs font-mono-tabular text-[#8694A4]">
            <span>Left: {active.preLabel}</span>
            <span>Drag horizontally to compare</span>
            <span>Right: {active.postLabel}</span>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div>
            <p className="text-xs font-mono-tabular text-[#E5A038]">
              {active.category} · {active.country}
            </p>
            <h3 className="mt-2 font-display text-3xl text-[#E6ECF2] leading-tight">
              {active.title}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-[#A5B2C1]">{active.summary}</p>
          </div>

          <div className="py-4 border-y border-[#E6ECF2]/10">
            <p className="text-xs font-mono-tabular text-[#6C7A8B]">{active.deltaMetricLabel}</p>
            <p className="mt-1 font-display text-4xl text-[#E5A038] tabular-nums">
              {active.deltaMetricValue}
            </p>
          </div>

          <ul className="space-y-2 text-sm text-[#C2CDD9]">
            {active.observations.map((obs) => (
              <li key={obs} className="leading-relaxed border-b border-[#E6ECF2]/6 pb-2 last:border-b-0">
                {obs}
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => onLocateCoords(active.lat, active.lng, active.title)}
            className="w-full py-3 bg-[#0F151E] border border-[#E6ECF2]/18 hover:border-[#E5A038] text-xs font-display tracking-wider uppercase text-[#E6ECF2] rounded-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Globe2 className="w-4 h-4 text-[#E5A038]" />
            Locate on 3D Globe
          </button>
        </div>
      </div>

      {/* Catalogue Selector Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 pt-6 border-t border-[#E6ECF2]/10">
        {PRE_POST_EVENTS.map((item) => {
          const isSelected = item.id === active.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSelectedId(item.id);
                setSlider(50);
              }}
              className={`p-4 text-left border rounded-sm transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#131A24] border-[#E5A038]'
                  : 'bg-[#0A0E14] border-[#E6ECF2]/10 hover:border-[#E6ECF2]/30'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#8694A4]">
                <span>{item.category}</span>
                <span className="text-[#E5A038]">{item.deltaMetricValue}</span>
              </div>
              <h4 className="mt-1.5 font-display text-xl text-[#E6ECF2] leading-tight">
                {item.title}
              </h4>
              <p className="mt-1 text-xs text-[#6C7A8B]">{item.location} · {item.country}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
};
