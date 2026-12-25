import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  joystickMode: 'floating' | 'fixed';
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
  joystickMode,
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
  const zoneRef = useRef<HTMLDivElement>(null);
  const stickBaseRef = useRef<HTMLDivElement>(null);
  const stickKnobRef = useRef<HTMLDivElement>(null);
  const stickDirRef = useRef<HTMLDivElement>(null);

  const stickPointerId = useRef<number | null>(null);
  const stickOrigin = useRef<{ x: number; y: number } | null>(null);
  const stickRadius = useRef(46);

  const lookPointerId = useRef<number | null>(null);
  const lookPos = useRef<{ x: number; y: number } | null>(null);

  const sprintLockedRef = useRef(false);
  const stickRunRef = useRef(false);
  const lastActionMs = useRef<Record<string, number>>({});
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const wasVisibleRef = useRef(visible);

  const [stickActive, setStickActive] = useState(false);
  const [stickInRunZone, setStickInRunZone] = useState(false);
  const [sprintLocked, setSprintLocked] = useState(false);

  const emitReset = useCallback(() => {
    stickPointerId.current = null;
    stickOrigin.current = null;
    stickRunRef.current = false;
    lookPointerId.current = null;
    lookPos.current = null;
    sprintLockedRef.current = false;
    setStickActive(false);
    setStickInRunZone(false);
    setSprintLocked(false);
    if (stickKnobRef.current) {
      stickKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    if (stickDirRef.current) {
      stickDirRef.current.style.opacity = '0';
    }
    if (stickBaseRef.current) {
      stickBaseRef.current.style.left = '';
      stickBaseRef.current.style.top = '';
      stickBaseRef.current.style.bottom = '';
      stickBaseRef.current.style.width = '';
      stickBaseRef.current.style.height = '';
    }
    onChangeRef.current({ moveX: 0, moveZ: 0, lookDeltaX: 0, lookDeltaY: 0, sprint: false });
  }, []);

  // Ensure no sticky input survives pausing, dialogue, door transitions, or hiding touch controls
  useEffect(() => {
    if (wasVisibleRef.current && !visible) {
      emitReset();
    }
    wasVisibleRef.current = visible;
  }, [visible, emitReset]);

  if (!visible) return null;

  const fireOnce = (key: string, fn: () => void, cooldownMs = 150, vibMs = 8) => {
    const now = performance.now();
    const prev = lastActionMs.current[key] ?? 0;
    if (now - prev < cooldownMs) return;
    lastActionMs.current[key] = now;
    hapticTap(vibMs);
    fn();
  };

  const computeBaseSize = () => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
    const size = Math.max(96, Math.min(132, Math.round(vw * 0.155)));
    stickRadius.current = size * 0.42;
    return size;
  };

  const applyStickVisuals = (dx: number, dy: number, dist: number, maxR: number) => {
    if (stickKnobRef.current) {
      stickKnobRef.current.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
    }
    if (stickDirRef.current) {
      if (dist > maxR * 0.14) {
        const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        stickDirRef.current.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`;
        stickDirRef.current.style.opacity = '1';
      } else {
        stickDirRef.current.style.opacity = '0';
      }
    }
  };

  const positionFloatingBase = (clientX: number, clientY: number) => {
    const base = stickBaseRef.current;
    const zone = zoneRef.current;
    if (!base || !zone) return { x: clientX, y: clientY };
    const size = computeBaseSize();
    const half = size / 2;
    const rect = zone.getBoundingClientRect();
    const clampedX = Math.max(rect.left + half + 8, Math.min(rect.right - half - 8, clientX));
    const clampedY = Math.max(rect.top + half + 8, Math.min(rect.bottom - half - 8, clientY));
    base.style.left = `${clampedX - rect.left - half}px`;
    base.style.top = `${clampedY - rect.top - half}px`;
    base.style.bottom = 'auto';
    base.style.width = `${size}px`;
    base.style.height = `${size}px`;
    return { x: clampedX, y: clampedY };
  };

  const updateStickVector = (clientX: number, clientY: number) => {
    const origin = stickOrigin.current;
    if (!origin) return;
    const maxR = stickRadius.current;
    let dx = clientX - origin.x;
    let dy = clientY - origin.y;
    const rawDist = Math.hypot(dx, dy);

    if (rawDist > maxR) {
      dx = (dx / rawDist) * maxR;
      dy = (dy / rawDist) * maxR;
    }

    // Precision 8% radial deadzone with smooth linear remap (zero drift, instant response)
    const deadZone = maxR * 0.08;
    const clampedDist = Math.min(rawDist, maxR);
    let nx = 0;
    let ny = 0;
    if (clampedDist > deadZone) {
      const normalizedMag = (clampedDist - deadZone) / Math.max(1, maxR - deadZone);
      nx = (dx / clampedDist) * Math.min(1, normalizedMag);
      ny = (dy / clampedDist) * Math.min(1, normalizedMag);
    }

    const inRunZone = rawDist >= maxR * 0.86;
    if (inRunZone !== stickRunRef.current) {
      stickRunRef.current = inRunZone;
      setStickInRunZone(inRunZone);
    }

    applyStickVisuals(dx, dy, clampedDist, maxR);
    onChange({
      moveX: nx,
      moveZ: ny,
      sprint: sprintLockedRef.current || inRunZone,
    });
  };

  const handleStickZoneDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== null) return;
    e.stopPropagation();
    stickPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore older WebView quirks
    }

    if (joystickMode === 'floating') {
      stickOrigin.current = positionFloatingBase(e.clientX, e.clientY);
      setStickActive(true);
      updateStickVector(e.clientX, e.clientY);
    } else {
      const base = stickBaseRef.current;
      if (base) {
        const rect = base.getBoundingClientRect();
        stickRadius.current = rect.width * 0.42;
        stickOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      } else {
        stickOrigin.current = { x: e.clientX, y: e.clientY };
      }
      setStickActive(true);
      updateStickVector(e.clientX, e.clientY);
    }
  };

  const handleStickZoneMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerId.current) return;
    e.stopPropagation();
    updateStickVector(e.clientX, e.clientY);
  };

  const handleStickZoneUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerId.current) return;
    e.stopPropagation();
    stickPointerId.current = null;
    stickOrigin.current = null;
    stickRunRef.current = false;
    setStickActive(false);
    setStickInRunZone(false);

    // Return floating base smoothly back to resting corner style
    if (joystickMode === 'floating' && stickBaseRef.current) {
      stickBaseRef.current.style.left = '';
      stickBaseRef.current.style.top = '';
      stickBaseRef.current.style.bottom = '';
      stickBaseRef.current.style.width = '';
      stickBaseRef.current.style.height = '';
    }
    applyStickVisuals(0, 0, 0, stickRadius.current);
    onChange({ moveX: 0, moveZ: 0, sprint: sprintLockedRef.current });
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    e.stopPropagation();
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
    e.stopPropagation();
    const dx = e.clientX - lookPos.current.x;
    const dy = e.clientY - lookPos.current.y;
    lookPos.current = { x: e.clientX, y: e.clientY };
    onChange({ lookDeltaX: dx, lookDeltaY: dy });
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    e.stopPropagation();
    lookPointerId.current = null;
    lookPos.current = null;
  };

  const toggleSprintLock = () => {
    const next = !sprintLockedRef.current;
    sprintLockedRef.current = next;
    setSprintLocked(next);
    hapticTap(8);
    onChange({ sprint: next || stickRunRef.current });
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

  const restingSize = 'clamp(96px, 15.5vw, 132px)';

  return (
    <div
      className="fixed inset-0 z-15 pointer-events-none select-none touch-none"
      style={{ opacity: controlOpacity }}
    >
      {/* Independent LEFT thumb zone: full floating or fixed 360° virtual joystick (never leaks to camera) */}
      <div
        ref={zoneRef}
        aria-label="Movement joystick zone"
        className="absolute left-0 bottom-0 w-[46%] pointer-events-auto touch-none"
        style={{
          top: 'max(68px, calc(env(safe-area-inset-top) + 60px))',
        }}
        onPointerDown={handleStickZoneDown}
        onPointerMove={handleStickZoneMove}
        onPointerUp={handleStickZoneUp}
        onPointerCancel={handleStickZoneUp}
      >
        {/* Joystick anchor / floating ring */}
        <div
          ref={stickBaseRef}
          aria-hidden="true"
          className={`pointer-events-none rounded-full flex items-center justify-center absolute transition-colors duration-100 ${
            stickActive
              ? stickInRunZone || sprintLocked
                ? 'border-2 border-white bg-black/58 shadow-[0_0_20px_rgba(255,255,255,0.28)]'
                : 'border border-white/75 bg-black/52'
              : 'border border-white/38 bg-black/38'
          }`}
          style={{
            left: 'max(1.1rem, env(safe-area-inset-left))',
            bottom: 'max(1rem, env(safe-area-inset-bottom))',
            width: restingSize,
            height: restingSize,
          }}
        >
          {/* Directional chevron indicator rotating smoothly through 360° */}
          <div
            ref={stickDirRef}
            className="absolute inset-0 pointer-events-none transition-opacity duration-100"
            style={{ opacity: 0 }}
          >
            <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[5px] border-r-[5px] border-b-[7px] border-l-transparent border-r-transparent border-b-white" />
          </div>

          {/* Minimalist monochrome compass ticks */}
          <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-px h-2 bg-white/40 pointer-events-none" />
          <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-px h-2 bg-white/40 pointer-events-none" />
          <div className="absolute left-1.5 top-1/2 -translate-y-1/2 h-px w-2 bg-white/40 pointer-events-none" />
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 h-px w-2 bg-white/40 pointer-events-none" />

          {/* Walk / Run outer threshold ring */}
          <div
            className={`w-[84%] h-[84%] rounded-full border border-dashed pointer-events-none ${
              stickInRunZone || sprintLocked ? 'border-white/65' : 'border-white/15'
            }`}
          />

          {/* Inner neutral thumb resting circle */}
          <div className="w-[46%] h-[46%] rounded-full border border-white/15 absolute pointer-events-none" />

          {/* Direct-transform analog knob (zero React re-render lag) */}
          <div
            ref={stickKnobRef}
            className="w-[38%] h-[38%] rounded-full bg-white/92 border border-black shadow-md absolute pointer-events-none will-change-transform"
            style={{ transform: 'translate3d(0px, 0px, 0px)' }}
          />
        </div>
      </div>

      {/* Left-side Run Lock toggle button (separate from drag zone so tapping never shifts joystick) */}
      <button
        type="button"
        aria-label="Toggle run mode"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          fireOnce('runlock', toggleSprintLock, 200, 8);
        }}
        className={`pointer-events-auto absolute rounded-full border text-[8px] font-semibold tracking-[0.1em] uppercase touch-none flex flex-col items-center justify-center gap-0.5 transition-colors ${
          sprintLocked || sprinting
            ? 'bg-white text-black border-white'
            : 'bg-black/68 text-white border-white/38'
        }`}
        style={{
          left: 'calc(max(1.1rem, env(safe-area-inset-left)) + clamp(106px, 16.5vw, 144px))',
          bottom: 'max(1.05rem, env(safe-area-inset-bottom))',
          width: 'clamp(44px, 6.8vw, 54px)',
          height: 'clamp(44px, 6.8vw, 54px)',
        }}
      >
        <Footprints className="w-3.5 h-3.5" />
        <span>Run</span>
      </button>

      {/* Independent RIGHT camera orbit zone (completely isolated from joystick & buttons) */}
      <div
        aria-label="Camera look area"
        className="absolute right-0 w-[54%] pointer-events-auto touch-none"
        style={{
          top: 'max(68px, calc(env(safe-area-inset-top) + 60px))',
          bottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        }}
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Right thumb: ergonomic monochrome action cluster (stops propagation so camera never jitters on tap) */}
      <div
        className="pointer-events-auto absolute grid grid-cols-3 gap-2 items-end touch-none"
        style={{
          right: 'max(1rem, env(safe-area-inset-right))',
          bottom: 'max(0.95rem, env(safe-area-inset-bottom))',
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Row 1: Med-Stim, Context Interact/Examine, Reload */}
        <button
          type="button"
          aria-label="Use Med-Stim"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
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
            e.stopPropagation();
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
            e.stopPropagation();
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
            e.stopPropagation();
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
            e.stopPropagation();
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
