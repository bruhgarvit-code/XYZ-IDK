import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { ExternalLink, RefreshCw, WifiOff } from 'lucide-react';
import type { CCTVCamera } from '../data/surveillanceAndSat';

interface LiveCameraPlayerProps {
  camera: CCTVCamera;
  /** 0 = live feed, 1..N = real prior archived snapshot index (when camera.archiveUrls exists) */
  archiveIndex?: number;
  isPlaying: boolean;
  /** Compact mode for multi-camera grid cards */
  compact?: boolean;
  className?: string;
}

function safeHttpsUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function withCacheBust(url: string, tick: number): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_ts=${tick}`;
}

export const LiveCameraPlayer: React.FC<LiveCameraPlayerProps> = ({
  camera,
  archiveIndex = 0,
  isPlaying,
  compact = false,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(() => Date.now());
  const [streamStatus, setStreamStatus] = useState<'connecting' | 'live' | 'fallback' | 'error'>(
    'connecting'
  );
  const [lastUpdated, setLastUpdated] = useState<string>(() =>
    new Date().toISOString().slice(11, 19)
  );
  const [isRefreshing, setIsRefreshing] = useState(false);

  const safeStreamUrl = safeHttpsUrl(camera.streamUrl);
  const safeVideoUrl = safeHttpsUrl(camera.videoUrl);
  const safeSnapshotUrl = safeHttpsUrl(camera.snapshotUrl);
  const safeSourceUrl = safeHttpsUrl(camera.sourceUrl);
  const safeArchiveUrl =
    archiveIndex > 0 && camera.archiveUrls?.[archiveIndex - 1]
      ? safeHttpsUrl(camera.archiveUrls[archiveIndex - 1])
      : null;

  const isViewingArchive = archiveIndex > 0 && Boolean(safeArchiveUrl);
  const effectiveMode: 'hls' | 'mp4' | 'snapshot' = isViewingArchive
    ? 'snapshot'
    : camera.feedType === 'hls' && safeStreamUrl && streamStatus !== 'fallback'
      ? 'hls'
      : camera.feedType === 'mp4' && safeVideoUrl && streamStatus !== 'fallback'
        ? 'mp4'
        : 'snapshot';

  // Reset status when camera changes
  useEffect(() => {
    setStreamStatus('connecting');
    setRefreshTick(Date.now());
    setLastUpdated(new Date().toISOString().slice(11, 19));
  }, [camera.id, isViewingArchive]);

  // Attach HLS.js live stream for Caltrans .m3u8 feeds
  useEffect(() => {
    if (effectiveMode !== 'hls' || !safeStreamUrl) return;
    const video = videoRef.current;
    if (!video) return;

    let hls: Hls | null = null;
    let disposed = false;

    const handleCanPlay = () => {
      if (disposed) return;
      setStreamStatus('live');
      setLastUpdated(new Date().toISOString().slice(11, 19));
      if (isPlaying) {
        video.play().catch(() => {
          // Autoplay might be paused by browser power-saving; poster stays visible
        });
      }
    };

    const handleFallback = () => {
      if (disposed) return;
      setStreamStatus('fallback');
    };

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = safeStreamUrl;
      video.addEventListener('loadedmetadata', handleCanPlay);
      video.addEventListener('error', handleFallback);
    } else if (Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 15,
        manifestLoadingMaxRetry: 2,
        levelLoadingMaxRetry: 2,
      });
      hls.loadSource(safeStreamUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, handleCanPlay);
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          handleFallback();
        }
      });
    } else {
      handleFallback();
    }

    return () => {
      disposed = true;
      video.removeEventListener('loadedmetadata', handleCanPlay);
      video.removeEventListener('error', handleFallback);
      if (hls) {
        hls.destroy();
      }
    };
  }, [effectiveMode, safeStreamUrl, isPlaying]);

  // Sync play/pause state onto video element
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (effectiveMode === 'hls' || effectiveMode === 'mp4') {
      if (isPlaying) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    }
  }, [isPlaying, effectiveMode]);

  // Auto-refresh live snapshots & TfL MP4 clips continuously when playing
  useEffect(() => {
    if (!isPlaying || isViewingArchive) return;
    if (effectiveMode !== 'snapshot' && effectiveMode !== 'mp4') return;
    const intervalMs = Math.max(15, camera.refreshSeconds || 30) * 1000;
    const id = window.setInterval(() => {
      setRefreshTick(Date.now());
      setLastUpdated(new Date().toISOString().slice(11, 19));
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPlaying, isViewingArchive, effectiveMode, camera.refreshSeconds]);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    setStreamStatus('connecting');
    setRefreshTick(Date.now());
    setLastUpdated(new Date().toISOString().slice(11, 19));
    window.setTimeout(() => setIsRefreshing(false), 600);
  };

  const activeImgSrc = isViewingArchive
    ? safeArchiveUrl
    : safeSnapshotUrl
      ? withCacheBust(safeSnapshotUrl, refreshTick)
      : null;

  const badgeText = isViewingArchive
    ? `ARCHIVE #${archiveIndex}`
    : effectiveMode === 'hls'
      ? streamStatus === 'live'
        ? 'LIVE VIDEO (HLS)'
        : 'CONNECTING HLS…'
      : effectiveMode === 'mp4'
        ? streamStatus === 'live'
          ? 'LIVE CLIP (MP4)'
          : 'LOADING CLIP…'
        : streamStatus === 'error'
          ? 'FEED OFFLINE'
          : 'LIVE SNAPSHOT';

  const badgeColor = isViewingArchive
    ? 'text-[#E5A038]'
    : streamStatus === 'error'
      ? 'text-[#E5A038]'
      : 'text-[#E5A038]';

  return (
    <div
      className={`relative w-full h-full bg-[#070A0F] border border-[#E6ECF2]/12 overflow-hidden select-none ${className}`}
      aria-label={`Live public camera footage for ${camera.label}`}
    >
      {/* === REAL LIVE HLS VIDEO STREAM === */}
      {effectiveMode === 'hls' && safeStreamUrl && (
        <video
          ref={videoRef}
          autoPlay={isPlaying}
          muted
          playsInline
          poster={safeSnapshotUrl ?? undefined}
          className="w-full h-full object-cover block bg-[#05070A]"
        />
      )}

      {/* === REAL LIVE LOOPING MP4 TRAFFIC CLIP (TfL JamCams) === */}
      {effectiveMode === 'mp4' && safeVideoUrl && (
        <video
          ref={videoRef}
          key={`${safeVideoUrl}-${refreshTick}`}
          src={withCacheBust(safeVideoUrl, refreshTick)}
          poster={safeSnapshotUrl ?? undefined}
          autoPlay={isPlaying}
          muted
          loop
          playsInline
          onLoadedData={() => {
            setStreamStatus('live');
            setLastUpdated(new Date().toISOString().slice(11, 19));
          }}
          onError={() => setStreamStatus('fallback')}
          className="w-full h-full object-cover block bg-[#05070A]"
        />
      )}

      {/* === REAL LIVE AUTO-REFRESHING PUBLIC SNAPSHOT / ARCHIVE FRAME === */}
      {effectiveMode === 'snapshot' && activeImgSrc && streamStatus !== 'error' && (
        <img
          src={activeImgSrc}
          alt={`Live public camera: ${camera.label}`}
          referrerPolicy="no-referrer"
          onLoad={() => {
            if (streamStatus === 'connecting' || streamStatus === 'fallback') {
              setStreamStatus('live');
            }
            setLastUpdated(new Date().toISOString().slice(11, 19));
          }}
          onError={() => setStreamStatus('error')}
          className="w-full h-full object-cover block bg-[#05070A]"
        />
      )}

      {/* === OFFLINE / UNAVAILABLE STATE === */}
      {(streamStatus === 'error' || (!activeImgSrc && effectiveMode === 'snapshot')) && (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-center px-4 bg-[#070A0F]">
          <WifiOff className="w-7 h-7 text-[#E5A038]/80" />
          <p className="text-xs font-mono-tabular text-[#E6ECF2]">
            Public feed temporarily unavailable
          </p>
          <p className="text-[11px] text-[#6C7A8B] max-w-xs">
            {camera.sourceAgency} may be rotating or rate-limiting this camera.
          </p>
          <button
            type="button"
            onClick={handleManualRefresh}
            className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 bg-[#121820] border border-[#E6ECF2]/18 hover:border-[#E5A038] text-[11px] font-mono-tabular text-[#E6ECF2] cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Retry Live Feed
          </button>
        </div>
      )}

      {/* Top-Left Timestamp & Agency Tag */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-2">
        <span className="px-2 py-0.5 bg-[#05070A]/82 border border-[#E6ECF2]/12 text-[10px] font-mono-tabular text-[#E6ECF2]">
          {lastUpdated} UTC
        </span>
        {!compact && (
          <span className="hidden sm:inline px-2 py-0.5 bg-[#05070A]/82 border border-[#E6ECF2]/12 text-[10px] font-mono-tabular text-[#9AA7B6] truncate max-w-[200px]">
            {camera.sourceAgency}
          </span>
        )}
      </div>

      {/* Top-Right Live Indicator + Refresh */}
      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
        <span
          className={`pointer-events-none inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#05070A]/84 border border-[#E6ECF2]/14 text-[10px] font-mono-tabular ${badgeColor}`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isViewingArchive
                ? 'bg-[#E5A038]'
                : streamStatus === 'error'
                  ? 'bg-[#E5A038]'
                  : 'bg-[#E5A038] animate-pulse'
            }`}
          />
          {badgeText}
        </span>

        {!isViewingArchive && (
          <button
            type="button"
            onClick={handleManualRefresh}
            title="Refresh live feed"
            aria-label="Refresh live camera feed"
            className="p-1 bg-[#05070A]/84 border border-[#E6ECF2]/14 hover:border-[#E5A038] text-[#A5B2C1] hover:text-[#E6ECF2] cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* Bottom Location Strip */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
        <span className="px-2 py-0.5 bg-[#05070A]/82 border border-[#E6ECF2]/10 text-[10px] font-mono-tabular text-[#B6C2D0] truncate">
          {camera.city.toUpperCase()} / {camera.heading}
          {!compact && ` / ${camera.resolution}`}
        </span>
        {!compact && safeSourceUrl && (
          <a
            href={safeSourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pointer-events-auto inline-flex items-center gap-1 px-2 py-0.5 bg-[#05070A]/84 border border-[#E6ECF2]/14 hover:border-[#E5A038] text-[10px] font-mono-tabular text-[#E5A038] shrink-0"
          >
            Source
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        )}
      </div>
    </div>
  );
};
