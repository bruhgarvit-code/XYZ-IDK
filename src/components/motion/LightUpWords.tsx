import React, { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface LightUpWordsProps {
  text: string;
  kicker?: string;
  className?: string;
}

/**
 * Editorial scroll-scrubbed paragraph powered by GSAP ScrollTrigger.
 * Animates only word opacity from 0.24 -> 1.0 as the user scrolls past,
 * keeping full readable text in the DOM and showing 100% static text under
 * prefers-reduced-motion.
 */
export const LightUpWords: React.FC<LightUpWordsProps> = ({
  text,
  kicker,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || typeof window === 'undefined') return;

    const prefersReduced =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const wordNodes = root.querySelectorAll<HTMLElement>('[data-light-word]');

    if (prefersReduced) {
      wordNodes.forEach((n) => {
        n.style.opacity = '1';
      });
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        wordNodes,
        { opacity: 0.24 },
        {
          opacity: 1,
          ease: 'none',
          stagger: 0.08,
          scrollTrigger: {
            trigger: root,
            start: 'top 80%',
            end: 'bottom 48%',
            scrub: 0.45,
          },
        }
      );
    }, root);

    return () => {
      ctx.revert();
    };
  }, [words]);

  return (
    <div ref={containerRef} className={className}>
      {kicker && (
        <p className="mb-6 text-[10px] font-mono-tabular uppercase tracking-[0.24em] text-[#E5A038]/85">
          {kicker}
        </p>
      )}
      <p className="font-serif text-2xl sm:text-3xl md:text-[2.35rem] leading-[1.32] tracking-[-0.01em] text-[#E6ECF2] max-w-[34ch] [text-wrap:balance]">
        {words.map((word, idx) => (
          <React.Fragment key={`${word}-${idx}`}>
            <span
              data-light-word
              className="inline-block will-change-[opacity] transition-none"
              style={{ opacity: 0.24 }}
            >
              {word}
            </span>
            {idx < words.length - 1 ? ' ' : ''}
          </React.Fragment>
        ))}
      </p>
    </div>
  );
};
