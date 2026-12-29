import React, { useState } from 'react';
import { PlateShape, Product } from '../types';

interface StudioProductVisualProps {
  product: Product;
  variantHex?: string;
  className?: string;
  priority?: boolean;
}

const renderElevation = (shape: PlateShape, accent: string, bodyTone: string) => {
  const stroke = '#E5A038';
  switch (shape) {
    case 'compact-terminal':
    case 'flat-dish':
      return (
        <g>
          <path d="M122 146 L278 146 L296 196 L104 196 Z" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          <ellipse cx="200" cy="171" rx="38" ry="13" fill="#0A0E14" stroke={stroke} strokeWidth="1.5" />
          <ellipse cx="200" cy="171" rx="22" ry="7.5" fill="none" stroke={accent} strokeOpacity="0.65" strokeWidth="1" />
          <rect x="184" y="196" width="32" height="22" fill="#18212D" stroke={stroke} strokeWidth="1" />
        </g>
      );
    case 'dipole-hub':
      return (
        <g>
          <line x1="165" y1="74" x2="165" y2="148" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="235" y1="74" x2="235" y2="148" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          <rect x="142" y="144" width="116" height="72" rx="6" fill={bodyTone} stroke={stroke} strokeWidth="1.5" />
          <circle cx="174" cy="178" r="10" fill="#0A0E14" stroke={accent} strokeWidth="1.4" />
          <line x1="202" y1="168" x2="238" y2="168" stroke="#E6ECF2" strokeOpacity="0.38" strokeWidth="2" />
          <line x1="202" y1="180" x2="238" y2="180" stroke="#E6ECF2" strokeOpacity="0.25" strokeWidth="2" />
          <line x1="202" y1="192" x2="226" y2="192" stroke="#E6ECF2" strokeOpacity="0.2" strokeWidth="2" />
        </g>
      );
    case 'rack-relay':
      return (
        <g>
          <rect x="92" y="150" width="216" height="58" rx="3" fill={bodyTone} stroke={stroke} strokeWidth="1.5" />
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x={112 + i * 24} y="166" width="12" height="24" rx="1.5" fill="#090D12" stroke={accent} strokeOpacity="0.7" strokeWidth="1" />
          ))}
          <circle cx="258" cy="178" r="9" fill="#090D12" stroke={stroke} strokeWidth="1.4" />
          <circle cx="284" cy="178" r="4" fill={stroke} />
        </g>
      );
    case 'anemometer':
      return (
        <g>
          <rect x="192" y="114" width="16" height="104" fill={bodyTone} stroke={stroke} strokeWidth="1.3" />
          <rect x="160" y="96" width="80" height="26" rx="13" fill={bodyTone} stroke={stroke} strokeWidth="1.5" />
          <line x1="176" y1="100" x2="176" y2="118" stroke={accent} strokeWidth="2" />
          <line x1="200" y1="100" x2="200" y2="118" stroke={accent} strokeWidth="2" />
          <line x1="224" y1="100" x2="224" y2="118" stroke={accent} strokeWidth="2" />
          <ellipse cx="200" cy="218" rx="34" ry="8" fill="#18212D" stroke={stroke} strokeWidth="1.2" />
        </g>
      );
    case 'radiosonde':
      return (
        <g>
          {[142, 200, 258].map((cx, i) => (
            <g key={cx}>
              <rect x={cx - 18} y={136 + (i === 1 ? -14 : 6)} width="36" height={78 + (i === 1 ? 14 : -6)} rx="8" fill={bodyTone} stroke={stroke} strokeWidth="1.4" />
              <line x1={cx} y1={136 + (i === 1 ? -14 : 6)} x2={cx} y2={88 + (i === 1 ? -12 : 8)} stroke={accent} strokeWidth="1.6" />
              <circle cx={cx} cy={176} r="6" fill="#0A0E14" stroke={stroke} strokeWidth="1.2" />
            </g>
          ))}
        </g>
      );
    case 'hygrometer':
      return (
        <g>
          <rect x="193" y="176" width="14" height="42" fill="#1B2533" stroke={stroke} strokeWidth="1" />
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x="164" y={108 + i * 14} width="72" height="9" rx="4.5" fill={bodyTone} stroke={stroke} strokeOpacity={0.85 - i * 0.1} strokeWidth="1.2" />
          ))}
          <ellipse cx="200" cy="106" rx="38" ry="8" fill={accent} fillOpacity="0.25" stroke={stroke} strokeWidth="1.4" />
        </g>
      );
    case 'hydrophone':
      return (
        <g>
          <path d="M180 112 L220 112 L224 198 L200 218 L176 198 Z" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          <rect x="176" y="138" width="48" height="10" fill={accent} fillOpacity="0.5" stroke={stroke} strokeWidth="1" />
          <rect x="176" y="172" width="48" height="10" fill={accent} fillOpacity="0.5" stroke={stroke} strokeWidth="1" />
          <path d="M200 112 L200 84 Q200 72 214 72 L238 72" fill="none" stroke={stroke} strokeWidth="2.2" />
        </g>
      );
    case 'drift-buoy':
      return (
        <g>
          <path d="M132 198 A68 68 0 0 1 268 198 Z" fill={bodyTone} stroke={stroke} strokeWidth="1.7" />
          <rect x="128" y="196" width="144" height="14" rx="4" fill="#18212D" stroke={stroke} strokeWidth="1.4" />
          <circle cx="200" cy="166" r="18" fill="#0A0E14" stroke={accent} strokeWidth="1.5" />
          <line x1="200" y1="130" x2="200" y2="80" stroke={stroke} strokeWidth="2.2" />
        </g>
      );
    case 'vhf-transceiver':
      return (
        <g>
          <rect x="124" y="140" width="152" height="78" rx="4" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          <rect x="142" y="156" width="76" height="32" rx="2" fill="#080C11" stroke={stroke} strokeOpacity="0.7" strokeWidth="1" />
          <line x1="154" y1="172" x2="204" y2="172" stroke={stroke} strokeWidth="2" />
          <circle cx="246" cy="172" r="15" fill="#0D131B" stroke={accent} strokeWidth="2" />
          <line x1="246" y1="172" x2="255" y2="162" stroke="#E6ECF2" strokeWidth="1.5" />
        </g>
      );
    case 'borehole-probe':
      return (
        <g>
          <rect x="184" y="76" width="32" height="144" rx="14" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          {[104, 128, 152, 176, 196].map((y) => (
            <line key={y} x1="184" y1={y} x2="216" y2={y} stroke={accent} strokeWidth="1.8" />
          ))}
          <path d="M184 134 L166 146 L184 158" fill="none" stroke={stroke} strokeWidth="2" />
          <path d="M216 134 L234 146 L216 158" fill="none" stroke={stroke} strokeWidth="2" />
        </g>
      );
    case 'tiltmeter':
      return (
        <g>
          <path d="M148 188 L170 116 L230 116 L252 188 Z" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          <rect x="138" y="188" width="124" height="18" rx="3" fill="#18212D" stroke={stroke} strokeWidth="1.4" />
          <circle cx="156" cy="212" r="6" fill={stroke} />
          <circle cx="200" cy="212" r="6" fill={stroke} />
          <circle cx="244" cy="212" r="6" fill={stroke} />
          <circle cx="200" cy="148" r="14" fill="#0A0E14" stroke={accent} strokeWidth="1.5" />
        </g>
      );
    case 'seismo-recorder':
      return (
        <g>
          <rect x="118" y="138" width="164" height="80" rx="6" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          <polyline
            points="136,178 152,178 160,156 168,196 178,164 188,186 198,178 216,178"
            fill="none"
            stroke={stroke}
            strokeWidth="2"
          />
          <circle cx="242" cy="166" r="6" fill="#0A0E14" stroke={accent} strokeWidth="1.5" />
          <circle cx="262" cy="166" r="6" fill="#0A0E14" stroke={accent} strokeWidth="1.5" />
          <circle cx="252" cy="190" r="8" fill="#0A0E14" stroke={stroke} strokeWidth="1.5" />
        </g>
      );
    case 'thermal-monocular':
      return (
        <g>
          <rect x="122" y="150" width="156" height="48" rx="22" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          <circle cx="258" cy="174" r="24" fill="#0A0E14" stroke={stroke} strokeWidth="2.2" />
          <circle cx="258" cy="174" r="14" fill="#2E1E12" stroke={accent} strokeWidth="1.4" />
          <rect x="172" y="142" width="38" height="10" rx="3" fill={stroke} />
        </g>
      );
    case 'laser-rangefinder':
      return (
        <g>
          <rect x="136" y="138" width="128" height="72" rx="14" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          <circle cx="230" cy="174" r="18" fill="#0A0E14" stroke={stroke} strokeWidth="2" />
          <circle cx="176" cy="166" r="11" fill="#0A0E14" stroke={accent} strokeWidth="1.5" />
          <circle cx="176" cy="192" r="5" fill={stroke} />
        </g>
      );
    case 'spotting-scope':
      return (
        <g>
          <path d="M110 176 L154 148 L272 132 L286 168 L156 184 L118 202 Z" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          <rect x="188" y="182" width="24" height="36" fill="#18212D" stroke={stroke} strokeWidth="1.2" />
          <line x1="168" y1="145" x2="178" y2="181" stroke={accent} strokeWidth="4" />
        </g>
      );
    case 'relief-map':
      return (
        <g>
          <rect x="116" y="96" width="168" height="122" rx="2" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          <path d="M132 186 Q168 134 202 158 T268 124" fill="none" stroke={stroke} strokeOpacity="0.8" strokeWidth="1.5" />
          <path d="M132 198 Q170 148 206 172 T268 142" fill="none" stroke={accent} strokeOpacity="0.55" strokeWidth="1.1" />
          <path d="M132 168 Q166 118 200 142 T268 112" fill="none" stroke="#E6ECF2" strokeOpacity="0.28" strokeWidth="1" />
        </g>
      );
    case 'field-atlas':
      return (
        <g>
          <rect x="130" y="90" width="140" height="128" rx="3" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          <rect x="130" y="90" width="18" height="128" fill="#0F151E" stroke={stroke} strokeWidth="1.4" />
          <circle cx="209" cy="148" r="28" fill="none" stroke={stroke} strokeWidth="1.3" />
          <ellipse cx="209" cy="148" rx="13" ry="28" fill="none" stroke={accent} strokeOpacity="0.7" strokeWidth="1" />
          <line x1="181" y1="148" x2="237" y2="148" stroke={stroke} strokeOpacity="0.7" strokeWidth="1" />
        </g>
      );
    case 'compass-case':
      return (
        <g>
          <circle cx="200" cy="158" r="56" fill={bodyTone} stroke={stroke} strokeWidth="3.5" />
          <circle cx="200" cy="158" r="46" fill="#0A0E14" stroke={accent} strokeOpacity="0.5" strokeWidth="1.2" />
          <polygon points="200,118 208,158 200,198 192,158" fill={stroke} />
          <polygon points="200,118 208,158 192,158" fill="#E6ECF2" />
          <circle cx="200" cy="158" r="5" fill="#0A0E14" stroke={stroke} strokeWidth="1.5" />
          <path d="M188 100 A12 12 0 0 1 212 100" fill="none" stroke={stroke} strokeWidth="3" />
        </g>
      );
    default:
      return (
        <g>
          <rect x="148" y="118" width="104" height="98" rx="6" fill={bodyTone} stroke={stroke} strokeWidth="1.6" />
          <circle cx="200" cy="166" r="28" fill="#0A0E14" stroke={stroke} strokeWidth="1.5" />
        </g>
      );
  }
};

export const StudioProductVisual: React.FC<StudioProductVisualProps> = ({
  product,
  variantHex,
  className = '',
  priority = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const accent = variantHex || product.variants[0]?.hex || '#E5A038';
  const bodyTone = '#121820';

  if (product.image && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#0B0F14] ${className}`}>
        <img
          src={product.image}
          alt={product.name}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
        {variantHex && (
          <div
            className="pointer-events-none absolute inset-0 mix-blend-color opacity-15 transition-opacity duration-300"
            style={{ backgroundColor: variantHex }}
          />
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden studio-plate flex items-center justify-center ${className}`}>
      <svg
        viewBox="0 0 400 300"
        className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        role="img"
        aria-label={`${product.name} studio elevation`}
      >
        <defs>
          <linearGradient id={`plinth-${product.id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0B0F14" />
            <stop offset="48%" stopColor="#131A24" />
            <stop offset="100%" stopColor="#080C11" />
          </linearGradient>
        </defs>
        {/* Subtle studio horizon & basalt travertine plinth matching generated photography */}
        <polygon points="74,218 326,218 342,272 58,272" fill={`url(#plinth-${product.id})`} />
        <line x1="74" y1="218" x2="326" y2="218" stroke="#E5A038" strokeOpacity="0.32" strokeWidth="1" />
        {/* Soft studio drop shadow */}
        <ellipse cx="200" cy="218" rx="92" ry="7" fill="#000000" fillOpacity="0.52" />
        {/* Subtle technical elevation ticks */}
        <line x1="48" y1="44" x2="64" y2="44" stroke="#E6ECF2" strokeOpacity="0.16" strokeWidth="1" />
        <line x1="336" y1="44" x2="352" y2="44" stroke="#E6ECF2" strokeOpacity="0.16" strokeWidth="1" />
        <text
          x="48"
          y="36"
          fill="#8694A4"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="9"
          letterSpacing="1.2"
        >
          {product.sku}
        </text>
        <text
          x="352"
          y="36"
          textAnchor="end"
          fill="#8694A4"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="9"
          letterSpacing="1.2"
        >
          ELEVATION
        </text>
        {/* Product architectural elevation */}
        {renderElevation(product.plateShape, accent, bodyTone)}
      </svg>
    </div>
  );
};
