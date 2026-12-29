import React, { useState } from 'react';
import { ArrowLeft, Check, CreditCard, Lock, Package, Truck } from 'lucide-react';
import { CartItem, DeliveryOption, OrderRecord, Product, ShippingDetails } from '../types';
import { DELIVERY_OPTIONS, formatCurrency } from '../data/products';
import { ButtonToProgress } from './MotionPrimitives';

interface CheckoutFlowProps {
  items: CartItem[];
  products: Product[];
  onCancel: () => void;
  onCompleteOrder: (order: OrderRecord) => void;
}

const STEPS = [
  { num: 1, label: 'Shipping' },
  { num: 2, label: 'Delivery' },
  { num: 3, label: 'Payment' },
  { num: 4, label: 'Review' },
];

export const CheckoutFlow: React.FC<CheckoutFlowProps> = ({
  items,
  products,
  onCancel,
  onCompleteOrder,
}) => {
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  const [shipping, setShipping] = useState<ShippingDetails>({
    fullName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    country: 'United States',
    postalCode: '',
  });

  const [deliveryId, setDeliveryId] = useState<string>(DELIVERY_OPTIONS[0].id);

  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  const resolvedItems = items
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return null;
      const variant = product.variants.find((v) => v.id === item.variantId) ?? product.variants[0];
      const unitPrice = product.price + variant.priceDelta;
      return {
        productId: product.id,
        name: product.name,
        variantName: variant.name,
        variantHex: variant.hex,
        sku: `${product.sku}-${variant.skuSuffix}`,
        unitPrice,
        quantity: item.quantity,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const subtotal = resolvedItems.reduce((sum, entry) => sum + entry.unitPrice * entry.quantity, 0);
  const selectedDelivery: DeliveryOption =
    DELIVERY_OPTIONS.find((d) => d.id === deliveryId) ?? DELIVERY_OPTIONS[0];
  const shippingCost = subtotal >= 1500 && selectedDelivery.id === 'standard' ? 0 : selectedDelivery.price;
  const tax = Math.round(subtotal * 0.08);
  const total = subtotal + shippingCost + tax;

  const formatCardNumber = (val: string) =>
    val
      .replace(/\D/g, '')
      .slice(0, 16)
      .replace(/(\d{4})(?=\d)/g, '$1 ');

  const formatExpiry = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  };

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (!shipping.fullName.trim() || !shipping.email.includes('@') || !shipping.address.trim() || !shipping.city.trim() || !shipping.postalCode.trim()) {
        setError('Please complete your name, valid email, street address, city, and postal code.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
      return;
    }
    if (step === 3) {
      const digits = cardNumber.replace(/\s/g, '');
      if (!cardName.trim() || digits.length < 12 || cardExpiry.length < 4 || cardCvc.length < 3) {
        setError('Enter simulated cardholder name, 12–16 digits, expiry (MM/YY), and CVC.');
        return;
      }
      setStep(4);
    }
  };

  const handlePlaceOrder = () => {
    const last4 = cardNumber.replace(/\D/g, '').slice(-4) || '4242';
    const orderId = `MRD-${Math.floor(10000 + Math.random() * 89999)}`;
    const record: OrderRecord = {
      id: orderId,
      createdAt: new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
      items: resolvedItems,
      shipping,
      delivery: selectedDelivery,
      cardLast4: last4,
      subtotal,
      shippingCost,
      tax,
      total,
    };
    setConfirmedOrder(record);
    onCompleteOrder(record);
  };

  if (confirmedOrder) {
    return (
      <div className="min-h-screen bg-[#05070A] px-6 py-16 animate-fade-up">
        <div className="max-w-2xl mx-auto bg-[#0C1117] border border-[#E6ECF2]/12 rounded-sm p-8 md:p-10 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#E5A038]/20 border border-[#E5A038]/60 flex items-center justify-center">
              <Check className="w-5 h-5 text-[#F2B455]" />
            </div>
            <div>
              <p className="text-xs font-mono-tabular text-[#F2B455]">Order Confirmed (Simulated)</p>
              <h1 className="font-display text-3xl font-semibold text-[#E6ECF2]">
                Receipt {confirmedOrder.id}
              </h1>
            </div>
          </div>

          <p className="text-[15px] leading-relaxed text-[#A5B2C1]">
            Thank you, {confirmedOrder.shipping.fullName}. Your dispatch schedule to{' '}
            {confirmedOrder.shipping.city}, {confirmedOrder.shipping.country} has been saved locally in your browser. No real payment was charged.
          </p>

          <div className="border-y border-[#E6ECF2]/10 py-5 space-y-3">
            {confirmedOrder.items.map((entry) => (
              <div key={entry.sku} className="flex items-baseline justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <span className="text-[#E6ECF2]">{entry.name}</span>
                  <span className="text-[#8694A4]">
                    {' '}
                    — {entry.variantName} × {entry.quantity}
                  </span>
                </div>
                <span className="font-mono-tabular text-[#E6ECF2] shrink-0">
                  {formatCurrency(entry.unitPrice * entry.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-[#8694A4]">
              <span>Delivery ({confirmedOrder.delivery.name})</span>
              <span className="font-mono-tabular">
                {confirmedOrder.shippingCost === 0
                  ? 'Complimentary'
                  : formatCurrency(confirmedOrder.shippingCost)}
              </span>
            </div>
            <div className="flex justify-between text-[#8694A4]">
              <span>Simulated Duties &amp; Tax</span>
              <span className="font-mono-tabular">{formatCurrency(confirmedOrder.tax)}</span>
            </div>
            <div className="flex justify-between text-[#E6ECF2] font-display text-2xl pt-2 border-t border-[#E6ECF2]/10">
              <span>Total Paid (Card ••{confirmedOrder.cardLast4})</span>
              <span className="tabular-nums">{formatCurrency(confirmedOrder.total)}</span>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-6 py-3 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-sm font-semibold tracking-wider uppercase rounded-sm transition-colors cursor-pointer"
            >
              Return to Platform
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#05070A] px-6 md:px-10 py-10 md:py-14 animate-fade-up">
      <div className="max-w-[1140px] mx-auto">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-2 text-xs font-mono-tabular text-[#8694A4] hover:text-[#E6ECF2] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Store
        </button>

        <div className="mt-6 flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[#E6ECF2]/10">
          <div>
            <h1 className="font-display text-5xl font-semibold tracking-tight text-[#E6ECF2]">
              Dispatch Checkout
            </h1>
            <p className="mt-1 text-sm text-[#8694A4]">
              Four-step simulated checkout — no real card charge occurs.
            </p>
          </div>

          {/* 4-Step indicator */}
          <ol className="flex items-center gap-2 sm:gap-4">
            {STEPS.map((s) => {
              const active = step === s.num;
              const done = step > s.num;
              return (
                <li key={s.num} className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!done}
                    onClick={() => done && setStep(s.num)}
                    className={`flex items-center gap-2 text-xs font-mono-tabular whitespace-nowrap ${
                      active
                        ? 'text-[#E5A038]'
                        : done
                          ? 'text-[#E6ECF2] cursor-pointer hover:text-[#E5A038]'
                          : 'text-[#4F5C6B] cursor-default'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full inline-flex items-center justify-center border text-[11px] ${
                        active
                          ? 'border-[#E5A038] bg-[#E5A038]/15 text-[#E5A038]'
                          : done
                            ? 'border-[#E5A038] bg-[#E5A038]/20 text-[#F2B455]'
                            : 'border-[#E6ECF2]/15 text-[#4F5C6B]'
                      }`}
                    >
                      {done ? <Check className="w-3 h-3" /> : s.num}
                    </span>
                    <span className="hidden sm:inline">{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Active Step Form */}
          <div className="lg:col-span-7 space-y-6">
            {error && (
              <div className="px-4 py-3 bg-[#281412] border border-[#E5A038]/50 text-sm text-[#E6ECF2] rounded-sm">
                {error}
              </div>
            )}

            {step === 1 && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl text-[#E6ECF2] flex items-center gap-2">
                  <Package className="w-5 h-5 text-[#E5A038]" />
                  01. Contact &amp; Shipping Address
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-mono-tabular text-[#8694A4]">Full Name</span>
                    <input
                      type="text"
                      value={shipping.fullName}
                      onChange={(e) => setShipping({ ...shipping, fullName: e.target.value })}
                      placeholder="Clara Lindholm"
                      className="mt-1.5 w-full bg-[#0C1117] border border-[#E6ECF2]/15 focus:border-[#E5A038] px-3.5 py-2.5 text-sm text-[#E6ECF2] rounded-sm focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-mono-tabular text-[#8694A4]">Email Address</span>
                    <input
                      type="email"
                      value={shipping.email}
                      onChange={(e) => setShipping({ ...shipping, email: e.target.value })}
                      placeholder="clara@observatory.org"
                      className="mt-1.5 w-full bg-[#0C1117] border border-[#E6ECF2]/15 focus:border-[#E5A038] px-3.5 py-2.5 text-sm text-[#E6ECF2] rounded-sm focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-mono-tabular text-[#8694A4]">Phone (Optional)</span>
                    <input
                      type="tel"
                      value={shipping.phone}
                      onChange={(e) => setShipping({ ...shipping, phone: e.target.value })}
                      placeholder="+1 415 555 0148"
                      className="mt-1.5 w-full bg-[#0C1117] border border-[#E6ECF2]/15 focus:border-[#E5A038] px-3.5 py-2.5 text-sm text-[#E6ECF2] rounded-sm focus:outline-none"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-mono-tabular text-[#8694A4]">Street Address</span>
                    <input
                      type="text"
                      value={shipping.address}
                      onChange={(e) => setShipping({ ...shipping, address: e.target.value })}
                      placeholder="742 Harbor Ridge Road"
                      className="mt-1.5 w-full bg-[#0C1117] border border-[#E6ECF2]/15 focus:border-[#E5A038] px-3.5 py-2.5 text-sm text-[#E6ECF2] rounded-sm focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-mono-tabular text-[#8694A4]">City</span>
                    <input
                      type="text"
                      value={shipping.city}
                      onChange={(e) => setShipping({ ...shipping, city: e.target.value })}
                      placeholder="Portland"
                      className="mt-1.5 w-full bg-[#0C1117] border border-[#E6ECF2]/15 focus:border-[#E5A038] px-3.5 py-2.5 text-sm text-[#E6ECF2] rounded-sm focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-mono-tabular text-[#8694A4]">Postal Code</span>
                    <input
                      type="text"
                      value={shipping.postalCode}
                      onChange={(e) => setShipping({ ...shipping, postalCode: e.target.value })}
                      placeholder="97209"
                      className="mt-1.5 w-full bg-[#0C1117] border border-[#E6ECF2]/15 focus:border-[#E5A038] px-3.5 py-2.5 text-sm text-[#E6ECF2] rounded-sm focus:outline-none"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-mono-tabular text-[#8694A4]">Country</span>
                    <select
                      value={shipping.country}
                      onChange={(e) => setShipping({ ...shipping, country: e.target.value })}
                      className="mt-1.5 w-full bg-[#0C1117] border border-[#E6ECF2]/15 focus:border-[#E5A038] px-3.5 py-2.5 text-sm text-[#E6ECF2] rounded-sm focus:outline-none"
                    >
                      <option>United States</option>
                      <option>United Kingdom</option>
                      <option>Norway</option>
                      <option>Germany</option>
                      <option>Japan</option>
                      <option>Singapore</option>
                      <option>Australia</option>
                      <option>Canada</option>
                      <option>Iceland</option>
                      <option>India</option>
                    </select>
                  </label>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl text-[#E6ECF2] flex items-center gap-2">
                  <Truck className="w-5 h-5 text-[#E5A038]" />
                  02. Choose Freight &amp; Dispatch Method
                </h2>
                <div className="space-y-3">
                  {DELIVERY_OPTIONS.map((option) => {
                    const active = deliveryId === option.id;
                    const price = subtotal >= 1500 && option.id === 'standard' ? 0 : option.price;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setDeliveryId(option.id)}
                        className={`w-full text-left p-5 border rounded-sm transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#111822] border-[#E5A038]'
                            : 'bg-[#0B0F14] border-[#E6ECF2]/12 hover:border-[#E6ECF2]/30'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-4">
                          <span className="font-display text-xl text-[#E6ECF2]">{option.name}</span>
                          <span className="font-mono-tabular text-sm text-[#E5A038]">
                            {price === 0 ? 'Complimentary' : formatCurrency(price)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-mono-tabular text-[#8694A4]">
                          {option.window}
                        </p>
                        <p className="mt-2 text-sm text-[#A5B2C1]">{option.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-display text-2xl text-[#E6ECF2] flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-[#E5A038]" />
                    03. Payment Details
                  </h2>
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono-tabular text-[#F2B455]">
                    <Lock className="w-3.5 h-3.5" />
                    Simulated transaction
                  </span>
                </div>

                <div className="p-4 bg-[#0D1219] border border-[#E6ECF2]/10 text-xs text-[#A5B2C1] leading-relaxed rounded-sm">
                  This storefront runs in simulation mode. Enter any placeholder card number (for example{' '}
                  <span className="font-mono-tabular text-[#E6ECF2]">4242 4242 4242 4242</span>) to preview the complete receipt flow without charging a real card.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-mono-tabular text-[#8694A4]">Name on Card</span>
                    <input
                      type="text"
                      value={cardName}
                      onChange={(e) => setCardName(e.target.value)}
                      placeholder="Clara Lindholm"
                      className="mt-1.5 w-full bg-[#0C1117] border border-[#E6ECF2]/15 focus:border-[#E5A038] px-3.5 py-2.5 text-sm text-[#E6ECF2] rounded-sm focus:outline-none"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-mono-tabular text-[#8694A4]">Card Number</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                      placeholder="4242 4242 4242 4242"
                      className="mt-1.5 w-full bg-[#0C1117] border border-[#E6ECF2]/15 focus:border-[#E5A038] px-3.5 py-2.5 text-sm font-mono-tabular text-[#E6ECF2] rounded-sm focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-mono-tabular text-[#8694A4]">Expiry (MM/YY)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                      placeholder="09/29"
                      className="mt-1.5 w-full bg-[#0C1117] border border-[#E6ECF2]/15 focus:border-[#E5A038] px-3.5 py-2.5 text-sm font-mono-tabular text-[#E6ECF2] rounded-sm focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-mono-tabular text-[#8694A4]">Security Code</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cardCvc}
                      onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="418"
                      className="mt-1.5 w-full bg-[#0C1117] border border-[#E6ECF2]/15 focus:border-[#E5A038] px-3.5 py-2.5 text-sm font-mono-tabular text-[#E6ECF2] rounded-sm focus:outline-none"
                    />
                  </label>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl text-[#E6ECF2]">
                  04. Review &amp; Place Simulated Order
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 p-5 bg-[#0C1117] border border-[#E6ECF2]/12 rounded-sm text-sm">
                  <div>
                    <p className="text-xs font-mono-tabular text-[#8694A4] mb-1">Ship To</p>
                    <p className="text-[#E6ECF2]">{shipping.fullName}</p>
                    <p className="text-[#A5B2C1]">{shipping.address}</p>
                    <p className="text-[#A5B2C1]">
                      {shipping.city}, {shipping.postalCode}
                    </p>
                    <p className="text-[#A5B2C1]">{shipping.country}</p>
                    <p className="text-[#6C7A8B] text-xs mt-1">{shipping.email}</p>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-mono-tabular text-[#8694A4] mb-1">Dispatch</p>
                      <p className="text-[#E6ECF2]">{selectedDelivery.name}</p>
                      <p className="text-xs text-[#8694A4]">{selectedDelivery.window}</p>
                    </div>
                    <div>
                      <p className="text-xs font-mono-tabular text-[#8694A4] mb-1">Payment</p>
                      <p className="text-[#E6ECF2] font-mono-tabular">
                        Simulated Card •••• {cardNumber.replace(/\D/g, '').slice(-4) || '4242'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Step Controls */}
            <div className="pt-4 flex items-center justify-between gap-4">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep((s) => s - 1);
                  }}
                  className="px-5 py-3 border border-[#E6ECF2]/18 text-sm font-display tracking-wider uppercase text-[#A5B2C1] hover:text-[#E6ECF2] rounded-sm cursor-pointer"
                >
                  Previous Step
                </button>
              ) : (
                <span />
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="px-7 py-3 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-sm font-semibold tracking-wider uppercase rounded-sm transition-colors cursor-pointer"
                >
                  Continue to {STEPS[step].label}
                </button>
              ) : (
                <ButtonToProgress
                  label={`Place Order — ${formatCurrency(total)}`}
                  runningLabel="Authorizing"
                  doneLabel="Confirmed"
                  durationMs={820}
                  onTrigger={handlePlaceOrder}
                  className="px-7 py-3 text-sm"
                />
              )}
            </div>
          </div>

          {/* Persistent Summary Column */}
          <aside className="lg:col-span-5">
            <div className="bg-[#0C1117] border border-[#E6ECF2]/12 rounded-sm p-6 space-y-5 lg:sticky lg:top-24">
              <h3 className="font-display text-2xl text-[#E6ECF2] pb-3 border-b border-[#E6ECF2]/10">
                Order Summary
              </h3>
              <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                {resolvedItems.map((entry) => (
                  <div key={entry.sku} className="flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="text-[#E6ECF2] truncate">{entry.name}</p>
                      <p className="text-xs text-[#8694A4]">
                        {entry.variantName} · Qty {entry.quantity}
                      </p>
                    </div>
                    <span className="font-mono-tabular text-[#E6ECF2] shrink-0">
                      {formatCurrency(entry.unitPrice * entry.quantity)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-4 border-t border-[#E6ECF2]/10 space-y-2 text-sm">
                <div className="flex justify-between text-[#8694A4]">
                  <span>Subtotal</span>
                  <span className="font-mono-tabular text-[#E6ECF2]">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#8694A4]">
                  <span>Freight</span>
                  <span className="font-mono-tabular text-[#E6ECF2]">
                    {shippingCost === 0 ? 'Complimentary' : formatCurrency(shippingCost)}
                  </span>
                </div>
                <div className="flex justify-between text-[#8694A4]">
                  <span>Estimated Duties &amp; Tax</span>
                  <span className="font-mono-tabular text-[#E6ECF2]">{formatCurrency(tax)}</span>
                </div>
                <div className="flex justify-between items-baseline pt-3 border-t border-[#E6ECF2]/10">
                  <span className="font-display text-xl text-[#E6ECF2]">Total</span>
                  <span className="font-display text-3xl font-semibold text-[#E5A038] tabular-nums">
                    {formatCurrency(total)}
                  </span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
