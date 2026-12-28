import { useCallback, useEffect, useRef, useState } from 'react';
import { SecondTailGame, type HudTelemetry, type TouchInputState } from './core/Game';
import type { GraphicsQuality, WeatherPreset } from './config/GameConfig';
import { TitleScreen } from './ui/TitleScreen';
import { HUD } from './ui/HUD';
import { PauseMenu } from './ui/PauseMenu';
import { FinishModal } from './ui/FinishModal';

const INITIAL_HUD: HudTelemetry = {
  phase: 'title',
  speedKmh: 0,
  gear: 1,
  rpm: 1100,
  isDrifting: false,
  position: 4,
  totalRacers: 4,
  lap: 1,
  totalLaps: 3,
  elapsedMs: 0,
  bestLapMs: null,
  countdownValue: 3,
  cameraMode: 'chase',
  weather: 'daylight',
  quality: 'high',
  muted: false,
  musicEnabled: true,
  lapFlashText: null,
  standings: [],
  topSpeedKmh: 0,
  minimapRacers: [],
  minimapTrackPoints: [],
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<SecondTailGame | null>(null);
  const [hud, setHud] = useState<HudTelemetry>(INITIAL_HUD);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    let game: SecondTailGame | null = null;
    try {
      game = new SecondTailGame(mount, (telemetry) => {
        setHud(telemetry);
      }, autostart);
      gameRef.current = game;
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL initialization failed.');
    }

    return () => {
      game?.dispose();
      gameRef.current = null;
    };
  }, []);

  const handleStartRace = useCallback(() => {
    gameRef.current?.startRace();
  }, []);

  const handleRestartRace = useCallback(() => {
    gameRef.current?.restartRace();
  }, []);

  const handleTogglePause = useCallback(() => {
    gameRef.current?.togglePause();
  }, []);

  const handleMainMenu = useCallback(() => {
    gameRef.current?.returnToTitle();
  }, []);

  const handleCycleCamera = useCallback(() => {
    gameRef.current?.cycleCamera();
  }, []);

  const handleSelectWeather = useCallback((w: WeatherPreset) => {
    gameRef.current?.setWeather(w);
  }, []);

  const handleCycleWeather = useCallback(() => {
    const order: WeatherPreset[] = ['daylight', 'sunset', 'night_wet'];
    const current = gameRef.current;
    if (!current) return;
    setHud((prev) => {
      const next = order[(order.indexOf(prev.weather) + 1) % order.length];
      current.setWeather(next);
      return prev;
    });
  }, []);

  const handleSelectQuality = useCallback((q: GraphicsQuality) => {
    gameRef.current?.setQuality(q);
  }, []);

  const handleResetCar = useCallback(() => {
    gameRef.current?.recoverPlayer();
  }, []);

  const handleToggleMute = useCallback(() => {
    gameRef.current?.toggleMute();
  }, []);

  const handleToggleMusic = useCallback((enabled: boolean) => {
    gameRef.current?.toggleMusic(enabled);
  }, []);

  const handleTouchChange = useCallback((key: keyof TouchInputState, pressed: boolean) => {
    if (gameRef.current) {
      gameRef.current.touchInput[key] = pressed;
    }
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-neutral-950">
      {/* Isolated WebGL mount container — never re-rendered by HUD state */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-container"
        className="absolute inset-0 w-full h-full"
      />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-neutral-950 text-neutral-100">
          <div className="max-w-md text-center">
            <h1 className="font-display font-bold text-2xl mb-2">WebGL Unavailable</h1>
            <p className="text-sm text-neutral-400">{webglError}</p>
          </div>
        </div>
      )}

      {!webglError && hud.phase === 'title' && (
        <TitleScreen
          weather={hud.weather}
          quality={hud.quality}
          musicEnabled={hud.musicEnabled}
          onSelectWeather={handleSelectWeather}
          onSelectQuality={handleSelectQuality}
          onToggleMusic={handleToggleMusic}
          onStartRace={handleStartRace}
        />
      )}

      {!webglError && (hud.phase === 'countdown' || hud.phase === 'playing') && (
        <HUD
          hud={hud}
          onCycleCamera={handleCycleCamera}
          onCycleWeather={handleCycleWeather}
          onResetCar={handleResetCar}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onTouchChange={handleTouchChange}
        />
      )}

      {!webglError && hud.phase === 'paused' && (
        <PauseMenu
          weather={hud.weather}
          quality={hud.quality}
          musicEnabled={hud.musicEnabled}
          onResume={handleTogglePause}
          onRestart={handleRestartRace}
          onMainMenu={handleMainMenu}
          onSelectWeather={handleSelectWeather}
          onSelectQuality={handleSelectQuality}
          onToggleMusic={handleToggleMusic}
        />
      )}

      {!webglError && hud.phase === 'finished' && (
        <FinishModal
          position={hud.position}
          elapsedMs={hud.elapsedMs}
          bestLapMs={hud.bestLapMs}
          topSpeedKmh={hud.topSpeedKmh}
          standings={hud.standings}
          onPlayAgain={handleRestartRace}
          onMainMenu={handleMainMenu}
        />
      )}
    </main>
  );
}
