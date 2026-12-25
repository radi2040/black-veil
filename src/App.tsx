import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GlassCityEngine,
  hasSavedGame,
  listSaveSlots,
  loadSavedSettings,
} from './game/engine';
import { initializeNativeShell } from './game/androidBridge';
import {
  DialogueTree,
  DoorSpec,
  EndingId,
  GameMode,
  GameSettings,
  HudSnapshot,
  SaveSlotId,
  SaveSlotSummary,
} from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { HudOverlay } from './components/HudOverlay';
import { DialoguePanel } from './components/DialoguePanel';
import { DossierModal, DossierTabKey } from './components/DossierModal';
import { KeypadModal } from './components/KeypadModal';
import { PauseMenu } from './components/PauseMenu';
import { EndingScreen } from './components/EndingScreen';
import { TouchControls } from './components/TouchControls';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CinematicIntro } from './components/CinematicIntro';
import { SubtitleLanguage } from './game/introScript';
import { makeDefaultPuzzleProgress } from './game/puzzleSystem';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GlassCityEngine | null>(null);

  const [mode, setMode] = useState<GameMode>('title');
  const modeRef = useRef<GameMode>('title');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [settings, setSettings] = useState<GameSettings>(() => loadSavedSettings());
  const [showTitleSettings, setShowTitleSettings] = useState(false);
  const showTitleSettingsRef = useRef(false);
  const [introOpen, setIntroOpen] = useState(false);
  const introOpenRef = useRef(false);
  const [introStartsGame, setIntroStartsGame] = useState(false);
  const introStartsGameRef = useRef(false);
  const [subtitleLang, setSubtitleLang] = useState<SubtitleLanguage>(() =>
    loadSavedSettings().subtitles ? 'en' : 'off'
  );
  const [saveAvailable, setSaveAvailable] = useState(() => hasSavedGame());
  const [saveSlots, setSaveSlots] = useState<SaveSlotSummary[]>(() => listSaveSlots());
  const [, setPuzzleRevision] = useState(0);
  const bumpPuzzleUi = useCallback(() => setPuzzleRevision((v) => v + 1), []);

  const [activeDialogue, setActiveDialogue] = useState<DialogueTree | null>(null);
  const [activeKeypadDoor, setActiveKeypadDoor] = useState<DoorSpec | null>(null);
  const [dossierTab, setDossierTab] = useState<DossierTabKey>('evidence');
  const [endingResult, setEndingResult] = useState<{
    id: EndingId;
    stats: {
      clues: number;
      totalClues: number;
      integrity: number;
      shots: number;
      takedowns: number;
      seconds: number;
    };
  } | null>(null);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    showTitleSettingsRef.current = showTitleSettings;
  }, [showTitleSettings]);

  useEffect(() => {
    introOpenRef.current = introOpen;
  }, [introOpen]);

  useEffect(() => {
    introStartsGameRef.current = introStartsGame;
  }, [introStartsGame]);

  const refreshSlots = useCallback(() => {
    setSaveSlots(listSaveSlots());
    setSaveAvailable(hasSavedGame());
  }, []);

  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new GlassCityEngine(el, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onModeChange: (nextMode) => {
        setMode(nextMode);
        if (nextMode !== 'dialogue') setActiveDialogue(null);
        if (nextMode !== 'keypad') setActiveKeypadDoor(null);
        setSaveAvailable(hasSavedGame());
      },
      onOpenDialogue: (tree) => setActiveDialogue(tree),
      onOpenKeypad: (door) => setActiveKeypadDoor(door),
      onTriggerEnding: (id, stats) => setEndingResult({ id, stats }),
    });
    engineRef.current = engine;

    let disposeNative: (() => void) | null = null;
    void initializeNativeShell({
      onPause: () => engine.pauseForBackground(),
      onResume: () => engine.resumeFromBackground(),
      onBackButton: () => {
        if (introOpenRef.current) {
          setIntroOpen(false);
          engine.resumeFromBackground();
          if (introStartsGameRef.current) engine.startNewGame();
          return true;
        }
        const cur = modeRef.current;
        if (cur === 'playing') {
          engine.setMode('paused');
          return true;
        }
        if (cur === 'paused' || cur === 'dossier' || cur === 'dialogue' || cur === 'keypad') {
          engine.setMode('playing');
          return true;
        }
        if (cur === 'title' && showTitleSettingsRef.current) {
          setShowTitleSettings(false);
          return true;
        }
        return false;
      },
    }).then((cleanup) => {
      disposeNative = cleanup;
    });

    return () => {
      disposeNative?.();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const showTouch =
    mode === 'playing' &&
    (settings.showTouchControls === 'on' ||
      (settings.showTouchControls === 'auto' && isTouchDevice));

  const caseData = engineRef.current?.getCaseData() ?? {
    collectedClues: [],
    inventoryIds: [],
    visitedDistricts: ['financial'],
    unlockedDoors: [],
    flags: [],
    deductions: [],
    destroyedClues: [],
    concealedClues: [],
    completedSideCases: [],
    characterTrust: {},
    medstims: 2,
    ammo: 8,
    reserveAmmo: 24,
    integrity: 0,
    district: 'financial' as const,
    puzzleProgress: makeDefaultPuzzleProgress(),
  };

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleSaveSlot = (slotId: SaveSlotId) => {
    engineRef.current?.saveToSlot(slotId, true);
    refreshSlots();
  };

  const handleLoadSlot = (slotId: SaveSlotId) => {
    if (engineRef.current?.loadFromSlot(slotId)) {
      engineRef.current.setMode('playing');
      refreshSlots();
    }
  };

  const handleDeleteSlot = (slotId: SaveSlotId) => {
    engineRef.current?.deleteSlot(slotId);
    refreshSlots();
  };

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* Isolated WebGL Viewport Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Title Screen */}
      {mode === 'title' && !showTitleSettings && !introOpen && (
        <TitleScreen
          hasSave={saveAvailable}
          isTouch={isTouchDevice}
          onNewGame={() => {
            engineRef.current?.pauseForBackground();
            setIntroStartsGame(true);
            setIntroOpen(true);
          }}
          onContinue={() => engineRef.current?.continueGame()}
          onWatchIntro={() => {
            engineRef.current?.pauseForBackground();
            setIntroStartsGame(false);
            setIntroOpen(true);
          }}
          onOpenSettings={() => setShowTitleSettings(true)}
        />
      )}

      {/* Full Animated Voiced Cinematic Opening Sequence */}
      {introOpen && (
        <CinematicIntro
          initialSubtitleLang={settings.subtitles ? subtitleLang : 'off'}
          masterVolume={settings.masterVolume}
          musicVolume={settings.musicVolume}
          sfxVolume={settings.sfxVolume}
          audioEnabled={settings.audioEnabled}
          onSubtitleLangChange={(lang) => {
            setSubtitleLang(lang);
            handleUpdateSettings({ ...settings, subtitles: lang !== 'off' });
          }}
          onComplete={() => {
            setIntroOpen(false);
            engineRef.current?.resumeFromBackground();
            if (introStartsGameRef.current) {
              setIntroStartsGame(false);
              engineRef.current?.startNewGame();
            }
          }}
        />
      )}

      {mode === 'title' && showTitleSettings && (
        <PauseMenu
          mode="title_settings"
          settings={settings}
          saveSlots={saveSlots}
          onRefreshSlots={refreshSlots}
          onResume={() => setShowTitleSettings(false)}
          onSaveSlot={handleSaveSlot}
          onLoadSlot={handleLoadSlot}
          onDeleteSlot={handleDeleteSlot}
          onReturnTitle={() => setShowTitleSettings(false)}
          onUpdateSettings={handleUpdateSettings}
        />
      )}

      {/* Active Gameplay HUD */}
      {hud && mode !== 'title' && mode !== 'ending' && (
        <HudOverlay
          hud={hud}
          audioEnabled={settings.audioEnabled}
          onOpenDossier={() => {
            setDossierTab('evidence');
            engineRef.current?.setMode('dossier');
          }}
          onOpenInventory={() => {
            setDossierTab('inventory');
            engineRef.current?.setMode('dossier');
          }}
          onOpenPause={() => engineRef.current?.setMode('paused')}
          onToggleAudio={() =>
            handleUpdateSettings({ ...settings, audioEnabled: !settings.audioEnabled })
          }
          onInteract={() => engineRef.current?.interact()}
        />
      )}

      {/* Android / Mobile Twin-Thumb Touch Controls */}
      <TouchControls
        visible={showTouch}
        joystickMode={settings.joystickMode}
        crouching={hud?.crouching ?? false}
        sprinting={hud?.running ?? false}
        opacity={settings.touchOpacity}
        medstims={hud?.medstims ?? 0}
        ammo={hud?.ammo ?? 0}
        activePrompt={hud?.activePrompt ?? null}
        onChange={(s) => engineRef.current?.setTouchInput(s)}
        onInteract={() => engineRef.current?.interact()}
        onCrouch={() => engineRef.current?.toggleCrouch()}
        onFire={() => engineRef.current?.fireWeapon()}
        onReload={() => engineRef.current?.reload()}
        onUseMedstim={() => engineRef.current?.useMedstim()}
      />

      {/* Dialogue Interrogation Panel */}
      {mode === 'dialogue' && activeDialogue && (
        <DialoguePanel
          tree={activeDialogue}
          collectedClues={new Set(caseData.collectedClues)}
          inventoryIds={new Set(caseData.inventoryIds)}
          flags={new Set(caseData.flags)}
          deductions={new Set(caseData.deductions)}
          onChoose={(choice) => engineRef.current?.applyDialogueChoice(choice)}
          onClose={() => engineRef.current?.setMode('playing')}
        />
      )}

      {/* Case Dossier / Evidence / Deductions / Acts / Characters / Map / Inventory */}
      {mode === 'dossier' && (
        <DossierModal
          initialTab={dossierTab}
          currentDistrict={caseData.district}
          collectedClues={caseData.collectedClues}
          inventoryIds={caseData.inventoryIds}
          visitedDistricts={caseData.visitedDistricts}
          unlockedDoors={caseData.unlockedDoors}
          flags={caseData.flags}
          deductions={caseData.deductions}
          completedSideCases={caseData.completedSideCases}
          characterTrust={caseData.characterTrust}
          medstims={caseData.medstims}
          ammo={caseData.ammo}
          reserveAmmo={caseData.reserveAmmo}
          integrity={caseData.integrity}
          puzzleProgress={caseData.puzzleProgress}
          difficulty={settings.difficulty}
          hintsEnabled={settings.hintsEnabled}
          onSolvePuzzle={(p) => {
            engineRef.current?.markPuzzleSolved(p);
            bumpPuzzleUi();
          }}
          onRevealHint={(id, level) => {
            engineRef.current?.revealPuzzleHint(id, level);
            bumpPuzzleUi();
          }}
          onToggleBoardLink={(a, b) => {
            engineRef.current?.toggleBoardLink(a, b);
            bumpPuzzleUi();
          }}
          onVerifyBoardLinks={() => {
            const res = engineRef.current?.verifyBoardLinks() ?? { matchedCount: 0, newlyVerified: 0 };
            bumpPuzzleUi();
            return res;
          }}
          onNotesChange={(notes) => {
            engineRef.current?.setPlayerNotes(notes);
            bumpPuzzleUi();
          }}
          onAccuse={(target) => {
            engineRef.current?.accuseSuspect(target);
            bumpPuzzleUi();
          }}
          onSynthesize={(a, b) => {
            const res = engineRef.current?.synthesizeClues(a, b) ?? null;
            bumpPuzzleUi();
            return res;
          }}
          onFastTravel={(id) => engineRef.current?.fastTravel(id)}
          onClose={() => engineRef.current?.setMode('playing')}
        />
      )}

      {/* Security Keypad Modal */}
      {mode === 'keypad' && activeKeypadDoor && (
        <KeypadModal
          door={activeKeypadDoor}
          onSubmit={(code) => engineRef.current?.submitKeypadCode(activeKeypadDoor.id, code) ?? false}
          onClose={() => engineRef.current?.setMode('playing')}
        />
      )}

      {/* Pause Menu with Save Slots & Android Settings */}
      {mode === 'paused' && (
        <PauseMenu
          mode="paused"
          settings={settings}
          saveSlots={saveSlots}
          onRefreshSlots={refreshSlots}
          onResume={() => engineRef.current?.setMode('playing')}
          onSaveSlot={handleSaveSlot}
          onLoadSlot={handleLoadSlot}
          onDeleteSlot={handleDeleteSlot}
          onReturnTitle={() => engineRef.current?.setMode('title')}
          onUpdateSettings={handleUpdateSettings}
        />
      )}

      {/* Downed / Game Over Recovery */}
      {mode === 'dead' && (
        <div className="fixed inset-0 z-40 bg-black/90 flex flex-col items-center justify-center p-6 text-center pointer-events-auto">
          <div className="text-[10px] tracking-[0.28em] text-neutral-400 uppercase mb-2">
            Signal Lost
          </div>
          <h2 className="font-display text-5xl text-white tracking-wider mb-6">
            Case Terminated
          </h2>
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => engineRef.current?.continueGame()}
              className="min-h-[44px] px-8 bg-white text-black text-xs font-semibold tracking-[0.2em] uppercase cursor-pointer"
            >
              Load Checkpoint
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.startNewGame()}
              className="min-h-[44px] px-7 border border-white/40 text-white text-xs tracking-[0.2em] uppercase cursor-pointer"
            >
              Restart
            </button>
          </div>
        </div>
      )}

      {/* Ending Sequence */}
      {mode === 'ending' && endingResult && (
        <EndingScreen
          endingId={endingResult.id}
          stats={endingResult.stats}
          onRestart={() => {
            setEndingResult(null);
            engineRef.current?.startNewGame();
          }}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
