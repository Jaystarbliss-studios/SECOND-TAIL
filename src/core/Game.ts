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
import { ASSET_REGISTRY } from '../assets/AssetRegistry';
import { createProceduralTextures, type ProceduralTextureSet } from '../materials/ProceduralTextures';
import { buildCircuitTrack, type BuiltTrackAssets } from '../environment/TrackBuilder';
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
import { AudioEngine } from '../audio/AudioEngine';
import { GameRenderer } from './Renderer';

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
  private disposed = false;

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
    this.assetLoader = new AssetLoader();

    // Cache downsampled track outline for minimap
    for (let i = 0; i < this.track.samples.length; i += 6) {
      const p = this.track.samples[i].position;
      this.minimapTrackPoints.push({ x: p.x, z: p.z });
    }

    // Starting grid slots (AI ahead in slots 0..2, Player in P4 slot 3 for exciting overtakes!)
    this.gridSlots = [
      { backMeters: 9, lateral: -2.8 },
      { backMeters: 16, lateral: 2.8 },
      { backMeters: 23, lateral: -2.8 },
      { backMeters: 30, lateral: 2.8 },
    ];

    const slotT = (backMeters: number) =>
      (this.track.startT - backMeters / this.track.totalLength + 1) % 1;

    // Create 3 AI opponents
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

    // Create Player GT car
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

    // Optional async GLB swaps if registered in AssetRegistry
    void this.tryLoadRegisteredExternalModels();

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

    if (initialAutostart) {
      this.startRace(false);
    } else {
      this.setPhase('title');
      this.cameraSys.snapToTitleShowcase(this.player);
      this.pushHudTelemetry(true);
    }

    this.lastFrameTime = performance.now();
    this.scheduleNextFrame();
  }

  private async tryLoadRegisteredExternalModels(): Promise<void> {
    for (const veh of this.allVehicles) {
      const entry = ASSET_REGISTRY.vehicles[veh.spec.id];
      if (!entry || !entry.modelUrl) continue;
      const loaded = await this.assetLoader.loadVehicleModel(entry);
      if (loaded && !this.disposed) {
        this.scene.remove(veh.visual.root);
        // Re-bind loaded rig cleanly into VehicleController
        const { buildVehicleVisual } = await import('../vehicles/VehicleModel');
        veh.visual = buildVehicleVisual(
          veh.spec,
          this.textures,
          this.gameRenderer.isSoftwareGl,
          loaded,
        );
        this.scene.add(veh.visual.root);
        veh.syncVisualTransform();
      }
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
      this.setPhase('paused');
      this.audio.updateTelemetry(900, 0, false);
      this.pushHudTelemetry(true);
    } else if (this.phase === 'paused') {
      this.keysPressed.clear();
      this.lastFrameTime = performance.now();
      this.setPhase(this.countdownTimer > 0 ? 'countdown' : 'playing');
      this.pushHudTelemetry(true);
    }
  }

  public returnToTitle(): void {
    this.keysPressed.clear();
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
    this.trackAssets.gantryLights.forEach((mat, i) => {
      mat.emissiveIntensity = i < litCount ? 3.5 : 0.12;
    });
  }

  private readPlayerInput() {
    const throttle =
      this.keysPressed.has('KeyW') ||
      this.keysPressed.has('ArrowUp') ||
      this.touchInput.throttle
        ? 1
        : 0;
    const brake =
      this.keysPressed.has('KeyS') ||
      this.keysPressed.has('ArrowDown') ||
      this.touchInput.brake
        ? 1
        : 0;
    const left =
      this.keysPressed.has('KeyA') ||
      this.keysPressed.has('ArrowLeft') ||
      this.touchInput.left
        ? 1
        : 0;
    const right =
      this.keysPressed.has('KeyD') ||
      this.keysPressed.has('ArrowRight') ||
      this.touchInput.right
        ? 1
        : 0;
    const handbrake = this.keysPressed.has('Space') || this.touchInput.handbrake;

    return {
      throttle,
      brake,
      steer: left - right, // +1 left, -1 right
      handbrake,
    };
  }

  private stepSimulation(dt: number): void {
    if (this.phase === 'title') {
      this.cameraSys.updateTitleShowcase(this.player, dt);
      this.env.updateSunTarget(this.player.state.x, this.player.state.z);
      this.particles.update(dt, this.player.state.x, this.player.state.y, this.player.state.z);
      return;
    }

    if (this.phase === 'paused') {
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const ceilVal = Math.max(0, Math.ceil(this.countdownTimer));
      if (ceilVal !== this.lastCountdownBeep && ceilVal >= 1 && ceilVal <= 3) {
        this.lastCountdownBeep = ceilVal;
        this.audio.playCountdownTone(false);
        this.updateGantryLights(4 - ceilVal);
      }

      // Allow revving engine on grid during countdown
      const pIn = this.readPlayerInput();
      const targetRpm = 1100 + pIn.throttle * 5200;
      this.player.state.rpm += (targetRpm - this.player.state.rpm) * (1 - Math.exp(-10 * dt));
      this.audio.updateTelemetry(this.player.state.rpm, 0, true);

      if (this.countdownTimer <= 0) {
        this.countdownTimer = 0;
        this.updateGantryLights(0);
        this.audio.playCountdownTone(true);
        this.lapFlashText = 'GO!';
        this.lapFlashTimer = 1.1;
        this.setPhase('playing');
      }

      this.cameraSys.updateGameplay(this.player, dt);
      this.env.updateSunTarget(this.player.state.x, this.player.state.z);
      this.particles.update(dt, this.player.state.x, this.player.state.y, this.player.state.z);
      return;
    }

    // Active Playing or Finished (AI coasts after player finishes)
    const isWet = this.weather === 'night_wet';

    if (this.phase === 'playing') {
      this.raceElapsedMs += dt * 1000;
    }

    if (this.lapFlashTimer > 0) {
      this.lapFlashTimer -= dt;
      if (this.lapFlashTimer <= 0) {
        this.lapFlashText = null;
      }
    }

    // Step Player
    const playerInput =
      this.phase === 'playing'
        ? this.readPlayerInput()
        : { throttle: 0.25, brake: 0, steer: 0, handbrake: false };
    const pHit = this.player.step(playerInput, dt, isWet);
    if (pHit.barrierImpactSpeed > 3.5 && this.phase === 'playing') {
      this.cameraSys.addTrauma(Math.min(0.65, pHit.barrierImpactSpeed / 26));
      this.audio.playImpact(Math.min(1, pHit.barrierImpactSpeed / 22));
      this.particles.emitSparks(this.player.state.x, this.player.state.y, this.player.state.z, 7);
    }

    // Tire drift smoke from rear wheels
    if (this.player.state.isDrifting && this.player.state.speedKmh > 25) {
      const sinY = Math.sin(this.player.state.yaw);
      const cosY = Math.cos(this.player.state.yaw);
      const rx = this.player.state.x - sinY * 1.35;
      const rz = this.player.state.z - cosY * 1.35;
      this.particles.emitTireSmoke(rx + cosY * 0.85, this.player.state.y, rz - sinY * 0.85, this.player.state.driftIntensity);
      this.particles.emitTireSmoke(rx - cosY * 0.85, this.player.state.y, rz + sinY * 0.85, this.player.state.driftIntensity);
    }

    // Step AI Opponents with competitive pack pacing
    const playerProgressScore = this.progressMap.get(this.player.spec.id)?.totalProgressScore ?? 0;
    for (let i = 0; i < this.opponents.length; i++) {
      const aiVeh = this.opponents[i];
      const aiProgressScore = this.progressMap.get(aiVeh.spec.id)?.totalProgressScore ?? 0;
      const aiIn = this.aiControllers[i].computeInput(
        aiVeh,
        this.allVehicles,
        aiProgressScore,
        playerProgressScore,
      );
      aiVeh.step(aiIn, dt, isWet);
    }

    // Resolve car-to-car collisions
    this.resolveVehicleCollisions();

    // Update Race Progress, Checkpoints & Laps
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
    });
  }

  private readonly tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;

    // On software WebGL (~7-10fps), advance in small fixed substeps up to 0.16s so real-time speed & countdown stay accurate
    let remaining = Math.min(Math.max(rawDt, 0.001), this.gameRenderer.isSoftwareGl ? 0.16 : GAME_CONFIG.maxDeltaTime);
    while (remaining > 0.0005) {
      const stepDt = Math.min(remaining, 0.033);
      this.stepSimulation(stepDt);
      remaining -= stepDt;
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

    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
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

    this.audio.dispose();
    this.particles.dispose();
    this.env.dispose();
    this.trackAssets.dispose();
    this.textures.dispose();
    this.assetLoader.dispose();
    this.gameRenderer.dispose();
  }
}
