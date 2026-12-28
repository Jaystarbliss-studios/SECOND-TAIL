import React from 'react';
import {
  Camera,
  CloudRain,
  Pause,
  RotateCcw,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CAMERA_MODE_LABELS, WEATHER_LABELS } from '../config/GameConfig';
import { formatRaceTime } from '../racing/RaceLogic';
import type { HudTelemetry, TouchInputState } from '../core/Game';

interface HUDProps {
  hud: HudTelemetry;
  onCycleCamera: () => void;
  onCycleWeather: () => void;
  onResetCar: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onTouchChange: (key: keyof TouchInputState, pressed: boolean) => void;
}

function ordinal(n: number): string {
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

export const HUD: React.FC<HUDProps> = ({
  hud,
  onCycleCamera,
  onCycleWeather,
  onResetCar,
  onToggleMute,
  onTogglePause,
  onTouchChange,
}) => {
  const gearLabel = hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : String(hud.gear);
  const rpmRatio = Math.max(0, Math.min(1, (hud.rpm - 900) / 7400));
  const rpmSegments = 16;
  const activeSegments = Math.round(rpmRatio * rpmSegments);

  // Project track points into 116x116 SVG minimap bounds
  const mapSize = 116;
  const pad = 10;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const pt of hud.minimapTrackPoints) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
  }
  const span = Math.max(maxX - minX, maxZ - minZ, 1);
  const scale = (mapSize - pad * 2) / span;
  const offsetX = pad + (mapSize - pad * 2 - (maxX - minX) * scale) * 0.5;
  const offsetY = pad + (mapSize - pad * 2 - (maxZ - minZ) * scale) * 0.5;

  const toMapX = (x: number) => offsetX + (x - minX) * scale;
  const toMapY = (z: number) => offsetY + (z - minZ) * scale;

  const trackPath = hud.minimapTrackPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${toMapX(p.x).toFixed(1)},${toMapY(p.z).toFixed(1)}`)
    .join(' ') + ' Z';

  const WeatherIcon =
    hud.weather === 'daylight' ? Sun : hud.weather === 'sunset' ? Sunset : CloudRain;

  const bindTouch = (key: keyof TouchInputState) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onTouchChange(key, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onTouchChange(key, false);
    },
    onPointerLeave: () => onTouchChange(key, false),
    onPointerCancel: () => onTouchChange(key, false),
  });

  return (
    <div className="fixed inset-0 z-10 pointer-events-none p-2.5 sm:p-4 md:p-5 flex flex-col justify-between">
      {/* Top Perimeter Bar */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Race Telemetry & Track Minimap */}
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-lg border border-white/12 shadow-lg shrink-0"
            style={{ backgroundColor: 'rgba(10, 12, 17, 0.86)' }}
          >
            <div className="flex items-baseline gap-3 sm:gap-4">
              <div>
                <div className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-neutral-400">
                  POS
                </div>
                <div className="font-display font-bold text-lg sm:text-2xl leading-none text-white font-mono-tabular whitespace-nowrap">
                  {ordinal(hud.position)}
                  <span className="text-xs sm:text-sm text-neutral-400 font-normal">/{hud.totalRacers}</span>
                </div>
              </div>
              <div className="h-6 sm:h-7 w-px bg-white/10" />
              <div>
                <div className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-neutral-400">
                  LAP
                </div>
                <div className="font-display font-bold text-lg sm:text-2xl leading-none text-white font-mono-tabular whitespace-nowrap">
                  {hud.lap}
                  <span className="text-xs sm:text-sm text-neutral-400 font-normal">/{hud.totalLaps}</span>
                </div>
              </div>
            </div>

            <div className="mt-1.5 sm:mt-2 pt-1.5 sm:pt-2 border-t border-white/10 flex items-center justify-between gap-2.5 sm:gap-4 text-[11px] sm:text-xs font-mono-tabular whitespace-nowrap">
              <div>
                <span className="text-neutral-400 mr-1">TIME</span>
                <span className="text-white font-semibold">{formatRaceTime(hud.elapsedMs)}</span>
              </div>
              <div className="hidden sm:block">
                <span className="text-neutral-400 mr-1.5">BEST</span>
                <span className="text-sky-400 font-semibold">{formatRaceTime(hud.bestLapMs)}</span>
              </div>
            </div>
          </div>

          {/* Live Circuit Minimap (Desktop/Tablet) */}
          <div
            className="hidden sm:block rounded-lg border border-white/12 p-1.5 shadow-lg"
            style={{ backgroundColor: 'rgba(10, 12, 17, 0.82)' }}
          >
            <svg width={mapSize} height={mapSize} viewBox={`0 0 ${mapSize} ${mapSize}`} aria-hidden="true">
              <path
                d={trackPath}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="4.5"
                strokeLinejoin="round"
              />
              {hud.minimapRacers.map((r, i) => (
                <circle
                  key={i}
                  cx={toMapX(r.x)}
                  cy={toMapY(r.z)}
                  r={r.isPlayer ? 4.4 : 3.1}
                  fill={r.isPlayer ? '#ef4444' : r.color}
                  stroke="#ffffff"
                  strokeWidth={r.isPlayer ? 1.5 : 0.8}
                />
              ))}
            </svg>
          </div>
        </div>

        {/* Top-Right: Compact Utility Icon Controls */}
        <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            title={`Camera: ${CAMERA_MODE_LABELS[hud.cameraMode]} (C)`}
            aria-label={`Switch camera mode, currently ${CAMERA_MODE_LABELS[hud.cameraMode]}`}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            className="h-8 w-8 sm:h-10 sm:w-auto sm:px-2.5 rounded-lg border border-white/12 text-neutral-100 hover:bg-neutral-800 flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'rgba(10, 12, 17, 0.86)' }}
          >
            <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400" />
            <span className="hidden sm:inline">{CAMERA_MODE_LABELS[hud.cameraMode]}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            title={`Weather: ${WEATHER_LABELS[hud.weather]}`}
            aria-label={`Cycle weather, currently ${WEATHER_LABELS[hud.weather]}`}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleWeather();
            }}
            className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg border border-white/12 text-neutral-100 hover:bg-neutral-800 flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: 'rgba(10, 12, 17, 0.86)' }}
          >
            <WeatherIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            title="Reset vehicle to track (R)"
            aria-label="Reset vehicle to track"
            onClick={(e) => {
              e.currentTarget.blur();
              onResetCar();
            }}
            className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg border border-white/12 text-neutral-100 hover:bg-neutral-800 flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: 'rgba(10, 12, 17, 0.86)' }}
          >
            <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            title={hud.muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg border border-white/12 text-neutral-100 hover:bg-neutral-800 flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: 'rgba(10, 12, 17, 0.86)' }}
          >
            {hud.muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-400" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            title="Pause race (Esc)"
            aria-label="Pause race"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg border border-white/12 text-neutral-100 hover:bg-neutral-800 flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: 'rgba(10, 12, 17, 0.86)' }}
          >
            <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>
      </div>

      {/* Center Countdown / Lap Notification Banner */}
      <div className="my-auto flex flex-col items-center justify-center text-center">
        {hud.phase === 'countdown' && hud.countdownValue > 0 && (
          <div
            className="font-display font-bold italic text-7xl md:text-8xl text-white tracking-wider"
            style={{ textShadow: '0 4px 24px rgba(0,0,0,0.8)' }}
          >
            {hud.countdownValue}
          </div>
        )}
        {hud.lapFlashText && hud.phase === 'playing' && (
          <div
            className="font-display font-bold italic text-4xl md:text-5xl text-amber-400 tracking-wider"
            style={{ textShadow: '0 4px 20px rgba(0,0,0,0.85)' }}
          >
            {hud.lapFlashText}
          </div>
        )}
      </div>

      {/* Bottom Perimeter: Mobile Touch Controls + Speedometer / Tachometer Cluster */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-2">
        {/* Desktop quiet control reminder */}
        <div className="hidden md:block text-[11px] text-neutral-300/75 font-medium tracking-wide">
          WASD / Arrows Drive · Space Drift · C Camera · R Reset
        </div>

        {/* Digital Speedometer (stacks cleanly above pedals on mobile, bottom-right on desktop) */}
        <div className="flex justify-end md:order-2">
          <div
            className="px-3 py-2 sm:px-4 sm:py-3 rounded-lg border border-white/12 shadow-lg min-w-[138px] sm:min-w-[178px]"
            style={{ backgroundColor: 'rgba(10, 12, 17, 0.88)' }}
          >
            <div className="flex items-baseline justify-between gap-3 sm:gap-4">
              <div className="flex items-baseline gap-1">
                <span
                  data-testid="hud-speed"
                  className="font-display font-bold text-2xl sm:text-4xl leading-none text-white font-mono-tabular"
                >
                  {hud.speedKmh}
                </span>
                <span className="text-[10px] sm:text-[11px] font-semibold text-neutral-400">KM/H</span>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-[9px] sm:text-[10px] font-semibold text-neutral-400">GEAR</span>
                <span className="font-display font-bold text-base sm:text-xl leading-none text-amber-400 font-mono-tabular">
                  {gearLabel}
                </span>
              </div>
            </div>

            {/* Segmented Tachometer Bar */}
            <div className="mt-2 flex items-center gap-0.5 sm:gap-1" aria-hidden="true">
              {Array.from({ length: rpmSegments }).map((_, idx) => {
                const lit = idx < activeSegments;
                const color =
                  idx >= 13
                    ? lit
                      ? '#ef4444'
                      : 'rgba(239,68,68,0.18)'
                    : idx >= 10
                      ? lit
                        ? '#f59e0b'
                        : 'rgba(245,158,11,0.18)'
                      : lit
                        ? '#38bdf8'
                        : 'rgba(255,255,255,0.12)';
                return (
                  <div
                    key={idx}
                    className="h-1.5 sm:h-2 flex-1 rounded-xs"
                    style={{ backgroundColor: color }}
                  />
                );
              })}
            </div>

            {hud.isDrifting && (
              <div className="mt-1 text-[10px] font-display font-bold tracking-widest text-amber-400">
                DRIFT
              </div>
            )}
          </div>
        </div>

        {/* Mobile Touch Controls Row (Steer Left/Right + Drift/Brake/Gas) */}
        <div className="flex md:hidden items-center justify-between gap-2 pointer-events-auto">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Steer left"
              {...bindTouch('left')}
              className="w-12 h-12 rounded-xl border border-white/15 text-white font-display font-bold text-lg active:bg-white/20"
              style={{ backgroundColor: 'rgba(10, 12, 17, 0.86)' }}
            >
              ◀
            </button>
            <button
              type="button"
              aria-label="Steer right"
              {...bindTouch('right')}
              className="w-12 h-12 rounded-xl border border-white/15 text-white font-display font-bold text-lg active:bg-white/20"
              style={{ backgroundColor: 'rgba(10, 12, 17, 0.86)' }}
            >
              ▶
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Handbrake"
              {...bindTouch('handbrake')}
              className="w-12 h-12 rounded-xl border border-amber-500/40 text-amber-300 font-display font-bold text-[11px] active:bg-amber-500/30"
              style={{ backgroundColor: 'rgba(10, 12, 17, 0.86)' }}
            >
              DRIFT
            </button>
            <button
              type="button"
              aria-label="Brake or reverse"
              {...bindTouch('brake')}
              className="w-13 h-12 rounded-xl border border-red-500/40 text-red-300 font-display font-bold text-[11px] active:bg-red-500/30"
              style={{ backgroundColor: 'rgba(10, 12, 17, 0.86)' }}
            >
              BRAKE
            </button>
            <button
              type="button"
              aria-label="Accelerate"
              {...bindTouch('throttle')}
              className="w-15 h-12 rounded-xl border border-emerald-500/40 text-emerald-300 font-display font-bold text-[11px] active:bg-emerald-500/30"
              style={{ backgroundColor: 'rgba(10, 12, 17, 0.86)' }}
            >
              GAS
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
