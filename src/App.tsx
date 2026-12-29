import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Camera,
  Columns2,
  Map,
  Plus,
  Radio,
  Satellite,
  Search,
  ShoppingBag,
} from 'lucide-react';
import {
  CartItem,
  CountryProfile,
  EventCategory,
  GlobalEvent,
  OrderRecord,
  Product,
  ProductCategory,
} from './types';
import { COUNTRIES, GLOBAL_EVENTS } from './data/events';
import { formatCurrency, PRODUCT_CATEGORIES, PRODUCTS } from './data/products';
import { EarthGlobe } from './components/EarthGlobe';
import { LocationDossier } from './components/LocationDossier';
import { StudioProductVisual } from './components/StudioProductVisual';
import { ProductDetailView } from './components/ProductDetailView';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutFlow } from './components/CheckoutFlow';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { EarthFeedPage } from './components/EarthFeedPage';
import { SurveillanceSuitePage } from './components/SurveillanceSuitePage';
import { AtlasSuitePage, AtlasTab } from './components/AtlasSuitePage';
import { GoogleMapsExplorer } from './components/GoogleMapsExplorer';
import { CommandPalette, VisionMode } from './components/CommandPalette';
import { ORBITAL_CRAFT_CATALOG } from './utils/earthAssemblies';
import { PlanetId } from './data/solarSystem';
import { SolarFeedPage } from './components/SolarFeedPage';
import { SolarSatPage } from './components/SolarSatPage';
import {
  AudioToggleButton,
  DragTiltCard,
  GlidingTabs,
  ScrollProgressRail,
  SearchUnroll,
  SkeletonHandoff,
  StaggerReveal,
} from './components/MotionPrimitives';
import { MotionConfig } from 'framer-motion';
import { runViewTransition } from './utils/viewTransition';
import { TextScramble } from './components/motion/TextScramble';
import { MagneticButton } from './components/motion/MagneticButton';
import { LightUpWords } from './components/motion/LightUpWords';

// Route-level code splitting for genuine tree shaking on secondary 3D worlds
const LiveSolarSystemView = React.lazy(() =>
  import('./components/LiveSolarSystemView').then((m) => ({ default: m.LiveSolarSystemView }))
);
const PlanetWorldView = React.lazy(() =>
  import('./components/PlanetWorldView').then((m) => ({ default: m.PlanetWorldView }))
);

const CART_STORAGE_KEY = 'meridian_cart_v1';
const ORDERS_STORAGE_KEY = 'meridian_orders_v1';

const INITIAL_LAYERS: Record<EventCategory, boolean> = {
  [EventCategory.Geopolitics]: true,
  [EventCategory.Climate]: true,
  [EventCategory.Maritime]: true,
  [EventCategory.Energy]: true,
  [EventCategory.Seismic]: true,
  [EventCategory.Aviation]: true,
};

type ViewMode =
  | 'home'
  | 'earth-feed'
  | 'surveillance'
  | 'atlas'
  | 'solar-live'
  | 'solar-feed'
  | 'solar-sat'
  | 'planets'
  | 'store'
  | 'product'
  | 'checkout';

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const globeSectionRef = useRef<HTMLElement>(null);

  const [view, setView] = useState<ViewMode>('home');
  const [atlasTab, setAtlasTab] = useState<AtlasTab>('countries');
  const [atlasCountryName, setAtlasCountryName] = useState<string | null>(null);
  const [selectedPlanetId, setSelectedPlanetId] = useState<PlanetId>('saturn');
  const [planetsGalleryMode, setPlanetsGalleryMode] = useState<boolean>(true);
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() =>
    typeof window !== 'undefined' ? loadStorage<CartItem[]>(CART_STORAGE_KEY, []) : []
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    typeof window !== 'undefined' ? loadStorage<OrderRecord[]>(ORDERS_STORAGE_KEY, []) : []
  );

  // Globe state
  const [activeLayers, setActiveLayers] = useState<Record<EventCategory, boolean>>(INITIAL_LAYERS);
  const [selectedEvent, setSelectedEvent] = useState<GlobalEvent | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<CountryProfile | null>(null);
  const [highlightCountryName, setHighlightCountryName] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    distance: number;
    token: number;
  } | null>(null);

  // Tactical command deck state (Command Palette, 4 Vision Modes, Lock-On, Flyover Tour)
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [visionMode, setVisionMode] = useState<VisionMode>(0);
  const [lockedCraftId, setLockedCraftId] = useState<string | null>(null);
  const [tourActive, setTourActive] = useState(false);

  // Hybrid 3D NASA Earth <-> 2D Google Maps + Street View state
  const [globeMode, setGlobeMode] = useState<'3d' | '2d'>('3d');
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>({ lat: 35.6762, lng: 139.6503 });
  const [mapZoom, setMapZoom] = useState<number>(7);
  const [mapSearchLabel, setMapSearchLabel] = useState<string | null>(null);
  const [autoStreetViewToken, setAutoStreetViewToken] = useState<number>(0);
  const [handoffToast, setHandoffToast] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [headerScrolled, setHeaderScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setHeaderScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Global Cmd/Ctrl+K or '/' Command Palette trigger
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        setPaletteOpen((p) => !p);
        return;
      }
      if (ev.key === '/' && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
        const tag = (ev.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          ev.preventDefault();
          setPaletteOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!handoffToast) return;
    const t = window.setTimeout(() => setHandoffToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [handoffToast]);

  const handleEnter2DMap = (
    target: { lat: number; lng: number; zoom: number },
    label?: string,
    openStreetView = false,
    fromAutoZoom = false
  ) => {
    setMapCenter({ lat: target.lat, lng: target.lng });
    setMapZoom(target.zoom);
    setMapSearchLabel(label ?? null);
    setLockedCraftId(null);
    setTourActive(false);
    setGlobeMode('2d');
    if (openStreetView) {
      setAutoStreetViewToken(Date.now());
    }
    if (fromAutoZoom) {
      setHandoffToast('Switched to sharp 2D Google Map — click 3D Globe anytime to return to orbit.');
    }
    globeSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleReturnTo3D = (center: { lat: number; lng: number }) => {
    setGlobeMode('3d');
    setHandoffToast(null);
    setAutoStreetViewToken(0);
    setFocusTarget({
      lat: center.lat,
      lng: center.lng,
      distance: 2.35,
      token: Date.now(),
    });
  };

  // Store catalog filters
  const [productCategory, setProductCategory] = useState<ProductCategory | 'all'>('all');
  const [productSearch, setProductSearch] = useState('');
  const [cardVariants, setCardVariants] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // ignore storage quota errors
    }
  }, [orders]);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return PRODUCTS.filter((p) => {
      const catMatch = productCategory === 'all' || p.category === productCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
      );
    });
  }, [productCategory, productSearch]);

  const activeProduct = useMemo(
    () => PRODUCTS.find((p) => p.id === activeProductId) ?? null,
    [activeProductId]
  );

  const relatedProducts = useMemo(() => {
    if (!activeProduct) return [];
    return PRODUCTS.filter(
      (p) => p.category === activeProduct.category && p.id !== activeProduct.id
    );
  }, [activeProduct]);

  const navigateTo = (nextView: ViewMode) => {
    runViewTransition(() => {
      setView(nextView);
      if (nextView !== 'product') setActiveProductId(null);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPlanetWorld = (planetId: PlanetId) => {
    runViewTransition(() => {
      setSelectedPlanetId(planetId);
      setPlanetsGalleryMode(false);
      setView('planets');
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleLayer = (cat: EventCategory) => {
    setActiveLayers((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handleSelectEvent = (evt: GlobalEvent) => {
    setActiveLayers((prev) => ({ ...prev, [evt.category]: true }));
    setSelectedEvent(evt);
    const matchingCountry = COUNTRIES.find((c) => c.code === evt.countryCode) ?? null;
    setSelectedCountry(matchingCountry);
    setHighlightCountryName(matchingCountry?.name ?? evt.country);
    setFocusTarget({
      lat: evt.lat,
      lng: evt.lng,
      distance: 1.98,
      token: Date.now(),
    });
  };

  const handleSelectCountry = (country: CountryProfile) => {
    setSelectedEvent(null);
    setSelectedCountry(country);
    setHighlightCountryName(country.name);
    setFocusTarget({
      lat: country.lat,
      lng: country.lng,
      distance: country.zoomDistance,
      token: Date.now(),
    });
  };

  const handleResetGlobe = () => {
    setSelectedEvent(null);
    setSelectedCountry(null);
    setHighlightCountryName(null);
    setActiveLayers(INITIAL_LAYERS);
    setFocusTarget({
      lat: 24,
      lng: 24,
      distance: 2.95,
      token: Date.now(),
    });
  };

  const handleLocateCoords = (lat: number, lng: number, _label: string, countryToHighlight?: string) => {
    setView('home');
    setSelectedEvent(null);
    setSelectedCountry(
      countryToHighlight
        ? COUNTRIES.find((c) => c.name.toLowerCase() === countryToHighlight.toLowerCase()) ?? null
        : null
    );
    setHighlightCountryName(countryToHighlight ?? null);
    window.setTimeout(() => {
      globeSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      setFocusTarget({
        lat,
        lng,
        distance: countryToHighlight ? 2.05 : 1.95,
        token: Date.now(),
      });
    }, 60);
  };

  const handleLocateEvent = (evt: GlobalEvent) => {
    setView('home');
    window.setTimeout(() => {
      globeSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      handleSelectEvent(evt);
    }, 60);
  };

  const handleOpenProduct = (product: Product) => {
    runViewTransition(() => {
      setSelectedEvent(null);
      setSelectedCountry(null);
      setActiveProductId(product.id);
      setView('product');
    });
  };

  const handleExploreLayerFromProduct = (product: Product) => {
    runViewTransition(() => {
      setView('home');
      setActiveProductId(null);
      setActiveLayers({
        [EventCategory.Geopolitics]: false,
        [EventCategory.Climate]: false,
        [EventCategory.Maritime]: false,
        [EventCategory.Energy]: false,
        [EventCategory.Seismic]: false,
        [EventCategory.Aviation]: false,
        [product.pairedEventCategory]: true,
      });
    });
    const sampleEvt = GLOBAL_EVENTS.find((e) => e.category === product.pairedEventCategory);
    window.setTimeout(() => {
      globeSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      if (sampleEvt) handleSelectEvent(sampleEvt);
    }, 80);
  };

  const handleAddToCart = (product: Product, variantId: string, quantity: number) => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.productId === product.id && item.variantId === variantId
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + quantity };
        return next;
      }
      return [...prev, { productId: product.id, variantId, quantity }];
    });
    setCartOpen(true);
  };

  const handleUpdateQuantity = (productId: string, variantId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId && item.variantId === variantId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (productId: string, variantId: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && item.variantId === variantId))
    );
  };

  const handleCompleteOrder = (order: OrderRecord) => {
    setOrders((prev) => [order, ...prev]);
    setCart([]);
  };

  const navLinkClass = (active: boolean) =>
    `transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b text-[11px] font-mono-tabular uppercase tracking-[0.05em] ${
      active
        ? 'text-[#E6ECF2] border-[#E5A038]'
        : 'text-[#7B8A9B] border-transparent hover:text-[#E5A038]'
    }`;

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-[#05070A] text-[#E6ECF2] flex flex-col">
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* Floating Transparent Header over Earth — settles softly on scroll */}
      <header
        className={`${
          view === 'home' && globeMode === '3d' ? 'fixed top-0 inset-x-0' : 'sticky top-0'
        } z-30 h-16 px-6 md:px-10 flex items-center justify-between gap-6 transition-colors duration-300 ${
          view === 'home' && globeMode === '3d' && !headerScrolled
            ? 'bg-gradient-to-b from-[#05070A]/70 via-[#05070A]/22 to-transparent border-b border-transparent'
            : 'bg-[#05070A]/86 border-b border-[#E6ECF2]/[0.07]'
        }`}
      >
        <button
          type="button"
          onClick={() => navigateTo('home')}
          className="inline-flex items-center gap-2.5 font-display text-lg font-semibold tracking-[0.22em] uppercase text-[#E6ECF2]/95 whitespace-nowrap shrink-0 cursor-pointer hover:text-[#E5A038] transition-colors"
        >
          <span className="inline-block w-1.5 h-1.5 bg-[#E5A038]" aria-hidden="true" />
          Meridian
        </button>

        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-3 overflow-x-auto">
          <GlidingTabs
            activeId={
              view === 'product' || view === 'checkout' ? 'store' : view
            }
            onSelect={(next) => {
              if (next === 'atlas') setAtlasCountryName(null);
              if (next === 'planets') setPlanetsGalleryMode(true);
              navigateTo(next as ViewMode);
            }}
            items={[
              { id: 'home', label: 'Earth' },
              { id: 'earth-feed', label: 'Feed' },
              { id: 'surveillance', label: 'CCTV & Sat' },
              { id: 'atlas', label: 'Atlas' },
              { id: 'solar-live', label: 'Solar System' },
              { id: 'solar-feed', label: 'Solar Feed' },
              { id: 'solar-sat', label: 'Solar SAT' },
              { id: 'planets', label: 'Planets' },
              { id: 'store', label: 'Store' },
            ]}
          />
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <SearchUnroll
            value={productSearch}
            onChange={(val) => {
              setProductSearch(val);
              if (val && view !== 'store') navigateTo('store');
            }}
            placeholder="Search catalog..."
            onOpenPalette={() => setPaletteOpen(true)}
          />
          <AudioToggleButton />
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E6ECF2]/[0.10] bg-[#05070A]/40 hover:border-[#E5A038]/55 text-[#E6ECF2]/90 hover:text-[#E5A038] font-mono-tabular text-[10px] uppercase tracking-[0.14em] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Bag</span>
            <span className="text-[#E5A038]">({cartCount})</span>
          </button>
        </div>
      </header>
      <ScrollProgressRail />

      {/* Mobile & Tablet Secondary Quick Nav Strip */}
      <div
        className={`lg:hidden flex items-center gap-4 overflow-x-auto px-5 py-2 text-[11px] font-mono-tabular uppercase tracking-wider ${
          view === 'home' && globeMode === '3d'
            ? 'fixed top-16 inset-x-0 z-20 bg-gradient-to-b from-[#05070A]/60 to-transparent'
            : 'bg-[#070A0E] border-b border-[#E6ECF2]/[0.07]'
        }`}
      >
        {(
          [
            ['home', 'Earth'],
            ['earth-feed', 'Feed'],
            ['surveillance', 'CCTV & Sat'],
            ['atlas', 'Atlas'],
            ['solar-live', 'Solar System'],
            ['solar-feed', 'Solar Feed'],
            ['solar-sat', 'Solar SAT'],
            ['planets', 'Planets'],
            ['store', 'Store'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (id === 'planets') setPlanetsGalleryMode(true);
              navigateTo(id);
            }}
            className={`whitespace-nowrap shrink-0 cursor-pointer ${
              view === id ? 'text-[#E5A038]' : 'text-[#7B8A9B]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main Content Router */}
      <main className="flex-1">
        {view === 'checkout' ? (
          <CheckoutFlow
            items={cart}
            products={PRODUCTS}
            onCancel={() => navigateTo('store')}
            onCompleteOrder={handleCompleteOrder}
          />
        ) : view === 'product' && activeProduct ? (
          <ProductDetailView
            product={activeProduct}
            relatedProducts={relatedProducts}
            onBack={() => navigateTo('store')}
            onAddToCart={handleAddToCart}
            onOpenProduct={handleOpenProduct}
            onExploreLayer={handleExploreLayerFromProduct}
          />
        ) : view === 'earth-feed' ? (
          <EarthFeedPage
            events={GLOBAL_EVENTS}
            onLocateEvent={handleLocateEvent}
            onOpenSurveillance={() => navigateTo('surveillance')}
            onOpenCountries={() => {
              setAtlasTab('countries');
              navigateTo('atlas');
            }}
          />
        ) : view === 'surveillance' ? (
          <SurveillanceSuitePage
            events={GLOBAL_EVENTS}
            activeLayers={activeLayers}
            onToggleLayer={handleToggleLayer}
            onLocateCoords={handleLocateCoords}
          />
        ) : view === 'atlas' ? (
          <AtlasSuitePage
            initialTab={atlasTab}
            initialCountryName={atlasCountryName}
            events={GLOBAL_EVENTS}
            onLocateCoords={handleLocateCoords}
          />
        ) : view === 'solar-live' ? (
          <Suspense
            fallback={
              <div className="relative w-full h-[calc(100vh-56px)] bg-[#05070A]">
                <SkeletonHandoff ready={false} label="Loading Solar System" />
              </div>
            }
          >
            <LiveSolarSystemView
              onOpenWorld={openPlanetWorld}
              onOpenSolarSat={() => navigateTo('solar-sat')}
              onOpenSolarFeed={() => navigateTo('solar-feed')}
            />
          </Suspense>
        ) : view === 'solar-feed' ? (
          <SolarFeedPage
            onOpenWorld={openPlanetWorld}
            onOpenSolarSat={() => navigateTo('solar-sat')}
            onOpenSolarLive={() => navigateTo('solar-live')}
          />
        ) : view === 'solar-sat' ? (
          <SolarSatPage
            onOpenSunWorld={() => openPlanetWorld('sun')}
            onOpenSolarFeed={() => navigateTo('solar-feed')}
            onOpenSolarLive={() => navigateTo('solar-live')}
          />
        ) : view === 'planets' ? (
          <Suspense
            fallback={
              <div className="relative w-full h-[calc(100vh-56px)] bg-[#05070A]">
                <SkeletonHandoff ready={false} label="Loading Planetary World" />
              </div>
            }
          >
            <PlanetWorldView
              planetId={selectedPlanetId}
              initialGalleryMode={planetsGalleryMode}
              onSelectPlanet={openPlanetWorld}
              onOpenSolarLive={() => navigateTo('solar-live')}
              onOpenSolarSat={() => navigateTo('solar-sat')}
            />
          </Suspense>
        ) : view === 'store' ? (
          /* DEDICATED 24-PRODUCT STORE VIEW */
          <section className="max-w-[1340px] mx-auto px-6 md:px-10 py-12 md:py-16 animate-fade-up">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
              <div>
                <p className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#E5A038]">
                  Hardware Division / 24 Precision Instruments
                </p>
                <h1 className="mt-2 font-display font-bold text-5xl md:text-6xl leading-[0.95] text-[#E6ECF2]">
                  Instrument Catalog
                </h1>
                <p className="mt-3 text-[15px] text-[#9AA7B6] max-w-xl">
                  Filter across six engineering disciplines, inspect finish swatches live, and open any edition page to configure your deployment order.
                </p>
              </div>

              <label className="relative w-full lg:w-72 shrink-0">
                <Search className="w-4 h-4 text-[#7B8A9B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Filter instruments..."
                  aria-label="Filter catalog instruments"
                  className="w-full bg-[#0B0F14] border border-[#E6ECF2]/14 focus:border-[#E5A038] pl-9 pr-3.5 py-2 text-sm text-[#E6ECF2] placeholder:text-[#637080] focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pb-7 mb-10 border-b border-[#E6ECF2]/10">
              <button
                type="button"
                onClick={() => setProductCategory('all')}
                className={`px-3.5 py-1.5 text-[11px] font-mono-tabular uppercase tracking-wider border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  productCategory === 'all'
                    ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-medium'
                    : 'border-[#E6ECF2]/14 text-[#9AA7B6] hover:border-[#E6ECF2]/32 hover:text-[#E6ECF2]'
                }`}
              >
                All ({PRODUCTS.length})
              </button>
              {PRODUCT_CATEGORIES.map((cat) => {
                const count = PRODUCTS.filter((p) => p.category === cat).length;
                const active = productCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setProductCategory(cat)}
                    className={`px-3.5 py-1.5 text-[11px] font-mono-tabular uppercase tracking-wider border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#E5A038] border-[#E5A038] text-[#05070A] font-medium'
                        : 'border-[#E6ECF2]/14 text-[#9AA7B6] hover:border-[#E6ECF2]/32 hover:text-[#E6ECF2]'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>

            {filteredProducts.length === 0 ? (
              <div className="py-16 text-center">
                <p className="font-display text-2xl text-[#E6ECF2]">No instruments matched</p>
                <button
                  type="button"
                  onClick={() => {
                    setProductCategory('all');
                    setProductSearch('');
                  }}
                  className="mt-4 px-5 py-2 border border-[#E6ECF2]/20 text-xs font-mono-tabular uppercase tracking-wider text-[#E6ECF2] hover:border-[#E5A038] cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                {filteredProducts.map((product) => {
                  const selectedVarId = cardVariants[product.id] ?? product.variants[0].id;
                  const variant =
                    product.variants.find((v) => v.id === selectedVarId) ?? product.variants[0];
                  const price = product.price + variant.priceDelta;

                  return (
                    <StaggerReveal key={product.id} delayMs={Math.min(260, (PRODUCTS.indexOf(product) % 6) * 45)}>
                      <DragTiltCard className="group flex flex-col">
                        <button
                          type="button"
                          onClick={() => handleOpenProduct(product)}
                          className="block w-full text-left cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A038]"
                        >
                          <StudioProductVisual
                            product={product}
                            variantHex={variant.hex}
                            className="w-full aspect-[4/3] border border-[#E6ECF2]/10 transition-transform duration-200 group-hover:-translate-y-0.5"
                          />
                        </button>

                      <div className="mt-3.5 flex items-center justify-between text-[11px] font-mono-tabular text-[#7B8A9B]">
                        <span>{product.category}</span>
                        <span>{product.availability}</span>
                      </div>

                      <div className="mt-1.5 flex items-baseline justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => handleOpenProduct(product)}
                          className="text-left font-display text-2xl font-medium text-[#E6ECF2] group-hover:text-[#E5A038] transition-colors leading-tight cursor-pointer"
                        >
                          {product.name}
                        </button>
                        <span className="text-sm font-mono-tabular text-[#E6ECF2] shrink-0">
                          {formatCurrency(price)}
                        </span>
                      </div>

                      <p className="mt-1 text-sm text-[#9AA7B6]">{product.subtitle}</p>

                      <div className="mt-4 pt-3 border-t border-[#E6ECF2]/10 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {product.variants.map((v) => {
                            const active = v.id === variant.id;
                            return (
                              <button
                                key={v.id}
                                type="button"
                                title={v.name}
                                aria-label={`${product.name} in ${v.name}`}
                                onClick={() =>
                                  setCardVariants((prev) => ({
                                    ...prev,
                                    [product.id]: v.id,
                                  }))
                                }
                                className={`w-3.5 h-3.5 rounded-full border transition-transform cursor-pointer ${
                                  active
                                    ? 'border-[#E6ECF2] scale-115 ring-1 ring-[#E5A038] ring-offset-1 ring-offset-[#05070A]'
                                    : 'border-[#E6ECF2]/28 hover:scale-110'
                                }`}
                                style={{ backgroundColor: v.hex }}
                              />
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddToCart(product, variant.id, 1)}
                          className="inline-flex items-center gap-1 text-xs font-mono-tabular text-[#E5A038] hover:text-[#E6ECF2] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add
                        </button>
                      </div>
                      </DragTiltCard>
                    </StaggerReveal>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          /* === HOME: FULL-SCREEN EDGE-TO-EDGE NASA 3D EARTH + SLIM OVERLAYS === */
          <>
            <section
              id="globe-stage"
              ref={globeSectionRef}
              className="relative w-full h-screen min-h-[580px] max-h-[1080px] bg-[#05070A] border-b border-[#E6ECF2]/[0.06] overflow-hidden"
            >
              {globeMode === '2d' ? (
                <div key="2d-view" className="w-full h-full animate-fade-up">
                  <GoogleMapsExplorer
                    center={mapCenter}
                    zoom={mapZoom}
                    events={GLOBAL_EVENTS}
                    selectedEvent={selectedEvent}
                    onSelectEvent={handleSelectEvent}
                    onReturnTo3D={handleReturnTo3D}
                    onCenterChange={setMapCenter}
                    autoOpenStreetViewToken={autoStreetViewToken}
                    initialLabel={mapSearchLabel}
                    quotaExceeded={quotaExceeded}
                  />
                </div>
              ) : (
                <div key="3d-view" className="relative w-full h-full animate-fade-up">
                  {/* Unobstructed full-bleed photorealistic NASA Earth canvas */}
                  <EarthGlobe
                    mode="intelligence"
                    events={GLOBAL_EVENTS}
                    activeLayers={activeLayers}
                    onToggleLayer={handleToggleLayer}
                    selectedEvent={selectedEvent}
                    selectedCountry={selectedCountry}
                    onSelectEvent={handleSelectEvent}
                    onSelectCountry={handleSelectCountry}
                    onResetView={handleResetGlobe}
                    focusTarget={focusTarget}
                    highlightCountryName={highlightCountryName}
                    onEnter2DMap={(t, label, fromAutoZoom) =>
                      handleEnter2DMap(t, label, false, Boolean(fromAutoZoom))
                    }
                    visionMode={visionMode}
                    onSetVisionMode={setVisionMode}
                    lockedCraftId={lockedCraftId}
                    onLockCraft={setLockedCraftId}
                    tourActive={tourActive}
                    onToggleTour={(next) =>
                      setTourActive((prev) => (next !== undefined ? next : !prev))
                    }
                    onOpenPalette={() => setPaletteOpen(true)}
                    fullViewport
                  />

                  {/* Whisper-Quiet Editorial Lockup (clears floating header gracefully) */}
                  <div className="pointer-events-none absolute top-28 lg:top-24 left-6 md:left-10 z-10 max-w-xs">
                    <p className="text-[10px] font-mono-tabular uppercase tracking-[0.26em] text-[#E5A038]/85">
                      Earth
                    </p>
                    <h1 className="mt-2 font-display font-medium text-4xl sm:text-5xl md:text-[3.75rem] leading-[0.94] tracking-[-0.015em] text-[#E6ECF2]/95">
                      <TextScramble text="Orbital Observatory" durationMs={680} />
                    </h1>

                    <div className="pointer-events-auto mt-5 flex items-center gap-3">
                      <MagneticButton maxOffset={4.5}>
                        <button
                          type="button"
                          onClick={() => handleEnter2DMap({ lat: 35.6762, lng: 139.6503, zoom: 11 }, undefined, false, false)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-[#E5A038]/40 bg-[#E5A038]/[0.08] hover:bg-[#E5A038]/18 text-[#E5A038] font-mono-tabular text-[10px] uppercase tracking-[0.16em] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Map className="w-3 h-3" strokeWidth={1.6} />
                          2D Map
                        </button>
                      </MagneticButton>
                      <button
                        type="button"
                        onClick={() => setPaletteOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border-b border-[#E6ECF2]/14 hover:border-[#E5A038]/55 text-[#9AA7B6]/85 hover:text-[#E6ECF2] font-mono-tabular text-[10px] uppercase tracking-[0.14em] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Search className="w-3 h-3" strokeWidth={1.6} />
                        ⌘K
                      </button>
                    </div>
                  </div>

                  {/* Whisper-Quiet Key Hint */}
                  <div className="pointer-events-none absolute top-24 right-6 md:right-10 z-10 hidden lg:block text-right font-mono-tabular text-[10px] tracking-[0.2em] uppercase text-[#7B8A9B]/60">
                    V Sensor · L ISS · T Tour · H Zen
                  </div>
                </div>
              )}

              {handoffToast && (
                <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 bg-[#070B10]/95 border border-[#E5A038]/55 text-[#E5A038] text-[11px] font-mono-tabular shadow-xl whitespace-nowrap">
                  {handoffToast}
                </div>
              )}
            </section>

            {/* QUIET EDITORIAL STATEMENT: GSAP SCROLLTRIGGER LIGHT-UP WORDS */}
            <section className="max-w-[1320px] mx-auto px-6 md:px-10 py-24 md:py-32 border-b border-[#E6ECF2]/[0.06]">
              <LightUpWords
                kicker="Observation"
                text="Built to watch a living planet quietly from orbit, uniting real terrain, atmospheric scattering, and field instruments inside one calm observatory."
              />
            </section>

            {/* QUIET GALLERY: MODULES INDEX */}
            <section className="max-w-[1320px] mx-auto px-6 md:px-10 py-24 md:py-28 border-b border-[#E6ECF2]/[0.06]">
              <div className="mb-14 flex items-baseline justify-between gap-6">
                <h2 className="font-display text-4xl md:text-5xl font-medium tracking-[-0.01em] text-[#E6ECF2]/92">
                  Index
                </h2>
                <span className="text-[10px] font-mono-tabular uppercase tracking-[0.22em] text-[#7B8A9B]/75">
                  Six Modules
                </span>
              </div>

              <div className="grid grid-cols-12 gap-px bg-[#E6ECF2]/[0.06]">
                {[
                  {
                    icon: Radio,
                    title: 'Earth Feed',
                    num: '01',
                    sub: 'Global events ledger',
                    action: () => navigateTo('earth-feed'),
                  },
                  {
                    icon: Camera,
                    title: 'Live Cameras',
                    num: '02',
                    sub: '24-hour optical archive',
                    action: () => navigateTo('surveillance'),
                  },
                  {
                    icon: Satellite,
                    title: 'Satellite Passes',
                    num: '03',
                    sub: 'Multispectral orbital views',
                    action: () => navigateTo('surveillance'),
                  },
                  {
                    icon: BookOpen,
                    title: 'World Atlas',
                    num: '04',
                    sub: '177 nation dossiers',
                    action: () => {
                      setAtlasTab('countries');
                      setAtlasCountryName(null);
                      navigateTo('atlas');
                    },
                  },
                  {
                    icon: Columns2,
                    title: 'Change Archive',
                    num: '05',
                    sub: 'Before & after comparisons',
                    action: () => {
                      setAtlasTab('prepost');
                      navigateTo('atlas');
                    },
                  },
                  {
                    icon: Map,
                    title: 'Gazetteer',
                    num: '06',
                    sub: 'Cities, seas & corridors',
                    action: () => {
                      setAtlasTab('geography');
                      navigateTo('atlas');
                    },
                  },
                ].map((mod, idx) => {
                  const Icon = mod.icon;
                  return (
                    <StaggerReveal
                      key={mod.title}
                      delayMs={idx * 45}
                      className="col-span-12 md:col-span-6 lg:col-span-4 flex"
                    >
                      <button
                        type="button"
                        onClick={mod.action}
                        className="group w-full p-8 bg-[#05070A] hover:bg-[#0A0E14] text-left transition-colors duration-300 flex flex-col justify-between gap-10 cursor-pointer"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono-tabular tracking-[0.2em] text-[#7B8A9B]/70 group-hover:text-[#E5A038] transition-colors">
                            {mod.num}
                          </span>
                          <Icon className="w-4 h-4 text-[#6B7A8C]/70 group-hover:text-[#E5A038] transition-colors" strokeWidth={1.3} />
                        </div>
                        <div className="flex items-end justify-between gap-4">
                          <div>
                            <h3 className="font-display text-3xl font-medium text-[#E6ECF2]/90 group-hover:text-[#E5A038] transition-colors">
                              {mod.title}
                            </h3>
                            <p className="mt-1 text-xs text-[#7B8A9B]/80">{mod.sub}</p>
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-[#6B7A8C]/50 group-hover:text-[#E5A038] transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0" strokeWidth={1.4} />
                        </div>
                      </button>
                    </StaggerReveal>
                  );
                })}
              </div>
            </section>

            {/* QUIET GALLERY: SELECTED INSTRUMENTS */}
            <section className="max-w-[1320px] mx-auto px-6 md:px-10 py-24 md:py-28">
              <div className="flex items-baseline justify-between gap-4 mb-14">
                <h2 className="font-display text-4xl md:text-5xl font-medium tracking-[-0.01em] text-[#E6ECF2]/92">
                  Instruments
                </h2>
                <MagneticButton maxOffset={3.5}>
                  <button
                    type="button"
                    onClick={() => navigateTo('store')}
                    className="inline-flex items-center gap-1.5 text-[10px] font-mono-tabular uppercase tracking-[0.2em] text-[#8D9CAD] hover:text-[#E5A038] border-b border-[#E6ECF2]/12 hover:border-[#E5A038]/55 pb-0.5 transition-colors cursor-pointer"
                  >
                    All 24
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </MagneticButton>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                {PRODUCTS.filter((p) => Boolean(p.image)).map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleOpenProduct(product)}
                    className="group text-left cursor-pointer"
                  >
                    <StudioProductVisual
                      product={product}
                      className="w-full aspect-[4/3] transition-transform duration-300 group-hover:-translate-y-0.5"
                    />
                    <div className="mt-4 flex items-baseline justify-between gap-3">
                      <h3 className="font-display text-2xl font-medium text-[#E6ECF2]/90 group-hover:text-[#E5A038] transition-colors">
                        {product.name}
                      </h3>
                      <span className="text-xs font-mono-tabular text-[#8D9CAD]">
                        {formatCurrency(product.price)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-[#E6ECF2]/[0.06] bg-[#05070A] px-6 md:px-10 py-10">
        <div className="max-w-[1320px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-[#6E7C8C]">
          <div className="flex items-center gap-4">
            <span className="font-display text-sm font-semibold tracking-[0.22em] text-[#E6ECF2]/88">
              Meridian
            </span>
            <PWAInstallButton />
            {orders.length > 0 && (
              <span className="text-[#7B8A9B]/75">
                {orders.length} {orders.length === 1 ? 'order' : 'orders'}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => navigateTo('home')} className="hover:text-[#E6ECF2] cursor-pointer">
              Earth
            </button>
            <button type="button" onClick={() => navigateTo('earth-feed')} className="hover:text-[#E6ECF2] cursor-pointer">
              Feed
            </button>
            <button type="button" onClick={() => navigateTo('surveillance')} className="hover:text-[#E6ECF2] cursor-pointer">
              CCTV &amp; Sat
            </button>
            <button type="button" onClick={() => navigateTo('atlas')} className="hover:text-[#E6ECF2] cursor-pointer">
              Atlas
            </button>
            <button type="button" onClick={() => navigateTo('solar-live')} className="hover:text-[#E5A038] cursor-pointer">
              Solar
            </button>
            <button
              type="button"
              onClick={() => {
                setPlanetsGalleryMode(true);
                navigateTo('planets');
              }}
              className="hover:text-[#E5A038] cursor-pointer"
            >
              Planets
            </button>
            <button type="button" onClick={() => navigateTo('store')} className="hover:text-[#E6ECF2] cursor-pointer">
              Store
            </button>
            <span className="text-[#566373]">© 2026</span>
          </div>
        </div>
      </footer>

      {view === 'home' && (
        <LocationDossier
          selectedEvent={selectedEvent}
          selectedCountry={selectedCountry}
          allEvents={GLOBAL_EVENTS}
          products={PRODUCTS}
          onClose={() => {
            setSelectedEvent(null);
            setSelectedCountry(null);
            setHighlightCountryName(null);
          }}
          onSelectEvent={handleSelectEvent}
          onOpenProduct={handleOpenProduct}
          onOpen2DMap={(t) => handleEnter2DMap({ lat: t.lat, lng: t.lng, zoom: t.zoom }, t.label, false, false)}
          onOpenStreetView={(t) => handleEnter2DMap({ lat: t.lat, lng: t.lng, zoom: 16 }, t.label, true, false)}
        />
      )}

      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        products={PRODUCTS}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onStartCheckout={() => {
          setCartOpen(false);
          navigateTo('checkout');
        }}
      />

      <CommandPalette
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        events={GLOBAL_EVENTS}
        countries={COUNTRIES}
        craft={ORBITAL_CRAFT_CATALOG}
        visionMode={visionMode}
        tourActive={tourActive}
        onSelectEvent={(evt) => {
          setView('home');
          setGlobeMode('3d');
          handleSelectEvent(evt);
          window.setTimeout(() => globeSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
        }}
        onSelectCountry={(country) => {
          setView('home');
          setGlobeMode('3d');
          handleSelectCountry(country);
          window.setTimeout(() => globeSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
        }}
        onTrackCraft={(craftId) => {
          setView('home');
          setGlobeMode('3d');
          setTourActive(false);
          setLockedCraftId(craftId);
          window.setTimeout(() => globeSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
        }}
        onSetVisionMode={(m) => {
          setView('home');
          setGlobeMode('3d');
          setVisionMode(m);
        }}
        onToggleTour={() => {
          setView('home');
          setGlobeMode('3d');
          setLockedCraftId(null);
          setTourActive((p) => !p);
          window.setTimeout(() => globeSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
        }}
        onOpen2DMap={() => {
          setView('home');
          handleEnter2DMap({ lat: mapCenter.lat, lng: mapCenter.lng, zoom: 10 }, undefined, false, false);
        }}
        onResetView={() => {
          setView('home');
          setGlobeMode('3d');
          setLockedCraftId(null);
          setTourActive(false);
          handleResetGlobe();
        }}
        onOpenPlanet={openPlanetWorld}
        onOpenProduct={(productId) => {
          const found = PRODUCTS.find((p) => p.id === productId);
          if (found) handleOpenProduct(found);
        }}
        onNavigate={(v) => {
          if (v === 'planets') setPlanetsGalleryMode(true);
          navigateTo(v);
        }}
      />

      <OfflineIndicator />
    </div>
    </MotionConfig>
  );
}
