import React from 'react';
import { BookOpen, Briefcase, Pause, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  audioEnabled: boolean;
  onOpenDossier: () => void;
  onOpenInventory: () => void;
  onOpenPause: () => void;
  onToggleAudio: () => void;
  onInteract: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  audioEnabled,
  onOpenDossier,
  onOpenInventory,
  onOpenPause,
  onToggleAudio,
  onInteract,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const b = hud.minimapBounds;
  const spanX = Math.max(1, b.maxX - b.minX);
  const spanZ = Math.max(1, b.maxZ - b.minZ);
  const toMapX = (x: number) => 8 + ((x - b.minX) / spanX) * 84;
  const toMapY = (z: number) => 8 + ((z - b.minZ) / spanZ) * 84;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Subtle monochrome film edge vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          boxShadow: 'inset 0 0 90px rgba(0,0,0,0.62)',
        }}
      />

      {/* Top Left: Compact District, Weather, Objective & Always-Visible Health Bar */}
      <div
        className="absolute max-w-[44vw] sm:max-w-xs"
        style={{
          top: 'max(0.65rem, env(safe-area-inset-top))',
          left: 'max(0.9rem, env(safe-area-inset-left))',
        }}
      >
        <div className="flex items-center gap-1.5 text-[9px] sm:text-[10px] tracking-[0.18em] text-neutral-300 uppercase truncate">
          <span>{hud.sector}</span>
          <span aria-hidden="true" className="text-neutral-500">·</span>
          <span className="text-neutral-200 truncate">{hud.weatherLabel}</span>
        </div>
        <h2 className="font-display text-lg sm:text-2xl text-white tracking-wide leading-none mt-0.5 truncate">
          {hud.districtName}
        </h2>

        {/* Always-visible slim Android health / posture / ammo readout */}
        <div className="mt-1.5 flex items-center gap-2 max-w-[180px]">
          <div className="flex-1 h-1.5 bg-white/20 overflow-hidden">
            <div
              className="h-full bg-white transition-all duration-150"
              style={{ width: `${hpPct}%` }}
            />
          </div>
          <span className="font-mono-tabular text-[9px] text-neutral-200 shrink-0">
            {hud.hp}
          </span>
          <span className="font-mono-tabular text-[9px] text-neutral-400 shrink-0">
            {hud.ammo}/{hud.reserveAmmo}
          </span>
        </div>

        {hud.objective && (
          <div className="mt-1.5 pt-1 border-t border-white/20 text-[10px] sm:text-xs text-neutral-200 leading-snug line-clamp-2">
            {hud.objective.title}
          </div>
        )}
      </div>

      {/* Top Right: Android-Friendly Utility Cluster + Always-Visible Compact Minimap */}
      <div
        className="absolute flex flex-col items-end gap-2"
        style={{
          top: 'max(0.65rem, env(safe-area-inset-top))',
          right: 'max(0.9rem, env(safe-area-inset-right))',
        }}
      >
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={onOpenDossier}
            aria-label="Open investigation journal and puzzles"
            className="min-h-[38px] px-2.5 bg-black/80 border border-white/35 text-white active:bg-white active:text-black transition-colors flex items-center gap-1.5 text-[10px] tracking-[0.12em] uppercase cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="font-mono-tabular">
              {hud.cluesCount}/{hud.totalClues}
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenInventory}
            aria-label="Open inventory"
            className="min-h-[38px] w-9 bg-black/80 border border-white/35 text-white active:bg-white active:text-black transition-colors flex items-center justify-center cursor-pointer"
          >
            <Briefcase className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={audioEnabled ? 'Mute audio' : 'Unmute audio'}
            className="min-h-[38px] w-9 bg-black/80 border border-white/35 text-white active:bg-white active:text-black transition-colors flex items-center justify-center cursor-pointer"
          >
            {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onOpenPause}
            aria-label="Pause game"
            className="min-h-[38px] w-9 bg-black/80 border border-white/35 text-white active:bg-white active:text-black transition-colors flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Always-visible compact monochrome architectural radar */}
        <div
          className="bg-black/75 border border-white/30 relative"
          style={{
            width: 'clamp(64px, 11vw, 96px)',
            height: 'clamp(64px, 11vw, 96px)',
          }}
        >
          <svg viewBox="0 0 100 100" className="w-full h-full">
            <rect x="6" y="6" width="88" height="88" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
            <line x1="50" y1="6" x2="50" y2="94" stroke="rgba(255,255,255,0.08)" strokeWidth="0.7" />
            <line x1="6" y1="50" x2="94" y2="50" stroke="rgba(255,255,255,0.08)" strokeWidth="0.7" />

            {hud.minimapEntities.map((ent, idx) => {
              const mx = toMapX(ent.x);
              const my = toMapY(ent.z);
              if (ent.kind === 'door') {
                return <rect key={idx} x={mx - 2.3} y={my - 2.3} width={4.6} height={4.6} fill="#ffffff" />;
              }
              if (ent.kind === 'clue') {
                return (
                  <polygon
                    key={idx}
                    points={`${mx},${my - 3.8} ${mx + 3.4},${my} ${mx},${my + 3.8} ${mx - 3.4},${my}`}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="1.2"
                  />
                );
              }
              if (ent.kind === 'enemy') {
                return <circle key={idx} cx={mx} cy={my} r={2.6} fill="#f0f0f0" stroke="#000000" strokeWidth="0.8" />;
              }
              return <circle key={idx} cx={mx} cy={my} r={1.9} fill="#777777" />;
            })}

            <g
              transform={`translate(${toMapX(hud.playerX)}, ${toMapY(hud.playerZ)}) rotate(${(-hud.playerYaw * 180) / Math.PI + 180})`}
            >
              <polygon points="0,-4.8 3.6,4 0,2 -3.6,4" fill="#ffffff" />
            </g>
          </svg>
          {hud.alertLevel !== 'clear' && (
            <div className="absolute bottom-0 inset-x-0 bg-white text-black text-[8px] font-semibold tracking-[0.14em] text-center py-0.5 uppercase">
              {hud.alertLevel === 'alert' ? 'Pursued' : 'Alert'}
            </div>
          )}
        </div>
      </div>

      {/* Center subtle aim reticle */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-40">
        <div className="w-3 h-px bg-white absolute -left-1.5 top-0" />
        <div className="h-3 w-px bg-white absolute left-0 -top-1.5" />
      </div>

      {/* Safe top-center toast notification (never overlaps corner bars on narrow Android phones) */}
      {hud.toast && (
        <div
          className="absolute left-1/2 -translate-x-1/2 px-3.5 py-1.5 bg-black/90 border border-white/40 text-white text-[10px] tracking-[0.12em] uppercase max-w-[68vw] truncate text-center"
          style={{ top: 'max(3.5rem, calc(env(safe-area-inset-top) + 2.85rem))' }}
        >
          {hud.toast}
        </div>
      )}

      {/* Contextual Interact Prompt placed cleanly in the lower center corridor above thumb zones */}
      {hud.activePrompt && (
        <button
          type="button"
          onClick={onInteract}
          className="pointer-events-auto absolute left-1/2 -translate-x-1/2 flex items-center gap-2 px-3.5 py-2 bg-black/92 border border-white/80 text-white active:bg-white active:text-black transition-colors cursor-pointer max-w-[40vw] sm:max-w-[46vw]"
          style={{ bottom: 'max(0.95rem, env(safe-area-inset-bottom))' }}
        >
          <span className="text-left min-w-0">
            <span className="block text-[10px] sm:text-xs font-semibold tracking-[0.12em] uppercase truncate">
              {hud.activePrompt.label}
            </span>
            {hud.activePrompt.sublabel && (
              <span className="block text-[9px] opacity-75 tracking-[0.08em] uppercase truncate">
                {hud.activePrompt.sublabel}
              </span>
            )}
          </span>
        </button>
      )}

      {/* Smooth Zero-Black-Screen District Transition Curtain */}
      <div
        className={`fixed inset-0 z-40 bg-neutral-950 flex flex-col items-center justify-center transition-opacity duration-200 ${
          hud.transitioning ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="w-16 h-px bg-white/50 mb-4" />
        <div className="text-[10px] tracking-[0.26em] text-neutral-400 uppercase mb-1.5">
          {hud.transitionTargetSector}
        </div>
        <div className="font-display text-3xl sm:text-5xl text-white tracking-[0.14em] uppercase text-center px-6">
          {hud.transitionTargetName}
        </div>
        <div className="w-16 h-px bg-white/50 mt-4" />
      </div>
    </div>
  );
};
