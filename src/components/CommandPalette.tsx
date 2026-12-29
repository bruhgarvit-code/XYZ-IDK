import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Camera,
  Crosshair,
  Eye,
  Globe2,
  ImagePlus,
  Loader2,
  Map as MapIcon,
  Play,
  Radio,
  Search,
  Sparkles,
  Sun,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import { CountryProfile, GlobalEvent } from '../types';
import { LAYER_MAP } from '../data/events';
import { OrbitalCraftMeta } from '../utils/earthAssemblies';
import { PlanetId, SOLAR_WORLDS } from '../data/solarSystem';

export type VisionMode = 0 | 1 | 2 | 3;

export const VISION_MODE_META: Array<{
  id: VisionMode;
  label: string;
  short: string;
  code: string;
  color: string;
  desc: string;
}> = [
  { id: 0, label: 'Normal Optical', short: 'OPT', code: 'EO-1', color: '#E6ECF2', desc: 'True-color NASA orbital feed' },
  { id: 1, label: 'Thermal Infrared', short: 'IR', code: 'LWIR', color: '#F28B3C', desc: 'Surface heat & anomaly ramp' },
  { id: 2, label: 'Night Vision', short: 'NVG', code: 'PHOS', color: '#E5A038', desc: 'Low-light amber phosphor intensifier' },
  { id: 3, label: 'Radar SAR', short: 'SAR', code: 'X-BND', color: '#E5A038', desc: 'Coastlines & live sweep beam' },
];

interface PaletteItem {
  id: string;
  group: 'Actions' | 'Solar System' | 'Vision Modes' | 'Spacecraft' | 'Active Events' | 'Nations';
  label: string;
  sub: string;
  badge?: string;
  accent?: string;
  keywords: string;
  run: () => void;
}

interface SemanticMatch {
  id: string;
  refId: string;
  kind: 'event' | 'product' | 'world' | 'country';
  title: string;
  subtitle: string;
  meta: string;
  lat?: number;
  lng?: number;
  accent?: string;
  score: number;
}

interface AttachedMedia {
  name: string;
  mimeType: string;
  data: string;
  previewUrl?: string;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  events: GlobalEvent[];
  countries: CountryProfile[];
  craft: OrbitalCraftMeta[];
  visionMode: VisionMode;
  tourActive: boolean;
  onSelectEvent: (evt: GlobalEvent) => void;
  onSelectCountry: (country: CountryProfile) => void;
  onTrackCraft: (craftId: string) => void;
  onSetVisionMode: (mode: VisionMode) => void;
  onToggleTour: () => void;
  onOpen2DMap: () => void;
  onResetView: () => void;
  onOpenPlanet: (planetId: PlanetId) => void;
  onOpenProduct?: (productId: string) => void;
  onNavigate: (
    view: 'home' | 'earth-feed' | 'surveillance' | 'atlas' | 'store' | 'solar-live' | 'solar-feed' | 'solar-sat' | 'planets'
  ) => void;
}

const MATCH_KINDS: Array<{ id: 'all' | SemanticMatch['kind']; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'event', label: 'Events' },
  { id: 'product', label: 'Instruments' },
  { id: 'world', label: 'Worlds' },
  { id: 'country', label: 'Nations' },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  events,
  countries,
  craft,
  visionMode,
  tourActive,
  onSelectEvent,
  onSelectCountry,
  onTrackCraft,
  onSetVisionMode,
  onToggleTour,
  onOpen2DMap,
  onResetView,
  onOpenPlanet,
  onOpenProduct,
  onNavigate,
}) => {
  const [mode, setMode] = useState<'commands' | 'smart'>('commands');
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [kindFilter, setKindFilter] = useState<'all' | SemanticMatch['kind']>('all');
  const [attachedMedia, setAttachedMedia] = useState<AttachedMedia | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [matchResults, setMatchResults] = useState<SemanticMatch[] | null>(null);
  const [corpusSize, setCorpusSize] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIdx(0);
      setMatchError(null);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    return () => {
      if (attachedMedia?.previewUrl) URL.revokeObjectURL(attachedMedia.previewUrl);
    };
  }, [attachedMedia, isOpen]);

  const handleAttachFile = (file: File | null, expectedPrefix: 'image/' | 'audio/') => {
    if (!file) return;
    if (!file.type.startsWith(expectedPrefix)) {
      setMatchError(`Please select a valid ${expectedPrefix === 'image/' ? 'image' : 'audio'} file.`);
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setMatchError('File exceeds the 6 MB upload limit for multimodal matching.');
      return;
    }
    setMatchError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : '';
      if (!base64) {
        setMatchError('Unable to read the selected file.');
        return;
      }
      if (attachedMedia?.previewUrl) URL.revokeObjectURL(attachedMedia.previewUrl);
      setAttachedMedia({
        name: file.name,
        mimeType: file.type,
        data: base64,
        previewUrl: expectedPrefix === 'image/' ? URL.createObjectURL(file) : undefined,
      });
      setMode('smart');
    };
    reader.onerror = () => setMatchError('Failed to read attached file.');
    reader.readAsDataURL(file);
  };

  const clearMedia = () => {
    if (attachedMedia?.previewUrl) URL.revokeObjectURL(attachedMedia.previewUrl);
    setAttachedMedia(null);
  };

  const runSmartMatch = async (
    overrideKind?: 'all' | SemanticMatch['kind'],
    overrideQuery?: string
  ) => {
    const targetKind = overrideKind ?? kindFilter;
    const trimmed = (overrideQuery ?? query).trim();
    if (!trimmed && !attachedMedia) {
      setMatchError('Enter a natural-language query or attach an image or audio clip.');
      return;
    }

    setMatchLoading(true);
    setMatchError(null);
    setActiveIdx(0);

    try {
      const resp = await fetch('/api/embed/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          kind: targetKind,
          limit: 12,
          ...(attachedMedia
            ? { media: { data: attachedMedia.data, mimeType: attachedMedia.mimeType } }
            : {}),
        }),
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        error?: string;
        corpusSize?: number;
        matches?: SemanticMatch[];
      };
      if (!resp.ok) {
        throw new Error(payload.error || `Matching request failed (${resp.status}).`);
      }
      setMatchResults(payload.matches ?? []);
      setCorpusSize(payload.corpusSize ?? null);
    } catch (err) {
      setMatchResults(null);
      setMatchError(err instanceof Error ? err.message : 'Unable to reach matching service.');
    } finally {
      setMatchLoading(false);
    }
  };

  const openMatch = (m: SemanticMatch) => {
    if (m.kind === 'event') {
      const evt = events.find((e) => e.id === m.refId);
      if (evt) onSelectEvent(evt);
    } else if (m.kind === 'country') {
      const c = countries.find((cty) => cty.code === m.refId);
      if (c) onSelectCountry(c);
    } else if (m.kind === 'world') {
      onOpenPlanet(m.refId as PlanetId);
    } else if (m.kind === 'product') {
      if (onOpenProduct) onOpenProduct(m.refId);
      else onNavigate('store');
    }
    onClose();
  };

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [
      {
        id: 'act-tour',
        group: 'Actions',
        label: tourActive ? 'Stop Flyover Tour' : 'Start Global Flyover Tour',
        sub: 'Auto-orbit across 8 strategic hotspots',
        badge: 'T',
        accent: '#E5A038',
        keywords: 'tour flyover hotspots cinema auto patrol',
        run: onToggleTour,
      },
      {
        id: 'act-2d',
        group: 'Actions',
        label: 'Drop to 2D Google Maps & Street View',
        sub: 'Switch from orbit to sharp street imagery',
        badge: 'M',
        accent: '#E5A038',
        keywords: '2d google maps street view zoom descend',
        run: onOpen2DMap,
      },
      {
        id: 'act-reset',
        group: 'Actions',
        label: 'Reset Orbital View',
        sub: 'Unlock target & return to global altitude',
        badge: 'R',
        accent: '#9AA7B6',
        keywords: 'reset home orbit unlock center',
        run: onResetView,
      },
      {
        id: 'nav-feed',
        group: 'Actions',
        label: 'Open Earth Feed Ledger',
        sub: 'Full briefing index across 6 disciplines',
        keywords: 'earth feed ledger briefing news events',
        run: () => onNavigate('earth-feed'),
      },
      {
        id: 'nav-cctv',
        group: 'Actions',
        label: 'Open Live 24/7 CCTV & NOAA Satellites',
        sub: 'Verified public DOT cameras & GOES feeds',
        keywords: 'cctv cameras live traffic noaa goes satellite',
        run: () => onNavigate('surveillance'),
      },
      {
        id: 'nav-atlas',
        group: 'Actions',
        label: 'Open World Atlas (177 Nations)',
        sub: 'Country intros, Pre/Post events & gazetteer',
        keywords: 'atlas countries pre post geography gazetteer',
        run: () => onNavigate('atlas'),
      },
      {
        id: 'nav-solar-live',
        group: 'Solar System',
        label: 'Live Solar System (3D Orrery)',
        sub: 'Interactive Sun, 8 planets, rings, belts & solar wind',
        badge: '3D',
        accent: '#F4A938',
        keywords: 'solar system orrery live sun planets asteroid kuiper 3d',
        run: () => onNavigate('solar-live'),
      },
      {
        id: 'nav-solar-sat',
        group: 'Solar System',
        label: 'Solar SAT (NASA SDO & NOAA SWPC)',
        sub: '5-band solar imagery, Kp index & solar wind charts',
        badge: 'SAT',
        accent: '#E5A038',
        keywords: 'solar sat sdo nasa noaa swpc kp wind flare corona',
        run: () => onNavigate('solar-sat'),
      },
      {
        id: 'nav-solar-feed',
        group: 'Solar System',
        label: 'Solar Feed (Space Weather Ledger)',
        sub: 'Live NOAA alerts, flares, CMEs & mission briefs',
        accent: '#E5A038',
        keywords: 'solar feed flares cme weather missions alerts',
        run: () => onNavigate('solar-feed'),
      },
      {
        id: 'nav-planets-gallery',
        group: 'Solar System',
        label: 'Planets Gallery (9 Worlds)',
        sub: 'Browse The Sun and all 8 planetary 3D pages',
        accent: '#5BB4E5',
        keywords: 'planets gallery catalog worlds sun mercury venus earth mars jupiter saturn uranus neptune',
        run: () => onNavigate('planets'),
      },
    ];

    for (const w of SOLAR_WORLDS) {
      items.push({
        id: `world-${w.id}`,
        group: 'Solar System',
        label: `World: ${w.name}`,
        sub: `${w.classification} · ${w.id === 'sun' ? 'G2V Star' : `${w.orbitAU.toFixed(2)} AU`}`,
        badge: w.id === 'sun' ? 'STAR' : `0${w.orderIndex}`,
        accent: w.accentHex,
        keywords: `planet world 3d ${w.name} ${w.classification} ${w.designation}`,
        run: () => onOpenPlanet(w.id),
      });
    }

    for (const vm of VISION_MODE_META) {
      items.push({
        id: `vm-${vm.id}`,
        group: 'Vision Modes',
        label: `Sensor: ${vm.label}`,
        sub: vm.desc,
        badge: visionMode === vm.id ? 'ON' : vm.short,
        accent: vm.color,
        keywords: `vision sensor shader mode ${vm.label} ${vm.short} ${vm.code} green thermal radar`,
        run: () => onSetVisionMode(vm.id),
      });
    }

    for (const c of craft) {
      items.push({
        id: `craft-${c.id}`,
        group: 'Spacecraft',
        label: `Lock On: ${c.name}`,
        sub: `${c.role} · ${c.altitudeKm} km · ${c.velocityKms.toFixed(2)} km/s`,
        badge: 'LOCK',
        accent: c.color,
        keywords: `track lock orbit satellite station ${c.name} ${c.role}`,
        run: () => onTrackCraft(c.id),
      });
    }

    for (const evt of events) {
      const layer = LAYER_MAP[evt.category];
      items.push({
        id: `evt-${evt.id}`,
        group: 'Active Events',
        label: evt.title,
        sub: `${evt.country} · ${evt.category} · ${evt.metricValue}`,
        badge: evt.severity === 'Priority' ? 'PRI' : evt.category.slice(0, 3).toUpperCase(),
        accent: layer.color,
        keywords: `${evt.title} ${evt.country} ${evt.category} ${evt.region} ${evt.summary}`,
        run: () => onSelectEvent(evt),
      });
    }

    for (const c of countries) {
      items.push({
        id: `cty-${c.code}`,
        group: 'Nations',
        label: c.name,
        sub: `${c.capital} · ${c.region} · ${c.population}`,
        badge: c.code,
        accent: '#E5A038',
        keywords: `${c.name} ${c.capital} ${c.region} ${c.code} country nation`,
        run: () => onSelectCountry(c),
      });
    }

    return items;
  }, [
    craft,
    countries,
    events,
    onNavigate,
    onOpen2DMap,
    onOpenPlanet,
    onResetView,
    onSelectCountry,
    onSelectEvent,
    onSetVisionMode,
    onToggleTour,
    onTrackCraft,
    tourActive,
    visionMode,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Show compact curated defaults first (actions, solar system highlights, modes, spacecraft, top events)
      return [
        ...allItems.filter((i) => i.group === 'Actions'),
        ...allItems.filter((i) => i.group === 'Solar System').slice(0, 6),
        ...allItems.filter((i) => i.group === 'Vision Modes'),
        ...allItems.filter((i) => i.group === 'Spacecraft'),
        ...allItems.filter((i) => i.group === 'Active Events').slice(0, 6),
      ];
    }
    const terms = q.split(/\s+/).filter(Boolean);
    return allItems
      .filter((item) => {
        const hay = `${item.label} ${item.sub} ${item.keywords}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .slice(0, 40);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
        return;
      }
      if (mode === 'smart') {
        const list = matchResults ?? [];
        if (ev.key === 'ArrowDown' && list.length > 0) {
          ev.preventDefault();
          setActiveIdx((i) => Math.min(list.length - 1, i + 1));
        } else if (ev.key === 'ArrowUp' && list.length > 0) {
          ev.preventDefault();
          setActiveIdx((i) => Math.max(0, i - 1));
        } else if (ev.key === 'Enter') {
          ev.preventDefault();
          if (list[activeIdx] && document.activeElement !== inputRef.current) {
            openMatch(list[activeIdx]);
          } else {
            void runSmartMatch();
          }
        }
        return;
      }
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (ev.key === 'Enter' && filtered[activeIdx]) {
        ev.preventDefault();
        filtered[activeIdx].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIdx, attachedMedia, filtered, isOpen, kindFilter, matchResults, mode, onClose, query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLButtonElement>(`[data-idx="${activeIdx}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  if (!isOpen) return null;

  const groupIcon = (group: PaletteItem['group']) => {
    switch (group) {
      case 'Actions':
        return Terminal;
      case 'Solar System':
        return Sun;
      case 'Vision Modes':
        return Eye;
      case 'Spacecraft':
        return Crosshair;
      case 'Active Events':
        return Radio;
      case 'Nations':
        return Globe2;
    }
  };

  const kindIcon = (kind: SemanticMatch['kind']) => {
    switch (kind) {
      case 'event':
        return Radio;
      case 'product':
        return Wrench;
      case 'world':
        return Sun;
      case 'country':
        return Globe2;
    }
  };

  let lastGroup: string | null = null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[9vh] px-4 bg-[#030507]/82"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Meridian Command Palette and Smart Match"
    >
      <div className="w-full max-w-[660px] bg-[#070B10]/96 border border-[#E6ECF2]/12 shadow-[0_28px_90px_rgba(0,0,0,0.88)] rounded-sm overflow-hidden animate-fade-up">
        {/* Segmented Mode Bar */}
        <div className="flex items-center justify-between px-4 border-b border-[#E6ECF2]/8 bg-[#05080C]">
          <div className="flex items-center gap-5" role="tablist" aria-label="Search mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'commands'}
              onClick={() => {
                setMode('commands');
                setActiveIdx(0);
                inputRef.current?.focus();
              }}
              className={`relative py-2.5 text-[11px] font-mono-tabular uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                mode === 'commands' ? 'text-[#E6ECF2]' : 'text-[#758394] hover:text-[#C2CDD9]'
              }`}
            >
              Commands
              {mode === 'commands' && (
                <span className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-[#E5A038]" />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'smart'}
              onClick={() => {
                setMode('smart');
                setActiveIdx(0);
                inputRef.current?.focus();
              }}
              className={`relative py-2.5 inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                mode === 'smart' ? 'text-[#E5A038]' : 'text-[#758394] hover:text-[#C2CDD9]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>Smart Match</span>
              {mode === 'smart' && (
                <span className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-[#E5A038]" />
              )}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <kbd className="hidden sm:inline-flex px-1.5 py-0.5 text-[10px] font-mono-tabular text-[#758394] border border-[#E6ECF2]/10">
              ESC
            </kbd>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close palette"
              className="p-1 text-[#758394] hover:text-[#E6ECF2] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Hidden Multimodal File Inputs */}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            handleAttachFile(e.target.files?.[0] ?? null, 'image/');
            e.target.value = '';
          }}
        />
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            handleAttachFile(e.target.files?.[0] ?? null, 'audio/');
            e.target.value = '';
          }}
        />

        {/* Hairline Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E6ECF2]/8 bg-[#090E14]">
          <Search className="w-4 h-4 text-[#E5A038] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              mode === 'smart'
                ? 'Describe a phenomenon, instrument, planet, or region...'
                : 'Jump to event, nation, spacecraft, sensor mode, or command...'
            }
            aria-label={mode === 'smart' ? 'Semantic match query' : 'Command search'}
            className="flex-1 bg-transparent text-sm font-mono-tabular text-[#E6ECF2] placeholder:text-[#5F6F82] focus:outline-none"
          />

          {mode === 'smart' && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                title="Match with an image"
                aria-label="Attach image for Smart Match"
                className="p-1.5 rounded-sm border border-[#E6ECF2]/12 text-[#9AA7B6] hover:text-[#E5A038] hover:border-[#E5A038]/45 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                title="Match with an audio clip"
                aria-label="Attach audio for Smart Match"
                className="p-1.5 rounded-sm border border-[#E6ECF2]/12 text-[#9AA7B6] hover:text-[#E5A038] hover:border-[#E5A038]/45 transition-colors cursor-pointer"
              >
                <AudioLines className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void runSmartMatch()}
                disabled={matchLoading}
                className="px-3 py-1.5 rounded-sm bg-[#E5A038] hover:bg-[#F2B455] disabled:opacity-50 text-[#05070A] text-[10px] font-mono-tabular font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
              >
                {matchLoading ? 'Matching' : 'Match'}
              </button>
            </div>
          )}
        </div>

        {/* Smart Match Filter & Attachment Strip */}
        {mode === 'smart' && (
          <div className="px-4 py-2.5 border-b border-[#E6ECF2]/8 bg-[#06090E] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {MATCH_KINDS.map((k) => {
                const active = kindFilter === k.id;
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      setKindFilter(k.id);
                      if (query.trim() || attachedMedia) void runSmartMatch(k.id);
                    }}
                    className={`px-2 py-0.5 text-[10px] font-mono-tabular uppercase tracking-[0.1em] border rounded-sm transition-colors cursor-pointer ${
                      active
                        ? 'border-[#E5A038]/55 text-[#E5A038] bg-[#E5A038]/10'
                        : 'border-[#E6ECF2]/10 text-[#758394] hover:text-[#C2CDD9]'
                    }`}
                  >
                    {k.label}
                  </button>
                );
              })}
            </div>

            {attachedMedia && (
              <div className="inline-flex items-center gap-2 pl-1.5 pr-2 py-0.5 rounded-sm bg-[#E5A038]/10 border border-[#E5A038]/35 text-[10px] font-mono-tabular text-[#E6ECF2] max-w-[230px]">
                {attachedMedia.previewUrl ? (
                  <img
                    src={attachedMedia.previewUrl}
                    alt=""
                    className="w-4 h-4 rounded-[2px] object-cover shrink-0"
                  />
                ) : (
                  <AudioLines className="w-3 h-3 text-[#E5A038] shrink-0" />
                )}
                <span className="truncate">{attachedMedia.name}</span>
                <button
                  type="button"
                  onClick={clearMedia}
                  aria-label="Remove attachment"
                  className="text-[#9AA7B6] hover:text-[#E6ECF2] cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Result List */}
        <div ref={listRef} className="max-h-[54vh] overflow-y-auto py-2">
          {mode === 'commands' ? (
            filtered.length === 0 ? (
              <div className="py-12 px-6 text-center">
                <Sparkles className="w-5 h-5 text-[#E5A038]/60 mx-auto mb-2" />
                <p className="font-mono-tabular text-xs text-[#758394]">
                  No commands match &ldquo;{query}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMode('smart');
                    void runSmartMatch();
                  }}
                  className="mt-3 px-3 py-1.5 border border-[#E5A038]/40 text-[#E5A038] hover:bg-[#E5A038]/10 text-[10px] font-mono-tabular uppercase tracking-[0.12em] rounded-sm cursor-pointer transition-colors"
                >
                  Try Smart Match instead
                </button>
              </div>
            ) : (
              filtered.map((item, idx) => {
                const showHeader = item.group !== lastGroup;
                lastGroup = item.group;
                const Icon = groupIcon(item.group);
                const selected = idx === activeIdx;
                return (
                  <React.Fragment key={item.id}>
                    {showHeader && (
                      <div className="px-4 pt-3 pb-1.5 text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-[#E5A038]/80 flex items-center gap-1.5">
                        <Icon className="w-3 h-3" />
                        <span>{item.group}</span>
                      </div>
                    )}
                    <button
                      type="button"
                      data-idx={idx}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => {
                        item.run();
                        onClose();
                      }}
                      className={`w-full px-4 py-2.5 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#E5A038]/10 border-l-2 border-[#E5A038] pl-[14px]'
                          : 'border-l-2 border-transparent hover:bg-[#101822]/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-mono-tabular text-[#E6ECF2] truncate flex items-center gap-2">
                          <span
                            className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.accent ?? '#E5A038' }}
                          />
                          <span className="truncate">{item.label}</span>
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[#758394] truncate pl-3.5 mt-0.5">
                          {item.sub}
                        </div>
                      </div>
                      {item.badge && (
                        <span
                          className={`shrink-0 px-1.5 py-0.5 text-[10px] font-mono-tabular uppercase border ${
                            selected
                              ? 'border-[#E5A038]/55 text-[#E5A038] bg-[#E5A038]/10'
                              : 'border-[#E6ECF2]/10 text-[#758394]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  </React.Fragment>
                );
              })
            )
          ) : matchLoading ? (
            <div className="py-14 px-6 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-5 h-5 text-[#E5A038] animate-spin" />
              <p className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[#9AA7B6]">
                Ranking semantic embeddings...
              </p>
            </div>
          ) : matchError ? (
            <div className="m-4 px-4 py-3.5 rounded-sm border border-[#E5A038]/35 bg-[#E5A038]/8 text-xs font-mono-tabular text-[#E6ECF2]">
              <p className="text-[#E5A038] uppercase tracking-[0.12em] text-[10px] mb-1">
                Match Unavailable
              </p>
              <p className="text-[#C2CDD9] leading-relaxed">{matchError}</p>
            </div>
          ) : !matchResults ? (
            <div className="py-10 px-6 text-center space-y-4">
              <Sparkles className="w-5 h-5 text-[#E5A038]/75 mx-auto" />
              <div className="space-y-1">
                <p className="font-mono-tabular text-xs text-[#E6ECF2]">
                  Multimodal semantic search across events, hardware, worlds &amp; nations
                </p>
                <p className="font-mono-tabular text-[11px] text-[#758394]">
                  Press Enter with natural language, or attach an image or audio clip.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {[
                  'deep ocean seismic station',
                  'icy ringed gas giant',
                  'volcanic thermal plume',
                  'brass field optics',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setQuery(sample);
                      void runSmartMatch(kindFilter, sample);
                    }}
                    className="px-2.5 py-1 rounded-sm border border-[#E6ECF2]/12 hover:border-[#E5A038]/45 text-[11px] font-mono-tabular text-[#9AA7B6] hover:text-[#E5A038] transition-colors cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : matchResults.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="font-mono-tabular text-xs text-[#758394]">
                No semantic matches found for this filter.
              </p>
            </div>
          ) : (
            matchResults.map((m, idx) => {
              const Icon = kindIcon(m.kind);
              const selected = idx === activeIdx;
              const pct = Math.max(0, Math.min(100, Math.round(m.score * 100)));
              return (
                <button
                  key={m.id}
                  type="button"
                  data-idx={idx}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => openMatch(m)}
                  className={`w-full px-4 py-3 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#E5A038]/10 border-l-2 border-[#E5A038] pl-[14px]'
                      : 'border-l-2 border-transparent hover:bg-[#101822]/70'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-mono-tabular text-[#E6ECF2] truncate flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5 text-[#E5A038]/85 shrink-0" />
                      <span className="truncate">{m.title}</span>
                    </div>
                    <div className="text-[11px] font-mono-tabular text-[#758394] truncate pl-5.5 mt-0.5">
                      {m.subtitle}
                    </div>
                  </div>
                  <div className="shrink-0 w-24 flex flex-col items-end gap-1">
                    <span className="text-[10px] font-mono-tabular text-[#E5A038] tabular-nums">
                      {pct}% match
                    </span>
                    <div className="w-full h-[2px] bg-[#E6ECF2]/10 overflow-hidden">
                      <div
                        className="h-full bg-[#E5A038] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Bottom Shortcut Legend */}
        <div className="px-4 py-2 border-t border-[#E6ECF2]/8 bg-[#05080C] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-tabular text-[#6B7A8C]">
          <div className="flex items-center gap-3">
            {mode === 'smart' ? (
              <>
                <span>↵ Rank</span>
                <span>Image / Audio</span>
                <span>Cosine Similarity</span>
              </>
            ) : (
              <>
                <span>↑↓ Select</span>
                <span>↵ Execute</span>
                <span>V Sensor</span>
                <span>L Lock ISS</span>
                <span>T Tour</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 text-[#E5A038]/85">
            <Play className="w-2.5 h-2.5" />
            <span>
              {mode === 'smart'
                ? corpusSize
                  ? `${corpusSize} indexed`
                  : 'gemini-embedding-2'
                : `${filtered.length} ready`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

// Re-export small icons cleanly so App.tsx can import metadata if desired
export { Camera, MapIcon };
