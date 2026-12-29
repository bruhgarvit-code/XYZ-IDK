import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Bike,
  Car,
  Columns2,
  Compass,
  Crosshair,
  Eye,
  Globe2,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  Navigation,
  Search,
  TrainFront,
  X,
} from 'lucide-react';
import { GlobalEvent } from '../types';
import { LAYER_MAP } from '../data/events';

export type GoogleMapTypeId = 'roadmap' | 'satellite' | 'hybrid' | 'terrain';

export interface GoogleMapsExplorerProps {
  center: { lat: number; lng: number };
  zoom: number;
  events: GlobalEvent[];
  selectedEvent: GlobalEvent | null;
  onSelectEvent: (evt: GlobalEvent) => void;
  onReturnTo3D: (center: { lat: number; lng: number }) => void;
  onCenterChange?: (center: { lat: number; lng: number }) => void;
  autoOpenStreetViewToken?: number;
  initialLabel?: string | null;
  quotaExceeded?: boolean;
}

const API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

interface SelectedPlaceInfo {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

const MAP_TYPES: Array<{ id: GoogleMapTypeId; label: string; desc: string }> = [
  { id: 'roadmap', label: 'Map', desc: 'Cities, towns & roads' },
  { id: 'satellite', label: 'Satellite', desc: 'High-res aerial' },
  { id: 'hybrid', label: 'Hybrid', desc: 'Aerial + labels' },
  { id: 'terrain', label: 'Terrain', desc: 'Elevation & contours' },
];

/**
 * Custom Places API (New) autocomplete bar using AutocompleteSuggestion & session tokens.
 * Zero legacy AutocompleteService / PlacesService usage.
 */
const PlacesSearchBar: React.FC<{
  onSelectPlace: (place: SelectedPlaceInfo) => void;
  selectedPlace: SelectedPlaceInfo | null;
  onClearPlace: () => void;
  onOpenStreetView: (coords: { lat: number; lng: number }) => void;
  initialLabel?: string | null;
}> = ({ onSelectPlace, selectedPlace, onClearPlace, onOpenStreetView, initialLabel }) => {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState(initialLabel ?? '');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialLabel) {
      setQuery(initialLabel);
    }
  }, [initialLabel]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const trimmed = query.trim();

  useEffect(() => {
    if (!placesLib || !showDropdown) return;
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearchError(null);
      return;
    }
    if (lastFetchedKeyRef.current === trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      setIsLoading(true);
      setSearchError(null);
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current,
        });
        if (cancelled) return;
        lastFetchedKeyRef.current = trimmed;
        setSuggestions(res.suggestions ?? []);
      } catch (err) {
        if (cancelled) return;
        lastFetchedKeyRef.current = trimmed;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setSearchError('Search quota temporarily reached.');
        } else {
          setSearchError('Unable to load place suggestions.');
        }
        setSuggestions([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, trimmed, showDropdown]);

  const handlePickSuggestion = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    const prediction = suggestion.placePrediction;
    if (!prediction) return;
    setShowDropdown(false);
    setIsLoading(true);
    setSearchError(null);
    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      // Reset session token after a completed fetchFields call per Places API (New) billing guidance
      sessionTokenRef.current = null;
      const loc = place.location;
      if (loc) {
        const lat = typeof loc.lat === 'function' ? loc.lat() : (loc as unknown as google.maps.LatLngLiteral).lat;
        const lng = typeof loc.lng === 'function' ? loc.lng() : (loc as unknown as google.maps.LatLngLiteral).lng;
        const name = place.displayName ?? prediction.mainText?.text ?? 'Selected Place';
        const address = place.formattedAddress ?? prediction.secondaryText?.text ?? '';
        setQuery(name);
        lastFetchedKeyRef.current = name;
        onSelectPlace({ name, address, lat, lng });
      }
    } catch {
      setSearchError('Could not load details for that location.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div ref={containerRef} className="w-[min(360px,calc(100vw-2rem))] flex flex-col gap-2">
      {/* Authentic crisp Google Maps floating search bar */}
      <div className="bg-white text-[#202124] rounded-lg shadow-[0_2px_10px_rgba(0,0,0,0.22)] border border-[#DADCE0] flex items-center px-3.5 h-12 gap-2.5">
        <Search className="w-4.5 h-4.5 text-[#5F6368] shrink-0" />
        <input
          type="text"
          value={query}
          onFocus={() => setShowDropdown(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setShowDropdown(true);
          }}
          placeholder="Search cities, villages, highways…"
          aria-label="Search Google Maps places, cities, villages, or roads"
          className="flex-1 bg-transparent text-[14px] text-[#202124] placeholder:text-[#5F6368] focus:outline-none min-w-0 font-sans"
        />
        {isLoading && <Loader2 className="w-4 h-4 text-[#1A73E8] animate-spin shrink-0" />}
        {(query || selectedPlace) && !isLoading && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSuggestions([]);
              lastFetchedKeyRef.current = null;
              onClearPlace();
            }}
            aria-label="Clear search"
            className="p-1 text-[#5F6368] hover:text-[#202124] rounded-full hover:bg-[#F1F3F4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Autocomplete dropdown */}
      {showDropdown && (suggestions.length > 0 || searchError) && (
        <div className="bg-white rounded-lg shadow-[0_4px_18px_rgba(0,0,0,0.24)] border border-[#DADCE0] overflow-hidden max-h-[290px] overflow-y-auto">
          {searchError && (
            <div className="px-4 py-2.5 text-xs text-[#C5221F] bg-[#FCE8E6]">{searchError}</div>
          )}
          {suggestions.map((s, idx) => {
            const p = s.placePrediction;
            if (!p) return null;
            return (
              <button
                key={p.placeId || idx}
                type="button"
                onClick={() => handlePickSuggestion(s)}
                className="w-full px-4 py-2.5 text-left hover:bg-[#F1F3F4] border-b border-[#F1F3F4] last:border-b-0 flex items-start gap-3 transition-colors cursor-pointer"
              >
                <MapPin className="w-4 h-4 text-[#5F6368] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[13.5px] font-medium text-[#202124] truncate font-sans">
                    {p.mainText?.text ?? p.text?.text}
                  </p>
                  {p.secondaryText?.text && (
                    <p className="text-[12px] text-[#5F6368] truncate font-sans">
                      {p.secondaryText.text}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected place quick action card with one-click Street View */}
      {selectedPlace && !showDropdown && (
        <div className="bg-white rounded-lg shadow-[0_3px_14px_rgba(0,0,0,0.22)] border border-[#DADCE0] p-3.5 text-[#202124] font-sans">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[14px] font-semibold leading-snug text-[#202124]">
                {selectedPlace.name}
              </p>
              {selectedPlace.address && (
                <p className="mt-0.5 text-[12px] text-[#5F6368] leading-snug">
                  {selectedPlace.address}
                </p>
              )}
              <p className="mt-1 text-[11px] font-mono-tabular text-[#5F6368]">
                {selectedPlace.lat.toFixed(5)}°, {selectedPlace.lng.toFixed(5)}°
              </p>
            </div>
            <button
              type="button"
              onClick={onClearPlace}
              aria-label="Close place card"
              className="p-1 text-[#5F6368] hover:text-[#202124] rounded-full hover:bg-[#F1F3F4] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#E8EAED] flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenStreetView({ lat: selectedPlace.lat, lng: selectedPlace.lng })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-[12px] font-medium transition-colors cursor-pointer"
            >
              <Car className="w-3.5 h-3.5" />
              Street View Here
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Inner interactive map controller managing layers, Street View linking, Pegman, and camera sync.
 */
const MapController: React.FC<{
  targetCenter: { lat: number; lng: number };
  targetZoom: number;
  mapType: GoogleMapTypeId;
  showTraffic: boolean;
  showTransit: boolean;
  showBicycling: boolean;
  showCoverage: boolean;
  panoramaContainerRef: React.RefObject<HTMLDivElement | null>;
  streetViewVisible: boolean;
  splitMode: boolean;
  onStreetViewVisibilityChange: (visible: boolean) => void;
  onStreetViewPositionChange: (pos: { lat: number; lng: number; heading: number }) => void;
  onCenterChange?: (center: { lat: number; lng: number }) => void;
  onZoomOutTooFar: (center: { lat: number; lng: number }) => void;
  streetViewRequest: { lat: number; lng: number; token: number } | null;
  onStreetViewNotice: (msg: string | null) => void;
}> = ({
  targetCenter,
  targetZoom,
  mapType,
  showTraffic,
  showTransit,
  showBicycling,
  showCoverage,
  panoramaContainerRef,
  streetViewVisible,
  splitMode,
  onStreetViewVisibilityChange,
  onStreetViewPositionChange,
  onCenterChange,
  onZoomOutTooFar,
  streetViewRequest,
  onStreetViewNotice,
}) => {
  const map = useMap();
  const streetViewLib = useMapsLibrary('streetView');

  const trafficRef = useRef<google.maps.TrafficLayer | null>(null);
  const transitRef = useRef<google.maps.TransitLayer | null>(null);
  const bikeRef = useRef<google.maps.BicyclingLayer | null>(null);
  const coverageRef = useRef<google.maps.StreetViewCoverageLayer | null>(null);
  const panoRef = useRef<google.maps.StreetViewPanorama | null>(null);
  const svServiceRef = useRef<google.maps.StreetViewService | null>(null);
  const lastHandledSvTokenRef = useRef<number>(0);

  const onVisRef = useRef(onStreetViewVisibilityChange);
  const onPosRef = useRef(onStreetViewPositionChange);
  const onCenterRef = useRef(onCenterChange);
  const onZoomOutRef = useRef(onZoomOutTooFar);
  const onNoticeRef = useRef(onStreetViewNotice);
  onVisRef.current = onStreetViewVisibilityChange;
  onPosRef.current = onStreetViewPositionChange;
  onCenterRef.current = onCenterChange;
  onZoomOutRef.current = onZoomOutTooFar;
  onNoticeRef.current = onStreetViewNotice;

  // Apply explicit center/zoom updates cleanly when jumping to a city/place/event
  useEffect(() => {
    if (!map) return;
    map.panTo(targetCenter);
    if (typeof targetZoom === 'number' && Math.abs((map.getZoom() ?? 0) - targetZoom) > 0.5) {
      map.setZoom(targetZoom);
    }
  }, [map, targetCenter.lat, targetCenter.lng, targetZoom]);

  // Keep mapTypeId synchronized (roadmap, satellite, hybrid, terrain)
  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapType);
  }, [map, mapType]);

  // Imperative overlay layers stored in refs (zero re-instantiation loops)
  useEffect(() => {
    if (!map) return;
    if (!trafficRef.current) trafficRef.current = new google.maps.TrafficLayer();
    trafficRef.current.setMap(showTraffic ? map : null);
    return () => {
      trafficRef.current?.setMap(null);
    };
  }, [map, showTraffic]);

  useEffect(() => {
    if (!map) return;
    if (!transitRef.current) transitRef.current = new google.maps.TransitLayer();
    transitRef.current.setMap(showTransit ? map : null);
    return () => {
      transitRef.current?.setMap(null);
    };
  }, [map, showTransit]);

  useEffect(() => {
    if (!map) return;
    if (!bikeRef.current) bikeRef.current = new google.maps.BicyclingLayer();
    bikeRef.current.setMap(showBicycling ? map : null);
    return () => {
      bikeRef.current?.setMap(null);
    };
  }, [map, showBicycling]);

  useEffect(() => {
    if (!map) return;
    if (!coverageRef.current) coverageRef.current = new google.maps.StreetViewCoverageLayer();
    coverageRef.current.setMap(showCoverage ? map : null);
    return () => {
      coverageRef.current?.setMap(null);
    };
  }, [map, showCoverage]);

  // Track center & gentle return-to-3D zoom hint
  useEffect(() => {
    if (!map) return;
    const idleListener = map.addListener('idle', () => {
      const c = map.getCenter();
      const z = map.getZoom();
      if (c) {
        const pt = { lat: c.lat(), lng: c.lng() };
        onCenterRef.current?.(pt);
        if (typeof z === 'number' && z <= 2.5 && !streetViewVisible) {
          onZoomOutRef.current(pt);
        }
      }
    });
    return () => {
      google.maps.event.removeListener(idleListener);
    };
  }, [map, streetViewVisible]);

  // Bind official Google StreetViewPanorama bidirectionally to the Map & native Pegman control
  useEffect(() => {
    if (!map || !streetViewLib || !panoramaContainerRef.current) return;

    if (!svServiceRef.current) {
      svServiceRef.current = new streetViewLib.StreetViewService();
    }

    const pano = new streetViewLib.StreetViewPanorama(panoramaContainerRef.current, {
      position: targetCenter,
      pov: { heading: 0, pitch: 0 },
      zoom: 1,
      visible: false,
      addressControl: true,
      addressControlOptions: {
        position: google.maps.ControlPosition.TOP_LEFT,
      },
      linksControl: true,
      panControl: true,
      panControlOptions: {
        position: google.maps.ControlPosition.RIGHT_BOTTOM,
      },
      zoomControl: true,
      zoomControlOptions: {
        position: google.maps.ControlPosition.RIGHT_BOTTOM,
      },
      fullscreenControl: false,
      enableCloseButton: false,
      motionTracking: false,
      motionTrackingControl: true,
    });

    panoRef.current = pano;
    // Link native Pegman dragging directly to our custom Street View panorama container
    map.setStreetView(pano);

    const visListener = pano.addListener('visible_changed', () => {
      const isVis = pano.getVisible();
      onVisRef.current(isVis);
      if (isVis) {
        onNoticeRef.current(null);
      }
    });

    const posListener = pano.addListener('position_changed', () => {
      const pos = pano.getPosition();
      if (pos) {
        const pt = { lat: pos.lat(), lng: pos.lng() };
        map.panTo(pt);
        const pov = pano.getPov();
        onPosRef.current({ ...pt, heading: pov?.heading ?? 0 });
      }
    });

    const povListener = pano.addListener('pov_changed', () => {
      const pos = pano.getPosition();
      const pov = pano.getPov();
      if (pos && pov) {
        onPosRef.current({ lat: pos.lat(), lng: pos.lng(), heading: pov.heading });
      }
    });

    return () => {
      google.maps.event.removeListener(visListener);
      google.maps.event.removeListener(posListener);
      google.maps.event.removeListener(povListener);
      map.setStreetView(null);
      panoRef.current = null;
    };
  }, [map, streetViewLib, panoramaContainerRef]);

  // Sync explicit React close toggle back onto panorama visibility
  useEffect(() => {
    const pano = panoRef.current;
    if (!pano) return;
    if (!streetViewVisible && pano.getVisible()) {
      pano.setVisible(false);
    }
  }, [streetViewVisible]);

  // Trigger resize on panorama and map when layout switches between Full and Split mode
  useEffect(() => {
    const t1 = window.setTimeout(() => {
      if (panoRef.current) google.maps.event.trigger(panoRef.current, 'resize');
      if (map) google.maps.event.trigger(map, 'resize');
    }, 60);
    const t2 = window.setTimeout(() => {
      if (panoRef.current) google.maps.event.trigger(panoRef.current, 'resize');
      if (map) google.maps.event.trigger(map, 'resize');
    }, 260);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [streetViewVisible, splitMode, map]);

  // Programmatic Street View lookup when clicking "Street View" button or Place card
  useEffect(() => {
    if (!streetViewRequest || !streetViewLib || !panoRef.current || !svServiceRef.current) return;
    if (lastHandledSvTokenRef.current === streetViewRequest.token) return;
    lastHandledSvTokenRef.current = streetViewRequest.token;

    const sv = svServiceRef.current;
    const pano = panoRef.current;
    const reqLoc = { lat: streetViewRequest.lat, lng: streetViewRequest.lng };

    const tryLookup = async (radius: number, source: google.maps.StreetViewSource) => {
      return sv.getPanorama({
        location: reqLoc,
        radius,
        source,
        preference: google.maps.StreetViewPreference.NEAREST,
      });
    };

    onNoticeRef.current('Searching nearest drivable Street View road…');

    tryLookup(2500, streetViewLib.StreetViewSource.OUTDOOR)
      .catch(() => tryLookup(25000, streetViewLib.StreetViewSource.DEFAULT))
      .then(({ data }) => {
        const loc = data?.location;
        if (loc?.pano) {
          pano.setPano(loc.pano);
          pano.setPov({ heading: 0, pitch: 0 });
          pano.setVisible(true);
          onVisRef.current(true);
          onNoticeRef.current(null);
          if (loc.latLng && map) {
            map.panTo(loc.latLng);
            map.setZoom(17);
          }
        } else {
          onNoticeRef.current(
            'No Street View imagery found nearby. Drag Pegman onto a blue highlighted road.'
          );
        }
      })
      .catch(() => {
        onNoticeRef.current(
          'No Street View road imagery found within 25 km. Zoom closer to a city or drag Pegman onto a blue road.'
        );
      });
  }, [streetViewRequest, streetViewLib, map]);

  return null;
};

const ExplorerInner: React.FC<Omit<GoogleMapsExplorerProps, 'quotaExceeded'>> = ({
  center,
  zoom,
  events,
  selectedEvent,
  onSelectEvent,
  onReturnTo3D,
  onCenterChange,
  autoOpenStreetViewToken = 0,
  initialLabel = null,
}) => {
  const [mapCenter, setMapCenter] = useState(center);
  const [mapZoom, setMapZoom] = useState(zoom);
  const [currentViewCenter, setCurrentViewCenter] = useState(center);

  const [mapType, setMapType] = useState<GoogleMapTypeId>('roadmap');
  const [showLayersMenu, setShowLayersMenu] = useState(false);
  const [showTraffic, setShowTraffic] = useState(false);
  const [showTransit, setShowTransit] = useState(false);
  const [showBicycling, setShowBicycling] = useState(false);
  const [showCoverage, setShowCoverage] = useState(false);
  const [showMeridianPins, setShowMeridianPins] = useState(true);

  const [selectedPlace, setSelectedPlace] = useState<SelectedPlaceInfo | null>(null);
  const [streetViewVisible, setStreetViewVisible] = useState(false);
  const [splitMode, setSplitMode] = useState(true);
  const [svNotice, setSvNotice] = useState<string | null>(null);
  const [svPos, setSvPos] = useState<{ lat: number; lng: number; heading: number } | null>(null);
  const [streetViewRequest, setStreetViewRequest] = useState<{
    lat: number;
    lng: number;
    token: number;
  } | null>(null);

  const panoramaContainerRef = useRef<HTMLDivElement>(null);

  // Sync incoming external target focus changes
  useEffect(() => {
    setMapCenter(center);
    setCurrentViewCenter(center);
    setMapZoom(zoom);
  }, [center.lat, center.lng, zoom]);

  // Auto-open Street View when triggered from a dossier/landmark "Street View" deep link
  useEffect(() => {
    if (autoOpenStreetViewToken > 0) {
      setStreetViewRequest({
        lat: center.lat,
        lng: center.lng,
        token: autoOpenStreetViewToken,
      });
    }
  }, [autoOpenStreetViewToken, center.lat, center.lng]);

  const handleOpenStreetViewAt = useCallback((coords: { lat: number; lng: number }) => {
    setShowCoverage(true);
    setStreetViewRequest({ lat: coords.lat, lng: coords.lng, token: Date.now() });
  }, []);

  const handleSelectPlace = useCallback((place: SelectedPlaceInfo) => {
    setSelectedPlace(place);
    setMapCenter({ lat: place.lat, lng: place.lng });
    setCurrentViewCenter({ lat: place.lat, lng: place.lng });
    setMapZoom(15);
  }, []);

  const handleMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setSvNotice('Geolocation is unavailable in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setSelectedPlace({
          name: 'Your Current Location',
          address: `Accuracy ~${Math.round(pos.coords.accuracy)} m`,
          ...pt,
        });
        setMapCenter(pt);
        setCurrentViewCenter(pt);
        setMapZoom(15);
      },
      () => {
        setSvNotice('Location access was denied. Use the search bar to jump to any city.');
      },
      { timeout: 8000 }
    );
  }, []);

  const handleCenterUpdate = useCallback(
    (pt: { lat: number; lng: number }) => {
      setCurrentViewCenter(pt);
      onCenterChange?.(pt);
    },
    [onCenterChange]
  );

  // Trigger map & panorama resize whenever Split ↔ Full Street View layout changes
  useEffect(() => {
    const t = window.setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 60);
    return () => window.clearTimeout(t);
  }, [splitMode, streetViewVisible]);

  return (
    <div className="relative w-full h-full flex flex-col lg:flex-row bg-[#E5E3DF] overflow-hidden">
      {/* === 2D GOOGLE MAP PANE === */}
      <div
        className={`relative transition-all duration-200 ${
          streetViewVisible
            ? splitMode
              ? 'w-full h-[38%] lg:w-[42%] lg:h-full border-b lg:border-b-0 lg:border-r border-[#DADCE0]'
              : 'w-0 h-0 overflow-hidden pointer-events-none'
            : 'w-full h-full'
        }`}
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={mapCenter}
          defaultZoom={mapZoom}
          mapTypeId={mapType}
          gestureHandling="greedy"
          streetViewControl={true}
          zoomControl={true}
          scaleControl={true}
          mapTypeControl={false}
          fullscreenControl={false}
          className="w-full h-full"
        >
          <MapController
            targetCenter={mapCenter}
            targetZoom={mapZoom}
            mapType={mapType}
            showTraffic={showTraffic}
            showTransit={showTransit}
            showBicycling={showBicycling}
            showCoverage={showCoverage}
            panoramaContainerRef={panoramaContainerRef}
            streetViewVisible={streetViewVisible}
            splitMode={splitMode}
            onStreetViewVisibilityChange={setStreetViewVisible}
            onStreetViewPositionChange={setSvPos}
            onCenterChange={handleCenterUpdate}
            onZoomOutTooFar={(pt) => onReturnTo3D(pt)}
            streetViewRequest={streetViewRequest}
            onStreetViewNotice={setSvNotice}
          />

          {/* Meridian Event AdvancedMarkers */}
          {showMeridianPins &&
            events.map((evt) => {
              const isSelected = selectedEvent?.id === evt.id;
              const layer = LAYER_MAP[evt.category];
              return (
                <AdvancedMarker
                  key={evt.id}
                  position={{ lat: evt.lat, lng: evt.lng }}
                  title={`${evt.title} — ${evt.country}`}
                  onClick={() => onSelectEvent(evt)}
                >
                  <button
                    type="button"
                    aria-label={evt.title}
                    className={`group flex items-center gap-1.5 px-2 py-1 rounded-full shadow-md border transition-transform cursor-pointer ${
                      isSelected
                        ? 'bg-[#1A73E8] border-white text-white scale-110'
                        : 'bg-white border-[#DADCE0] text-[#202124] hover:scale-105'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                      style={{ backgroundColor: isSelected ? '#FFFFFF' : layer.color }}
                    />
                    <span className="text-[11px] font-medium whitespace-nowrap font-sans max-w-[120px] truncate hidden sm:inline">
                      {evt.country}
                    </span>
                  </button>
                </AdvancedMarker>
              );
            })}

          {/* Searched Place Pin */}
          {selectedPlace && (
            <AdvancedMarker
              position={{ lat: selectedPlace.lat, lng: selectedPlace.lng }}
              title={selectedPlace.name}
            >
              <Pin background="#EA4335" borderColor="#B31412" glyphColor="#FFFFFF" />
            </AdvancedMarker>
          )}
        </GoogleMap>

        {/* Top-Left Google Maps Floating Search Bar */}
        {!streetViewVisible && (
          <div className="absolute top-3.5 left-3.5 z-10">
            <PlacesSearchBar
              onSelectPlace={handleSelectPlace}
              selectedPlace={selectedPlace}
              onClearPlace={() => setSelectedPlace(null)}
              onOpenStreetView={handleOpenStreetViewAt}
              initialLabel={initialLabel}
            />
          </div>
        )}

        {/* Top-Right View Mode & Quick Action Controls */}
        <div className="absolute top-3.5 right-3.5 z-10 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => handleOpenStreetViewAt(selectedPlace ?? currentViewCenter)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white hover:bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] shadow-[0_2px_8px_rgba(0,0,0,0.18)] text-[12px] font-medium font-sans transition-colors cursor-pointer whitespace-nowrap"
          >
            <Car className="w-4 h-4 text-[#F29900]" />
            <span>Street View</span>
          </button>

          <button
            type="button"
            onClick={handleMyLocation}
            title="Center on my location"
            aria-label="Center on my location"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white hover:bg-[#F8F9FA] text-[#5F6368] hover:text-[#1A73E8] border border-[#DADCE0] shadow-[0_2px_8px_rgba(0,0,0,0.18)] transition-colors cursor-pointer"
          >
            <Crosshair className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onReturnTo3D(currentViewCenter)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#05070A]/88 hover:bg-[#0D131A] text-[#E6ECF2] border border-[#E6ECF2]/14 hover:border-[#E5A038]/55 shadow-[0_6px_20px_rgba(0,0,0,0.34)] text-[11px] font-mono-tabular uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Globe2 className="w-3.5 h-3.5 text-[#E5A038]" />
            <span>3D Globe</span>
          </button>
        </div>

        {/* Bottom-Left Authentic Google Maps Layer Switcher */}
        <div className="absolute bottom-7 left-3.5 z-10 flex flex-col items-start gap-2">
          {showLayersMenu && (
            <div className="bg-white rounded-xl shadow-[0_4px_20px_rgba(0,0,0,0.22)] border border-[#DADCE0] p-3 w-[250px] font-sans text-[#202124]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5F6368]">
                  Map Details &amp; Layers
                </span>
                <button
                  type="button"
                  onClick={() => setShowLayersMenu(false)}
                  aria-label="Close layers menu"
                  className="p-0.5 text-[#5F6368] hover:text-[#202124] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  {
                    label: 'Traffic',
                    icon: Car,
                    active: showTraffic,
                    toggle: () => setShowTraffic((v) => !v),
                  },
                  {
                    label: 'Transit',
                    icon: TrainFront,
                    active: showTransit,
                    toggle: () => setShowTransit((v) => !v),
                  },
                  {
                    label: 'Bicycling',
                    icon: Bike,
                    active: showBicycling,
                    toggle: () => setShowBicycling((v) => !v),
                  },
                  {
                    label: 'Blue Roads',
                    icon: Eye,
                    active: showCoverage,
                    toggle: () => setShowCoverage((v) => !v),
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.toggle}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                        item.active
                          ? 'bg-[#E8F0FE] border-[#1A73E8] text-[#1A73E8]'
                          : 'bg-white border-[#DADCE0] text-[#3C4043] hover:bg-[#F8F9FA]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowMeridianPins((v) => !v)}
                className={`mt-2 w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                  showMeridianPins
                    ? 'bg-[#FEF7E0] border-[#E5A038] text-[#7B4F00]'
                    : 'bg-white border-[#DADCE0] text-[#5F6368]'
                }`}
              >
                <span>Meridian Event Pins</span>
                <span>{showMeridianPins ? 'ON' : 'OFF'}</span>
              </button>
            </div>
          )}

          {/* Compact Map Type pill strip */}
          <div className="flex items-center bg-white rounded-lg shadow-[0_2px_10px_rgba(0,0,0,0.22)] border border-[#DADCE0] overflow-hidden font-sans">
            {MAP_TYPES.map((mt) => {
              const active = mapType === mt.id;
              return (
                <button
                  key={mt.id}
                  type="button"
                  title={mt.desc}
                  onClick={() => setMapType(mt.id)}
                  className={`px-2.5 py-2 text-[12px] font-medium transition-colors cursor-pointer border-r border-[#E8EAED] last:border-r-0 ${
                    active
                      ? 'bg-[#E8F0FE] text-[#1A73E8]'
                      : 'text-[#3C4043] hover:bg-[#F8F9FA]'
                  }`}
                >
                  {mt.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowLayersMenu((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-2 text-[12px] font-medium transition-colors cursor-pointer ${
                showLayersMenu || showTraffic || showTransit || showBicycling || showCoverage
                  ? 'bg-[#1A73E8] text-white'
                  : 'text-[#3C4043] hover:bg-[#F8F9FA]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Layers</span>
            </button>
          </div>
        </div>

        {/* Non-blocking Street View lookup status notice */}
        {svNotice && (
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-lg bg-[#202124]/92 text-white text-[12px] font-sans shadow-xl flex items-center gap-3 max-w-[92%]">
            <span>{svNotice}</span>
            <button
              type="button"
              onClick={() => setSvNotice(null)}
              aria-label="Dismiss notice"
              className="text-white/70 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* === FULL INTERACTIVE GOOGLE STREET VIEW PANE (mounted always so Pegman connects cleanly) === */}
      <div
        className={`relative bg-[#0B0F14] transition-all duration-200 ${
          streetViewVisible
            ? splitMode
              ? 'w-full h-[62%] lg:w-[58%] lg:h-full'
              : 'w-full h-full'
            : 'w-0 h-0 overflow-hidden pointer-events-none'
        }`}
      >
        <div
          ref={panoramaContainerRef}
          className="w-full h-full min-w-[200px] min-h-[200px]"
          aria-label="Interactive Google Street View 360-degree road view"
        />

        {streetViewVisible && (
          <>
            {/* Top-Right Street View Mode & Exit Controls */}
            <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-2 font-sans">
              <button
                type="button"
                onClick={() => setSplitMode((v) => !v)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#202124]/90 hover:bg-[#202124] text-white border border-white/15 shadow-lg text-[12px] font-medium cursor-pointer"
              >
                {splitMode ? (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Full Street View</span>
                  </>
                ) : (
                  <>
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>Split Map</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setStreetViewVisible(false)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-white hover:bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] shadow-lg text-[12px] font-medium cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Exit Street View</span>
              </button>
            </div>

            {/* Bottom-Center Car-View Heading & Coordinates HUD */}
            {svPos && (
              <div className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 z-10 px-4 py-1.5 rounded-sm bg-[#05070A]/84 border border-[#E6ECF2]/14 text-[#E6ECF2] text-[11px] font-mono-tabular flex items-center gap-3 shadow-[0_8px_28px_rgba(0,0,0,0.5)]">
                <span className="inline-flex items-center gap-1 text-[#E5A038]">
                  <Navigation className="w-3 h-3" style={{ transform: `rotate(${svPos.heading}deg)` }} />
                  {Math.round(((svPos.heading % 360) + 360) % 360)}°
                </span>
                <span aria-hidden="true" className="text-[#E6ECF2]/20">
                  |
                </span>
                <span>
                  {svPos.lat.toFixed(5)}°, {svPos.lng.toFixed(5)}°
                </span>
                <span aria-hidden="true" className="text-[#E6ECF2]/20 hidden sm:inline">
                  |
                </span>
                <span className="text-[#9AA7B6] hidden sm:inline-flex items-center gap-1">
                  <Compass className="w-3 h-3" /> Click road arrows to drive
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export const GoogleMapsExplorer: React.FC<GoogleMapsExplorerProps> = ({
  quotaExceeded,
  ...props
}) => {
  if (!API_KEY || quotaExceeded) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#05070A] px-6 text-center">
        <MapPin className="w-10 h-10 text-[#E5A038] mb-3" strokeWidth={1.4} />
        <p className="font-display text-2xl text-[#E6ECF2]">
          {quotaExceeded ? 'Google Maps Quota Reached' : 'Google Maps Key Required'}
        </p>
        <p className="mt-2 max-w-md text-sm text-[#8694A4]">
          {quotaExceeded
            ? 'Live 2D map tiles and Street View are temporarily unavailable due to quota limits. You can continue exploring the offline NASA 3D Earth globe.'
            : 'Configure your Google Maps API key to unlock sharp 2D city/village maps, traffic layers, and Street View.'}
        </p>
        <button
          type="button"
          onClick={() => props.onReturnTo3D(props.center)}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
        >
          <Globe2 className="w-4 h-4" />
          Return to 3D Globe
        </button>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={API_KEY}
      libraries={['places', 'streetView', 'marker', 'maps']}
      language="en"
      region="US"
    >
      <ExplorerInner {...props} />
    </APIProvider>
  );
};
