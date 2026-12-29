import React, { useImperativeHandle, useRef } from 'react';

export interface CinemaOverlayHandle {
  /**
   * Direct-DOM update of the warm golden anamorphic horizontal lens flare from
   * normalized screen coordinates (0..1) with zero React re-renders per frame.
   */
  updateFlare: (xNorm: number, yNorm: number, visibility: number) => void;
}

interface CinemaOverlayProps {
  enabled: boolean;
}

// Lightweight inline SVG organic film grain pattern (100% offline, zero asset load)
const FILM_GRAIN_SVG = `url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.88' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.52'/%3E%3C/svg%3E")`;

/**
 * Purely visual Interstellar 70mm Panavision anamorphic finishing layer:
 * - Two-band warm golden horizontal streak: crisp filament core + soft honey haze
 * - Dual subtle opposite-axis bokeh ghosts simulating multi-element anamorphic glass
 * - Whisper-light 70mm organic film grain & deep-space corner vignette
 * Zero backdrop-blur over WebGL, zero audio, completely pointer-events-none.
 */
export const CinemaOverlay = React.forwardRef<CinemaOverlayHandle, CinemaOverlayProps>(
  ({ enabled }, ref) => {
    const coreStreakRef = useRef<HTMLDivElement>(null);
    const hazeStreakRef = useRef<HTMLDivElement>(null);
    const ghostRef = useRef<HTMLDivElement>(null);
    const ghostRingRef = useRef<HTMLDivElement>(null);
    const enabledRef = useRef(enabled);
    enabledRef.current = enabled;

    useImperativeHandle(ref, () => ({
      updateFlare: (xNorm: number, yNorm: number, visibility: number) => {
        const core = coreStreakRef.current;
        const haze = hazeStreakRef.current;
        const ghost = ghostRef.current;
        const ring = ghostRingRef.current;
        const v = enabledRef.current ? Math.max(0, Math.min(1, visibility)) : 0;
        const xp = `${(xNorm * 100).toFixed(2)}%`;
        const yp = `${(yNorm * 100).toFixed(2)}%`;

        if (core) {
          core.style.opacity = String((v * 0.56).toFixed(3));
          core.style.top = yp;
          core.style.background = `radial-gradient(ellipse 38% 100% at ${xp} 50%, rgba(255,238,196,0.92) 0%, rgba(244,178,72,0.52) 22%, rgba(212,110,28,0.16) 54%, rgba(0,0,0,0) 100%)`;
        }
        if (haze) {
          haze.style.opacity = String((v * 0.30).toFixed(3));
          haze.style.top = yp;
          haze.style.background = `radial-gradient(ellipse 52% 100% at ${xp} 50%, rgba(246,184,82,0.48) 0%, rgba(224,132,38,0.22) 32%, rgba(168,78,20,0.08) 62%, rgba(0,0,0,0) 100%)`;
        }
        if (ghost) {
          ghost.style.opacity = String((v * 0.18).toFixed(3));
          ghost.style.left = `${((1 - xNorm) * 100).toFixed(2)}%`;
          ghost.style.top = `${((1 - yNorm) * 100).toFixed(2)}%`;
        }
        if (ring) {
          const rx = 0.5 + (0.5 - xNorm) * 0.52;
          const ry = 0.5 + (0.5 - yNorm) * 0.52;
          ring.style.opacity = String((v * 0.14).toFixed(3));
          ring.style.left = `${(rx * 100).toFixed(2)}%`;
          ring.style.top = `${(ry * 100).toFixed(2)}%`;
        }
      },
    }));

    if (!enabled) return null;

    return (
      <div className="pointer-events-none absolute inset-0 z-[4] overflow-hidden" aria-hidden="true">
        {/* Wide soft warm honey-amber dispersion halo */}
        <div
          ref={hazeStreakRef}
          className="absolute left-0 right-0 top-0 h-[28px] -translate-y-1/2 will-change-transform mix-blend-screen"
          style={{
            opacity: 0,
            filter: 'blur(3.5px)',
          }}
        />

        {/* Crisp narrow Panavision golden anamorphic filament streak */}
        <div
          ref={coreStreakRef}
          className="absolute left-0 right-0 top-0 h-[3px] -translate-y-1/2 will-change-transform mix-blend-screen"
          style={{
            opacity: 0,
            filter: 'blur(0.4px)',
          }}
        />

        {/* Far opposite-axis diffused golden bokeh disc */}
        <div
          ref={ghostRef}
          className="absolute w-24 h-24 -translate-x-1/2 -translate-y-1/2 rounded-full mix-blend-screen"
          style={{
            opacity: 0,
            background:
              'radial-gradient(circle, rgba(255,220,148,0.28) 0%, rgba(229,152,48,0.16) 46%, rgba(229,152,48,0) 74%)',
          }}
        />

        {/* Inner opposite-axis delicate amber aperture ghost ring */}
        <div
          ref={ghostRingRef}
          className="absolute w-14 h-14 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#F4B452]/40 mix-blend-screen"
          style={{
            opacity: 0,
            background:
              'radial-gradient(circle, rgba(255,212,130,0) 56%, rgba(244,172,62,0.16) 84%, rgba(244,172,62,0) 100%)',
          }}
        />

        {/* Subtle warm IMAX shadow grade + corner radial vignette */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 84% 78% at 50% 48%, rgba(0,0,0,0) 50%, rgba(4,5,10,0.34) 84%, rgba(2,3,6,0.68) 100%), linear-gradient(180deg, rgba(26,16,6,0.05) 0%, rgba(0,0,0,0) 36%, rgba(20,12,4,0.07) 100%)',
          }}
        />

        {/* Whisper-light 70mm organic film grain */}
        <div
          className="absolute inset-0 opacity-[0.045] mix-blend-overlay"
          style={{
            backgroundImage: FILM_GRAIN_SVG,
            backgroundSize: '180px 180px',
          }}
        />
      </div>
    );
  }
);

CinemaOverlay.displayName = 'CinemaOverlay';
