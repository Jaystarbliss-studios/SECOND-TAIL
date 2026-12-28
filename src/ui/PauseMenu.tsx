import React, { useState } from 'react';
import {
  WEATHER_LABELS,
  type GraphicsQuality,
  type WeatherPreset,
} from '../config/GameConfig';
import { DEFAULT_COLOR_GRADING, type ColorGradingSettings } from '../core/Renderer';

interface PauseMenuProps {
  weather: WeatherPreset;
  quality: GraphicsQuality;
  musicEnabled: boolean;
  colorGrading: ColorGradingSettings;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onSelectWeather: (w: WeatherPreset) => void;
  onSelectQuality: (q: GraphicsQuality) => void;
  onToggleMusic: (enabled: boolean) => void;
  onChangeColorGrading: (partial: Partial<ColorGradingSettings>) => void;
  onOpenAssetBrowser: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  weather,
  quality,
  musicEnabled,
  colorGrading,
  onResume,
  onRestart,
  onMainMenu,
  onSelectWeather,
  onSelectQuality,
  onToggleMusic,
  onChangeColorGrading,
  onOpenAssetBrowser,
}) => {
  const [section, setSection] = useState<'session' | 'color'>('session');

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(5, 7, 11, 0.72)' }}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-white/12 p-6 shadow-2xl"
        style={{ backgroundColor: 'rgba(13, 16, 22, 0.96)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Race Paused"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display font-bold text-2xl text-white tracking-wide">
              Race Paused
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Adjust session, lighting, or color grading.
            </p>
          </div>
          <div className="inline-flex p-0.5 rounded-lg bg-neutral-900 border border-white/10">
            <button
              type="button"
              onClick={() => setSection('session')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                section === 'session' ? 'bg-red-600 text-white' : 'text-neutral-300'
              }`}
            >
              Session
            </button>
            <button
              type="button"
              onClick={() => setSection('color')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                section === 'color' ? 'bg-red-600 text-white' : 'text-neutral-300'
              }`}
            >
              Color
            </button>
          </div>
        </div>

        {section === 'session' ? (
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

            <button
              type="button"
              onClick={onOpenAssetBrowser}
              className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-neutral-200 font-semibold text-xs rounded-lg transition-colors cursor-pointer"
            >
              Track Surfaces &amp; Sky HDRI
            </button>
          </div>
        ) : (
          <div className="space-y-3.5 mb-6">
            <div>
              <div className="flex justify-between text-xs text-neutral-300 mb-1">
                <label htmlFor="cg-exposure">Exposure</label>
                <span className="tabular-nums">{colorGrading.exposure.toFixed(2)}</span>
              </div>
              <input
                id="cg-exposure"
                type="range"
                min={0.65}
                max={1.35}
                step={0.02}
                value={colorGrading.exposure}
                onChange={(e) => onChangeColorGrading({ exposure: Number(e.target.value) })}
                className="w-full accent-red-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-neutral-300 mb-1">
                <label htmlFor="cg-contrast">Contrast</label>
                <span className="tabular-nums">{colorGrading.contrast.toFixed(2)}</span>
              </div>
              <input
                id="cg-contrast"
                type="range"
                min={0.85}
                max={1.25}
                step={0.02}
                value={colorGrading.contrast}
                onChange={(e) => onChangeColorGrading({ contrast: Number(e.target.value) })}
                className="w-full accent-red-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-neutral-300 mb-1">
                <label htmlFor="cg-saturation">Saturation</label>
                <span className="tabular-nums">{colorGrading.saturation.toFixed(2)}</span>
              </div>
              <input
                id="cg-saturation"
                type="range"
                min={0.7}
                max={1.35}
                step={0.02}
                value={colorGrading.saturation}
                onChange={(e) => onChangeColorGrading({ saturation: Number(e.target.value) })}
                className="w-full accent-red-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-neutral-300 mb-1">
                <label htmlFor="cg-temperature">Warmth</label>
                <span className="tabular-nums">{colorGrading.temperature.toFixed(2)}</span>
              </div>
              <input
                id="cg-temperature"
                type="range"
                min={-0.25}
                max={0.25}
                step={0.02}
                value={colorGrading.temperature}
                onChange={(e) => onChangeColorGrading({ temperature: Number(e.target.value) })}
                className="w-full accent-red-500 cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={() => onChangeColorGrading(DEFAULT_COLOR_GRADING)}
              className="w-full py-1.5 text-xs font-semibold rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-neutral-300 cursor-pointer"
            >
              Reset Color Grading
            </button>
          </div>
        )}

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
