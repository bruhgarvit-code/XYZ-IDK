import React, { useEffect, useState } from 'react';

const SCRAMBLE_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789·°';

interface TextScrambleProps {
  text: string;
  durationMs?: number;
  className?: string;
}

/**
 * Whisper-quiet headline scramble that resolves once on mount.
 * Keeps the exact real string permanently readable for screen readers and SEO
 * while rendering the ephemeral glyph pass in an aria-hidden visual layer.
 */
export const TextScramble: React.FC<TextScrambleProps> = ({
  text,
  durationMs = 680,
  className = '',
}) => {
  const [display, setDisplay] = useState<string>(text);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReduced =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    if (prefersReduced) {
      setDisplay(text);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const chars = Array.from(text);

    // Deterministic per-character settle thresholds keep the wave calm and ordered
    const thresholds = chars.map((_, idx) => {
      const ratio = chars.length > 1 ? idx / (chars.length - 1) : 0;
      return 0.18 + ratio * 0.72;
    });

    let lastSwap = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / durationMs);

      if (progress >= 1) {
        setDisplay(text);
        return;
      }

      // Throttle glyph swaps (~22 fps) so settling feels deliberate, not frantic
      if (now - lastSwap >= 44) {
        lastSwap = now;
        const next = chars
          .map((ch, idx) => {
            if (ch === ' ' || ch === '\u00A0') return ch;
            if (progress >= thresholds[idx]) return ch;
            const pick = Math.floor(Math.random() * SCRAMBLE_GLYPHS.length);
            return SCRAMBLE_GLYPHS[pick];
          })
          .join('');
        setDisplay(next);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [durationMs, text]);

  return (
    <span className={`relative inline-block ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{display}</span>
    </span>
  );
};
