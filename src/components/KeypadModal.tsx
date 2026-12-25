import React, { useState } from 'react';
import { DoorSpec } from '../game/types';

interface KeypadModalProps {
  door: DoorSpec;
  onSubmit: (code: string) => boolean;
  onClose: () => void;
}

export const KeypadModal: React.FC<KeypadModalProps> = ({ door, onSubmit, onClose }) => {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);

  const press = (d: string) => {
    setError(false);
    if (digits.length >= 4) return;
    setDigits((prev) => prev + d);
  };

  const clear = () => {
    setError(false);
    setDigits('');
  };

  const verify = () => {
    if (!digits) return;
    const ok = onSubmit(digits);
    if (!ok) {
      setError(true);
      setDigits('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 bg-black/84 flex items-center justify-center p-3 pointer-events-auto"
      style={{
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="w-full max-w-xs max-h-[92dvh] overflow-y-auto noir-scroll bg-neutral-950 border border-white/40 p-4 sm:p-5 text-center">
        <div className="text-[9px] tracking-[0.24em] text-neutral-400 uppercase mb-0.5">
          Security Terminal
        </div>
        <h3 className="font-display text-xl sm:text-2xl text-white tracking-wide mb-2.5">
          {door.label}
        </h3>

        <div
          className={`h-10 mb-2 border flex items-center justify-center font-mono-tabular text-xl tracking-[0.45em] ${
            error ? 'border-white bg-white text-black' : 'border-white/35 bg-black text-white'
          }`}
        >
          {error ? 'DENIED' : digits.padEnd(3, '·')}
        </div>

        {door.keypadHint && (
          <p className="text-[10px] text-neutral-400 leading-snug mb-2.5">
            {door.keypadHint}
          </p>
        )}

        <div className="grid grid-cols-3 gap-1.5 mb-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => press(n)}
              className="min-h-[40px] bg-black border border-white/25 text-white font-mono-tabular text-base active:bg-white active:text-black transition-colors cursor-pointer"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={clear}
            className="min-h-[40px] bg-black border border-white/25 text-neutral-300 text-[11px] tracking-[0.14em] uppercase active:bg-white active:text-black transition-colors cursor-pointer"
          >
            Clr
          </button>
          <button
            type="button"
            onClick={() => press('0')}
            className="min-h-[40px] bg-black border border-white/25 text-white font-mono-tabular text-base active:bg-white active:text-black transition-colors cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={verify}
            className="min-h-[40px] bg-white text-black text-[11px] font-semibold tracking-[0.14em] uppercase active:bg-neutral-200 transition-colors cursor-pointer"
          >
            Enter
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[34px] px-4 text-[10px] tracking-[0.18em] text-neutral-400 active:text-white uppercase cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};
