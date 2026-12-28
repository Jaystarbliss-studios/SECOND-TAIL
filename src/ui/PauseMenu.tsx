import React from 'react';
import {
  WEATHER_LABELS,
  type GraphicsQuality,
  type WeatherPreset,
} from '../config/GameConfig';

interface PauseMenuProps {
  weather: WeatherPreset;
  quality: GraphicsQuality;
  musicEnabled: boolean;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onSelectWeather: (w: WeatherPreset) => void;
  onSelectQuality: (q: GraphicsQuality) => void;
  onToggleMusic: (enabled: boolean) => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  weather,
  quality,
  musicEnabled,
  onResume,
  onRestart,
  onMainMenu,
  onSelectWeather,
  onSelectQuality,
  onToggleMusic,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(5, 7, 11, 0.72)' }}>
      <div
        className="w-full max-w-sm rounded-xl border border-white/12 p-6 shadow-2xl"
        style={{ backgroundColor: 'rgba(13, 16, 22, 0.96)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Race Paused"
      >
        <h2 className="font-display font-bold text-2xl text-white tracking-wide mb-1">
          Race Paused
        </h2>
        <p className="text-xs text-neutral-400 mb-5">
          Adjust track conditions or resume your session.
        </p>

        <div className="space-y-4 mb-6">
          <div>
            <div className="text-xs font-medium text-neutral-400 mb-1.5">Conditions</div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-neutral-900 border border-white/10">
              {(['daylight', 'sunset', 'night_wet'] as WeatherPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSelectWeather(preset)}
                  className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    weather === preset
                      ? 'bg-red-600 text-white'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  {WEATHER_LABELS[preset]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-medium text-neutral-400 mb-1.5">Graphics</div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-neutral-900 border border-white/10">
                {(['high', 'balanced'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onSelectQuality(q)}
                    className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      quality === q
                        ? 'bg-neutral-100 text-neutral-950'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    {q === 'high' ? 'High' : 'Balanced'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-neutral-400 mb-1.5">Music</div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-neutral-900 border border-white/10">
                {([true, false] as const).map((enabled) => (
                  <button
                    key={String(enabled)}
                    type="button"
                    onClick={() => onToggleMusic(enabled)}
                    className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      musicEnabled === enabled
                        ? 'bg-neutral-100 text-neutral-950'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    {enabled ? 'On' : 'Off'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 bg-red-600 hover:bg-red-500 text-white font-display font-bold tracking-wider rounded-lg transition-colors cursor-pointer"
          >
            Resume Race
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-100 font-semibold text-sm rounded-lg transition-colors cursor-pointer"
          >
            Restart Race
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="w-full py-2.5 bg-transparent hover:bg-white/5 border border-white/10 text-neutral-300 font-semibold text-sm rounded-lg transition-colors cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
