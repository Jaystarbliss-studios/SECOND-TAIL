import { useCallback, useEffect, useRef, useState } from 'react';
import { SecondTailGame, type HudTelemetry, type TouchInputState } from './core/Game';
import { DEFAULT_COLOR_GRADING, type ColorGradingSettings } from './core/Renderer';
import type { GraphicsQuality, WeatherPreset } from './config/GameConfig';
import type { TrackSurfaceTarget } from './environment/TrackBuilder';
import { TitleScreen } from './ui/TitleScreen';
import { HUD } from './ui/HUD';
import { PauseMenu } from './ui/PauseMenu';
import { FinishModal } from './ui/FinishModal';
import { GarageModal } from './ui/GarageModal';
import { AssetBrowserModal } from './ui/AssetBrowserModal';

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
  assets: {
    playerVehicleId: 'realistic_modern_car',
    playerVehicleLabel: 'Realistic Modern Car',
    playerRigMode: 'island-4wheel-rig',
    asphaltMaterialId: 'Asphalt033',
    apronMaterialId: 'Gravel023',
    terrainMaterialId: 'Grass001',
    concreteMaterialId: 'Concrete049',
    hdriId: 'industrial_sunset_puresky',
  },
  colorGrading: { ...DEFAULT_COLOR_GRADING },
  loadingLabel: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<SecondTailGame | null>(null);
  const [hud, setHud] = useState<HudTelemetry>(INITIAL_HUD);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [garageOpen, setGarageOpen] = useState(false);
  const [assetsOpen, setAssetsOpen] = useState(false);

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

  useEffect(() => {
    gameRef.current?.setModalOpen(garageOpen || assetsOpen);
  }, [garageOpen, assetsOpen]);

  useEffect(() => {
    if (!garageOpen && !assetsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        setGarageOpen(false);
        setAssetsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [garageOpen, assetsOpen]);

  const handleStartRace = useCallback(() => {
    setGarageOpen(false);
    setAssetsOpen(false);
    gameRef.current?.startRace();
  }, []);

  const handleRestartRace = useCallback(() => {
    gameRef.current?.restartRace();
  }, []);

  const handleTogglePause = useCallback(() => {
    gameRef.current?.togglePause();
  }, []);

  const handleMainMenu = useCallback(() => {
    setGarageOpen(false);
    setAssetsOpen(false);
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

  const handleSelectVehicle = useCallback((id: string) => {
    void gameRef.current?.selectPlayerVehicle(id);
  }, []);

  const handleApplySurface = useCallback(
    (target: TrackSurfaceTarget, materialId: string | null) => {
      void gameRef.current?.applySurfaceMaterial(target, materialId);
    },
    [],
  );

  const handleApplyHDRI = useCallback((hdriId: string | null) => {
    void gameRef.current?.applyHDRI(hdriId);
  }, []);

  const handleChangeColorGrading = useCallback((partial: Partial<ColorGradingSettings>) => {
    gameRef.current?.setColorGrading(partial);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-neutral-950">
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
          playerVehicleLabel={hud.assets.playerVehicleLabel}
          playerRigMode={hud.assets.playerRigMode}
          loadingLabel={hud.loadingLabel}
          onSelectWeather={handleSelectWeather}
          onSelectQuality={handleSelectQuality}
          onToggleMusic={handleToggleMusic}
          onOpenGarage={() => {
            setAssetsOpen(false);
            setGarageOpen(true);
          }}
          onOpenAssetBrowser={() => {
            setGarageOpen(false);
            setAssetsOpen(true);
          }}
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
          colorGrading={hud.colorGrading}
          onResume={handleTogglePause}
          onRestart={handleRestartRace}
          onMainMenu={handleMainMenu}
          onSelectWeather={handleSelectWeather}
          onSelectQuality={handleSelectQuality}
          onToggleMusic={handleToggleMusic}
          onChangeColorGrading={handleChangeColorGrading}
          onOpenAssetBrowser={() => setAssetsOpen(true)}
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

      {!webglError && garageOpen && (
        <GarageModal
          activeVehicleId={hud.assets.playerVehicleId}
          loadingLabel={hud.loadingLabel}
          onSelectVehicle={handleSelectVehicle}
          onClose={() => setGarageOpen(false)}
        />
      )}

      {!webglError && assetsOpen && (
        <AssetBrowserModal
          activeAsphaltId={hud.assets.asphaltMaterialId}
          activeApronId={hud.assets.apronMaterialId}
          activeTerrainId={hud.assets.terrainMaterialId}
          activeConcreteId={hud.assets.concreteMaterialId}
          activeHdriId={hud.assets.hdriId}
          onApplySurface={handleApplySurface}
          onApplyHDRI={handleApplyHDRI}
          onClose={() => setAssetsOpen(false)}
        />
      )}
    </main>
  );
}
