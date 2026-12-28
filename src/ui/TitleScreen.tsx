import React from 'react';
import {
  WEATHER_LABELS,
  type GraphicsQuality,
  type WeatherPreset,
} from '../config/GameConfig';

interface TitleScreenProps {
  weather: WeatherPreset;
  quality: GraphicsQuality;
  musicEnabled: boolean;
  onSelectWeather: (w: WeatherPreset) => void;
  onSelectQuality: (q: GraphicsQuality) => void;
  onToggleMusic: (enabled: boolean) => void;
  onStartRace: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  weather,
  quality,
  musicEnabled,
  onSelectWeather,
  onSelectQuality,
  onToggleMusic,
  onStartRace,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Subtle left-side scrim for crisp typography contrast over the live 3D showcase */}
      <div
        className="fixed inset-y-0 left-0 w-full md:w-[540px] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(7,9,13,0.86) 0%, rgba(7,9,13,0.52) 62%, rgba(7,9,13,0) 100%)',
        }}
      />

      {/* Top Brand & Primary Action Panel */}
      <div className="relative z-10 max-w-md my-auto pointer-events-auto">
        {/* Bespoke Inline SVG Motorsport Emblem & Wordmark */}
        <div className="mb-4">
          <svg
            viewBox="0 0 360 88"
            className="w-72 md:w-[340px] h-auto"
            role="img"
            aria-label="SECOND TAIL"
          >
            {/* Dynamic dual-wing tail motif */}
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

        {/* Clean unboxed race metadata with typographic separators */}
        <div className="flex items-center gap-2.5 text-sm text-neutral-300 mb-7 font-medium tracking-wide">
          <span>Valkyrie GT-R</span>
          <span aria-hidden="true" className="text-neutral-500">·</span>
          <span>3 Laps</span>
          <span aria-hidden="true" className="text-neutral-500">·</span>
          <span>4 GT Grid</span>
        </div>

        {/* Track Conditions Selector */}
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

        {/* Graphics Quality & Soundtrack Selectors */}
        <div className="mb-7 flex flex-wrap gap-4">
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

        {/* Primary Start Race CTA */}
        <button
          type="button"
          data-start="true"
          onClick={(e) => {
            e.currentTarget.blur();
            onStartRace();
          }}
          className="px-8 py-3.5 bg-red-600 hover:bg-red-500 active:bg-red-700 text-white font-display font-bold text-lg tracking-wider rounded-lg transition-colors cursor-pointer shadow-lg shadow-red-950/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Start Race
        </button>
      </div>

      {/* Single flat borderless control-hint line in bottom safe margin */}
      <div className="relative z-10 text-xs text-neutral-300/90 tracking-wide font-medium">
        W A S D / Arrows Drive · Space Handbrake · C Camera · R Reset · Esc Pause
      </div>
    </div>
  );
};
