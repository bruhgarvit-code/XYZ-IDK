import React, { useEffect, useRef, useState } from 'react';

interface PhotoMagnifierProps {
  children: React.ReactNode;
  imageSrc?: string;
  zoom?: number;
  lensSize?: number;
  className?: string;
}

/**
 * Circular optical loupe that follows a desktop pointer over a product visual.
 * Uses pure GPU transform + opacity and disables itself cleanly on touch
 * devices and prefers-reduced-motion.
 */
export const PhotoMagnifier: React.FC<PhotoMagnifierProps> = ({
  children,
  imageSrc,
  zoom = 2.2,
  lensSize = 156,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [active, setActive] = useState(false);
  const [coords, setCoords] = useState({ x: 0, y: 0, px: 50, py: 50, w: 1, h: 1 });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setEnabled(finePointer.matches && !reduced.matches);
    sync();
    finePointer.addEventListener('change', sync);
    reduced.addEventListener('change', sync);
    return () => {
      finePointer.removeEventListener('change', sync);
      reduced.removeEventListener('change', sync);
    };
  }, []);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    setCoords({
      x,
      y,
      px: (x / rect.width) * 100,
      py: (y / rect.height) * 100,
      w: rect.width,
      h: rect.height,
    });
    if (!active) setActive(true);
  };

  const handleLeave = () => {
    setActive(false);
  };

  const half = lensSize / 2;

  return (
    <div
      ref={containerRef}
      onPointerMove={handleMove}
      onPointerEnter={handleMove}
      onPointerLeave={handleLeave}
      className={`relative overflow-hidden ${enabled ? 'cursor-crosshair' : ''} ${className}`}
    >
      {children}

      {enabled && active && (
        <div
          aria-hidden="true"
          style={{
            width: lensSize,
            height: lensSize,
            transform: `translate3d(${coords.x - half}px, ${coords.y - half}px, 0)`,
          }}
          className="pointer-events-none absolute top-0 left-0 z-20 rounded-full overflow-hidden border border-[#E5A038]/75 shadow-[0_14px_40px_rgba(0,0,0,0.72),inset_0_0_0_1px_rgba(230,236,242,0.12)] bg-[#070B10] will-change-transform"
        >
          {imageSrc ? (
            <div
              className="origin-top-left pointer-events-none"
              style={{
                width: coords.w,
                height: coords.h,
                transform: `translate3d(${-(coords.x * zoom - half)}px, ${-(coords.y * zoom - half)}px, 0) scale(${zoom})`,
              }}
            >
              <img
                src={imageSrc}
                alt=""
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div
              className="origin-top-left pointer-events-none"
              style={{
                width: coords.w,
                height: coords.h,
                transform: `translate3d(${-(coords.x * zoom - half)}px, ${-(coords.y * zoom - half)}px, 0) scale(${zoom})`,
              }}
            >
              {children}
            </div>
          )}

          {/* Ultra-fine optical reticle crosshair at lens center */}
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-px bg-[#E5A038]/45" />
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-2.5 w-px bg-[#E5A038]/45" />
        </div>
      )}
    </div>
  );
};
