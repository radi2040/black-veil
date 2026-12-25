import React, { useRef, useState } from 'react';
import {
  Crosshair,
  DoorOpen,
  Eye,
  Footprints,
  Hand,
  HeartPulse,
  Lock,
  MessageSquare,
  RotateCw,
  Search,
  Swords,
} from 'lucide-react';
import { HudPrompt, TouchInputState } from '../game/types';

interface TouchControlsProps {
  visible: boolean;
  crouching: boolean;
  sprinting: boolean;
  opacity: number;
  medstims: number;
  ammo: number;
  activePrompt: HudPrompt | null;
  onChange: (state: Partial<TouchInputState>) => void;
  onInteract: () => void;
  onCrouch: () => void;
  onFire: () => void;
  onReload: () => void;
  onUseMedstim: () => void;
}

function hapticTap(ms = 8): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore unsupported vibration API
  }
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  visible,
  crouching,
  sprinting,
  opacity,
  medstims,
  ammo,
  activePrompt,
  onChange,
  onInteract,
  onCrouch,
  onFire,
  onReload,
  onUseMedstim,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lookPos = useRef<{ x: number; y: number } | null>(null);
  const sprintHeld = useRef(false);
  const lastActionMs = useRef<Record<string, number>>({});
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState(false);

  if (!visible) return null;

  const fireOnce = (key: string, fn: () => void, cooldownMs = 150, vibMs = 8) => {
    const now = performance.now();
    const prev = lastActionMs.current[key] ?? 0;
    if (now - prev < cooldownMs) return;
    lastActionMs.current[key] = now;
    hapticTap(vibMs);
    fn();
  };

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.4;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    const deadZone = maxR * 0.1;
    const mag = Math.max(0, dist - deadZone) / Math.max(1, maxR - deadZone);
    const nx = dist > 0.001 ? (dx / dist) * Math.min(1, mag) : 0;
    const ny = dist > 0.001 ? (dy / dist) * Math.min(1, mag) : 0;

    setKnob({ x: dx, y: dy });
    onChange({
      moveX: nx,
      moveZ: ny,
      sprint: sprintHeld.current || dist >= maxR * 0.92,
    });
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onChange({ moveX: 0, moveZ: 0, sprint: sprintHeld.current });
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== null) return;
    stickPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture issues on older WebViews
    }
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerId.current) return;
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerId.current) return;
    resetStick();
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lookPos.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current || !lookPos.current) return;
    const dx = e.clientX - lookPos.current.x;
    const dy = e.clientY - lookPos.current.y;
    lookPos.current = { x: e.clientX, y: e.clientY };
    onChange({ lookDeltaX: dx, lookDeltaY: dy });
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    lookPointerId.current = null;
    lookPos.current = null;
  };

  const setSprint = (active: boolean) => {
    if (sprintHeld.current === active) return;
    sprintHeld.current = active;
    setSprintLocked(active);
    if (active) hapticTap(6);
    onChange({ sprint: active });
  };

  const controlOpacity = Math.max(0.4, Math.min(1, opacity));

  const ContextIcon = (() => {
    if (!activePrompt) return Hand;
    if (activePrompt.kind === 'door') return DoorOpen;
    if (activePrompt.kind === 'clue') return Search;
    if (activePrompt.kind === 'npc') return MessageSquare;
    if (activePrompt.kind === 'locked') return Lock;
    if (activePrompt.kind === 'takedown') return Swords;
    return Hand;
  })();

  const contextLabel = (() => {
    if (!activePrompt) return 'Use';
    if (activePrompt.kind === 'door') return 'Enter';
    if (activePrompt.kind === 'clue') return 'Scan';
    if (activePrompt.kind === 'npc') return 'Talk';
    if (activePrompt.kind === 'locked') return 'Lock';
    if (activePrompt.kind === 'takedown') return 'Strike';
    return 'Take';
  })();

  return (
    <div
      className="fixed inset-0 z-15 pointer-events-none select-none touch-none"
      style={{ opacity: controlOpacity }}
    >
      {/* Dedicated camera look drag pad covering clear right/upper center play area */}
      <div
        aria-label="Camera look area"
        className="absolute top-[56px] bottom-[155px] right-0 w-[56%] pointer-events-auto touch-none"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Left thumb: adaptive virtual movement joystick + Sprint hold */}
      <div
        className="pointer-events-auto absolute flex items-end gap-2.5 touch-none"
        style={{
          left: 'max(1rem, env(safe-area-inset-left))',
          bottom: 'max(0.9rem, env(safe-area-inset-bottom))',
        }}
      >
        <div
          ref={padRef}
          aria-label="Movement joystick"
          className="rounded-full border border-white/45 bg-black/50 flex items-center justify-center touch-none relative"
          style={{
            width: 'clamp(92px, 16vw, 124px)',
            height: 'clamp(92px, 16vw, 124px)',
          }}
          onPointerDown={handleStickDown}
          onPointerMove={handleStickMove}
          onPointerUp={handleStickUp}
          onPointerCancel={handleStickUp}
        >
          {/* Minimalist monochrome compass ticks */}
          <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-px h-2 bg-white/40 pointer-events-none" />
          <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-px h-2 bg-white/40 pointer-events-none" />
          <div className="absolute left-1.5 top-1/2 -translate-y-1/2 h-px w-2 bg-white/40 pointer-events-none" />
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 h-px w-2 bg-white/40 pointer-events-none" />
          <div className="w-[54%] h-[54%] rounded-full border border-white/15 pointer-events-none" />
          <div
            className="w-[38%] h-[38%] rounded-full bg-white/90 border border-black shadow-sm absolute pointer-events-none"
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          />
        </div>

        {/* Dedicated Sprint hold trigger */}
        <button
          type="button"
          aria-label="Hold to sprint"
          onPointerDown={(e) => {
            e.preventDefault();
            setSprint(true);
          }}
          onPointerUp={() => setSprint(false)}
          onPointerCancel={() => setSprint(false)}
          onPointerLeave={() => setSprint(false)}
          className={`rounded-full border text-[9px] font-semibold tracking-[0.1em] uppercase touch-none flex flex-col items-center justify-center gap-0.5 mb-1 transition-colors ${
            sprintLocked || sprinting
              ? 'bg-white text-black border-white'
              : 'bg-black/68 text-white border-white/35'
          }`}
          style={{
            width: 'clamp(44px, 6.8vw, 54px)',
            height: 'clamp(44px, 6.8vw, 54px)',
          }}
        >
          <Footprints className="w-3.5 h-3.5" />
          <span>Run</span>
        </button>
      </div>

      {/* Right thumb: ergonomic monochrome action cluster (single-fire PointerEvents, zero double activation) */}
      <div
        className="pointer-events-auto absolute grid grid-cols-3 gap-2 items-end touch-none"
        style={{
          right: 'max(1rem, env(safe-area-inset-right))',
          bottom: 'max(0.9rem, env(safe-area-inset-bottom))',
        }}
      >
        {/* Row 1: Med-Stim, Context Interact/Examine, Reload */}
        <button
          type="button"
          aria-label="Use Med-Stim"
          onPointerDown={(e) => {
            e.preventDefault();
            fireOnce('med', onUseMedstim, 260, 10);
          }}
          className={`rounded-full border text-[8px] font-semibold tracking-[0.08em] uppercase touch-none flex flex-col items-center justify-center leading-tight active:scale-95 transition-transform ${
            medstims > 0
              ? 'bg-black/72 text-white border-white/40 active:bg-white active:text-black'
              : 'bg-black/40 text-neutral-500 border-white/15'
          }`}
          style={{
            width: 'clamp(44px, 6.8vw, 54px)',
            height: 'clamp(44px, 6.8vw, 54px)',
          }}
        >
          <HeartPulse className="w-3.5 h-3.5" />
          <span className="font-mono-tabular">×{medstims}</span>
        </button>

        <button
          type="button"
          aria-label={activePrompt ? activePrompt.label : 'Interact or Examine'}
          onPointerDown={(e) => {
            e.preventDefault();
            fireOnce('use', onInteract, 240, 12);
          }}
          className={`rounded-full border text-[8px] font-semibold tracking-[0.08em] uppercase touch-none flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all ${
            activePrompt
              ? 'bg-white text-black border-white shadow-[0_0_16px_rgba(255,255,255,0.45)]'
              : 'bg-black/70 text-white border-white/45'
          }`}
          style={{
            width: 'clamp(48px, 7.4vw, 60px)',
            height: 'clamp(48px, 7.4vw, 60px)',
          }}
        >
          <ContextIcon className="w-4 h-4" />
          <span>{contextLabel}</span>
        </button>

        <button
          type="button"
          aria-label="Reload pistol"
          onPointerDown={(e) => {
            e.preventDefault();
            fireOnce('reload', onReload, 280, 6);
          }}
          className="rounded-full border border-white/35 bg-black/72 text-white text-[8px] font-semibold tracking-[0.08em] uppercase touch-none flex flex-col items-center justify-center gap-0.5 active:scale-95 active:bg-white active:text-black transition-transform"
          style={{
            width: 'clamp(44px, 6.8vw, 54px)',
            height: 'clamp(44px, 6.8vw, 54px)',
          }}
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>Load</span>
        </button>

        {/* Row 2: Stealth Crouch + Large Primary Fire Trigger */}
        <button
          type="button"
          aria-label="Toggle crouch stealth"
          onPointerDown={(e) => {
            e.preventDefault();
            fireOnce('crouch', onCrouch, 220, 8);
          }}
          className={`rounded-full border text-[8px] font-semibold tracking-[0.08em] uppercase touch-none flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform ${
            crouching
              ? 'bg-white text-black border-white'
              : 'bg-black/72 text-white border-white/35'
          }`}
          style={{
            width: 'clamp(44px, 6.8vw, 54px)',
            height: 'clamp(44px, 6.8vw, 54px)',
          }}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Low</span>
        </button>

        <button
          type="button"
          aria-label="Fire suppressed pistol"
          onPointerDown={(e) => {
            e.preventDefault();
            fireOnce('fire', onFire, 180, 18);
          }}
          className="col-span-2 rounded-full border border-white bg-white text-black text-[10px] font-bold tracking-[0.14em] uppercase touch-none flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
          style={{
            height: 'clamp(46px, 7vw, 56px)',
            width: '100%',
          }}
        >
          <Crosshair className="w-4 h-4" />
          <span>Fire</span>
          <span className="font-mono-tabular text-[9px] opacity-75">{ammo}</span>
        </button>
      </div>
    </div>
  );
};
