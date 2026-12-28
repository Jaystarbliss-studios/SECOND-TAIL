import React from 'react';
import { formatRaceTime, type RacerProgress } from '../racing/RaceLogic';

interface FinishModalProps {
  position: number;
  elapsedMs: number;
  bestLapMs: number | null;
  topSpeedKmh: number;
  standings: RacerProgress[];
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

function ordinal(n: number): string {
  if (n === 1) return '1st Place';
  if (n === 2) return '2nd Place';
  if (n === 3) return '3rd Place';
  return `${n}th Place`;
}

export const FinishModal: React.FC<FinishModalProps> = ({
  position,
  elapsedMs,
  bestLapMs,
  topSpeedKmh,
  standings,
  onPlayAgain,
  onMainMenu,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(5, 7, 11, 0.78)' }}>
      <div
        className="w-full max-w-md rounded-xl border border-white/12 p-6 shadow-2xl"
        style={{ backgroundColor: 'rgba(13, 16, 22, 0.96)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Race Complete"
      >
        <div className="text-xs font-semibold text-red-500 tracking-wider mb-1">
          RACE COMPLETE
        </div>
        <h2 className="font-display font-bold text-3xl text-white tracking-wide mb-5">
          {ordinal(position)}
        </h2>

        {/* Key Mastery Stats */}
        <div className="grid grid-cols-3 gap-2.5 mb-5">
          <div className="p-3 rounded-lg bg-neutral-900 border border-white/8">
            <div className="text-[10px] text-neutral-400 font-semibold">TOTAL TIME</div>
            <div className="font-mono-tabular font-bold text-sm text-white mt-0.5">
              {formatRaceTime(elapsedMs)}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-neutral-900 border border-white/8">
            <div className="text-[10px] text-neutral-400 font-semibold">BEST LAP</div>
            <div className="font-mono-tabular font-bold text-sm text-sky-400 mt-0.5">
              {formatRaceTime(bestLapMs)}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-neutral-900 border border-white/8">
            <div className="text-[10px] text-neutral-400 font-semibold">TOP SPEED</div>
            <div className="font-mono-tabular font-bold text-sm text-amber-400 mt-0.5">
              {topSpeedKmh} km/h
            </div>
          </div>
        </div>

        {/* Standings Table */}
        <div className="mb-6 border border-white/8 rounded-lg overflow-hidden">
          {standings.map((r, idx) => (
            <div
              key={r.id}
              className={`flex items-center justify-between px-3.5 py-2 text-xs ${
                r.isPlayer ? 'bg-red-600/20 text-white font-semibold' : 'bg-neutral-900/60 text-neutral-300'
              } ${idx > 0 ? 'border-t border-white/8' : ''}`}
            >
              <div className="flex items-center gap-2.5">
                <span className="font-mono-tabular text-neutral-400 w-4">{idx + 1}.</span>
                <span>{r.name}</span>
              </div>
              <span className="font-mono-tabular text-neutral-300">
                {r.finishTimeMs ? formatRaceTime(r.finishTimeMs) : `Lap ${Math.max(1, r.lap)}`}
              </span>
            </div>
          ))}
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="flex-1 py-2.5 bg-red-600 hover:bg-red-500 text-white font-display font-bold tracking-wider rounded-lg transition-colors cursor-pointer"
          >
            Race Again
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold text-sm rounded-lg transition-colors cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
