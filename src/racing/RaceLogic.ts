export interface RacerProgress {
  id: string;
  name: string;
  isPlayer: boolean;
  lap: number; // 1-indexed current lap
  nextCheckpoint: number; // 0 .. checkpointCount-1
  checkpointsPassedThisLap: number;
  splineProgress: number; // 0..1 from start/finish line
  totalProgressScore: number; // monotonically increasing score for sorting standings
  finished: boolean;
  finishTimeMs: number | null;
  lapTimesMs: number[];
  currentLapStartMs: number;
  bestLapMs: number | null;
}

export interface RaceSnapshot {
  totalLaps: number;
  checkpointCount: number;
  elapsedMs: number;
  standings: RacerProgress[];
  raceFinished: boolean;
}

export function createRacerProgress(
  id: string,
  name: string,
  isPlayer: boolean,
  initialSplineProgress: number,
): RacerProgress {
  // Cars starting slightly behind the start line have splineProgress ~0.97..0.99 (lap 0 until crossing start)
  const startsBehindLine = initialSplineProgress > 0.8;
  return {
    id,
    name,
    isPlayer,
    lap: startsBehindLine ? 0 : 1,
    nextCheckpoint: 0,
    checkpointsPassedThisLap: 0,
    splineProgress: initialSplineProgress,
    totalProgressScore: startsBehindLine ? initialSplineProgress - 1 : initialSplineProgress,
    finished: false,
    finishTimeMs: null,
    lapTimesMs: [],
    currentLapStartMs: 0,
    bestLapMs: null,
  };
}

/**
 * Pure checkpoint & lap advancement logic.
 * Checkpoints are evenly spaced along [0, 1) from the start/finish line:
 * e.g. with 6 checkpoints: 1/6, 2/6, 3/6, 4/6, 5/6, and finish line crossing (0 / 1).
 */
export function updateRacerProgress(
  racer: RacerProgress,
  newSplineProgress: number,
  raceElapsedMs: number,
  totalLaps: number,
  checkpointCount = 6,
): { lapCompleted: boolean; justFinished: boolean } {
  if (racer.finished) {
    return { lapCompleted: false, justFinished: false };
  }

  const prevProgress = racer.splineProgress;
  racer.splineProgress = newSplineProgress;

  // Detect crossing start/finish forward (prev > 0.85 and new < 0.15)
  const crossedStartForward = prevProgress > 0.85 && newSplineProgress < 0.15;
  const crossedStartBackward = prevProgress < 0.15 && newSplineProgress > 0.85;

  let lapCompleted = false;
  let justFinished = false;

  if (racer.lap === 0 && crossedStartForward) {
    // Initial grid launch crossing start/finish line to begin Lap 1
    racer.lap = 1;
    racer.nextCheckpoint = 0;
    racer.checkpointsPassedThisLap = 0;
    racer.currentLapStartMs = raceElapsedMs;
  } else if (racer.lap >= 1) {
    // Sequential checkpoint checks (checkpoints 1..checkpointCount-1 sit at i/checkpointCount)
    const targetIdx = racer.nextCheckpoint + 1;
    if (targetIdx < checkpointCount) {
      const cpThreshold = targetIdx / checkpointCount;
      // Allow generous pass window
      if (newSplineProgress >= cpThreshold && newSplineProgress < cpThreshold + 0.22 && prevProgress <= cpThreshold + 0.05) {
        racer.nextCheckpoint = targetIdx;
        racer.checkpointsPassedThisLap++;
      }
    }

    // Finish line crossing completes lap only if required checkpoints were passed
    const requiredCheckpoints = Math.max(2, checkpointCount - 2);
    if (crossedStartForward && racer.checkpointsPassedThisLap >= requiredCheckpoints) {
      const lapDuration = raceElapsedMs - racer.currentLapStartMs;
      racer.lapTimesMs.push(lapDuration);
      if (racer.bestLapMs === null || lapDuration < racer.bestLapMs) {
        racer.bestLapMs = lapDuration;
      }
      racer.currentLapStartMs = raceElapsedMs;
      racer.nextCheckpoint = 0;
      racer.checkpointsPassedThisLap = 0;
      lapCompleted = true;

      if (racer.lap >= totalLaps) {
        racer.finished = true;
        racer.finishTimeMs = raceElapsedMs;
        justFinished = true;
      } else {
        racer.lap += 1;
      }
    }
  }

  // Compute monotonic progress score for sorting positions
  if (racer.finished && racer.finishTimeMs !== null) {
    racer.totalProgressScore = totalLaps + 1000000 / Math.max(1, racer.finishTimeMs);
  } else if (racer.lap === 0) {
    racer.totalProgressScore = newSplineProgress - 1;
  } else {
    // Guard against wrap-around jump when reversing across start line before passing checkpoints
    const adjustedProgress =
      crossedStartBackward || (racer.checkpointsPassedThisLap === 0 && newSplineProgress > 0.85)
        ? newSplineProgress - 1
        : newSplineProgress;
    racer.totalProgressScore = (racer.lap - 1) + adjustedProgress;
  }

  return { lapCompleted, justFinished };
}

export function sortStandings(racers: RacerProgress[]): RacerProgress[] {
  return [...racers].sort((a, b) => b.totalProgressScore - a.totalProgressScore);
}

export function formatRaceTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '--:--.--';
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.floor(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const centis = Math.floor((clamped % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}
