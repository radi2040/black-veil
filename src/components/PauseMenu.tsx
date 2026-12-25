import React, { useEffect, useState } from 'react';
import { GameSettings, SaveSlotId, SaveSlotSummary } from '../game/types';

interface PauseMenuProps {
  mode: 'paused' | 'title_settings';
  settings: GameSettings;
  saveSlots: SaveSlotSummary[];
  onRefreshSlots: () => void;
  onResume: () => void;
  onSaveSlot: (slotId: SaveSlotId) => void;
  onLoadSlot: (slotId: SaveSlotId) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
  onReturnTitle: () => void;
  onUpdateSettings: (next: GameSettings) => void;
}

function formatDuration(totalSec = 0): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}m`;
  return `${m}m ${(s % 60).toString().padStart(2, '0')}s`;
}

function formatTimestamp(ms?: number): string {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  mode,
  settings,
  saveSlots,
  onRefreshSlots,
  onResume,
  onSaveSlot,
  onLoadSlot,
  onDeleteSlot,
  onReturnTitle,
  onUpdateSettings,
}) => {
  const [section, setSection] = useState<'menu' | 'saves' | 'settings'>(
    mode === 'title_settings' ? 'settings' : 'menu'
  );

  useEffect(() => {
    if (section === 'saves') onRefreshSlots();
  }, [section, onRefreshSlots]);

  const update = <K extends keyof GameSettings>(k: K, v: GameSettings[K]) => {
    onUpdateSettings({ ...settings, [k]: v });
  };

  return (
    <div
      className="fixed inset-0 z-30 bg-black/86 flex items-center justify-center p-4 pointer-events-auto"
      style={{
        paddingLeft: 'max(1rem, env(safe-area-inset-left))',
        paddingRight: 'max(1rem, env(safe-area-inset-right))',
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto noir-scroll bg-neutral-950 border border-white/40 p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="text-[10px] tracking-[0.26em] text-neutral-400 uppercase mb-1">
              {section === 'settings'
                ? 'System Configuration'
                : section === 'saves'
                  ? 'Case Files · Local Storage'
                  : 'Investigation Paused'}
            </div>
            <h2 className="font-display text-3xl sm:text-4xl text-white tracking-wide leading-none">
              {section === 'settings' ? 'Settings' : section === 'saves' ? 'Save & Load' : 'Black Veil'}
            </h2>
          </div>
          {mode !== 'title_settings' && section !== 'menu' && (
            <button
              type="button"
              onClick={() => setSection('menu')}
              className="min-h-[36px] px-3 border border-white/30 text-[10px] tracking-[0.16em] uppercase text-neutral-300 hover:border-white hover:text-white cursor-pointer"
            >
              Back
            </button>
          )}
        </div>

        {section === 'menu' && (
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="min-h-[44px] w-full bg-white text-black text-xs font-semibold tracking-[0.2em] uppercase hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={() => onSaveSlot('auto')}
              className="min-h-[44px] w-full border border-white/40 text-white text-xs tracking-[0.18em] uppercase hover:bg-white hover:text-black transition-colors cursor-pointer"
            >
              Quick Checkpoint Save
            </button>
            <button
              type="button"
              onClick={() => setSection('saves')}
              className="min-h-[44px] w-full border border-white/35 text-white text-xs tracking-[0.18em] uppercase hover:bg-white hover:text-black transition-colors cursor-pointer"
            >
              Save / Load Slots
            </button>
            <button
              type="button"
              onClick={() => setSection('settings')}
              className="min-h-[44px] w-full border border-white/35 text-white text-xs tracking-[0.18em] uppercase hover:bg-white hover:text-black transition-colors cursor-pointer"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="min-h-[40px] w-full text-neutral-400 text-xs tracking-[0.18em] uppercase hover:text-white transition-colors mt-1 cursor-pointer"
            >
              Return to Title
            </button>
          </div>
        )}

        {section === 'saves' && (
          <div className="space-y-2.5">
            {saveSlots.map((slot) => (
              <div
                key={slot.slotId}
                className="border border-white/25 bg-black/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold tracking-[0.16em] uppercase text-white">
                    {slot.label}
                  </div>
                  {slot.exists ? (
                    <div className="text-[10px] text-neutral-300 font-mono-tabular mt-0.5 truncate">
                      {slot.districtName} · {slot.cluesCount ?? 0} Clues · {formatDuration(slot.elapsedSeconds)}
                      {slot.updatedAt ? ` · ${formatTimestamp(slot.updatedAt)}` : ''}
                    </div>
                  ) : slot.corrupted ? (
                    <div className="text-[10px] text-neutral-400 uppercase tracking-[0.12em] mt-0.5">
                      Corrupted entry — overwrite to repair
                    </div>
                  ) : (
                    <div className="text-[10px] text-neutral-500 uppercase tracking-[0.12em] mt-0.5">
                      Empty Slot
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveSlot(slot.slotId);
                      onRefreshSlots();
                    }}
                    className="min-h-[34px] px-3 border border-white/40 text-white text-[10px] tracking-[0.14em] uppercase hover:bg-white hover:text-black cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    disabled={!slot.exists}
                    onClick={() => onLoadSlot(slot.slotId)}
                    className={`min-h-[34px] px-3 border text-[10px] tracking-[0.14em] uppercase ${
                      slot.exists
                        ? 'bg-white text-black border-white font-semibold cursor-pointer'
                        : 'border-white/15 text-neutral-600 cursor-not-allowed'
                    }`}
                  >
                    Load
                  </button>
                  {slot.exists && slot.slotId !== 'auto' && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteSlot(slot.slotId);
                        onRefreshSlots();
                      }}
                      className="min-h-[34px] px-2.5 border border-white/20 text-neutral-400 text-[10px] tracking-[0.12em] uppercase hover:border-white hover:text-white cursor-pointer"
                    >
                      Del
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {section === 'settings' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 border-b border-white/15 pb-3">
              <button
                type="button"
                onClick={() => update('audioEnabled', !settings.audioEnabled)}
                className={`min-h-[36px] border uppercase tracking-[0.14em] text-[10px] cursor-pointer ${
                  settings.audioEnabled ? 'bg-white text-black border-white font-semibold' : 'border-white/30 text-neutral-400'
                }`}
              >
                Audio: {settings.audioEnabled ? 'On' : 'Muted'}
              </button>
              <button
                type="button"
                onClick={() => update('subtitles', !settings.subtitles)}
                className={`min-h-[36px] border uppercase tracking-[0.14em] text-[10px] cursor-pointer ${
                  settings.subtitles ? 'bg-white text-black border-white font-semibold' : 'border-white/30 text-neutral-400'
                }`}
              >
                Subtitles: {settings.subtitles ? 'On' : 'Off'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <div className="flex justify-between text-neutral-300 uppercase tracking-[0.12em] text-[10px]">
                  <span>Master Volume</span>
                  <span className="font-mono-tabular">{Math.round(settings.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  onChange={(e) => update('masterVolume', parseFloat(e.target.value))}
                  className="w-full accent-white"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-neutral-300 uppercase tracking-[0.12em] text-[10px]">
                  <span>Music Volume</span>
                  <span className="font-mono-tabular">{Math.round(settings.musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) => update('musicVolume', parseFloat(e.target.value))}
                  className="w-full accent-white"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-neutral-300 uppercase tracking-[0.12em] text-[10px]">
                  <span>SFX & Rain</span>
                  <span className="font-mono-tabular">{Math.round(settings.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) => update('sfxVolume', parseFloat(e.target.value))}
                  className="w-full accent-white"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-neutral-300 uppercase tracking-[0.12em] text-[10px]">
                  <span>Camera Sensitivity</span>
                  <span className="font-mono-tabular">{settings.touchSensitivity.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.2}
                  step={0.1}
                  value={settings.touchSensitivity}
                  onChange={(e) => update('touchSensitivity', parseFloat(e.target.value))}
                  className="w-full accent-white"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-neutral-300 uppercase tracking-[0.12em] text-[10px]">
                  <span>Move Sensitivity</span>
                  <span className="font-mono-tabular">{settings.moveSensitivity.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.1}
                  value={settings.moveSensitivity}
                  onChange={(e) => update('moveSensitivity', parseFloat(e.target.value))}
                  className="w-full accent-white"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-neutral-300 uppercase tracking-[0.12em] text-[10px]">
                  <span>Touch Opacity</span>
                  <span className="font-mono-tabular">{Math.round(settings.touchOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={1}
                  step={0.05}
                  value={settings.touchOpacity}
                  onChange={(e) => update('touchOpacity', parseFloat(e.target.value))}
                  className="w-full accent-white"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-neutral-300 uppercase tracking-[0.12em] text-[10px]">
                  <span>Mouse Sensitivity</span>
                  <span className="font-mono-tabular">{settings.mouseSensitivity.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={settings.mouseSensitivity}
                  onChange={(e) => update('mouseSensitivity', parseFloat(e.target.value))}
                  className="w-full accent-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <div className="text-neutral-300 uppercase tracking-[0.14em] text-[10px]">Graphics Quality</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['high', 'medium', 'performance'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => update('quality', q)}
                      className={`min-h-[34px] border uppercase tracking-[0.1em] text-[9px] cursor-pointer ${
                        settings.quality === q
                          ? 'bg-white text-black border-white font-semibold'
                          : 'border-white/25 text-neutral-300 hover:border-white'
                      }`}
                    >
                      {q === 'performance' ? 'Low' : q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-neutral-300 uppercase tracking-[0.14em] text-[10px]">Frame Rate Cap</div>
                <div className="grid grid-cols-2 gap-1">
                  {([30, 60] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => update('targetFps', fps)}
                      className={`min-h-[34px] border uppercase tracking-[0.12em] text-[10px] cursor-pointer ${
                        settings.targetFps === fps
                          ? 'bg-white text-black border-white font-semibold'
                          : 'border-white/25 text-neutral-300 hover:border-white'
                      }`}
                    >
                      {fps} FPS
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => update('adaptiveQuality', !settings.adaptiveQuality)}
                className={`min-h-[34px] border uppercase tracking-[0.1em] text-[9px] cursor-pointer ${
                  settings.adaptiveQuality
                    ? 'bg-white text-black border-white font-semibold'
                    : 'border-white/25 text-neutral-300'
                }`}
              >
                Auto Res: {settings.adaptiveQuality ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => update('invertY', !settings.invertY)}
                className={`min-h-[34px] border uppercase tracking-[0.1em] text-[9px] cursor-pointer ${
                  settings.invertY
                    ? 'bg-white text-black border-white font-semibold'
                    : 'border-white/25 text-neutral-300'
                }`}
              >
                Invert Y: {settings.invertY ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => update('language', settings.language === 'en' ? 'fr' : 'en')}
                className="min-h-[34px] border border-white/30 text-neutral-200 uppercase tracking-[0.1em] text-[9px] hover:border-white cursor-pointer"
              >
                Lang: {settings.language.toUpperCase()}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="text-neutral-300 uppercase tracking-[0.14em] text-[10px]">Touch Controls</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['auto', 'on', 'off'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => update('showTouchControls', t)}
                      className={`min-h-[36px] border uppercase tracking-[0.12em] text-[10px] cursor-pointer ${
                        settings.showTouchControls === t
                          ? 'bg-white text-black border-white font-semibold'
                          : 'border-white/25 text-neutral-300 hover:border-white'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-neutral-300 uppercase tracking-[0.14em] text-[10px]">Joystick Style</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['floating', 'fixed'] as const).map((jm) => (
                    <button
                      key={jm}
                      type="button"
                      onClick={() => update('joystickMode', jm)}
                      className={`min-h-[36px] border uppercase tracking-[0.12em] text-[10px] cursor-pointer ${
                        settings.joystickMode === jm
                          ? 'bg-white text-black border-white font-semibold'
                          : 'border-white/25 text-neutral-300 hover:border-white'
                      }`}
                    >
                      {jm}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-white/15">
              <div className="space-y-1.5 pt-2">
                <div className="text-neutral-300 uppercase tracking-[0.14em] text-[10px]">
                  Investigation Difficulty
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['normal', 'hard', 'expert'] as const).map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => update('difficulty', diff)}
                      className={`min-h-[34px] border uppercase tracking-[0.1em] text-[9px] cursor-pointer ${
                        settings.difficulty === diff
                          ? 'bg-white text-black border-white font-semibold'
                          : 'border-white/25 text-neutral-300 hover:border-white'
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5 pt-2">
                <div className="text-neutral-300 uppercase tracking-[0.14em] text-[10px]">
                  Progressive Hints
                </div>
                <button
                  type="button"
                  disabled={settings.difficulty === 'expert'}
                  onClick={() => update('hintsEnabled', !settings.hintsEnabled)}
                  className={`min-h-[34px] w-full border uppercase tracking-[0.12em] text-[10px] ${
                    settings.difficulty === 'expert'
                      ? 'border-white/10 text-neutral-600 cursor-not-allowed'
                      : settings.hintsEnabled
                        ? 'bg-white text-black border-white font-semibold cursor-pointer'
                        : 'border-white/25 text-neutral-300 cursor-pointer'
                  }`}
                >
                  {settings.difficulty === 'expert'
                    ? 'Locked (Expert)'
                    : settings.hintsEnabled
                      ? 'Enabled'
                      : 'Disabled'}
                </button>
              </div>
            </div>

            <div className="flex gap-2 pt-3 border-t border-white/15">
              <button
                type="button"
                onClick={() => (mode === 'title_settings' ? onResume() : setSection('menu'))}
                className="min-h-[42px] flex-1 bg-white text-black text-xs font-semibold tracking-[0.18em] uppercase cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
