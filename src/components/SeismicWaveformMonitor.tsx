import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Activity, Pause, Play, RotateCcw } from 'lucide-react';
import { GlobalEvent } from '../types';

interface StationProfile {
  stationCode: string;
  networkLabel: string;
  depthLabel: string;
  baselineNoise: number;
  dominantHz: number;
  secondaryHz: number;
  burstChance: number;
  burstAmp: number;
  peakScale: number; // µm/s Y-axis half-range
  pAmp: number;
  sAmp: number;
}

const STATION_PROFILES: Record<string, StationProfile> = {
  'evt-reykjanes-05': {
    stationCode: 'ISL-RYK',
    networkLabel: 'Borehole Swarm Array',
    depthLabel: '4.2 km',
    baselineNoise: 0.14,
    dominantHz: 2.9,
    secondaryHz: 5.4,
    burstChance: 0.045,
    burstAmp: 0.42,
    peakScale: 48,
    pAmp: 0.78,
    sAmp: 0.96,
  },
  'evt-suruga-06': {
    stationCode: 'JPN-SRG',
    networkLabel: 'Subduction Geophone Node',
    depthLabel: '24 km',
    baselineNoise: 0.08,
    dominantHz: 1.05,
    secondaryHz: 2.2,
    burstChance: 0.02,
    burstAmp: 0.28,
    peakScale: 30,
    pAmp: 0.66,
    sAmp: 0.92,
  },
  'evt-atacama-07': {
    stationCode: 'CHL-ANT',
    networkLabel: 'High-Plateau Tiltmeter',
    depthLabel: '38 km',
    baselineNoise: 0.05,
    dominantHz: 1.45,
    secondaryHz: 3.1,
    burstChance: 0.014,
    burstAmp: 0.22,
    peakScale: 24,
    pAmp: 0.62,
    sAmp: 0.88,
  },
  'evt-sunda-08': {
    stationCode: 'IDN-SND',
    networkLabel: 'Caldera Infrasound Rim',
    depthLabel: '1.8 km',
    baselineNoise: 0.11,
    dominantHz: 0.82,
    secondaryHz: 1.95,
    burstChance: 0.038,
    burstAmp: 0.5,
    peakScale: 40,
    pAmp: 0.72,
    sAmp: 0.98,
  },
};

const DEFAULT_PROFILE: StationProfile = {
  stationCode: 'MRD-SEI',
  networkLabel: 'Broadband Station',
  depthLabel: '12 km',
  baselineNoise: 0.09,
  dominantHz: 1.8,
  secondaryHz: 3.7,
  burstChance: 0.025,
  burstAmp: 0.3,
  peakScale: 35,
  pAmp: 0.7,
  sAmp: 0.92,
};

interface SamplePoint {
  t: number; // simulated elapsed seconds
  z: number; // normalized [-1.2, 1.2]
  n: number;
  e: number;
}

interface WavePulse {
  startTime: number;
  pAmp: number;
  sAmp: number;
  freqScale: number;
  kind: 'manual' | 'micro';
}

interface ArrivalMarker {
  id: number;
  time: number;
  label: 'P' | 'S';
  color: string;
}

interface ChannelConfig {
  key: 'z' | 'n' | 'e';
  code: string;
  axis: string;
  color: string;
}

const CHANNELS: ChannelConfig[] = [
  { key: 'z', code: 'BHZ', axis: 'Vertical', color: '#E5A038' },
  { key: 'n', code: 'BHN', axis: 'North–South', color: '#E5A038' },
  { key: 'e', code: 'BHE', axis: 'East–West', color: '#E5A038' },
];

const WINDOW_SECONDS = 20;
const SAMPLES_PER_SEC = 20; // crisp 400-point D3 polyline over 20s window
const BUFFER_SIZE = WINDOW_SECONDS * SAMPLES_PER_SEC;
const S_WAVE_DELAY_SEC = 1.25;
const SVG_HEIGHT = 216;
const MARGIN = { top: 10, right: 8, bottom: 20, left: 38 };
const LANE_GAP = 8;

function sampleWavePacket(dt: number, freq: number, decay: number, amp: number, phase: number): number {
  if (dt < 0 || dt > 6.5) return 0;
  // Smooth fast attack + exponential coda decay
  const onset = Math.min(1, dt * 16);
  const env = onset * Math.exp(-dt * decay);
  return amp * env * Math.sin(dt * Math.PI * 2 * freq + phase);
}

function pseudoRandom(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

interface SeismicWaveformMonitorProps {
  event: GlobalEvent;
}

export const SeismicWaveformMonitor: React.FC<SeismicWaveformMonitorProps> = ({ event }) => {
  const profile = useMemo(
    () => STATION_PROFILES[event.id] ?? DEFAULT_PROFILE,
    [event.id]
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [isPaused, setIsPaused] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [pulseStatus, setPulseStatus] = useState<string | null>(null);
  const [peaks, setPeaks] = useState<{ z: number; n: number; e: number }>({
    z: 0,
    n: 0,
    e: 0,
  });

  // Mutable simulation & rendering refs (zero per-frame React churn)
  const isPausedRef = useRef(isPaused);
  const simTimeRef = useRef(0);
  const bufferRef = useRef<SamplePoint[]>([]);
  const pulsesRef = useRef<WavePulse[]>([]);
  const markersRef = useRef<ArrivalMarker[]>([]);
  const nextMarkerIdRef = useRef(1);
  const widthRef = useRef(364);
  const clearFlagRef = useRef(false);
  const redrawRef = useRef<(() => void) | null>(null);

  isPausedRef.current = isPaused;

  useEffect(() => {
    if (!pulseStatus) return;
    const t = window.setTimeout(() => setPulseStatus(null), 2600);
    return () => window.clearTimeout(t);
  }, [pulseStatus]);

  const computePoint = (t: number, prof: StationProfile, stepSeed: number): SamplePoint => {
    const r1 = (pseudoRandom(stepSeed * 1.13 + 3.1) - 0.5) * 2;
    const r2 = (pseudoRandom(stepSeed * 2.17 + 7.4) - 0.5) * 2;
    const r3 = (pseudoRandom(stepSeed * 3.09 + 11.8) - 0.5) * 2;

    // Gentle ambient tectonic harmonic + microseismic noise
    const envMod = 0.72 + 0.28 * Math.sin(t * 0.42);
    let z =
      prof.baselineNoise *
      (0.55 * r1 +
        0.35 * Math.sin(t * Math.PI * 2 * prof.dominantHz * 0.65) +
        0.22 * Math.sin(t * Math.PI * 2 * prof.secondaryHz * 0.45)) *
      envMod;
    let n =
      prof.baselineNoise *
      (0.55 * r2 +
        0.35 * Math.sin(t * Math.PI * 2 * prof.dominantHz * 0.58 + 1.1) +
        0.22 * Math.cos(t * Math.PI * 2 * prof.secondaryHz * 0.41)) *
      envMod;
    let e =
      prof.baselineNoise *
      (0.55 * r3 +
        0.35 * Math.sin(t * Math.PI * 2 * prof.dominantHz * 0.62 + 2.3) +
        0.22 * Math.sin(t * Math.PI * 2 * prof.secondaryHz * 0.39 + 0.7)) *
      envMod;

    // Superimpose active P/S shockwaves & spontaneous micro-tremors
    for (const pulse of pulsesRef.current) {
      const dtP = t - pulse.startTime;
      const dtS = dtP - (pulse.kind === 'manual' ? S_WAVE_DELAY_SEC : 0.45);
      const pFreq = (pulse.kind === 'manual' ? 6.2 : prof.dominantHz * 1.65) * pulse.freqScale;
      const sFreq = (pulse.kind === 'manual' ? 2.85 : prof.dominantHz * 1.05) * pulse.freqScale;
      const pDecay = pulse.kind === 'manual' ? 1.55 : 2.35;
      const sDecay = pulse.kind === 'manual' ? 0.78 : 1.4;

      // P-wave arrives sharply first and is strongest on vertical (Z)
      const pWave = sampleWavePacket(dtP, pFreq, pDecay, pulse.pAmp, 0);
      z += pWave * 1.0;
      n += pWave * 0.42;
      e += pWave * 0.38;

      // S-wave arrives delayed with stronger horizontal shear (N, E) & longer coda
      const sZ = sampleWavePacket(dtS, sFreq, sDecay, pulse.sAmp * 0.44, 0.4);
      const sN = sampleWavePacket(dtS, sFreq * 0.96, sDecay, pulse.sAmp * 0.98, 1.2);
      const sE = sampleWavePacket(dtS, sFreq * 1.04, sDecay * 0.95, pulse.sAmp * 0.92, 2.5);
      z += sZ;
      n += sN;
      e += sE;
    }

    const clamp = (v: number) => Math.max(-1.05, Math.min(1.05, v));
    return { t, z: clamp(z), n: clamp(n), e: clamp(e) };
  };

  // Main D3 setup & animation loop (re-runs cleanly when switching tectonic event)
  useEffect(() => {
    const svgEl = svgRef.current;
    const containerEl = containerRef.current;
    if (!svgEl || !containerEl) return;

    widthRef.current = Math.max(240, containerEl.clientWidth || 364);

    // Pre-warm buffer with 20 s of authentic baseline signal tuned to this station
    pulsesRef.current = [];
    markersRef.current = [];
    simTimeRef.current = WINDOW_SECONDS;
    const seedOffset = event.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

    // Seed one subtle historical micro-burst so trace immediately reveals station character
    pulsesRef.current.push({
      startTime: WINDOW_SECONDS - 6.8,
      pAmp: profile.burstAmp * 0.65,
      sAmp: profile.burstAmp * 0.92,
      freqScale: 1.0,
      kind: 'micro',
    });

    const initial: SamplePoint[] = [];
    for (let i = 0; i < BUFFER_SIZE; i++) {
      const t = (i / (BUFFER_SIZE - 1)) * WINDOW_SECONDS;
      initial.push(computePoint(t, profile, seedOffset + i));
    }
    bufferRef.current = initial;

    // Build D3 SVG skeleton once
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const clipId = `seismic-clip-${event.id}`;
    const defs = svg.append('defs');
    const clipRect = defs
      .append('clipPath')
      .attr('id', clipId)
      .append('rect')
      .attr('x', MARGIN.left)
      .attr('y', MARGIN.top)
      .attr('height', SVG_HEIGHT - MARGIN.top - MARGIN.bottom);

    const gridGroup = svg.append('g').attr('class', 'seismic-grid');
    const markerGroup = svg
      .append('g')
      .attr('class', 'seismic-markers')
      .attr('clip-path', `url(#${clipId})`);
    const lineGroup = svg
      .append('g')
      .attr('class', 'seismic-lines')
      .attr('clip-path', `url(#${clipId})`);
    const labelGroup = svg.append('g').attr('class', 'seismic-labels');
    const axisGroup = svg.append('g').attr('class', 'seismic-x-axis');

    const lanePaths = CHANNELS.map((ch) =>
      lineGroup
        .append('path')
        .attr('fill', 'none')
        .attr('stroke', ch.color)
        .attr('stroke-width', 1.35)
        .attr('stroke-linejoin', 'round')
        .attr('stroke-linecap', 'round')
    );

    const laneLabels = CHANNELS.map((ch) =>
      labelGroup
        .append('text')
        .attr('x', 2)
        .attr('fill', ch.color)
        .attr('font-family', 'IBM Plex Mono, ui-monospace, monospace')
        .attr('font-size', '10px')
        .attr('font-weight', '500')
        .text(ch.code)
    );

    const laneSubLabels = CHANNELS.map((ch) =>
      labelGroup
        .append('text')
        .attr('x', 2)
        .attr('fill', '#6E7D8F')
        .attr('font-family', 'IBM Plex Mono, ui-monospace, monospace')
        .attr('font-size', '8.5px')
        .text(ch.key.toUpperCase())
    );

    const drawStaticGrid = (w: number) => {
      const innerW = Math.max(80, w - MARGIN.left - MARGIN.right);
      const innerH = SVG_HEIGHT - MARGIN.top - MARGIN.bottom;
      const laneH = (innerH - LANE_GAP * 2) / 3;

      svg.attr('viewBox', `0 0 ${w} ${SVG_HEIGHT}`).attr('width', '100%').attr('height', SVG_HEIGHT);
      clipRect.attr('width', innerW);

      gridGroup.selectAll('*').remove();

      // Vertical 4-second grid hairlines
      for (let s = 0; s <= WINDOW_SECONDS; s += 4) {
        const x = MARGIN.left + (s / WINDOW_SECONDS) * innerW;
        gridGroup
          .append('line')
          .attr('x1', x)
          .attr('x2', x)
          .attr('y1', MARGIN.top)
          .attr('y2', MARGIN.top + innerH)
          .attr('stroke', 'rgba(230, 236, 242, 0.07)')
          .attr('stroke-width', 1);
      }

      // 3 channel horizontal lane beds & zero baselines
      CHANNELS.forEach((_, idx) => {
        const yTop = MARGIN.top + idx * (laneH + LANE_GAP);
        const yMid = yTop + laneH / 2;

        gridGroup
          .append('rect')
          .attr('x', MARGIN.left)
          .attr('y', yTop)
          .attr('width', innerW)
          .attr('height', laneH)
          .attr('fill', 'rgba(15, 21, 30, 0.55)')
          .attr('stroke', 'rgba(230, 236, 242, 0.08)')
          .attr('stroke-width', 1);

        gridGroup
          .append('line')
          .attr('x1', MARGIN.left)
          .attr('x2', MARGIN.left + innerW)
          .attr('y1', yMid)
          .attr('y2', yMid)
          .attr('stroke', 'rgba(230, 236, 242, 0.14)')
          .attr('stroke-dasharray', '2,3')
          .attr('stroke-width', 1);

        laneLabels[idx].attr('y', yMid - 2);
        laneSubLabels[idx].attr('y', yMid + 10);
      });

      // Bottom time offset labels (-20s ... 0s)
      axisGroup.selectAll('*').remove();
      for (let s = 0; s <= WINDOW_SECONDS; s += 5) {
        const x = MARGIN.left + (s / WINDOW_SECONDS) * innerW;
        const rel = s - WINDOW_SECONDS;
        axisGroup
          .append('text')
          .attr('x', x)
          .attr('y', SVG_HEIGHT - 5)
          .attr('text-anchor', s === 0 ? 'start' : s === WINDOW_SECONDS ? 'end' : 'middle')
          .attr('fill', '#6E7D8F')
          .attr('font-family', 'IBM Plex Mono, ui-monospace, monospace')
          .attr('font-size', '9px')
          .text(rel === 0 ? 'NOW' : `${rel}s`);
      }
    };

    const renderTraces = () => {
      const w = widthRef.current;
      const innerW = Math.max(80, w - MARGIN.left - MARGIN.right);
      const innerH = SVG_HEIGHT - MARGIN.top - MARGIN.bottom;
      const laneH = (innerH - LANE_GAP * 2) / 3;

      const tMax = simTimeRef.current;
      const tMin = tMax - WINDOW_SECONDS;

      const xScale = d3
        .scaleLinear()
        .domain([tMin, tMax])
        .range([MARGIN.left, MARGIN.left + innerW]);

      const buf = bufferRef.current;

      CHANNELS.forEach((ch, idx) => {
        const yTop = MARGIN.top + idx * (laneH + LANE_GAP);
        const yScale = d3
          .scaleLinear()
          .domain([-1.08, 1.08])
          .range([yTop + laneH - 3, yTop + 3]);

        const pathGen = d3
          .line<SamplePoint>()
          .x((d) => xScale(d.t))
          .y((d) => yScale(d[ch.key]))
          .curve(d3.curveMonotoneX);

        lanePaths[idx].attr('d', pathGen(buf) ?? '');
      });

      // Render scrolling vertical P / S arrival markers via D3 data join
      const visibleMarkers = markersRef.current.filter((m) => m.time >= tMin && m.time <= tMax);
      const groups = markerGroup
        .selectAll<SVGGElement, ArrivalMarker>('g.arrival-marker')
        .data(visibleMarkers, (d) => d.id);

      groups.exit().remove();

      const entered = groups.enter().append('g').attr('class', 'arrival-marker');
      entered
        .append('line')
        .attr('y1', MARGIN.top)
        .attr('y2', MARGIN.top + innerH)
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '3,2')
        .attr('stroke', (d) => d.color)
        .attr('opacity', 0.85);
      entered
        .append('text')
        .attr('y', MARGIN.top + 9)
        .attr('dx', 3)
        .attr('font-family', 'IBM Plex Mono, ui-monospace, monospace')
        .attr('font-size', '9px')
        .attr('font-weight', '600')
        .attr('fill', (d) => d.color)
        .text((d) => d.label);

      entered
        .merge(groups)
        .attr('transform', (d) => `translate(${xScale(d.time).toFixed(1)}, 0)`);
    };

    redrawRef.current = () => {
      drawStaticGrid(widthRef.current);
      renderTraces();
    };

    const calcPeaks = () => {
      const buf = bufferRef.current;
      let pz = 0;
      let pn = 0;
      let pe = 0;
      for (let i = 0; i < buf.length; i++) {
        const p = buf[i];
        if (Math.abs(p.z) > pz) pz = Math.abs(p.z);
        if (Math.abs(p.n) > pn) pn = Math.abs(p.n);
        if (Math.abs(p.e) > pe) pe = Math.abs(p.e);
      }
      setPeaks({
        z: pz * profile.peakScale,
        n: pn * profile.peakScale,
        e: pe * profile.peakScale,
      });
    };

    drawStaticGrid(widthRef.current);
    renderTraces();
    calcPeaks();

    const ro = new ResizeObserver((entries) => {
      const nextW = Math.max(240, Math.floor(entries[0]?.contentRect.width ?? 364));
      if (Math.abs(nextW - widthRef.current) > 1) {
        widthRef.current = nextW;
        drawStaticGrid(nextW);
        renderTraces();
      }
    });
    ro.observe(containerEl);

    let rafId = 0;
    let lastFrame = performance.now();
    let sampleAccum = 0;
    let peakAccum = 0;
    let sampleIndex = BUFFER_SIZE + seedOffset;
    const stepDt = 1 / SAMPLES_PER_SEC;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrame) / 1000);
      lastFrame = now;

      if (!isPausedRef.current) {
        clearFlagRef.current = false;
        sampleAccum += dt;
        peakAccum += dt;

        let advanced = false;
        while (sampleAccum >= stepDt) {
          sampleAccum -= stepDt;
          simTimeRef.current += stepDt;
          const t = simTimeRef.current;

          // Occasional spontaneous station micro-tremor tuned to this location
          if (Math.random() < profile.burstChance * stepDt * 3.2) {
            pulsesRef.current.push({
              startTime: t,
              pAmp: profile.burstAmp * (0.45 + Math.random() * 0.55),
              sAmp: profile.burstAmp * (0.65 + Math.random() * 0.5),
              freqScale: 0.88 + Math.random() * 0.28,
              kind: 'micro',
            });
          }

          // Cull expired wave packets & exited arrival markers
          pulsesRef.current = pulsesRef.current.filter((p) => t - p.startTime < 8.5);
          markersRef.current = markersRef.current.filter((m) => t - m.time <= WINDOW_SECONDS + 1);

          const nextPt = computePoint(t, profile, sampleIndex++);
          const buf = bufferRef.current;
          buf.push(nextPt);
          if (buf.length > BUFFER_SIZE) buf.shift();
          advanced = true;
        }

        if (advanced) {
          renderTraces();
        }
        if (peakAccum >= 0.25) {
          peakAccum = 0;
          calcPeaks();
        }
      } else if (clearFlagRef.current) {
        clearFlagRef.current = false;
        renderTraces();
        calcPeaks();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      redrawRef.current = null;
    };
  }, [event.id, profile]);

  const handleClear = () => {
    pulsesRef.current = [];
    markersRef.current = [];
    const tEnd = simTimeRef.current;
    const flat: SamplePoint[] = [];
    for (let i = 0; i < BUFFER_SIZE; i++) {
      const t = tEnd - WINDOW_SECONDS + (i / (BUFFER_SIZE - 1)) * WINDOW_SECONDS;
      flat.push({ t, z: 0, n: 0, e: 0 });
    }
    bufferRef.current = flat;
    setPeaks({ z: 0, n: 0, e: 0 });
    setPulseStatus(null);
    clearFlagRef.current = true;
    redrawRef.current?.();
  };

  const handleTriggerPulse = () => {
    const tNow = simTimeRef.current;
    pulsesRef.current.push({
      startTime: tNow,
      pAmp: profile.pAmp,
      sAmp: profile.sAmp,
      freqScale: 1.0,
      kind: 'manual',
    });
    markersRef.current.push(
      { id: nextMarkerIdRef.current++, time: tNow, label: 'P', color: '#E5A038' },
      {
        id: nextMarkerIdRef.current++,
        time: tNow + S_WAVE_DELAY_SEC,
        label: 'S',
        color: '#E5A038',
      }
    );
    if (isPaused) setIsPaused(false);
    setPulseStatus('P/S shockwave injected');
  };

  return (
    <section
      aria-label="Real-time 3-axis seismic waveform monitor"
      className="bg-[#070A0F] border border-[#E6ECF2]/12 p-4 space-y-3"
    >
      {/* Header Row — clean unboxed typographic metadata */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-[#8694A4]">
            <span className="text-[#E6ECF2] font-medium">{profile.stationCode}</span>
            <span aria-hidden="true">·</span>
            <span>{profile.depthLabel} depth</span>
            <span aria-hidden="true">·</span>
            <span>Simulated 50 Hz</span>
          </div>
          <p className="mt-0.5 text-xs text-[#9AA7B6] truncate">{profile.networkLabel}</p>
        </div>

        <span
          className={`shrink-0 inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-wider ${
            isPaused ? 'text-[#E5A038]' : 'text-[#E5A038]'
          }`}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: isPaused ? '#E5A038' : '#E5A038' }}
            aria-hidden="true"
          />
          {isPaused ? 'Paused' : 'Live'}
        </span>
      </div>

      {/* Synchronized D3 3-Axis Broadband SVG Stage */}
      <div ref={containerRef} className="w-full overflow-hidden">
        <svg
          ref={svgRef}
          role="img"
          aria-label={`Live three-axis seismogram showing BHZ vertical, BHN north-south, and BHE east-west traces for ${event.title}`}
          className="block w-full select-none"
        />
      </div>

      {/* Tabular Peak Amplitude Strip */}
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E6ECF2]/10 font-mono-tabular">
        {CHANNELS.map((ch) => (
          <div key={ch.key} className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] text-[#7B8A9B]">
              <span
                className="w-2 h-[2px] shrink-0"
                style={{ backgroundColor: ch.color }}
                aria-hidden="true"
              />
              <span className="truncate">
                {ch.code} {ch.key.toUpperCase()}
              </span>
            </div>
            <div className="mt-0.5 text-xs text-[#E6ECF2] tabular-nums">
              {peaks[ch.key].toFixed(1)}
              <span className="text-[10px] text-[#6E7D8F] ml-1">µm/s</span>
            </div>
          </div>
        ))}
      </div>

      {/* Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6ECF2]/10">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-tabular uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A038] ${
              isPaused
                ? 'border-[#E5A038]/60 bg-[#E5A038]/14 text-[#E5A038] hover:bg-[#E5A038]/24'
                : 'border-[#E6ECF2]/16 text-[#E6ECF2] hover:border-[#E5A038]/45 hover:text-[#E5A038]'
            }`}
          >
            {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            {isPaused ? 'Resume' : 'Pause'}
          </button>

          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-tabular uppercase tracking-wider border border-[#E6ECF2]/16 text-[#9AA7B6] hover:text-[#E6ECF2] hover:border-[#E6ECF2]/35 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A038]"
          >
            <RotateCcw className="w-3 h-3" />
            Clear
          </button>
        </div>

        <button
          type="button"
          onClick={handleTriggerPulse}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-tabular uppercase tracking-wider bg-[#E5A038] hover:bg-[#EC7060] text-[#05070A] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A038]"
        >
          <Activity className="w-3 h-3" />
          Trigger Pulse
        </button>
      </div>

      {pulseStatus && (
        <p className="text-[11px] font-mono-tabular text-[#E5A038]">
          {pulseStatus} · P-wave (Z) followed by S-wave (N/E) +{S_WAVE_DELAY_SEC.toFixed(2)} s
        </p>
      )}
    </section>
  );
};
