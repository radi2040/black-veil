import React from 'react';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  hasSave: boolean;
  isTouch?: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onWatchIntro: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSave,
  isTouch = false,
  onNewGame,
  onContinue,
  onWatchIntro,
  onOpenSettings,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Subtle monochrome vignette scrim for crisp serif legibility over live 3D city */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.58) 65%, rgba(0,0,0,0.92) 100%)',
        }}
      />

      {/* Top minimal film credit line (safe-area aware) */}
      <div
        className="relative z-10 flex items-center justify-between text-[10px] sm:text-xs tracking-[0.22em] text-neutral-300 uppercase"
        style={{
          paddingLeft: 'max(1.5rem, env(safe-area-inset-left))',
          paddingRight: 'max(1.5rem, env(safe-area-inset-right))',
          paddingTop: 'max(1rem, env(safe-area-inset-top))',
        }}
      >
        <span>Paris · 2054</span>
        <span className="font-mono-tabular">File 2026-49</span>
      </div>

      {/* Centered monumental title + clean touch actions */}
      <div className="relative z-10 flex flex-col items-center text-center px-5 pb-3 sm:pb-8 pointer-events-auto">
        <p className="text-[9px] sm:text-xs tracking-[0.3em] text-neutral-300 uppercase mb-1.5 sm:mb-3">
          Five Acts · Twelve Districts
        </p>
        <h1 className="font-display text-5xl sm:text-7xl md:text-8xl font-semibold tracking-[0.14em] text-white leading-none uppercase">
          Black Veil
        </h1>
        <div className="w-16 sm:w-24 h-px bg-white/70 my-3 sm:my-5" />
        <p className="max-w-md text-[11px] sm:text-sm text-neutral-300 leading-relaxed mb-4 sm:mb-7">
          Dr. Elias Voss vanished in 2049. Every clue points back to a classified 2026 program—and the one year missing from your own memory.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onNewGame}
            className="min-h-[44px] px-6 sm:px-9 py-2.5 bg-white text-black text-xs font-semibold tracking-[0.18em] uppercase active:bg-neutral-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {hasSave ? 'New Case' : 'Begin Investigation'}
          </button>
          {hasSave && (
            <button
              type="button"
              onClick={onContinue}
              className="min-h-[44px] px-6 py-2.5 bg-black/80 border border-white/60 text-white text-xs font-semibold tracking-[0.18em] uppercase active:bg-white active:text-black transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Continue
            </button>
          )}
          <button
            type="button"
            onClick={onWatchIntro}
            className="min-h-[44px] px-5 py-2.5 bg-black/65 border border-white/40 text-neutral-100 text-xs font-medium tracking-[0.16em] uppercase active:bg-white active:text-black transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {hasSave ? 'Replay Intro' : 'Watch Intro'}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[44px] px-5 py-2.5 bg-transparent border border-white/30 text-neutral-200 text-xs font-medium tracking-[0.16em] uppercase active:border-white active:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Settings
          </button>
          <PWAInstallButton />
        </div>
      </div>

      {/* Android-first control hint line */}
      <div
        className="relative z-10 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-6 text-[9px] sm:text-[10px] tracking-[0.18em] text-neutral-400 uppercase"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        <span>Left Stick Move</span>
        <span aria-hidden="true">·</span>
        <span>Right Drag Camera</span>
        <span aria-hidden="true">·</span>
        <span>Tap Controls Interact</span>
      </div>
    </div>
  );
};
