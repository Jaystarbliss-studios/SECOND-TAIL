export type GamePhase = 'title' | 'countdown' | 'playing' | 'paused' | 'finished';

export type WeatherPreset = 'daylight' | 'sunset' | 'night_wet';

export type GraphicsQuality = 'high' | 'balanced';

export type CameraMode = 'chase' | 'bonnet' | 'cockpit' | 'cinematic';

export interface GameSettings {
  weather: WeatherPreset;
  quality: GraphicsQuality;
  muted: boolean;
}

export const GAME_CONFIG = {
  totalLaps: 3,
  countdownSeconds: 3,
  maxDeltaTime: 0.05,
  hudUpdateRateHz: 15,
  trackHalfWidth: 8.5, // 17m wide asphalt circuit for clean racing & overtaking
  wallBounceRestitution: 0.35,
  carCollisionRadius: 1.65,
  physicsSubsteps: 2,
} as const;

export const CAMERA_MODE_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  bonnet: 'Bonnet',
  cockpit: 'Cockpit',
  cinematic: 'Cinematic',
};

export const WEATHER_LABELS: Record<WeatherPreset, string> = {
  daylight: 'Alpine Day',
  sunset: 'Golden Hour',
  night_wet: 'Night Rain',
};
