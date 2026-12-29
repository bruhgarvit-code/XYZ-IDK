import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2.5 px-3.5 py-2 bg-[#1B160F] border border-[#E5A038]/50 text-[#E6ECF2] text-xs font-mono-tabular shadow-xl rounded-sm"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#E5A038]" />
      <span>Offline Mode — Serving cached globe &amp; catalog</span>
    </div>
  );
};

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#E6ECF2]/20 hover:border-[#E5A038] text-xs font-display tracking-wider uppercase text-[#E6ECF2] hover:text-[#E5A038] transition-colors rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        Install Offline App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#E6ECF2]/20 hover:border-[#E5A038] text-xs font-display tracking-wider uppercase text-[#E6ECF2] transition-colors rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Install on iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm bg-[#0C1117] border border-[#E6ECF2]/15 p-6 rounded-sm shadow-2xl">
              <h3 className="font-display text-2xl text-[#E6ECF2]">
                Install Meridian
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#A5B2C1]">
                1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.<br />
                2. Scroll down and select <strong>Add to Home Screen</strong> for full offline access to the globe and catalog.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full py-2.5 bg-[#E5A038] text-[#05070A] font-display text-sm font-semibold tracking-wider uppercase rounded-sm cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
