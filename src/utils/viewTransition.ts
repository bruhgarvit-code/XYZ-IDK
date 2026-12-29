import { flushSync } from 'react-dom';

type DocumentWithVT = Document & {
  startViewTransition?: (updateCallback: () => void | Promise<void>) => {
    finished: Promise<void>;
    ready: Promise<void>;
    updateCallbackDone: Promise<void>;
  };
};

/**
 * Triggers a native View Transitions API crossfade when supported and
 * prefers-reduced-motion is not enabled. Falls back cleanly to a direct
 * state update in older browsers or when reduced motion is requested.
 */
export function runViewTransition(update: () => void): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    update();
    return;
  }

  const prefersReduced =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const doc = document as DocumentWithVT;

  if (prefersReduced || typeof doc.startViewTransition !== 'function') {
    update();
    return;
  }

  try {
    doc.startViewTransition(() => {
      flushSync(() => {
        update();
      });
    });
  } catch {
    update();
  }
}
