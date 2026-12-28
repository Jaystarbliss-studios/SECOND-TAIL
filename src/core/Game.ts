import * as THREE from 'three';
import {
  GAME_CONFIG,
  type CameraMode,
  type GamePhase,
  type GraphicsQuality,
  type WeatherPreset,
} from '../config/GameConfig';
import { AI_VEHICLE_SPECS, PLAYER_VEHICLE_SPEC } from '../config/VehicleConfig';
import { AssetLoader } from '../assets/AssetLoader';
import {
  ASSET_REGISTRY,
  findLocalPolyHavenHDRI,
  getCatalogVehicleEntry,
  type VehicleAssetEntry,
} from '../assets/AssetRegistry';
import type { VehicleRigMode } from '../assets/glbInspector';
import { ALL_VEHICLE_CATALOG } from '../assets/vehicleCatalogData';
import { createProceduralTextures, type ProceduralTextureSet } from '../materials/ProceduralTextures';
import {
  buildCircuitTrack,
  type BuiltTrackAssets,
  type TrackSurfaceTarget,
} from '../environment/TrackBuilder';
import { EnvironmentManager } from '../environment/EnvironmentManager';
import { ParticleSystem } from '../environment/ParticleSystem';
import { CameraSystem } from '../environment/CameraSystem';
import { TrackSpline } from '../racing/TrackSpline';
import { AIController } from '../racing/AIController';
import {
  createRacerProgress,
  sortStandings,
  updateRacerProgress,
  type RacerProgress,
} from '../racing/RaceLogic';
import { VehicleController } from '../vehicles/VehicleController';
import { buildVehicleVisual } from '../vehicles/VehicleModel';
import { AudioEngine } from '../audio/AudioEngine';
import { GameRenderer, type ColorGradingSettings } from './Renderer';

export interface ActiveAssetSelections {
  playerVehicleId: string;
  playerVehicleLabel: string;
  playerRigMode: VehicleRigMode;
  asphaltMaterialId: string | null;
  apronMaterialId: string | null;
  terrainMaterialId: string | null;
  concreteMaterialId: string | null;
  hdriId: string | null;
}

export interface HudTelemetry {
  phase: GamePhase;
  speedKmh: number;
  gear: number;
  rpm: number;
  isDrifting: boolean;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  elapsedMs: number;
  bestLapMs: number | null;
  countdownValue: number; // 3, 2, 1, 0 (GO)
  cameraMode: CameraMode;
  weather: WeatherPreset;
  quality: GraphicsQuality;
  muted: boolean;
  musicEnabled: boolean;
  lapFlashText: string | null;
  standings: RacerProgress[];
  topSpeedKmh: number;
  minimapRacers: Array<{ x: number; z: number; isPlayer: boolean; color: string }>;
  minimapTrackPoints: Array<{ x: number; z: number }>;
  assets: ActiveAssetSelections;
  colorGrading: ColorGradingSettings;
  loadingLabel: string | null;
}

export interface TouchInputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}

export class SecondTailGame {
  public readonly track: TrackSpline;
  public readonly audio: AudioEngine;

  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly gameRenderer: GameRenderer;
  private readonly textures: ProceduralTextureSet;
  private readonly trackAssets: BuiltTrackAssets;
  private readonly env: EnvironmentManager;
  private readonly particles: ParticleSystem;
  private readonly cameraSys: CameraSystem;
  private readonly assetLoader: AssetLoader;

  private readonly player: VehicleController;
  private readonly opponents: VehicleController[] = [];
  private readonly allVehicles: VehicleController[] = [];
  private readonly aiControllers: AIController[] = [];
  private readonly progressMap = new Map<string, RacerProgress>();

  private phase: GamePhase = 'title';
  private weather: WeatherPreset = 'daylight';
  private quality: GraphicsQuality = 'high';
  private countdownTimer = 0;
  private lastCountdownBeep = -1;
  private raceElapsedMs = 0;
  private lapFlashTimer = 0;
  private lapFlashText: string | null = null;
  private lastHudPushTime = 0;
  private frameId = 0;
  private lastFrameTime = performance.now();
  private simulationAccumulator = 0;
  private readonly fixedSimulationStep = 1 / 60;
  private disposed = false;
  private modalOpen = false;
  private loadingLabel: string | null = null;
  private playerSwapController: AbortController | null = null;
  private activeAssets: ActiveAssetSelections = {
    playerVehicleId: 'realistic_modern_car',
    playerVehicleLabel: 'Realistic Modern Car',
    playerRigMode: 'procedural-rig',
    asphaltMaterialId: null,
    apronMaterialId: null,
    terrainMaterialId: null,
    concreteMaterialId: null,
    hdriId: null,
  };

  private readonly keysPressed = new Set<string>();
  public readonly touchInput: TouchInputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
  };

  private readonly onHudUpdate: (hud: HudTelemetry) => void;
  private readonly minimapTrackPoints: Array<{ x: number; z: number }> = [];

  private readonly gridSlots: Array<{ backMeters: number; lateral: number }>;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudTelemetry) => void,
    initialAutostart = false,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.scene = new THREE.Scene();
    this.gameRenderer = new GameRenderer(container, width, height);
    this.textures = createProceduralTextures(this.gameRenderer.getMaxAnisotropy());
    this.track = new TrackSpline();
    this.trackAssets = buildCircuitTrack(this.track, this.textures);
    this.scene.add(this.trackAssets.group);

    this.env = new EnvironmentManager(
      this.scene,
      this.gameRenderer.renderer,
      this.track,
      this.trackAssets.asphaltMaterial,
      this.textures,
      this.gameRenderer.isSoftwareGl,
    );
    this.particles = new ParticleSystem(this.scene);
    this.cameraSys = new CameraSystem(width / height);
    this.audio = new AudioEngine();
    this.assetLoader = new AssetLoader(this.gameRenderer.getMaxAnisotropy());
    this.assetLoader.setProgressListener((p) => {
      if (this.disposed) return;
      if (p.total > 0 && p.loaded < p.total) {
        this.loadingLabel = `Loading assets (${p.loaded}/${p.total})`;
      } else {
        this.loadingLabel = null;
      }
      this.pushHudTelemetry(true);
    });

    for (let i = 0; i < this.track.samples.length; i += 6) {
      const p = this.track.samples[i].position;
      this.minimapTrackPoints.push({ x: p.x, z: p.z });
    }

    this.gridSlots = [
      { backMeters: 9, lateral: -2.8 },
      { backMeters: 16, lateral: 2.8 },
      { backMeters: 23, lateral: -2.8 },
      { backMeters: 30, lateral: 2.8 },
    ];

    const slotT = (backMeters: number) =>
      (this.track.startT - backMeters / this.track.totalLength + 1) % 1;

    AI_VEHICLE_SPECS.forEach((spec, idx) => {
      const s = this.gridSlots[idx];
      const t = slotT(s.backMeters);
      const aiVeh = new VehicleController(
        spec,
        false,
        this.track,
        this.textures,
        this.gameRenderer.isSoftwareGl,
        t,
        s.lateral,
      );
      this.scene.add(aiVeh.visual.root);
      this.opponents.push(aiVeh);
      this.allVehicles.push(aiVeh);
      this.aiControllers.push(
        new AIController(this.track, spec.aiLaneOffset ?? 0, spec.aiBaseSkill ?? 0.92),
      );
    });

    const playerSlot = this.gridSlots[3];
    this.player = new VehicleController(
      PLAYER_VEHICLE_SPEC,
      true,
      this.track,
      this.textures,
      this.gameRenderer.isSoftwareGl,
      slotT(playerSlot.backMeters),
      playerSlot.lateral,
    );
    this.scene.add(this.player.visual.root);
    this.allVehicles.push(this.player);

    const initialAssetsReady = this.loadInitialLocalAssets();

    this.resetProgressTrackers();
    this.cameraSys.snapToVehicle(this.player);
    this.gameRenderer.configurePostProcessing(
      this.scene,
      this.cameraSys.camera,
      width,
      height,
      this.quality,
    );

    if (!this.gameRenderer.isSoftwareGl) {
      this.gameRenderer.renderer.compile(this.scene, this.cameraSys.camera);
    }

    this.bindEvents();

    this.setPhase('title');
    this.cameraSys.snapToTitleShowcase(this.player);

    if (initialAutostart) {
      // Keep scripted/autostart runs on the same high-detail asset path as a
      // manual start; do not launch the procedural placeholder while GLBs load.
      void initialAssetsReady.then(() => {
        if (!this.disposed) this.startRace(false);
      });
    } else {
      this.pushHudTelemetry(true);
    }

    this.lastFrameTime = performance.now();
    this.scheduleNextFrame();
  }

  private async loadInitialLocalAssets(): Promise<void> {
    this.loadingLabel = 'Loading verified circuit assets...';
    this.pushHudTelemetry(true);

    const tasks: Promise<void>[] = [];

    for (const veh of this.allVehicles) {
      const entry = ASSET_REGISTRY.vehicles[veh.spec.id];
      if (!entry || !entry.modelUrl) continue;
      tasks.push(this.applyVehicleEntryToController(veh, entry));
    }

    if (ASSET_REGISTRY.environment.asphalt_pbr?.id) {
      tasks.push(this.applySurfaceMaterial('asphalt', ASSET_REGISTRY.environment.asphalt_pbr.id));
    }
    if (ASSET_REGISTRY.environment.apron_pbr?.id) {
      tasks.push(this.applySurfaceMaterial('apron', ASSET_REGISTRY.environment.apron_pbr.id));
    }
    if (ASSET_REGISTRY.environment.terrain_pbr?.id) {
      tasks.push(this.applySurfaceMaterial('terrain', ASSET_REGISTRY.environment.terrain_pbr.id));
    }
    if (ASSET_REGISTRY.environment.concrete_pbr?.id) {
      tasks.push(this.applySurfaceMaterial('concrete', ASSET_REGISTRY.environment.concrete_pbr.id));
    }
    if (ASSET_REGISTRY.environment.rock_pbr?.id) {
      tasks.push(
        this.assetLoader
          .loadAmbientCGMaterial(ASSET_REGISTRY.environment.rock_pbr.id)
          .then((pbr) => {
            if (!this.disposed) this.env.applyRockPBR(pbr);
          })
          .catch((err) => {
            console.warn('[Game] Rock PBR fallback retained:', err);
          }),
      );
    }
    if (ASSET_REGISTRY.environment.circuit_hdri?.id) {
      tasks.push(this.applyHDRI(ASSET_REGISTRY.environment.circuit_hdri.id));
    }

    await Promise.allSettled(tasks);
    if (!this.disposed) {
      this.loadingLabel = null;
      this.pushHudTelemetry(true);
    }
  }

  private async applyVehicleEntryToController(
    veh: VehicleController,
    entry: VehicleAssetEntry,
    signal?: AbortSignal,
  ): Promise<void> {
    if (!entry.modelUrl) {
      const oldVisual = veh.visual;
      this.scene.remove(oldVisual.root);
      oldVisual.dispose();
      veh.visual = buildVehicleVisual(
        veh.spec,
        this.textures,
        this.gameRenderer.isSoftwareGl,
        null,
      );
      this.scene.add(veh.visual.root);
      veh.setNightMode(this.weather === 'night_wet' || this.weather === 'sunset');
      veh.syncVisualTransform();
      if (veh.isPlayer) {
        this.activeAssets.playerVehicleId = entry.catalogId ?? entry.id;
        this.activeAssets.playerVehicleLabel = entry.label;
        this.activeAssets.playerRigMode = 'procedural-rig';
      }
      return;
    }

    const loaded = await this.assetLoader.loadVehicleModel(
      entry,
      signal,
      this.gameRenderer.isSoftwareGl,
    );
    if (this.disposed || signal?.aborted) {
      loaded?.dispose();
      return;
    }
    if (!loaded) return;

    const oldVisual = veh.visual;
    this.scene.remove(oldVisual.root);
    oldVisual.dispose();

    veh.visual = buildVehicleVisual(
      veh.spec,
      this.textures,
      this.gameRenderer.isSoftwareGl,
      loaded,
    );
    this.scene.add(veh.visual.root);
    veh.setNightMode(this.weather === 'night_wet' || this.weather === 'sunset');
    veh.syncVisualTransform();

    if (veh.isPlayer) {
      this.activeAssets.playerVehicleId = entry.catalogId ?? entry.id;
      this.activeAssets.playerVehicleLabel = entry.label;
      this.activeAssets.playerRigMode = loaded.rigMode;
    }
  }

  public async selectPlayerVehicle(catalogId: string): Promise<void> {
    if (this.disposed) return;

    if (this.playerSwapController) {
      this.playerSwapController.abort();
      this.assetLoader.releaseAbortController(this.playerSwapController);
    }

    const ctrl = this.assetLoader.createAbortController();
    this.playerSwapController = ctrl;

    const record = ALL_VEHICLE_CATALOG.find((v) => v.id === catalogId) ?? ALL_VEHICLE_CATALOG[0];
    const entry = getCatalogVehicleEntry(record.id);

    this.loadingLabel = `Loading ${entry.label}...`;
    this.pushHudTelemetry(true);

    try {
      await this.applyVehicleEntryToController(this.player, entry, ctrl.signal);
    } finally {
      this.assetLoader.releaseAbortController(ctrl);
      if (this.playerSwapController === ctrl) {
        this.playerSwapController = null;
      }
      if (!this.disposed) {
        this.loadingLabel = null;
        this.pushHudTelemetry(true);
      }
    }
  }

  public async applySurfaceMaterial(
    target: TrackSurfaceTarget,
    materialId: string | null,
  ): Promise<void> {
    if (this.disposed) return;
    if (!materialId) {
      this.trackAssets.applyPBRSurface(target, null);
      if (target === 'asphalt') {
        this.activeAssets.asphaltMaterialId = null;
        this.env.setAsphaltPBRRoughness(null);
      } else if (target === 'apron') {
        this.activeAssets.apronMaterialId = null;
      } else if (target === 'terrain') {
        this.activeAssets.terrainMaterialId = null;
      } else if (target === 'concrete') {
        this.activeAssets.concreteMaterialId = null;
      }
      this.pushHudTelemetry(true);
      return;
    }

    const repeatOverride: [number, number] | undefined =
      target === 'asphalt' && materialId.startsWith('Road')
        ? [1, 1]
        : target === 'asphalt'
          ? [2, 1]
          : target === 'terrain'
            ? [68, 68]
            : undefined;

    try {
      const pbr = await this.assetLoader.loadAmbientCGMaterial(materialId, repeatOverride);
      if (this.disposed) return;
      this.trackAssets.applyPBRSurface(target, pbr);
      if (target === 'asphalt') {
        this.activeAssets.asphaltMaterialId = materialId;
        this.env.setAsphaltPBRRoughness(pbr.roughnessMap);
      } else if (target === 'apron') {
        this.activeAssets.apronMaterialId = materialId;
      } else if (target === 'terrain') {
        this.activeAssets.terrainMaterialId = materialId;
      } else if (target === 'concrete') {
        this.activeAssets.concreteMaterialId = materialId;
      }
      this.pushHudTelemetry(true);
    } catch (err) {
      console.warn(`[Game] Falling back to procedural ${target} surface:`, err);
    }
  }

  public async applyHDRI(hdriId: string | null): Promise<void> {
    if (this.disposed) return;
    if (!hdriId) {
      this.env.resetToRoomEnvironment();
      this.activeAssets.hdriId = null;
      this.pushHudTelemetry(true);
      return;
    }

    const entry = findLocalPolyHavenHDRI(hdriId);
    if (!entry) return;

    const ok = await this.env.applyHDRI(entry.id, entry.url, this.assetLoader);
    if (ok && !this.disposed) {
      this.activeAssets.hdriId = entry.id;
      this.pushHudTelemetry(true);
    }
  }

  public setColorGrading(partial: Partial<ColorGradingSettings>): void {
    this.gameRenderer.setColorGrading(partial);
    this.pushHudTelemetry(true);
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.keysPressed.clear();
    }
  }

  private resetProgressTrackers(): void {
    this.progressMap.clear();
    for (const veh of this.allVehicles) {
      const progFromStart = this.track.getProgressFromStart(veh.lastProjection.t);
      this.progressMap.set(
        veh.spec.id,
        createRacerProgress(veh.spec.id, veh.spec.name, veh.isPlayer, progFromStart),
      );
    }
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    const bodyState =
      next === 'countdown' || next === 'playing'
        ? 'playing'
        : next === 'finished'
          ? 'gameover'
          : next;
    document.body.dataset.state = bodyState;
    this.audio.setMusicIntensity(
      next === 'countdown' || next === 'playing' ? 'race' : 'menu',
    );
  }

  public startRace(unlockAudio = true): void {
    if (unlockAudio) {
      this.audio.unlock();
    }
    this.keysPressed.clear();
    this.simulationAccumulator = 0;
    this.lastFrameTime = performance.now();
    this.resetGridPositions();
    this.raceElapsedMs = 0;
    this.countdownTimer = GAME_CONFIG.countdownSeconds;
    this.lastCountdownBeep = GAME_CONFIG.countdownSeconds + 1;
    this.lapFlashText = null;
    this.lapFlashTimer = 0;
    this.setPhase('countdown');
    this.cameraSys.snapToVehicle(this.player);
    this.pushHudTelemetry(true);
  }

  public restartRace(): void {
    this.startRace();
  }

  public togglePause(): void {
    if (this.phase === 'playing' || this.phase === 'countdown') {
      this.keysPressed.clear();
      this.simulationAccumulator = 0;
      this.setPhase('paused');
      this.audio.updateTelemetry(900, 0, false);
      this.pushHudTelemetry(true);
    } else if (this.phase === 'paused') {
      this.keysPressed.clear();
      this.simulationAccumulator = 0;
      this.lastFrameTime = performance.now();
      this.setPhase(this.countdownTimer > 0 ? 'countdown' : 'playing');
      this.pushHudTelemetry(true);
    }
  }

  public returnToTitle(): void {
    this.keysPressed.clear();
    this.simulationAccumulator = 0;
    this.lastFrameTime = performance.now();
    this.resetGridPositions();
    this.audio.updateTelemetry(900, 0, false);
    this.setPhase('title');
    this.cameraSys.snapToTitleShowcase(this.player);
    this.pushHudTelemetry(true);
  }

  public cycleCamera(): void {
    this.cameraSys.cycleMode();
    this.pushHudTelemetry(true);
  }

  public setWeather(preset: WeatherPreset): void {
    this.weather = preset;
    this.env.applyWeather(preset);
    const isNightOrRain = preset === 'night_wet';
    this.particles.setRainEnabled(isNightOrRain);
    for (const v of this.allVehicles) {
      v.setNightMode(isNightOrRain || preset === 'sunset');
    }
    this.pushHudTelemetry(true);
  }

  public setQuality(q: GraphicsQuality): void {
    this.quality = q;
    this.env.setQuality(q);
    const maxAnisotropy = this.gameRenderer.getMaxAnisotropy();
    this.assetLoader.setMaxAnisotropy(
      q === 'high' ? maxAnisotropy : Math.min(4, maxAnisotropy),
    );
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.gameRenderer.configurePostProcessing(
      this.scene,
      this.cameraSys.camera,
      w,
      h,
      q,
    );
    this.pushHudTelemetry(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.pushHudTelemetry(true);
  }

  public toggleMusic(enabled?: boolean): void {
    this.audio.unlock();
    const next = enabled !== undefined ? enabled : !this.audio.isMusicEnabled();
    this.audio.setMusicEnabled(next);
    this.pushHudTelemetry(true);
  }

  public recoverPlayer(): void {
    if (this.phase === 'playing') {
      this.player.recoverToTrack();
    }
  }

  private resetGridPositions(): void {
    const slotT = (backMeters: number) =>
      (this.track.startT - backMeters / this.track.totalLength + 1) % 1;

    this.opponents.forEach((opp, idx) => {
      const slot = this.gridSlots[idx];
      opp.resetToGrid(slotT(slot.backMeters), slot.lateral);
    });
    const pSlot = this.gridSlots[3];
    this.player.resetToGrid(slotT(pSlot.backMeters), pSlot.lateral);
    this.resetProgressTrackers();
    this.updateGantryLights(0);
  }

  private updateGantryLights(litCount: number): void {
    this.trackAssets.gantryLights.forEach((mat, idx) => {
      const on = idx < litCount;
      mat.emissive.setHex(litCount === 0 ? 0x10b981 : 0xef4444);
      mat.emissiveIntensity = on ? 3.5 : litCount === 0 && this.phase === 'playing' ? 2.4 : 0.15;
    });
  }

  private readPlayerInput(): {
    throttle: number;
    brake: number;
    steer: number;
    handbrake: boolean;
  } {
    const up =
      this.keysPressed.has('KeyW') ||
      this.keysPressed.has('ArrowUp') ||
      this.touchInput.throttle;
    const down =
      this.keysPressed.has('KeyS') ||
      this.keysPressed.has('ArrowDown') ||
      this.touchInput.brake;
    const left =
      this.keysPressed.has('KeyA') ||
      this.keysPressed.has('ArrowLeft') ||
      this.touchInput.left;
    const right =
      this.keysPressed.has('KeyD') ||
      this.keysPressed.has('ArrowRight') ||
      this.touchInput.right;

    // Browser Gamepad API support also covers USB wheels and pedals that
    // expose themselves as a standard controller. The common mapping is
    // left stick X = steering, LT = brake, RT = throttle, A = handbrake.
    let gamepadThrottle = 0;
    let gamepadBrake = 0;
    let gamepadSteer = 0;
    let gamepadHandbrake = false;
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      const pad = Array.from(navigator.getGamepads()).find((candidate) => candidate?.connected);
      if (pad) {
        const axis = pad.axes[0] ?? 0;
        gamepadSteer = Math.abs(axis) > 0.08 ? -Math.sign(axis) * ((Math.abs(axis) - 0.08) / 0.92) : 0;
        gamepadThrottle = pad.buttons[7]?.value ?? 0;
        gamepadBrake = pad.buttons[6]?.value ?? 0;
        gamepadHandbrake = Boolean(pad.buttons[0]?.pressed);
      }
    }

    const keyboardSteer = (left ? 1 : 0) - (right ? 1 : 0);
    return {
      throttle: Math.max(up ? 1 : 0, gamepadThrottle),
      brake: Math.max(down ? 1 : 0, gamepadBrake),
      steer: Math.abs(gamepadSteer) > 0.01 ? gamepadSteer : keyboardSteer,
      handbrake:
        this.keysPressed.has('Space') ||
        this.touchInput.handbrake ||
        gamepadHandbrake,
    };
  }

  private stepSimulation(dt: number): void {
    if (this.phase === 'title') {
      this.cameraSys.updateTitleShowcase(this.player, dt);
      this.env.updateSunTarget(this.player.state.x, this.player.state.z);
      this.particles.update(dt, this.player.state.x, this.player.state.y, this.player.state.z);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'finished') {
      if (this.phase === 'finished') {
        this.cameraSys.updateTitleShowcase(this.player, dt);
      }
      this.particles.update(dt, this.player.state.x, this.player.state.y, this.player.state.z);
      return;
    }

    const isWet = this.weather === 'night_wet';

    if (this.phase === 'countdown') {
      this.countdownTimer = Math.max(0, this.countdownTimer - dt);
      const ceilVal = Math.ceil(this.countdownTimer);
      if (ceilVal < this.lastCountdownBeep && ceilVal >= 0) {
        this.lastCountdownBeep = ceilVal;
        if (ceilVal > 0) {
          this.audio.playCountdownTone(false);
          this.updateGantryLights(Math.min(5, (4 - ceilVal) * 2));
        } else {
          this.audio.playCountdownTone(true);
          this.updateGantryLights(0);
        }
        this.pushHudTelemetry(true);
      }

      if (this.countdownTimer <= 0) {
        this.setPhase('playing');
        this.lapFlashText = 'GO!';
        this.lapFlashTimer = 1.1;
        this.pushHudTelemetry(true);
      }

      const idleIn = { throttle: 0, brake: 0, steer: 0, handbrake: false };
      for (const v of this.allVehicles) {
        v.step(idleIn, dt, isWet);
      }
      this.cameraSys.updateGameplay(this.player, dt);
      this.particles.update(dt, this.player.state.x, this.player.state.y, this.player.state.z);
      return;
    }

    this.raceElapsedMs += dt * 1000;
    if (this.lapFlashTimer > 0) {
      this.lapFlashTimer = Math.max(0, this.lapFlashTimer - dt);
      if (this.lapFlashTimer <= 0) {
        this.lapFlashText = null;
      }
    }

    const playerIn = this.readPlayerInput();
    const playerRes = this.player.step(playerIn, dt, isWet);

    if (playerRes.barrierImpactSpeed > 4.5) {
      const intensity = Math.min(1, playerRes.barrierImpactSpeed / 25);
      this.cameraSys.addTrauma(0.38 * intensity);
      this.audio.playImpact(intensity);
      this.particles.emitSparks(
        this.player.state.x,
        this.player.state.y + 0.35,
        this.player.state.z,
        6,
      );
    }

    if (
      (this.player.state.isDrifting || isWet) &&
      this.player.state.speedKmh > 40 &&
      Math.random() < 0.6
    ) {
      this.particles.emitTireSmoke(
        this.player.state.x,
        this.player.state.y,
        this.player.state.z,
        this.player.state.yaw,
      );
    }

    const playerProg = this.progressMap.get(this.player.spec.id);
    const playerProgressScore = playerProg?.totalProgressScore ?? 0;

    for (let i = 0; i < this.opponents.length; i++) {
      const aiVeh = this.opponents[i];
      const aiProg = this.progressMap.get(aiVeh.spec.id);
      const aiProgressScore = aiProg?.totalProgressScore ?? 0;
      const aiIn = this.aiControllers[i].computeInput(
        aiVeh,
        this.allVehicles,
        aiProgressScore,
        playerProgressScore,
      );
      aiVeh.step(aiIn, dt, isWet);
    }

    this.resolveVehicleCollisions();

    if (this.phase === 'playing') {
      for (const veh of this.allVehicles) {
        const racer = this.progressMap.get(veh.spec.id);
        if (!racer) continue;
        const prog = this.track.getProgressFromStart(veh.lastProjection.t);
        const res = updateRacerProgress(racer, prog, this.raceElapsedMs, GAME_CONFIG.totalLaps, 6);

        if (veh.isPlayer && res.lapCompleted) {
          this.audio.playLapChime(res.justFinished);
          if (res.justFinished) {
            this.setPhase('finished');
            this.pushHudTelemetry(true);
          } else {
            this.lapFlashText = `LAP ${racer.lap} / ${GAME_CONFIG.totalLaps}`;
            this.lapFlashTimer = 2.1;
          }
        }
      }
    }

    this.audio.updateTelemetry(
      this.player.state.rpm,
      this.player.state.driftIntensity,
      this.phase === 'playing',
    );
    this.cameraSys.updateGameplay(this.player, dt);
    this.env.updateSunTarget(this.player.state.x, this.player.state.z);
    this.particles.update(dt, this.player.state.x, this.player.state.y, this.player.state.z);
  }

  private resolveVehicleCollisions(): void {
    const minDist = GAME_CONFIG.carCollisionRadius * 2;
    for (let i = 0; i < this.allVehicles.length; i++) {
      for (let j = i + 1; j < this.allVehicles.length; j++) {
        const a = this.allVehicles[i];
        const b = this.allVehicles[j];
        const dx = b.state.x - a.state.x;
        const dz = b.state.z - a.state.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.5;
          a.state.x -= nx * overlap;
          a.state.z -= nz * overlap;
          b.state.x += nx * overlap;
          b.state.z += nz * overlap;

          const rvx = b.state.vx - a.state.vx;
          const rvz = b.state.vz - a.state.vz;
          const relNormal = rvx * nx + rvz * nz;
          if (relNormal < 0) {
            const impulse = -(1 + 0.45) * relNormal * 0.5;
            a.state.vx -= impulse * nx;
            a.state.vz -= impulse * nz;
            b.state.vx += impulse * nx;
            b.state.vz += impulse * nz;

            if ((a.isPlayer || b.isPlayer) && Math.abs(relNormal) > 3.5 && this.phase === 'playing') {
              this.cameraSys.addTrauma(0.32);
              this.audio.playImpact(0.55);
              this.particles.emitSparks(
                (a.state.x + b.state.x) * 0.5,
                a.state.y + 0.3,
                (a.state.z + b.state.z) * 0.5,
                5,
              );
            }
          }
        }
      }
    }
  }

  private pushHudTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudPushTime < 1000 / GAME_CONFIG.hudUpdateRateHz) {
      return;
    }
    this.lastHudPushTime = now;

    const standings = sortStandings(Array.from(this.progressMap.values()));
    const playerIdx = standings.findIndex((r) => r.isPlayer);
    const playerProgress = this.progressMap.get(this.player.spec.id);

    this.onHudUpdate({
      phase: this.phase,
      speedKmh: Math.round(this.player.state.speedKmh),
      gear: this.player.state.gear,
      rpm: Math.round(this.player.state.rpm),
      isDrifting: this.player.state.isDrifting,
      position: playerIdx >= 0 ? playerIdx + 1 : 4,
      totalRacers: this.allVehicles.length,
      lap: Math.max(1, Math.min(GAME_CONFIG.totalLaps, playerProgress?.lap ?? 1)),
      totalLaps: GAME_CONFIG.totalLaps,
      elapsedMs: this.raceElapsedMs,
      bestLapMs: playerProgress?.bestLapMs ?? null,
      countdownValue: Math.ceil(this.countdownTimer),
      cameraMode: this.cameraSys.mode,
      weather: this.weather,
      quality: this.quality,
      muted: this.audio.isMuted(),
      musicEnabled: this.audio.isMusicEnabled(),
      lapFlashText: this.lapFlashText,
      standings,
      topSpeedKmh: Math.round(this.player.topSpeedReachedKmh),
      minimapRacers: this.allVehicles.map((v) => ({
        x: v.state.x,
        z: v.state.z,
        isPlayer: v.isPlayer,
        color: `#${v.spec.paintHex.toString(16).padStart(6, '0')}`,
      })),
      minimapTrackPoints: this.minimapTrackPoints,
      assets: { ...this.activeAssets },
      colorGrading: this.gameRenderer.getColorGrading(),
      loadingLabel: this.loadingLabel,
    });
  }

  private readonly tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    // A fixed 60 Hz simulation keeps tyre forces, steering and collisions
    // consistent across 30/60/120 Hz displays. A short catch-up budget avoids
    // dropping ordinary slow frames; a long tab-suspension gap is discarded.
    this.simulationAccumulator += Math.min(rawDt, 0.20);
    let steps = 0;
    const maxCatchUpSteps = 5;
    while (
      this.simulationAccumulator >= this.fixedSimulationStep &&
      steps < maxCatchUpSteps
    ) {
      this.stepSimulation(this.fixedSimulationStep);
      this.simulationAccumulator -= this.fixedSimulationStep;
      steps++;
    }
    if (steps === maxCatchUpSteps && this.simulationAccumulator > this.fixedSimulationStep) {
      this.simulationAccumulator = this.fixedSimulationStep;
    }

    this.gameRenderer.render(this.scene, this.cameraSys.camera);
    this.pushHudTelemetry(false);

    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.gameRenderer.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.gameRenderer.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;

    const target = e.target as HTMLElement | null;
    const isTyping =
      target !== null &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

    if (isTyping || this.modalOpen) {
      return;
    }

    if (this.phase === 'title') {
      if ((e.code === 'Enter' || e.code === 'Space') && !this.loadingLabel && !this.modalOpen) {
        e.preventDefault();
        this.startRace();
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      this.togglePause();
      return;
    }

    if (e.code === 'KeyC') {
      this.cycleCamera();
      return;
    }

    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (e.code === 'KeyR') {
      this.recoverPlayer();
      return;
    }

    this.keysPressed.add(e.code);
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.code);
  };

  private readonly handleBlur = (): void => {
    this.keysPressed.clear();
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysPressed.clear();
    }
  };

  private readonly handleResize = (): void => {
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.cameraSys.resize(w / h);
    this.gameRenderer.resize(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('resize', this.handleResize);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('resize', this.handleResize);

    for (const v of this.allVehicles) {
      v.visual.dispose();
    }
    this.audio.dispose();
    this.particles.dispose();
    this.env.dispose();
    this.trackAssets.dispose();
    this.textures.dispose();
    this.assetLoader.dispose();
    this.gameRenderer.dispose();
  }
}
