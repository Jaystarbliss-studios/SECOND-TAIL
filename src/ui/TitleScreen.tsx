import React from 'react';
import {
  WEATHER_LABELS,
  type GraphicsQuality,
  type WeatherPreset,
} from '../config/GameConfig';
import type { VehicleRigMode } from '../assets/glbInspector';

interface TitleScreenProps {
  weather: WeatherPreset;
  quality: GraphicsQuality;
  musicEnabled: boolean;
  playerVehicleLabel: string;
  playerRigMode: VehicleRigMode;
  loadingLabel: string | null;
  onSelectWeather: (w: WeatherPreset) => void;
  onSelectQuality: (q: GraphicsQuality) => void;
  onToggleMusic: (enabled: boolean) => void;
  onOpenGarage: () => void;
  onOpenAssetBrowser: () => void;
  onStartRace: () => void;
}

function formatRigTag(rig: VehicleRigMode): string {
  if (rig === 'island-4wheel-rig') return '4-Wheel Rig';
  if (rig === 'procedural-rig') return 'Procedural Rig';
  return 'Static Shell';
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  weather,
  quality,
  musicEnabled,
  playerVehicleLabel,
  playerRigMode,
  loadingLabel,
  onSelectWeather,
  onSelectQuality,
  onToggleMusic,
  onOpenGarage,
  onOpenAssetBrowser,
  onStartRace,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      <div
        className="fixed inset-y-0 left-0 w-full md:w-[540px] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(7,9,13,0.86) 0%, rgba(7,9,13,0.52) 62%, rgba(7,9,13,0) 100%)',
        }}
      />

      <div className="relative z-10 max-w-md my-auto pointer-events-auto">
        <div className="mb-4">
          <svg
            viewBox="0 0 360 88"
            className="w-72 md:w-[340px] h-auto"
            role="img"
            aria-label="SECOND TAIL"
          >
            <path d="M6 18 L52 18 L40 34 L0 34 Z" fill="#dc2626" />
            <path d="M16 40 L62 40 L48 56 L8 56 Z" fill="#f8fafc" />
            <path d="M4 62 L38 62 L30 72 L0 72 Z" fill="#38bdf8" />
            <text
              x="74"
              y="44"
              fill="#f8fafc"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontStyle="italic"
              fontSize="36"
              letterSpacing="2"
            >
              SECOND
            </text>
            <text
              x="74"
              y="76"
              fill="#dc2626"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontStyle="italic"
              fontSize="36"
              letterSpacing="3"
            >
              TAIL
            </text>
          </svg>
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-neutral-300 mb-6 font-medium tracking-wide">
          <span className="text-white font-semibold">{playerVehicleLabel}</span>
          <span aria-hidden="true" className="text-neutral-500">&middot;</span>
          <span className="text-xs text-neutral-400">{formatRigTag(playerRigMode)}</span>
          <span aria-hidden="true" className="text-neutral-500">&middot;</span>
          <span>3 Laps</span>
          <span aria-hidden="true" className="text-neutral-500">&middot;</span>
          <span>4 GT Grid</span>
        </div>

        <div className="mb-5">
          <div className="text-xs font-medium text-neutral-400 mb-2">
            Conditions
          </div>
          <div className="inline-flex p-1 rounded-lg bg-neutral-900/90 border border-white/10 gap-1">
            {(['daylight', 'sunset', 'night_wet'] as WeatherPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectWeather(preset);
                }}
                className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  weather === preset
                    ? 'bg-red-600 text-white'
                    : 'text-neutral-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {WEATHER_LABELS[preset]}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-6 flex flex-wrap gap-4">
          <div>
            <div className="text-xs font-medium text-neutral-400 mb-2">
              Graphics
            </div>
            <div className="inline-flex p-1 rounded-lg bg-neutral-900/90 border border-white/10 gap-1">
              {(['high', 'balanced'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectQuality(q);
                  }}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    quality === q
                      ? 'bg-neutral-100 text-neutral-950'
                      : 'text-neutral-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {q === 'high' ? 'High' : 'Balanced'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-neutral-400 mb-2">
              Music
            </div>
            <div className="inline-flex p-1 rounded-lg bg-neutral-900/90 border border-white/10 gap-1">
              {([true, false] as const).map((enabled) => (
                <button
                  key={String(enabled)}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMusic(enabled);
                  }}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    musicEnabled === enabled
                      ? 'bg-neutral-100 text-neutral-950'
                      : 'text-neutral-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {enabled ? 'On' : 'Off'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            disabled={Boolean(loadingLabel)}
            onClick={(e) => {
              e.currentTarget.blur();
              if (!loadingLabel) onStartRace();
            }}
            className={`px-8 py-3.5 text-white font-display font-bold text-lg tracking-wider rounded-lg transition-colors shadow-lg shadow-red-950/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${loadingLabel ? 'bg-neutral-700 cursor-not-allowed opacity-65' : 'bg-red-600 hover:bg-red-500 active:bg-red-700 cursor-pointer'}`}
          >
            {loadingLabel ? 'Preparing Race…' : 'Start Race'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGarage();
            }}
            className="px-4 py-3.5 bg-neutral-900/95 hover:bg-neutral-800 text-neutral-100 border border-white/15 text-xs font-semibold tracking-wide rounded-lg transition-colors cursor-pointer"
          >
            Garage (31)
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenAssetBrowser();
            }}
            className="px-4 py-3.5 bg-neutral-900/95 hover:bg-neutral-800 text-neutral-100 border border-white/15 text-xs font-semibold tracking-wide rounded-lg transition-colors cursor-pointer"
          >
            Surfaces &amp; Sky
          </button>
        </div>

        {loadingLabel && (
          <div className="mt-3 text-xs text-neutral-300 font-medium tracking-wide">
            {loadingLabel}
          </div>
        )}
      </div>

      <div className="relative z-10 text-xs text-neutral-300/90 tracking-wide font-medium">
        W A S D / Arrows Drive · Space Handbrake · C Camera · R Reset · Esc Pause
      </div>
    </div>
  );
};
