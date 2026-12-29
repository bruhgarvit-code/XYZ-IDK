import React, { useEffect, useState } from 'react';
import { ArrowLeft, Box, Check, Globe2, Image as ImageIcon, Minus, Plus, ShieldCheck } from 'lucide-react';
import { Product } from '../types';
import { formatCurrency } from '../data/products';
import { StudioProductVisual } from './StudioProductVisual';
import { InstrumentStudio3D } from './InstrumentStudio3D';
import { PhotoMagnifier } from './motion/PhotoMagnifier';
import { MagneticButton } from './motion/MagneticButton';
import { LAYER_MAP } from '../data/events';

interface ProductDetailViewProps {
  product: Product;
  relatedProducts: Product[];
  onBack: () => void;
  onAddToCart: (product: Product, variantId: string, quantity: number) => void;
  onOpenProduct: (product: Product) => void;
  onExploreLayer: (product: Product) => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  relatedProducts,
  onBack,
  onAddToCart,
  onOpenProduct,
  onExploreLayer,
}) => {
  const [selectedVariantId, setSelectedVariantId] = useState(product.variants[0].id);
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [visualMode, setVisualMode] = useState<'3d' | 'photo'>('3d');

  useEffect(() => {
    setSelectedVariantId(product.variants[0].id);
    setQuantity(1);
    setJustAdded(false);
    setVisualMode('3d');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product]);

  const variant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const unitPrice = product.price + variant.priceDelta;
  const fullSku = `${product.sku}-${variant.skuSuffix}`;
  const layer = LAYER_MAP[product.pairedEventCategory];

  const handleAdd = () => {
    onAddToCart(product, variant.id, quantity);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1800);
  };

  return (
    <div className="min-h-screen bg-[#05070A] animate-fade-up">
      <div className="max-w-[1280px] mx-auto px-6 md:px-10 py-10 md:py-14">
        {/* Breadcrumb / Back */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-8 border-b border-[#E6ECF2]/10">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-mono-tabular text-[#8694A4] hover:text-[#E6ECF2] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Catalog
          </button>

          <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#8694A4]">
            <span>{product.category}</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#E6ECF2]">{fullSku}</span>
          </div>
        </div>

        {/* Main 2-column Contiguous Purchase Module */}
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left: Interactive 3D Studio & Photo visual gallery */}
          <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-3.5">
            <div className="relative w-full aspect-[4/3] rounded-sm border border-[#E6ECF2]/10 bg-[#070B10] overflow-hidden">
              {visualMode === '3d' ? (
                <InstrumentStudio3D
                  category={product.category}
                  variantHex={variant.hex}
                  productName={product.name}
                  className="w-full h-full"
                />
              ) : (
                <PhotoMagnifier imageSrc={product.image} zoom={2.2} className="w-full h-full">
                  <StudioProductVisual
                    product={product}
                    variantHex={variant.hex}
                    priority
                    className="w-full h-full"
                  />
                </PhotoMagnifier>
              )}

              {/* Subtle hairline mode switcher */}
              <div
                className="absolute top-3.5 left-3.5 z-20 inline-flex items-center p-0.5 rounded-sm bg-[#05070A]/80 border border-[#E6ECF2]/12"
                role="tablist"
                aria-label="Instrument display mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={visualMode === '3d'}
                  onClick={() => setVisualMode('3d')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-mono-tabular uppercase tracking-[0.12em] rounded-[2px] transition-colors cursor-pointer ${
                    visualMode === '3d'
                      ? 'bg-[#E5A038]/18 text-[#E5A038] border border-[#E5A038]/40'
                      : 'text-[#8694A4] hover:text-[#E6ECF2] border border-transparent'
                  }`}
                >
                  <Box className="w-3 h-3" />
                  <span>3D Studio</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={visualMode === 'photo'}
                  onClick={() => setVisualMode('photo')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-mono-tabular uppercase tracking-[0.12em] rounded-[2px] transition-colors cursor-pointer ${
                    visualMode === 'photo'
                      ? 'bg-[#E5A038]/18 text-[#E5A038] border border-[#E5A038]/40'
                      : 'text-[#8694A4] hover:text-[#E6ECF2] border border-transparent'
                  }`}
                >
                  <ImageIcon className="w-3 h-3" />
                  <span>Photo</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#758394] px-0.5">
              <span>
                Finish: <span className="text-[#E6ECF2]">{variant.name}</span>
              </span>
              <span>
                {visualMode === '3d'
                  ? 'Procedural PBR · Drag to orbit, scroll to zoom'
                  : product.image
                    ? 'Studio Photograph · Hover to magnify'
                    : 'Archival Elevation Plate · Hover to magnify'}
              </span>
            </div>
          </div>

          {/* Right: Purchase module */}
          <div className="lg:col-span-5 space-y-7">
            <div>
              <p className="text-xs font-mono-tabular text-[#E5A038] tracking-wide">
                {product.category} · {product.availability}
              </p>
              <h1 className="mt-2 font-display text-5xl font-semibold leading-[0.98] tracking-tight text-[#E6ECF2] [text-wrap:balance]">
                {product.name}
              </h1>
              <p className="mt-2 text-base italic text-[#8694A4]">{product.subtitle}</p>
              <div className="mt-5 flex items-baseline gap-3">
                <span className="font-display text-4xl font-semibold text-[#E6ECF2] tabular-nums">
                  {formatCurrency(unitPrice)}
                </span>
                {variant.priceDelta > 0 && (
                  <span className="text-xs font-mono-tabular text-[#8694A4]">
                    Includes +{formatCurrency(variant.priceDelta)} {variant.name}
                  </span>
                )}
              </div>
            </div>

            <p className="text-[16px] leading-[1.68] text-[#C2CDD9]">{product.description}</p>

            {/* Variant swatches */}
            <div className="pt-5 border-t border-[#E6ECF2]/10 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono-tabular">
                <span className="text-[#8694A4]">
                  Finish: <span className="text-[#E6ECF2]">{variant.name}</span>
                </span>
                <span className="text-[#6C7A8B]">{variant.metalnessLabel}</span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {product.variants.map((v) => {
                  const active = v.id === variant.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      aria-label={`Select finish ${v.name}`}
                      aria-pressed={active}
                      className={`group flex items-center gap-2.5 px-3 py-2 rounded-sm border transition-all cursor-pointer ${
                        active
                          ? 'border-[#E5A038] bg-[#121820]'
                          : 'border-[#E6ECF2]/14 bg-[#0B0F14] hover:border-[#E6ECF2]/35'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-[#E6ECF2]/30 shrink-0"
                        style={{ backgroundColor: v.hex }}
                      />
                      <span className="text-xs font-serif text-[#E6ECF2] whitespace-nowrap">
                        {v.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity & Add to Bag */}
            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <div className="inline-flex items-center justify-between border border-[#E6ECF2]/20 rounded-sm bg-[#0B0F14] sm:w-32 shrink-0">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-10 h-12 flex items-center justify-center text-[#8694A4] hover:text-[#E6ECF2] cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-sm font-mono-tabular text-[#E6ECF2]">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Increase quantity"
                  className="w-10 h-12 flex items-center justify-center text-[#8694A4] hover:text-[#E6ECF2] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <MagneticButton maxOffset={4.5} className="flex-1 flex">
                <button
                  type="button"
                  onClick={handleAdd}
                  className="w-full h-12 px-6 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-base font-semibold tracking-wider uppercase transition-colors rounded-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {justAdded ? (
                    <>
                      <Check className="w-4 h-4" />
                      Added to Bag
                    </>
                  ) : (
                    <>Add to Bag — {formatCurrency(unitPrice * quantity)}</>
                  )}
                </button>
              </MagneticButton>
            </div>

            <div className="flex items-center justify-between text-xs text-[#8694A4] pt-1">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#E5A038]" />
                {product.leadTime}
              </span>
              <span className="font-mono-tabular">3-Year Calibration Warranty</span>
            </div>

            {/* Technical Specs */}
            <div className="pt-6 border-t border-[#E6ECF2]/10">
              <h2 className="font-display text-xl tracking-wide text-[#E6ECF2] mb-3">
                Specifications
              </h2>
              <dl className="divide-y divide-[#E6ECF2]/8">
                {product.specs.map((spec) => (
                  <div key={spec.label} className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-xs font-mono-tabular text-[#8694A4]">{spec.label}</dt>
                    <dd className="text-sm text-[#E6ECF2] text-right font-mono-tabular">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Editorial field note & live layer link */}
            <div className="pt-6 border-t border-[#E6ECF2]/10 space-y-4">
              <p className="text-sm italic leading-relaxed text-[#A5B2C1]">
                &ldquo;{product.editorialNote}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => onExploreLayer(product)}
                className="inline-flex items-center gap-2 text-xs font-mono-tabular text-[#E5A038] hover:text-[#E6ECF2] transition-colors cursor-pointer"
              >
                <Globe2 className="w-4 h-4" />
                Inspect {layer.label} layer on the 3D Earth
              </button>
            </div>
          </div>
        </div>

        {/* Related Instruments */}
        {relatedProducts.length > 0 && (
          <section className="mt-20 pt-12 border-t border-[#E6ECF2]/10">
            <div className="flex items-baseline justify-between mb-8">
              <h2 className="font-display text-3xl font-semibold text-[#E6ECF2]">
                Companion Instruments
              </h2>
              <span className="text-xs font-mono-tabular text-[#8694A4]">
                {product.category}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
              {relatedProducts.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenProduct(item)}
                  className="group text-left cursor-pointer"
                >
                  <StudioProductVisual
                    product={item}
                    className="w-full aspect-[4/3] rounded-sm border border-[#E6ECF2]/10 transition-transform duration-200 group-hover:-translate-y-0.5"
                  />
                  <div className="mt-3 flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-xl text-[#E6ECF2] group-hover:text-[#E5A038] transition-colors">
                      {item.name}
                    </h3>
                    <span className="text-sm font-mono-tabular text-[#8694A4]">
                      {formatCurrency(item.price)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm text-[#8694A4]">{item.subtitle}</p>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
