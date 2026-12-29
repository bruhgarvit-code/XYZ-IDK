import React from 'react';
import { X, Minus, Plus, ShoppingBag } from 'lucide-react';
import { CartItem, Product } from '../types';
import { formatCurrency } from '../data/products';
import { StudioProductVisual } from './StudioProductVisual';
import { ElasticPullContainer, HoldToDeleteButton } from './MotionPrimitives';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  products: Product[];
  onClose: () => void;
  onUpdateQuantity: (productId: string, variantId: string, delta: number) => void;
  onRemoveItem: (productId: string, variantId: string) => void;
  onStartCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  items,
  products,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onStartCheckout,
}) => {
  if (!isOpen) return null;

  const resolvedItems = items
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return null;
      const variant = product.variants.find((v) => v.id === item.variantId) ?? product.variants[0];
      const unitPrice = product.price + variant.priceDelta;
      return { ...item, product, variant, unitPrice };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const subtotal = resolvedItems.reduce((sum, entry) => sum + entry.unitPrice * entry.quantity, 0);
  const itemCount = resolvedItems.reduce((sum, entry) => sum + entry.quantity, 0);
  const freeFreightThreshold = 1500;
  const remaining = Math.max(0, freeFreightThreshold - subtotal);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/65 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping bag"
        className="relative w-full max-w-[440px] bg-[#0A0E14] border-l border-[#E6ECF2]/12 shadow-2xl flex flex-col animate-drawer-in"
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E6ECF2]/10">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-wide text-[#E6ECF2]">
              Field Bag
            </h2>
            <p className="text-xs font-mono-tabular text-[#8694A4] mt-0.5">
              {itemCount} {itemCount === 1 ? 'instrument' : 'instruments'} · Saved locally
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="p-2 -mr-2 text-[#8694A4] hover:text-[#E6ECF2] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free freight threshold bar */}
        {resolvedItems.length > 0 && (
          <div className="px-6 py-3 bg-[#0D1219] border-b border-[#E6ECF2]/8">
            <p className="text-xs font-serif text-[#A5B2C1]">
              {remaining === 0
                ? 'Your order qualifies for complimentary insured freight.'
                : `Add ${formatCurrency(remaining)} more for complimentary insured freight.`}
            </p>
            <div className="mt-2 h-1 w-full bg-[#1D2735] overflow-hidden rounded-full">
              <div
                className="h-full bg-[#E5A038] transition-all duration-300"
                style={{ width: `${Math.min(100, (subtotal / freeFreightThreshold) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Item list with elastic rubber-band pull */}
        <ElasticPullContainer className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {resolvedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-10 h-10 text-[#4F5C6B] mb-3" strokeWidth={1.3} />
              <p className="font-display text-2xl text-[#E6ECF2]">Your bag is empty</p>
              <p className="mt-2 text-sm text-[#8694A4] max-w-xs">
                Explore Meridian field instruments, sensors, and cartographic editions to assemble your kit.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 px-5 py-2.5 bg-[#E5A038] text-[#05070A] text-sm font-display font-semibold tracking-wide hover:bg-[#F2B455] transition-colors rounded-sm cursor-pointer"
              >
                Browse Catalog
              </button>
            </div>
          ) : (
            resolvedItems.map(({ product, variant, quantity, unitPrice }) => (
              <div
                key={`${product.id}-${variant.id}`}
                className="flex gap-4 pb-5 border-b border-[#E6ECF2]/8 last:border-b-0"
              >
                <StudioProductVisual
                  product={product}
                  variantHex={variant.hex}
                  className="w-22 h-22 rounded-sm shrink-0 border border-[#E6ECF2]/10"
                />
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-lg text-[#E6ECF2] leading-tight truncate">
                        {product.name}
                      </h3>
                      <HoldToDeleteButton
                        label="Hold"
                        holdMs={750}
                        onConfirm={() => onRemoveItem(product.id, variant.id)}
                        className="shrink-0"
                      />
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-[#8694A4]">
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-[#E6ECF2]/25 shrink-0"
                        style={{ backgroundColor: variant.hex }}
                      />
                      <span className="truncate">{variant.name}</span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="inline-flex items-center border border-[#E6ECF2]/15 rounded-sm">
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(product.id, variant.id, -1)}
                        aria-label="Decrease quantity"
                        className="w-8 h-8 flex items-center justify-center text-[#8694A4] hover:text-[#E6ECF2] transition-colors cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-mono-tabular text-[#E6ECF2]">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(product.id, variant.id, 1)}
                        aria-label="Increase quantity"
                        className="w-8 h-8 flex items-center justify-center text-[#8694A4] hover:text-[#E6ECF2] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-sm font-mono-tabular text-[#E6ECF2]">
                      {formatCurrency(unitPrice * quantity)}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </ElasticPullContainer>

        {/* Footer */}
        {resolvedItems.length > 0 && (
          <div className="px-6 py-5 border-t border-[#E6ECF2]/12 bg-[#0B0F14] space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-[#8694A4]">Subtotal</span>
              <span className="font-display text-2xl font-semibold text-[#E6ECF2] tabular-nums">
                {formatCurrency(subtotal)}
              </span>
            </div>
            <p className="text-xs text-[#6C7A8B]">
              Insured freight and simulated tax calculated at checkout.
            </p>
            <button
              type="button"
              onClick={onStartCheckout}
              className="w-full py-3.5 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-base font-semibold tracking-wider uppercase transition-colors rounded-sm cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
