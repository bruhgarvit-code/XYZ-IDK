import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Globe2,
  Loader2,
  MapPin,
  Navigation,
  Pause,
  Play,
  RefreshCw,
  Satellite,
  Video,
} from 'lucide-react';
import {
  GLOBAL_CCTV_CAMERAS,
  SATELLITE_PASSES,
} from '../data/surveillanceAndSat';
import { LiveCameraPlayer } from './LiveCameraPlayer';
import { EarthGlobe, GlobeCameraPin } from './EarthGlobe';
import { EventCategory, GlobalEvent } from '../types';
import {
  fetchNearbyPublicCameras,
  haversineKm,
  NearbyCameraResult,
} from '../utils/liveCameras';

interface SurveillanceSuitePageProps {
  events: GlobalEvent[];
  activeLayers: Record<EventCategory, boolean>;
  onToggleLayer: (cat: EventCategory) => void;
  onLocateCoords: (lat: number, lng: number, label: string) => void;
}

type SuiteTab = 'cctv-globe' | 'nearby' | 'satellite';

const FEED_BADGE_LABEL: Record<'hls' | 'mp4' | 'snapshot', string> = {
  hls: 'HLS VIDEO',
  mp4: 'MP4 CLIP',
  snapshot: 'LIVE JPG',
};

export const SurveillanceSuitePage: React.FC<SurveillanceSuitePageProps> = ({
  events,
  activeLayers,
  onToggleLayer,
  onLocateCoords,
}) => {
  const [tab, setTab] = useState<SuiteTab>('cctv-globe');

  // 24/7 CCTV Globe state
  const [selectedCamId, setSelectedCamId] = useState<string>(GLOBAL_CCTV_CAMERAS[0].id);
  const [archiveIndex, setArchiveIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [camFocus, setCamFocus] = useState<{
    lat: number;
    lng: number;
    distance: number;
    token: number;
  } | null>({
    lat: GLOBAL_CCTV_CAMERAS[0].lat,
    lng: GLOBAL_CCTV_CAMERAS[0].lng,
    distance: 2.35,
    token: 1,
  });

  // Nearby Cameras state (real public DOT networks + nearest verified global cameras)
  const [userCoords, setUserCoords] = useState<{
    lat: number;
    lng: number;
    label: string;
    source: 'gps' | 'manual';
  }>({
    lat: 34.05,
    lng: -118.24,
    label: 'Los Angeles Metro (Live Caltrans)',
    source: 'manual',
  });
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [nearbyRemoteCams, setNearbyRemoteCams] = useState<NearbyCameraResult[]>([]);
  const [isLoadingNearby, setIsLoadingNearby] = useState<boolean>(false);

  // Satellite Imagery state (real live NOAA GOES-19 & GOES-18)
  const [selectedPassId, setSelectedPassId] = useState<string>(SATELLITE_PASSES[0].id);
  const [selectedBandIdx, setSelectedBandIdx] = useState<number>(0);
  const [satRefreshTick, setSatRefreshTick] = useState<number>(() => Date.now());
  const [satLastRefreshed, setSatLastRefreshed] = useState<string>(() =>
    new Date().toISOString().slice(11, 19)
  );

  const selectedCam =
    GLOBAL_CCTV_CAMERAS.find((c) => c.id === selectedCamId) ?? GLOBAL_CCTV_CAMERAS[0];

  const selectedPass =
    SATELLITE_PASSES.find((p) => p.id === selectedPassId) ?? SATELLITE_PASSES[0];

  const selectedBand = selectedPass.bands[selectedBandIdx] ?? selectedPass.bands[0];
  const archiveCount = selectedCam.archiveUrls?.length ?? 0;

  const handlePickCamera = (pin: GlobeCameraPin) => {
    setSelectedCamId(pin.id);
    setArchiveIndex(0);
    setCamFocus({ lat: pin.lat, lng: pin.lng, distance: 1.98, token: Date.now() });
  };

  // Dynamically discover real nearby public DOT cameras whenever coordinates change on Nearby tab
  useEffect(() => {
    if (tab !== 'nearby') return;
    let cancelled = false;
    setIsLoadingNearby(true);
    fetchNearbyPublicCameras(userCoords.lat, userCoords.lng, 6)
      .then((found) => {
        if (cancelled) return;
        setNearbyRemoteCams(found);
        if (found.length > 0) {
          setGeoMessage(
            `Found ${found.length} live public camera${found.length === 1 ? '' : 's'} near ${userCoords.label} (${found[0].sourceAgency}).`
          );
        } else {
          setGeoMessage(
            `No open municipal API covers ${userCoords.label} directly — showing the nearest verified live global public cameras.`
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNearbyRemoteCams([]);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingNearby(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, userCoords.lat, userCoords.lng, userCoords.label]);

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Browser geolocation is unavailable — choose a live city hub below.');
      return;
    }
    setGeoMessage('Requesting device coordinates to locate nearest live public cameras...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
          label: 'Your Current Location',
          source: 'gps',
        });
      },
      () => {
        setGeoMessage('Location access declined — choose a city hub below to load live public cameras.');
      },
      { timeout: 6000 }
    );
  };

  // Auto-refresh live NOAA satellite imagery every 5 minutes when viewing satellite tab
  useEffect(() => {
    if (tab !== 'satellite') return;
    const id = window.setInterval(() => {
      setSatRefreshTick(Date.now());
      setSatLastRefreshed(new Date().toISOString().slice(11, 19));
    }, 300_000);
    return () => window.clearInterval(id);
  }, [tab]);

  // Combine dynamically fetched nearby live public cameras with nearest built-in verified feeds
  const displayedNearbyCams: NearbyCameraResult[] = useMemo(() => {
    if (nearbyRemoteCams.length >= 4) {
      return nearbyRemoteCams;
    }
    const existingIds = new Set(nearbyRemoteCams.map((c) => c.id));
    const sortedGlobal: NearbyCameraResult[] = GLOBAL_CCTV_CAMERAS.filter(
      (c) => !existingIds.has(c.id)
    )
      .map((c) => ({
        ...c,
        distanceKm: haversineKm(userCoords.lat, userCoords.lng, c.lat, c.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);

    return [...nearbyRemoteCams, ...sortedGlobal].slice(0, 6);
  }, [nearbyRemoteCams, userCoords.lat, userCoords.lng]);

  const satImageUrl = `${selectedBand.url}${selectedBand.url.includes('?') ? '&' : '?'}_ts=${satRefreshTick}`;

  return (
    <div className="min-h-screen bg-[#05070A] animate-fade-up">
      <div className="max-w-[1380px] mx-auto px-6 md:px-10 py-10 md:py-14 space-y-8">
        {/* Header & Sub-Tab Switcher */}
        <header className="pb-6 border-b border-[#E6ECF2]/12 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <p className="text-xs font-mono-tabular text-[#E5A038] tracking-[0.08em]">
              Live Public Optical &amp; Orbital Feeds
            </p>
            <h1 className="mt-2 font-display font-bold text-5xl md:text-6xl leading-[0.95] text-[#E6ECF2]">
              24/7 Cameras &amp; Satellite Suite
            </h1>
            <p className="mt-2.5 text-sm text-[#8694A4] max-w-2xl">
              Stream real public highway HLS video, London JamCam motion clips, international tunnel and road cameras, and live NOAA GOES-19/18 geostationary weather satellites.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTab('cctv-globe')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-display tracking-wider uppercase rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'cctv-globe'
                  ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-semibold'
                  : 'border-[#E6ECF2]/16 text-[#A5B2C1] hover:border-[#E6ECF2]/35'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              24/7 CCTV Globe
            </button>
            <button
              type="button"
              onClick={() => setTab('nearby')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-display tracking-wider uppercase rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'nearby'
                  ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-semibold'
                  : 'border-[#E6ECF2]/16 text-[#A5B2C1] hover:border-[#E6ECF2]/35'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Nearby Cameras
            </button>
            <button
              type="button"
              onClick={() => setTab('satellite')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-display tracking-wider uppercase rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'satellite'
                  ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-semibold'
                  : 'border-[#E6ECF2]/16 text-[#A5B2C1] hover:border-[#E6ECF2]/35'
              }`}
            >
              <Satellite className="w-3.5 h-3.5" />
              Satellite Imagery
            </button>
          </div>
        </header>

        {/* Live public source strip */}
        <p className="text-xs font-mono-tabular text-[#6C7A8B] border-b border-[#E6ECF2]/8 pb-4">
          Live public sources: Caltrans DOT (HLS Video), Transport for London (JamCam MP4), Hong Kong Transport Dept., Fintraffic Finland, Vegagerðin Iceland, City of Austin Mobility, and NOAA NESDIS GOES-19 / GOES-18. Requires internet connection.
        </p>

        {/* === TAB 1: 24/7 CCTV GLOBE === */}
        {tab === 'cctv-globe' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* 3D Globe in CCTV Pin Mode */}
              <div className="lg:col-span-6 bg-[#090D12] border border-[#E6ECF2]/10 rounded-sm overflow-hidden min-h-[480px] lg:min-h-[580px]">
                <EarthGlobe
                  mode="cctv"
                  events={events}
                  cameraPins={GLOBAL_CCTV_CAMERAS}
                  selectedCameraId={selectedCam.id}
                  onSelectCameraPin={handlePickCamera}
                  activeLayers={activeLayers}
                  onToggleLayer={onToggleLayer}
                  selectedEvent={null}
                  selectedCountry={null}
                  onSelectEvent={() => {}}
                  onSelectCountry={() => {}}
                  onResetView={() =>
                    setCamFocus({ lat: 36, lng: -15, distance: 2.95, token: Date.now() })
                  }
                  focusTarget={camFocus}
                  compactDock
                />
              </div>

              {/* Active Real Live Camera Monitor */}
              <div className="lg:col-span-6 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono-tabular text-[#E5A038]">
                        {selectedCam.kind} · {selectedCam.corridor}
                      </p>
                      <h2 className="font-display text-3xl text-[#E6ECF2] leading-tight">
                        {selectedCam.label}
                      </h2>
                    </div>
                    <span className="text-xs font-mono-tabular text-[#8694A4]">
                      {selectedCam.city}, {selectedCam.country}
                    </span>
                  </div>

                  <div className="aspect-[16/9] w-full">
                    <LiveCameraPlayer
                      camera={selectedCam}
                      archiveIndex={archiveIndex}
                      isPlaying={isPlaying}
                    />
                  </div>

                  {/* Playback & Real Archive Controls */}
                  <div className="p-4 bg-[#0B0F14] border border-[#E6ECF2]/10 rounded-sm space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setArchiveIndex(0);
                          setIsPlaying((p) => !p);
                        }}
                        className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#121820] border border-[#E6ECF2]/18 text-xs font-mono-tabular text-[#E6ECF2] hover:border-[#E5A038] rounded-sm cursor-pointer"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="w-3.5 h-3.5 text-[#E5A038]" />
                            Pause Feed
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 text-[#E5A038]" />
                            Resume Live
                          </>
                        )}
                      </button>

                      <span
                        className={`text-xs font-mono-tabular ${
                          archiveIndex === 0 ? 'text-[#E5A038]' : 'text-[#E5A038]'
                        }`}
                      >
                        {archiveIndex === 0
                          ? selectedCam.feedType === 'hls'
                            ? 'Live HLS Broadcast'
                            : selectedCam.feedType === 'mp4'
                              ? `Live Clip · Refresh every ${selectedCam.refreshSeconds}s`
                              : `Live Snapshot · Refresh every ${selectedCam.refreshSeconds}s`
                          : `Real Archived Frame #${archiveIndex}`}
                      </span>
                    </div>

                    {archiveCount > 0 ? (
                      <div className="space-y-1">
                        <input
                          type="range"
                          min={0}
                          max={archiveCount}
                          step={1}
                          value={archiveIndex}
                          onChange={(e) => setArchiveIndex(Number(e.target.value))}
                          aria-label="Browse real archived Caltrans camera frames"
                          className="w-full accent-[#E5A038] cursor-pointer"
                        />
                        <div className="flex justify-between text-[10px] font-mono-tabular text-[#6C7A8B]">
                          <span>Live Now</span>
                          <span>Prev #1</span>
                          <span>Prev #2</span>
                          <span>Prev #3</span>
                          <span>Prev #{archiveCount}</span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] font-mono-tabular text-[#6C7A8B]">
                        {selectedCam.statusNote}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-[#E6ECF2]/10 text-xs font-mono-tabular">
                  <div>
                    <p className="text-[#6C7A8B]">Source</p>
                    <p className="mt-1 text-[#E6ECF2] truncate" title={selectedCam.sourceAgency}>
                      {selectedCam.sourceAgency}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6C7A8B]">Feed Type</p>
                    <p className="mt-1 text-[#E5A038]">
                      {FEED_BADGE_LABEL[selectedCam.feedType]}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6C7A8B]">Elevation</p>
                    <p className="mt-1 text-[#E6ECF2]">{selectedCam.elevation}</p>
                  </div>
                  <div>
                    <p className="text-[#6C7A8B]">Bearing</p>
                    <p className="mt-1 text-[#E6ECF2]">{selectedCam.heading}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Camera Selector Strip */}
            <div className="pt-4">
              <p className="text-xs font-mono-tabular text-[#8694A4] mb-3">
                Verified Live Public Highway, Bridge &amp; Tunnel Cameras ({GLOBAL_CCTV_CAMERAS.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {GLOBAL_CCTV_CAMERAS.map((cam) => {
                  const active = cam.id === selectedCam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => handlePickCamera(cam)}
                      className={`p-3.5 text-left border rounded-sm transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#131A24] border-[#E5A038]'
                          : 'bg-[#0A0E14] border-[#E6ECF2]/10 hover:border-[#E6ECF2]/28'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] font-mono-tabular text-[#E5A038] truncate">
                          {cam.kind} · {cam.city}
                        </p>
                        <span className="text-[9px] font-mono-tabular text-[#E5A038] shrink-0">
                          {FEED_BADGE_LABEL[cam.feedType]}
                        </span>
                      </div>
                      <p className="mt-1 font-display text-lg text-[#E6ECF2] leading-tight truncate">
                        {cam.label}
                      </p>
                      <p className="mt-1 text-[11px] font-mono-tabular text-[#6C7A8B] truncate">
                        {cam.sourceAgency}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* === TAB 2: NEARBY REAL LIVE PUBLIC CAMERAS === */}
        {tab === 'nearby' && (
          <div className="space-y-8">
            <div className="p-5 bg-[#0B0F14] border border-[#E6ECF2]/12 rounded-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#E5A038]">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>
                    {userCoords.label} ({userCoords.lat.toFixed(2)}°, {userCoords.lng.toFixed(2)}°)
                  </span>
                </div>
                <p className="text-sm text-[#A5B2C1] flex items-center gap-2">
                  {isLoadingNearby && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5A038]" />}
                  <span>
                    {geoMessage ??
                      'Detect your coordinates or pick a city hub to load real nearby public DOT traffic cameras.'}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleUseLocation}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] text-xs font-display font-semibold tracking-wider uppercase rounded-sm cursor-pointer whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Use My Location
                </button>

                <select
                  aria-label="Choose live public camera city hub"
                  onChange={(e) => {
                    const found = GLOBAL_CCTV_CAMERAS.find((c) => c.id === e.target.value);
                    if (found) {
                      setUserCoords({
                        lat: found.lat,
                        lng: found.lng,
                        label: `${found.city}, ${found.country}`,
                        source: 'manual',
                      });
                    }
                  }}
                  className="bg-[#111822] border border-[#E6ECF2]/16 px-3 py-2 text-xs text-[#E6ECF2] rounded-sm focus:outline-none focus:border-[#E5A038]"
                  defaultValue=""
                >
                  <option value="">Switch city hub...</option>
                  {GLOBAL_CCTV_CAMERAS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.city} — {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {displayedNearbyCams.map((cam) => (
                <article
                  key={cam.id}
                  className="bg-[#0A0E14] border border-[#E6ECF2]/10 rounded-sm overflow-hidden flex flex-col"
                >
                  <div className="aspect-[16/9] w-full">
                    <LiveCameraPlayer
                      camera={cam}
                      isPlaying={isPlaying}
                      compact
                      className="border-0 rounded-none"
                    />
                  </div>
                  <div className="p-4 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono-tabular text-[#E5A038]">
                        {cam.kind} · {cam.distanceKm.toLocaleString()} km away ·{' '}
                        <span className="text-[#E5A038]">{FEED_BADGE_LABEL[cam.feedType]}</span>
                      </p>
                      <h3 className="mt-1 font-display text-2xl text-[#E6ECF2] leading-tight truncate">
                        {cam.label}
                      </h3>
                      <p className="mt-1 text-xs text-[#8694A4] truncate">
                        {cam.sourceAgency} · {cam.corridor}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLocateCoords(cam.lat, cam.lng, cam.label)}
                      className="p-2 border border-[#E6ECF2]/14 hover:border-[#E5A038] text-[#8694A4] hover:text-[#E6ECF2] rounded-sm shrink-0 cursor-pointer"
                      title="Locate on 3D Globe / 2D Map"
                    >
                      <Globe2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* === TAB 3: REAL LIVE NOAA SATELLITE IMAGERY === */}
        {tab === 'satellite' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Primary Live Satellite Viewport */}
              <div className="lg:col-span-8 space-y-4">
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-sm border border-[#E6ECF2]/12 bg-[#030508]">
                  <img
                    src={satImageUrl}
                    alt={`${selectedPass.name} — ${selectedBand.label}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain bg-[#030508]"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#05070A]/86 border border-[#E5A038]/40 text-[10px] font-mono-tabular text-[#E5A038]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#E5A038] animate-pulse" />
                      LIVE NOAA FEED
                    </span>
                    <span className="px-2 py-1 bg-[#05070A]/86 border border-[#E6ECF2]/12 text-[10px] font-mono-tabular text-[#E6ECF2]">
                      Synced {satLastRefreshed} UTC
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSatRefreshTick(Date.now());
                      setSatLastRefreshed(new Date().toISOString().slice(11, 19));
                    }}
                    className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#05070A]/86 border border-[#E6ECF2]/18 hover:border-[#E5A038] text-[10px] font-mono-tabular text-[#E6ECF2] cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Refresh
                  </button>

                  <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 bg-[#05070A]/84 px-3.5 py-2 rounded-sm border border-[#E6ECF2]/12 text-xs font-mono-tabular">
                    <span className="text-[#E6ECF2]">
                      Channel: <span className="text-[#E5A038]">{selectedBand.label}</span>
                    </span>
                    <span className="text-[#A5B2C1]">
                      {selectedPass.coordinates} · Alt {selectedPass.altitudeKm.toLocaleString()} km
                    </span>
                  </div>
                </div>

                {/* Real Multispectral Channel Selector */}
                <div className="flex flex-wrap items-center gap-2">
                  {selectedPass.bands.map((band, idx) => (
                    <button
                      key={band.label}
                      type="button"
                      onClick={() => setSelectedBandIdx(idx)}
                      className={`px-3.5 py-2 text-xs font-display tracking-wider uppercase rounded-sm border transition-colors cursor-pointer ${
                        selectedBandIdx === idx
                          ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-semibold'
                          : 'border-[#E6ECF2]/14 text-[#A5B2C1] hover:border-[#E6ECF2]/35'
                      }`}
                    >
                      {band.label}
                    </button>
                  ))}
                </div>
                <p className="text-xs font-mono-tabular text-[#8694A4]">
                  {selectedBand.description}
                </p>
              </div>

              {/* Orbital Pass Metadata */}
              <div className="lg:col-span-4 space-y-5">
                <div>
                  <p className="text-xs font-mono-tabular text-[#E5A038]">{selectedPass.orbit}</p>
                  <h2 className="mt-2 font-display text-3xl text-[#E6ECF2] leading-tight">
                    {selectedPass.name}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[#A5B2C1]">
                    {selectedPass.summary}
                  </p>
                </div>

                <dl className="divide-y divide-[#E6ECF2]/8 border-y border-[#E6ECF2]/10 text-xs font-mono-tabular">
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#6C7A8B]">Agency</dt>
                    <dd className="text-[#E6ECF2]">{selectedPass.sourceAgency}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#6C7A8B]">Coverage</dt>
                    <dd className="text-[#E6ECF2]">{selectedPass.region}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#6C7A8B]">Altitude</dt>
                    <dd className="text-[#E6ECF2]">
                      {selectedPass.altitudeKm.toLocaleString()} km
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#6C7A8B]">Imagery</dt>
                    <dd className="text-[#E6ECF2]">{selectedPass.resolution}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#6C7A8B]">Status</dt>
                    <dd className="text-[#E5A038]">{selectedPass.capturedAt}</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() =>
                    onLocateCoords(selectedPass.lat, selectedPass.lng, selectedPass.name)
                  }
                  className="w-full py-3 bg-[#0F151E] border border-[#E6ECF2]/18 hover:border-[#E5A038] text-xs font-display tracking-wider uppercase text-[#E6ECF2] rounded-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Globe2 className="w-4 h-4 text-[#E5A038]" />
                  Rotate Globe to Satellite Footprint
                </button>
              </div>
            </div>

            {/* Thumbnail Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-4 border-t border-[#E6ECF2]/10">
              {SATELLITE_PASSES.map((pass) => {
                const active = pass.id === selectedPass.id;
                return (
                  <button
                    key={pass.id}
                    type="button"
                    onClick={() => {
                      setSelectedPassId(pass.id);
                      setSelectedBandIdx(0);
                    }}
                    className={`group text-left border rounded-sm overflow-hidden transition-colors cursor-pointer ${
                      active
                        ? 'border-[#E5A038] bg-[#121820]'
                        : 'border-[#E6ECF2]/10 bg-[#0A0E14] hover:border-[#E6ECF2]/30'
                    }`}
                  >
                    <div className="aspect-[16/10] overflow-hidden bg-[#030508]">
                      <img
                        src={pass.image}
                        alt={pass.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    <div className="p-3">
                      <p className="text-[10px] font-mono-tabular text-[#E5A038] truncate">
                        LIVE · {pass.region}
                      </p>
                      <p className="mt-0.5 font-display text-lg text-[#E6ECF2] truncate">
                        {pass.name}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
