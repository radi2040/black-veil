import React from 'react';
import { ENDINGS } from '../game/story';
import { EndingId } from '../game/types';

interface EndingScreenProps {
  endingId: EndingId;
  stats: {
    clues: number;
    totalClues: number;
    integrity: number;
    shots: number;
    takedowns: number;
    seconds: number;
  };
  onRestart: () => void;
}

export const EndingScreen: React.FC<EndingScreenProps> = ({ endingId, stats, onRestart }) => {
  const ending = ENDINGS[endingId];
  const mins = Math.floor(stats.seconds / 60);
  const secs = Math.floor(stats.seconds % 60);

  return (
    <div className="fixed inset-0 z-40 bg-black flex flex-col items-center justify-center p-6 sm:p-12 overflow-y-auto pointer-events-auto">
      <div className="max-w-2xl w-full text-center">
        <div className="text-[11px] tracking-[0.3em] text-neutral-400 uppercase mb-3">
          {ending.code}
        </div>
        <h1 className="font-display text-5xl sm:text-7xl text-white tracking-[0.08em] mb-4">
          {ending.title}
        </h1>
        <p className="font-display italic text-xl text-neutral-300 mb-8">
          “{ending.epigraph}”
        </p>

        <div className="w-24 h-px bg-white/40 mx-auto mb-8" />

        <div className="space-y-4 text-left text-sm sm:text-base text-neutral-200 leading-relaxed mb-10">
          {ending.paragraphs.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-white/20 py-5 mb-9 text-xs uppercase tracking-[0.14em]">
          <div>
            <div className="text-neutral-500 text-[10px] mb-1">Evidence</div>
            <div className="font-mono-tabular text-white text-base">
              {stats.clues}/{stats.totalClues}
            </div>
          </div>
          <div>
            <div className="text-neutral-500 text-[10px] mb-1">Shots Fired</div>
            <div className="font-mono-tabular text-white text-base">{stats.shots}</div>
          </div>
          <div>
            <div className="text-neutral-500 text-[10px] mb-1">Takedowns</div>
            <div className="font-mono-tabular text-white text-base">{stats.takedowns}</div>
          </div>
          <div>
            <div className="text-neutral-500 text-[10px] mb-1">Duration</div>
            <div className="font-mono-tabular text-white text-base">
              {mins}:{secs.toString().padStart(2, '0')}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onRestart}
          className="min-h-[46px] px-10 bg-white text-black text-xs font-semibold tracking-[0.22em] uppercase hover:bg-neutral-200 transition-colors cursor-pointer"
        >
          Begin New Case
        </button>
      </div>
    </div>
  );
};
