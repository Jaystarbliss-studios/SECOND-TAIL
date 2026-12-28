import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRacerProgress,
  formatRaceTime,
  sortStandings,
  updateRacerProgress,
} from './RaceLogic';

test('racer must pass checkpoints sequentially before lap counts', () => {
  const racer = createRacerProgress('player', 'Player', true, 0.98);
  assert.equal(racer.lap, 0);

  // Cross start/finish line to begin Lap 1
  updateRacerProgress(racer, 0.02, 1200, 3, 6);
  assert.equal(racer.lap, 1);

  // Reversing back over start line and crossing forward without checkpoints must NOT complete lap 1
  updateRacerProgress(racer, 0.98, 2200, 3, 6);
  const cheatCheck = updateRacerProgress(racer, 0.02, 3200, 3, 6);
  assert.equal(cheatCheck.lapCompleted, false);
  assert.equal(racer.lap, 1);

  // Pass checkpoints 1..5 cleanly
  updateRacerProgress(racer, 0.18, 10000, 3, 6);
  updateRacerProgress(racer, 0.36, 20000, 3, 6);
  updateRacerProgress(racer, 0.52, 30000, 3, 6);
  updateRacerProgress(racer, 0.69, 40000, 3, 6);
  updateRacerProgress(racer, 0.88, 50000, 3, 6);

  const lap1 = updateRacerProgress(racer, 0.02, 60000, 3, 6);
  assert.equal(lap1.lapCompleted, true);
  assert.equal(lap1.justFinished, false);
  assert.equal(racer.lap, 2);
  assert.equal(racer.lapTimesMs.length, 1);
  assert.equal(racer.bestLapMs, 60000 - 1200);
});

test('completing final lap marks racer finished and locks finish time', () => {
  const racer = createRacerProgress('player', 'Player', true, 0.99);
  updateRacerProgress(racer, 0.01, 500, 2, 6); // start lap 1

  for (let lap = 1; lap <= 2; lap++) {
    const base = lap * 50000;
    updateRacerProgress(racer, 0.18, base + 8000, 2, 6);
    updateRacerProgress(racer, 0.35, base + 16000, 2, 6);
    updateRacerProgress(racer, 0.52, base + 24000, 2, 6);
    updateRacerProgress(racer, 0.68, base + 32000, 2, 6);
    updateRacerProgress(racer, 0.87, base + 40000, 2, 6);
    const res = updateRacerProgress(racer, 0.01, base + 48000, 2, 6);
    if (lap === 2) {
      assert.equal(res.justFinished, true);
    }
  }

  assert.equal(racer.finished, true);
  assert.equal(racer.finishTimeMs, 148000);
});

test('standings sort accurately by lap and progress and finish order', () => {
  const p1 = createRacerProgress('a', 'Alpha', false, 0.05);
  p1.lap = 2;
  p1.checkpointsPassedThisLap = 2;
  updateRacerProgress(p1, 0.42, 70000, 3, 6);

  const p2 = createRacerProgress('b', 'Beta', true, 0.05);
  p2.lap = 2;
  p2.checkpointsPassedThisLap = 4;
  updateRacerProgress(p2, 0.75, 70000, 3, 6);

  const sorted = sortStandings([p1, p2]);
  assert.equal(sorted[0].id, 'b');
  assert.equal(sorted[1].id, 'a');
});

test('formatRaceTime formats mm:ss.cc deterministically', () => {
  assert.equal(formatRaceTime(0), '00:00.00');
  assert.equal(formatRaceTime(65432), '01:05.43');
  assert.equal(formatRaceTime(null), '--:--.--');
});
