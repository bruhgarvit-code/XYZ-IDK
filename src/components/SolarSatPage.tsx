import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { ArrowUpRight, RefreshCw, Satellite, Sun } from 'lucide-react';
import {
  FALLBACK_SPACE_WEATHER,
  KpPoint,
  NASA_SDO_CHANNELS,
  SdoChannel,
  SpaceWeatherSnapshot,
  WindPoint,
} from '../data/solarSystem';
import { fetchLiveSpaceWeather } from '../utils/solarWeather';
import { renderProceduralSdoFallback } from '../utils/solarAssets';

interface SolarSatPageProps {
  onOpenSunWorld: () => void;
  onOpenSolarFeed: () => void;
  onOpenSolarLive: () => void;
}

const SolarWindD3Chart: React.FC<{ data: WindPoint[] }> = ({ data }) => {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    if (data.length === 0) return;

    const w = 540;
    const h = 180;
    const m = { t: 14, r: 16, b: 26, l: 44 };
    const iw = w - m.l - m.r;
    const ih = h - m.t - m.b;

    const g = svg.append('g').attr('transform', `translate(${m.l},${m.t})`);
    const x = d3.scalePoint().domain(data.map((d) => d.time)).range([0, iw]);
    const minS = Math.max(250, (d3.min(data, (d) => d.speed) ?? 350) - 40);
    const maxS = Math.max(minS + 120, (d3.max(data, (d) => d.speed) ?? 600) + 40);
    const y = d3.scaleLinear().domain([minS, maxS]).range([ih, 0]);

    // Subtle horizontal gridlines
    y.ticks(4).forEach((tick) => {
      g.append('line')
        .attr('x1', 0)
        .attr('x2', iw)
        .attr('y1', y(tick))
        .attr('y2', y(tick))
        .attr('stroke', 'rgba(230,236,242,0.08)');
      g.append('text')
        .attr('x', -8)
        .attr('y', y(tick) + 3)
        .attr('text-anchor', 'end')
        .attr('fill', '#7B8A9B')
        .attr('font-size', 9)
        .attr('font-family', 'IBM Plex Mono, monospace')
        .text(`${tick}`);
    });

    const area = d3
      .area<WindPoint>()
      .x((d) => x(d.time) ?? 0)
      .y0(ih)
      .y1((d) => y(d.speed))
      .curve(d3.curveMonotoneX);

    const line = d3
      .line<WindPoint>()
      .x((d) => x(d.time) ?? 0)
      .y((d) => y(d.speed))
      .curve(d3.curveMonotoneX);

    g.append('path').datum(data).attr('fill', 'rgba(244,169,56,0.14)').attr('d', area);
    g.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', '#F4A938')
      .attr('stroke-width', 1.75)
      .attr('d', line);

    // Sparse x labels
    const step = Math.max(1, Math.floor(data.length / 5));
    data.forEach((d, idx) => {
      if (idx % step === 0 || idx === data.length - 1) {
        g.append('text')
          .attr('x', x(d.time) ?? 0)
          .attr('y', ih + 17)
          .attr('text-anchor', 'middle')
          .attr('fill', '#6F7F91')
          .attr('font-size', 9)
          .attr('font-family', 'IBM Plex Mono, monospace')
          .text(d.time);
      }
    });
  }, [data]);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 540 180"
      className="w-full h-auto"
      role="img"
      aria-label="Solar wind speed trend in kilometers per second"
    />
  );
};

const KpIndexD3Chart: React.FC<{ data: KpPoint[] }> = ({ data }) => {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    if (data.length === 0) return;

    const w = 540;
    const h = 180;
    const m = { t: 14, r: 16, b: 26, l: 34 };
    const iw = w - m.l - m.r;
    const ih = h - m.t - m.b;

    const g = svg.append('g').attr('transform', `translate(${m.l},${m.t})`);
    const x = d3.scaleBand().domain(data.map((d, i) => `${d.time}-${i}`)).range([0, iw]).padding(0.24);
    const y = d3.scaleLinear().domain([0, 9]).range([ih, 0]);

    [0, 3, 5, 7, 9].forEach((tick) => {
      g.append('line')
        .attr('x1', 0)
        .attr('x2', iw)
        .attr('y1', y(tick))
        .attr('y2', y(tick))
        .attr('stroke', tick === 5 ? 'rgba(229,160,56,0.32)' : 'rgba(230,236,242,0.08)')
        .attr('stroke-dasharray', tick === 5 ? '3 3' : 'none');
      g.append('text')
        .attr('x', -8)
        .attr('y', y(tick) + 3)
        .attr('text-anchor', 'end')
        .attr('fill', tick === 5 ? '#E5A038' : '#7B8A9B')
        .attr('font-size', 9)
        .attr('font-family', 'IBM Plex Mono, monospace')
        .text(`${tick}`);
    });

    data.forEach((d, i) => {
      const color = d.kp >= 5 ? '#D95D47' : d.kp >= 4 ? '#E5A038' : '#E5A038';
      g.append('rect')
        .attr('x', x(`${d.time}-${i}`) ?? 0)
        .attr('y', y(d.kp))
        .attr('width', x.bandwidth())
        .attr('height', Math.max(2, ih - y(d.kp)))
        .attr('fill', color)
        .attr('opacity', 0.88);
    });

    const step = Math.max(1, Math.floor(data.length / 5));
    data.forEach((d, i) => {
      if (i % step === 0 || i === data.length - 1) {
        g.append('text')
          .attr('x', (x(`${d.time}-${i}`) ?? 0) + x.bandwidth() / 2)
          .attr('y', ih + 17)
          .attr('text-anchor', 'middle')
          .attr('fill', '#6F7F91')
          .attr('font-size', 9)
          .attr('font-family', 'IBM Plex Mono, monospace')
          .text(d.time);
      }
    });
  }, [data]);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 540 180"
      className="w-full h-auto"
      role="img"
      aria-label="Planetary geomagnetic Kp index bar chart"
    />
  );
};

export const SolarSatPage: React.FC<SolarSatPageProps> = ({
  onOpenSunWorld,
  onOpenSolarFeed,
  onOpenSolarLive,
}) => {
  const [activeChannelId, setActiveChannelId] = useState<string>(NASA_SDO_CHANNELS[0].id);
  const [weather, setWeather] = useState<SpaceWeatherSnapshot>(FALLBACK_SPACE_WEATHER);
  const [loading, setLoading] = useState<boolean>(true);
  const [imgBust, setImgBust] = useState<number>(0);
  const [fallbackIds, setFallbackIds] = useState<Record<string, boolean>>({});

  const activeChannel: SdoChannel =
    NASA_SDO_CHANNELS.find((c) => c.id === activeChannelId) ?? NASA_SDO_CHANNELS[0];

  const fallbackDisks = useMemo<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    if (typeof document === 'undefined') return out;
    for (const ch of NASA_SDO_CHANNELS) {
      out[ch.id] = renderProceduralSdoFallback(ch.fallbackMode, 512);
    }
    return out;
  }, []);

  const refreshAll = async () => {
    setLoading(true);
    setFallbackIds({});
    setImgBust(Date.now());
    const snap = await fetchLiveSpaceWeather();
    setWeather(snap);
    setLoading(false);
  };

  useEffect(() => {
    void refreshAll();
  }, []);

  const channelUrl = (ch: SdoChannel) =>
    fallbackIds[ch.id] ? fallbackDisks[ch.id] : imgBust ? `${ch.url}?t=${imgBust}` : ch.url;

  return (
    <section className="max-w-[1340px] mx-auto px-6 md:px-10 py-12 md:py-16 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#E6ECF2]/10">
        <div>
          <p className="text-[11px] font-mono-tabular uppercase tracking-[0.14em] text-[#E5A038]">
            Solar SAT // NASA SDO &amp; NOAA SWPC Observatory
          </p>
          <h1 className="mt-2 font-display font-bold text-5xl md:text-6xl leading-[0.94] text-[#E6ECF2]">
            Multi-Wavelength Solar Deck
          </h1>
          <p className="mt-3 text-[15px] text-[#9AA7B6] max-w-2xl">
            Near-real-time extreme-ultraviolet and magnetogram imagery from NASA’s Solar Dynamics Observatory paired with NOAA Space Weather Prediction Center telemetry. Automatically uses local procedural solar disk synthesis whenever an external feed is unreachable.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#E6ECF2]/18 hover:border-[#E5A038] text-xs font-mono-tabular uppercase tracking-wider text-[#E6ECF2] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#E5A038] ${loading ? 'animate-spin' : ''}`} />
            Refresh Feeds
          </button>
          <button
            type="button"
            onClick={onOpenSunWorld}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#E5A038] hover:bg-[#F2B455] text-[#05070A] font-display text-xs font-bold tracking-[0.1em] uppercase cursor-pointer"
          >
            <Sun className="w-3.5 h-3.5" />
            3D Sun Page
          </button>
        </div>
      </div>

      {/* Telemetry Status Strip (Unboxed monospace) */}
      <div className="py-5 border-b border-[#E6ECF2]/10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-5 font-mono-tabular">
        <div>
          <div className="text-[10px] uppercase text-[#6F7F91]">Data Source</div>
          <div className={`mt-1 text-sm ${weather.source === 'live' ? 'text-[#E5A038]' : 'text-[#E5A038]'}`}>
            {weather.source === 'live' ? 'Live NOAA SWPC' : 'Offline Archive'}
          </div>
          <div className="text-[10px] text-[#6F7F91]">{weather.updatedAt}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase text-[#6F7F91]">Planetary Kp</div>
          <div className="mt-1 text-2xl text-[#E6ECF2]">{weather.latestKp.toFixed(1)}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase text-[#6F7F91]">Solar Wind</div>
          <div className="mt-1 text-2xl text-[#F4A938]">
            {weather.latestSpeed} <span className="text-xs text-[#7B8A9B]">km/s</span>
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase text-[#6F7F91]">Proton Density</div>
          <div className="mt-1 text-2xl text-[#E6ECF2]">
            {weather.latestDensity.toFixed(1)} <span className="text-xs text-[#7B8A9B]">p/cm³</span>
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase text-[#6F7F91]">IMF Total (Bt)</div>
          <div className="mt-1 text-2xl text-[#E6ECF2]">
            {weather.latestBt.toFixed(1)} <span className="text-xs text-[#7B8A9B]">nT</span>
          </div>
        </div>
        <div>
          <div className="text-[10px] uppercase text-[#6F7F91]">IMF Bz (Southward)</div>
          <div className={`mt-1 text-2xl ${weather.latestBz < -3 ? 'text-[#D95D47]' : 'text-[#E5A038]'}`}>
            {weather.latestBz > 0 ? `+${weather.latestBz.toFixed(1)}` : weather.latestBz.toFixed(1)}{' '}
            <span className="text-xs text-[#7B8A9B]">nT</span>
          </div>
        </div>
      </div>

      {/* Primary SDO Multi-Band Viewer */}
      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-[#030508] border border-[#E6ECF2]/12 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#E6ECF2]/10 flex items-center justify-between text-[11px] font-mono-tabular">
            <span className="text-[#E6ECF2] inline-flex items-center gap-2">
              <Satellite className="w-3.5 h-3.5 text-[#E5A038]" />
              {activeChannel.label} · {activeChannel.wavelength}
            </span>
            <span className={fallbackIds[activeChannel.id] ? 'text-[#E5A038]' : 'text-[#E5A038]'}>
              {fallbackIds[activeChannel.id] ? 'Procedural Fallback Disk' : 'NASA SDO Latest'}
            </span>
          </div>
          <div className="relative aspect-square max-h-[580px] mx-auto bg-[#020305] flex items-center justify-center">
            <img
              src={channelUrl(activeChannel)}
              alt={`Solar Dynamics Observatory ${activeChannel.label} solar disk`}
              onError={() =>
                setFallbackIds((prev) => (prev[activeChannel.id] ? prev : { ...prev, [activeChannel.id]: true }))
              }
              className="w-full h-full object-contain"
            />
          </div>
          <div className="px-4 py-3 border-t border-[#E6ECF2]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-[#A8B5C4]">{activeChannel.desc}</span>
            <span className="font-mono-tabular text-[11px] text-[#E5A038] shrink-0">
              {activeChannel.tempLabel}
            </span>
          </div>
        </div>

        {/* Right Column: 5-Band Switcher + NOAA R/S/G Storm Scales */}
        <div className="lg:col-span-5 space-y-8">
          <div>
            <p className="text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-[#E5A038] mb-3">
              Select Spectral Channel
            </p>
            <div className="divide-y divide-[#E6ECF2]/10 border-t border-b border-[#E6ECF2]/10">
              {NASA_SDO_CHANNELS.map((ch) => {
                const active = ch.id === activeChannel.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setActiveChannelId(ch.id)}
                    className={`w-full py-3.5 px-3 flex items-center gap-4 text-left transition-colors cursor-pointer ${
                      active ? 'bg-[#0E151E]' : 'hover:bg-[#0A0F16]'
                    }`}
                  >
                    <img
                      src={channelUrl(ch)}
                      alt=""
                      onError={() =>
                        setFallbackIds((prev) => (prev[ch.id] ? prev : { ...prev, [ch.id]: true }))
                      }
                      className="w-12 h-12 rounded-full object-cover border border-[#E6ECF2]/16 shrink-0 bg-[#020305]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-xl leading-none text-[#E6ECF2]">{ch.label}</span>
                        <span
                          className="font-mono-tabular text-[10px]"
                          style={{ color: active ? '#E5A038' : '#7B8A9B' }}
                        >
                          {ch.tempLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] font-mono-tabular text-[#7B8A9B] truncate">
                        {ch.wavelength}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* NOAA Storm Scales (R / S / G) */}
          <div>
            <p className="text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-[#E5A038] mb-3">
              NOAA Space Weather Scales (Current)
            </p>
            <div className="grid grid-cols-3 gap-px bg-[#E6ECF2]/10 border border-[#E6ECF2]/10">
              {weather.scales.map((sc) => (
                <div key={sc.code} className="bg-[#080C12] p-4">
                  <div className="font-display text-4xl leading-none text-[#E6ECF2]">
                    {sc.code}
                    <span className={sc.level >= 2 ? 'text-[#D95D47]' : sc.level === 1 ? 'text-[#E5A038]' : 'text-[#E5A038]'}>
                      {sc.level}
                    </span>
                  </div>
                  <div className="mt-2 text-[10px] font-mono-tabular uppercase text-[#8A99A8] leading-tight">
                    {sc.label}
                  </div>
                  <div className="mt-1 text-[10px] font-mono-tabular text-[#6F7F91]">{sc.text}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs font-mono-tabular">
            <button
              type="button"
              onClick={onOpenSolarFeed}
              className="inline-flex items-center gap-1 text-[#E5A038] hover:text-[#E6ECF2] uppercase tracking-wider cursor-pointer"
            >
              Solar Feed Alerts
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenSolarLive}
              className="inline-flex items-center gap-1 text-[#9AA7B6] hover:text-[#E5A038] uppercase tracking-wider cursor-pointer"
            >
              Live Solar System
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* D3 Rolling Telemetry Charts */}
      <div className="mt-14 pt-10 border-t border-[#E6ECF2]/10 grid grid-cols-1 lg:grid-cols-2 gap-10">
        <div>
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="font-display text-3xl text-[#E6ECF2]">Solar Wind Velocity (km/s)</h2>
            <span className="font-mono-tabular text-[11px] text-[#F4A938]">D3 · 24h Trend</span>
          </div>
          <div className="bg-[#070B10] border border-[#E6ECF2]/10 p-4">
            <SolarWindD3Chart data={weather.windSeries} />
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="font-display text-3xl text-[#E6ECF2]">Geomagnetic Kp Index</h2>
            <span className="font-mono-tabular text-[11px] text-[#E5A038]">Storm threshold Kp 5</span>
          </div>
          <div className="bg-[#070B10] border border-[#E6ECF2]/10 p-4">
            <KpIndexD3Chart data={weather.kpSeries} />
          </div>
        </div>
      </div>
    </section>
  );
};
