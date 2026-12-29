import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Search, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { audioSynth } from '../utils/audioSynth';

/* ── 1. Audio Synthesis Top-Bar Mute Toggle (muted by default) ─────────────── */
export const AudioToggleButton: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [on, setOn] = useState<boolean>(() => audioSynth.isEnabled());
  useEffect(() => audioSynth.subscribe(setOn), []);
  return (
    <button
      type="button"
      onClick={() => audioSynth.toggle()}
      title={on ? 'Mute synthesized audio' : 'Enable subtle synthesized audio'}
      aria-label={on ? 'Mute synthesized audio' : 'Enable subtle synthesized audio'}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-mono-tabular uppercase tracking-[0.14em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
        on
          ? 'text-[#E5A038]'
          : 'text-[#8D9CAD]/80 hover:text-[#E6ECF2]'
      } ${className}`}
    >
      {on ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
      <span className="hidden xl:inline">{on ? 'Audio On' : 'Audio'}</span>
    </button>
  );
};

/* ── 2. Gliding Tab Bar (shared sliding Solar Amber underline) ─────────────── */
export interface GlidingTabItem<T extends string> {
  id: T;
  label: string;
}

export function GlidingTabs<T extends string>({
  items,
  activeId,
  onSelect,
  variant = 'underline',
  className = '',
}: {
  items: GlidingTabItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  variant?: 'underline' | 'segmented';
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    const update = () => {
      const container = containerRef.current;
      const el = btnRefs.current[activeId];
      if (!container || !el) return;
      const cRect = container.getBoundingClientRect();
      const bRect = el.getBoundingClientRect();
      setIndicator({
        left: bRect.left - cRect.left,
        width: bRect.width,
        ready: true,
      });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [activeId, items.length]);

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center ${
        variant === 'segmented' ? 'gap-0.5 p-0.5 bg-[#05070A]/40 border border-[#E6ECF2]/[0.07]' : 'gap-6'
      } ${className}`}
    >
      {indicator.ready && (
        <span
          aria-hidden="true"
          style={{
            transform: `translateX(${indicator.left}px)`,
            width: `${indicator.width}px`,
          }}
          className={`pointer-events-none absolute transition-[transform,width] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            variant === 'segmented'
              ? 'inset-y-0.5 left-0 bg-[#E5A038]/12 border-b border-[#E5A038]/80'
              : 'bottom-0 left-0 h-px bg-[#E5A038]'
          }`}
        />
      )}
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(node) => {
              btnRefs.current[item.id] = node;
            }}
            type="button"
            onClick={() => {
              if (!active) audioSynth.playTabGlide();
              onSelect(item.id);
            }}
            className={`relative z-10 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              variant === 'segmented'
                ? `px-2.5 py-1 text-[10px] font-mono-tabular uppercase tracking-wider ${
                    active ? 'text-[#E5A038]' : 'text-[#8E9CAD] hover:text-[#E6ECF2]'
                  }`
                : `py-1 text-[11px] font-mono-tabular uppercase tracking-[0.12em] ${
                    active ? 'text-[#E5A038]' : 'text-[#9AA7B6] hover:text-[#E6ECF2]'
                  }`
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/* ── 3. Toggle Squash (spring squash-and-stretch flip switch) ──────────────── */
export const ToggleSquash: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  className?: string;
}> = ({ checked, onChange, label, className = '' }) => {
  const [animClass, setAnimClass] = useState('');
  const firstMount = useRef(true);

  useEffect(() => {
    if (firstMount.current) {
      firstMount.current = false;
      return;
    }
    setAnimClass(checked ? 'thumb-squash-on' : 'thumb-squash-off');
  }, [checked]);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        const next = !checked;
        audioSynth.playSquash(next);
        onChange(next);
      }}
      className={`inline-flex items-center gap-2 cursor-pointer group ${className}`}
    >
      <span
        className={`relative inline-flex h-[18px] w-[34px] items-center border transition-colors ${
          checked ? 'border-[#E5A038]/80 bg-[#E5A038]/18' : 'border-[#E6ECF2]/18 bg-[#0B0F14]'
        }`}
      >
        <span
          className={`inline-block h-[12px] w-[12px] ml-[2px] transition-colors ${
            checked ? 'bg-[#E5A038]' : 'bg-[#7B8A9B] group-hover:bg-[#E6ECF2]'
          } ${animClass}`}
          style={!animClass ? { transform: `translateX(${checked ? 16 : 0}px)` } : undefined}
        />
      </span>
      <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#9AA7B6] group-hover:text-[#E6ECF2] whitespace-nowrap">
        {label}
      </span>
    </button>
  );
};

/* ── 4. Hold to Delete (fill-progress destructive safety control) ─────────── */
export const HoldToDeleteButton: React.FC<{
  onConfirm: () => void;
  label?: string;
  holdMs?: number;
  className?: string;
}> = ({ onConfirm, label = 'Hold to delete', holdMs = 850, className = '' }) => {
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number | null>(null);
  const lastStepRef = useRef<number>(0);

  const cancel = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    startRef.current = null;
    lastStepRef.current = 0;
    setProgress(0);
  };

  useEffect(() => cancel, []);

  const startHold = () => {
    cancel();
    startRef.current = performance.now();
    const tick = (now: number) => {
      if (startRef.current === null) return;
      const p = Math.min(1, (now - startRef.current) / holdMs);
      setProgress(p);
      if (p - lastStepRef.current > 0.14) {
        lastStepRef.current = p;
        audioSynth.playHoldStep(p);
      }
      if (p >= 1) {
        cancel();
        audioSynth.playComplete();
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  return (
    <button
      type="button"
      onPointerDown={startHold}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && startRef.current === null) startHold();
      }}
      onKeyUp={cancel}
      aria-label={label}
      className={`relative overflow-hidden inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#E6ECF2]/[0.07] text-[10px] font-mono-tabular uppercase tracking-[0.12em] text-[#8D9CAD] hover:text-[#E6ECF2] hover:border-[#E5A038]/40 select-none cursor-pointer transition-colors ${className}`}
    >
      <span
        aria-hidden="true"
        style={{ transform: `scaleX(${progress})`, transformOrigin: 'left center' }}
        className="absolute inset-0 bg-[#E5A038]/35 pointer-events-none"
      />
      <Trash2 className="relative z-10 w-3 h-3" />
      <span className="relative z-10 whitespace-nowrap">{progress > 0.05 ? `${Math.round(progress * 100)}%` : label}</span>
    </button>
  );
};

/* ── 5. Button to Progress (morphs into inline bar + checkmark) ────────────── */
export const ButtonToProgress: React.FC<{
  label: string;
  runningLabel?: string;
  doneLabel?: string;
  durationMs?: number;
  onTrigger: () => void | Promise<void>;
  className?: string;
}> = ({
  label,
  runningLabel = 'Processing',
  doneLabel = 'Complete',
  durationMs = 780,
  onTrigger,
  className = '',
}) => {
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [progress, setProgress] = useState(0);

  const run = async () => {
    if (phase === 'running') return;
    setPhase('running');
    setProgress(0);
    audioSynth.playTick();
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      setProgress(p);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    await onTrigger();
    await new Promise((r) => setTimeout(r, Math.max(0, durationMs - (performance.now() - start))));
    setProgress(1);
    setPhase('done');
    audioSynth.playComplete();
    setTimeout(() => {
      setPhase('idle');
      setProgress(0);
    }, 1150);
  };

  return (
    <button
      type="button"
      onClick={run}
      className={`relative overflow-hidden inline-flex items-center justify-center gap-1.5 px-3 py-1.5 border text-[10px] font-mono-tabular uppercase tracking-[0.14em] cursor-pointer transition-colors ${
        phase === 'done'
          ? 'border-[#E5A038]/60 bg-[#E5A038]/18 text-[#E5A038]'
          : 'border-[#E5A038]/35 bg-[#E5A038]/[0.07] text-[#E6ECF2] hover:text-[#E5A038] hover:border-[#E5A038]/65'
      } ${className}`}
    >
      {phase === 'running' && (
        <span
          aria-hidden="true"
          style={{ transform: `scaleX(${progress})`, transformOrigin: 'left center' }}
          className="absolute inset-0 bg-[#E5A038]/40 pointer-events-none"
        />
      )}
      {phase === 'done' && <Check className="relative z-10 w-3.5 h-3.5" />}
      <span className="relative z-10 whitespace-nowrap">
        {phase === 'running' ? `${runningLabel} ${Math.round(progress * 100)}%` : phase === 'done' ? doneLabel : label}
      </span>
    </button>
  );
};

/* ── 6. Menu From The Button (anchored origin-scaled unfold menu) ──────────── */
export interface MenuActionItem {
  id: string;
  label: string;
  sub?: string;
  onSelect: () => void;
}

export const MenuFromButton: React.FC<{
  label: string;
  items: MenuActionItem[];
  className?: string;
  dropUp?: boolean;
}> = ({ label, items, className = '', dropUp = false }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onDoc);
    return () => window.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => {
          audioSynth.playMenuUnfold();
          setOpen((v) => !v);
        }}
        className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#E6ECF2]/[0.07] bg-transparent hover:border-[#E5A038]/40 text-[10px] font-mono-tabular uppercase tracking-[0.12em] text-[#E6ECF2]/88 hover:text-[#E5A038] cursor-pointer transition-colors whitespace-nowrap"
      >
        <span>{label}</span>
        <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${open ? (dropUp ? 'text-[#E5A038]' : 'rotate-180 text-[#E5A038]') : dropUp ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          className={`animate-menu-unfold absolute right-0 z-40 min-w-[205px] bg-[#070B10]/94 border border-[#E6ECF2]/10 py-1 shadow-2xl ${
            dropUp ? 'bottom-full mb-2.5 origin-bottom-right' : 'top-full mt-1.5'
          }`}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                audioSynth.playTick();
                setOpen(false);
                item.onSelect();
              }}
              className="w-full px-3 py-2 text-left hover:bg-[#E5A038]/12 transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#E6ECF2]">{item.label}</div>
              {item.sub && <div className="text-[10px] text-[#7B8A9B] mt-0.5">{item.sub}</div>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* ── 7. Search Unroll (icon button expands inline into live input) ─────────── */
export const SearchUnroll: React.FC<{
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  onOpenPalette?: () => void;
}> = ({ value, onChange, placeholder = 'Search...', onOpenPalette }) => {
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (expanded) inputRef.current?.focus();
  }, [expanded]);

  return (
    <div
      className={`inline-flex items-center transition-[width,border-color,background-color] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden ${
        expanded
          ? 'w-[180px] sm:w-[220px] border-b border-[#E5A038]/60 bg-transparent'
          : 'w-[30px] border-b border-transparent bg-transparent hover:text-[#E5A038]'
      }`}
    >
      <button
        type="button"
        onClick={() => {
          audioSynth.playTick();
          if (expanded && onOpenPalette && !value) {
            onOpenPalette();
          } else {
            setExpanded((v) => !v);
          }
        }}
        title="Unroll search"
        aria-label="Toggle search"
        className="w-[30px] h-[28px] inline-flex items-center justify-center shrink-0 text-[#9AA7B6] hover:text-[#E5A038] cursor-pointer"
      >
        <Search className="w-3.5 h-3.5" />
      </button>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setExpanded(false);
            onChange('');
          } else if (e.key === 'Enter' && onOpenPalette) {
            onOpenPalette();
          }
        }}
        placeholder={placeholder}
        className="w-full min-w-0 bg-transparent text-[11px] font-mono-tabular text-[#E6ECF2] placeholder:text-[#6B7A8C] focus:outline-none pr-1"
      />
      {expanded && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            setExpanded(false);
          }}
          aria-label="Close search"
          className="px-1.5 text-[#7B8A9B] hover:text-[#E6ECF2] cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};

/* ── 8. Drag Tilt Card (pointer perspective tilt + subtle amber sheen) ─────── */
export const DragTiltCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  maxDeg?: number;
}> = ({ children, className = '', maxDeg = 6 }) => {
  const ref = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `perspective(900px) rotateX(${(-py * maxDeg).toFixed(2)}deg) rotateY(${(px * maxDeg).toFixed(2)}deg) translateZ(0)`;
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '1';
      sheenRef.current.style.background = `radial-gradient(circle at ${(px + 0.5) * 100}% ${(py + 0.5) * 100}%, rgba(229,160,56,0.12), transparent 55%)`;
    }
  };

  const onLeave = () => {
    if (ref.current) ref.current.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg)';
    if (sheenRef.current) sheenRef.current.style.opacity = '0';
  };

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={{ transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)' }}
      className={`relative ${className}`}
    >
      <div ref={sheenRef} aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 z-10" />
      {children}
    </div>
  );
};

/* ── 9. Elastic Pull Container (damped rubber-band drag response) ──────────── */
export const ElasticPullContainer: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => {
  const [offsetY, setOffsetY] = useState(0);
  const startYRef = useRef<number | null>(null);
  const draggingRef = useRef(false);

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    startYRef.current = e.clientY;
    draggingRef.current = true;
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || startYRef.current === null) return;
    const raw = e.clientY - startYRef.current;
    // Rubber-band logarithmic resistance curve
    const damped = Math.sign(raw) * Math.min(44, Math.sqrt(Math.abs(raw)) * 3.2);
    setOffsetY(damped);
  };
  const onUp = () => {
    draggingRef.current = false;
    startYRef.current = null;
    setOffsetY(0);
  };

  return (
    <div
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={onUp}
      style={{
        transform: `translateY(${offsetY}px)`,
        transition: draggingRef.current ? 'none' : 'transform 420ms cubic-bezier(0.22, 1.35, 0.36, 1)',
      }}
      className={className}
    >
      {children}
    </div>
  );
};

/* ── 10. Staggered Reveal (IntersectionObserver viewport entrance) ─────────── */
export const StaggerReveal: React.FC<{
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}> = ({ children, delayMs = 0, className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((en) => en.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`reveal-base ${shown ? 'reveal-in' : ''} ${className}`}
    >
      {children}
    </div>
  );
};

/* ── 11. Skeleton Handoff (titanium shimmer crossfading to live content) ───── */
export const SkeletonHandoff: React.FC<{
  ready: boolean;
  label?: string;
  className?: string;
}> = ({ ready, label = 'Initializing scene', className = '' }) => {
  const [mounted, setMounted] = useState(!ready);
  useEffect(() => {
    if (!ready) {
      setMounted(true);
      return;
    }
    const t = window.setTimeout(() => setMounted(false), 360);
    return () => window.clearTimeout(t);
  }, [ready]);

  if (!mounted) return null;
  return (
    <div
      aria-hidden={ready}
      className={`pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#05070A] transition-opacity duration-350 ${
        ready ? 'opacity-0' : 'opacity-100'
      } ${className}`}
    >
      <div className="w-[240px] max-w-[78vw] space-y-2.5">
        <div className="h-[10px] w-2/3 skeleton-shimmer" />
        <div className="h-[92px] w-full skeleton-shimmer border border-[#E6ECF2]/8" />
        <div className="flex items-center justify-between text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-[#E5A038]">
          <span>{label}</span>
          <span>Meridian</span>
        </div>
      </div>
    </div>
  );
};

/* ── 12. Scroll-Linked Motion Rail (compositor-only progress bar) ─────────── */
export const ScrollProgressRail: React.FC = () => {
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / max));
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${ratio})`;
      }
      raf = 0;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div aria-hidden="true" className="fixed top-0 inset-x-0 h-[2px] z-[60] pointer-events-none bg-transparent">
      <div
        ref={barRef}
        style={{ transform: 'scaleX(0)', transformOrigin: 'left center' }}
        className="h-full w-full bg-[#E5A038]"
      />
    </div>
  );
};
