import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { DistrictId } from '../game/types';
import {
  CLUE_SPECS,
  DISTRICT_ORDER,
  DISTRICTS,
  ITEM_CATALOG,
} from '../game/story';
import {
  ACT_TITLES,
  CAMPAIGN_MISSIONS,
  CHARACTER_DOSSIERS,
  CHRONOLOGY,
  computeUnlockedLayerCount,
  CONSPIRACY_LAYERS,
  getCurrentActNumber,
  isConditionMet,
  PLOT_TWISTS,
  SIDE_INVESTIGATIONS,
  SYNTHESIS_DEDUCTIONS,
  SynthesisDeduction,
} from '../game/blackVeilBible';
import {
  AccusationTarget,
  ALL_PUZZLES,
  DifficultyMode,
  PuzzleProgressState,
  PuzzleSpec,
} from '../game/puzzleSystem';
import { PuzzleWorkbench } from './PuzzleWorkbench';
import { InvestigationBoard } from './InvestigationBoard';

export type DossierTabKey = 'evidence' | 'puzzles' | 'board' | 'deductions' | 'campaign' | 'characters' | 'inventory' | 'map';

interface DossierModalProps {
  initialTab?: DossierTabKey;
  currentDistrict: DistrictId;
  collectedClues: string[];
  inventoryIds: string[];
  visitedDistricts: DistrictId[];
  unlockedDoors: string[];
  flags: string[];
  deductions: string[];
  completedSideCases: string[];
  characterTrust: Record<string, number>;
  medstims: number;
  ammo: number;
  reserveAmmo: number;
  integrity: number;
  puzzleProgress: PuzzleProgressState;
  difficulty: DifficultyMode;
  hintsEnabled: boolean;
  onSolvePuzzle: (puzzle: PuzzleSpec) => void;
  onRevealHint: (puzzleId: string, level: number) => void;
  onToggleBoardLink: (nodeA: string, nodeB: string) => void;
  onVerifyBoardLinks: () => { matchedCount: number; newlyVerified: number };
  onNotesChange: (notes: string) => void;
  onAccuse: (target: AccusationTarget) => void;
  onSynthesize: (clueA: string, clueB: string) => SynthesisDeduction | null;
  onFastTravel: (id: DistrictId) => void;
  onClose: () => void;
}

type TabKey = DossierTabKey;

export const DossierModal: React.FC<DossierModalProps> = ({
  initialTab = 'evidence',
  currentDistrict,
  collectedClues,
  inventoryIds,
  visitedDistricts,
  unlockedDoors,
  flags,
  deductions,
  completedSideCases,
  characterTrust,
  medstims,
  ammo,
  reserveAmmo,
  integrity,
  puzzleProgress,
  difficulty,
  hintsEnabled,
  onSolvePuzzle,
  onRevealHint,
  onToggleBoardLink,
  onVerifyBoardLinks,
  onNotesChange,
  onAccuse,
  onSynthesize,
  onFastTravel,
  onClose,
}) => {
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [selectedA, setSelectedA] = useState<string | null>(null);
  const [selectedB, setSelectedB] = useState<string | null>(null);
  const [synthFeedback, setSynthFeedback] = useState<string | null>(null);
  const [activeActView, setActiveActView] = useState<1 | 2 | 3 | 4 | 5>(() =>
    getCurrentActNumber(collectedClues, deductions, visitedDistricts, flags)
  );

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  void unlockedDoors;

  const clueSet = new Set(collectedClues);
  const visitedSet = new Set(visitedDistricts);
  const flagSet = new Set(flags);
  const dedSet = new Set(deductions);
  const sideSet = new Set(completedSideCases);

  const layersUnlocked = computeUnlockedLayerCount(collectedClues, deductions);
  const currentAct = getCurrentActNumber(collectedClues, deductions, visitedDistricts, flags);
  const alignment =
    integrity >= 4 ? 'Incorruptible' : integrity <= -3 ? 'Pragmatist' : 'Measured';

  const handleToggleClue = (id: string) => {
    setSynthFeedback(null);
    if (selectedA === id) {
      setSelectedA(selectedB);
      setSelectedB(null);
      return;
    }
    if (selectedB === id) {
      setSelectedB(null);
      return;
    }
    if (!selectedA) setSelectedA(id);
    else if (!selectedB) setSelectedB(id);
    else {
      setSelectedA(selectedB);
      setSelectedB(id);
    }
  };

  const handleCrossExamine = () => {
    if (!selectedA || !selectedB) return;
    const match = onSynthesize(selectedA, selectedB);
    if (match) {
      setSynthFeedback(`CONFIRMED · ${match.title} — ${match.insight}`);
    } else {
      setSynthFeedback('NO MATCH — Those two files do not expose a direct contradiction.');
    }
    setSelectedA(null);
    setSelectedB(null);
  };

  const actMissions = CAMPAIGN_MISSIONS.filter((m) => m.act === activeActView);
  const completedMissionsCount = CAMPAIGN_MISSIONS.filter((m) =>
    isConditionMet(m.completedWhen, clueSet, dedSet, flagSet, visitedSet)
  ).length;
  const completedSideCount = SIDE_INVESTIGATIONS.filter(
    (s) => sideSet.has(s.id) || isConditionMet(s.completedWhen, clueSet, dedSet, flagSet, visitedSet)
  ).length;

  return (
    <div
      className="fixed inset-0 z-30 bg-black/92 flex items-center justify-center p-2 sm:p-6 pointer-events-auto"
      style={{
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="w-full max-w-5xl max-h-[94dvh] bg-neutral-950 border border-white/35 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-6 py-2.5 sm:py-4 border-b border-white/20 shrink-0">
          <div className="min-w-0">
            <div className="text-[9px] sm:text-[10px] tracking-[0.2em] sm:tracking-[0.26em] text-neutral-400 uppercase truncate">
              BLACK VEIL · Act {currentAct}/5 · Layers {layersUnlocked}/5 · {alignment}
            </div>
            <h2 className="font-display text-xl sm:text-3xl text-white tracking-wide leading-tight truncate">
              Investigation Dossier
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dossier"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-white/25 text-white hover:bg-white hover:text-black transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="flex items-center gap-1 px-3 sm:px-6 py-1.5 sm:py-2 border-b border-white/15 overflow-x-auto noir-scroll shrink-0">
          {([
            ['evidence', `Evidence (${collectedClues.length}/${CLUE_SPECS.length})`],
            ['puzzles', `Puzzles (${puzzleProgress.solvedIds.length}/${ALL_PUZZLES.length})`],
            ['board', 'Board'],
            ['deductions', `Deductions (${deductions.length}/${SYNTHESIS_DEDUCTIONS.length})`],
            ['campaign', `Acts (${completedMissionsCount}/${CAMPAIGN_MISSIONS.length})`],
            ['characters', 'Characters'],
            ['inventory', 'Inventory'],
            ['map', 'City Map'],
          ] as [TabKey, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`min-h-[38px] px-3 sm:px-3.5 text-[10px] sm:text-[11px] tracking-[0.14em] uppercase whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === key
                  ? 'bg-white text-black font-semibold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto noir-scroll p-3 sm:p-6">
          {tab === 'evidence' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {CLUE_SPECS.map((clue) => {
                const found = clueSet.has(clue.id);
                return (
                  <div
                    key={clue.id}
                    className={`p-4 border ${
                      found
                        ? 'border-white/35 bg-black'
                        : 'border-white/10 bg-neutral-950/60 opacity-55'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2 text-[10px] tracking-[0.16em] text-neutral-400 uppercase mb-1">
                      <span>{DISTRICTS[clue.district].name}</span>
                      <span>{found ? 'Logged' : 'Unrecovered'}</span>
                    </div>
                    <h3 className="font-display text-xl text-white mb-1">
                      {found ? clue.title : 'Unexamined Lead'}
                    </h3>
                    {found ? (
                      <>
                        <div className="text-[10px] tracking-[0.14em] text-neutral-500 uppercase mb-2">
                          {clue.subtitle}
                        </div>
                        <p className="text-xs text-neutral-200 leading-relaxed mb-2">
                          {clue.summary}
                        </p>
                        <p className="text-[11px] text-neutral-400 italic leading-relaxed border-t border-white/10 pt-2">
                          {clue.detail}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-neutral-500">
                        Inspect {DISTRICTS[clue.district].sector} to recover this evidence.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'puzzles' && (
            <PuzzleWorkbench
              currentDistrict={currentDistrict}
              collectedClues={collectedClues}
              progress={puzzleProgress}
              difficulty={difficulty}
              hintsEnabled={hintsEnabled}
              onSolve={onSolvePuzzle}
              onRevealHint={onRevealHint}
            />
          )}

          {tab === 'board' && (
            <InvestigationBoard
              collectedClues={collectedClues}
              progress={puzzleProgress}
              onToggleLink={onToggleBoardLink}
              onVerifyLinks={onVerifyBoardLinks}
              onNotesChange={onNotesChange}
              onAccuse={onAccuse}
            />
          )}

          {tab === 'deductions' && (
            <div className="space-y-6">
              {/* Interactive Cross-Examination Solver */}
              <div className="border border-white/30 bg-black p-5">
                <div className="text-[10px] tracking-[0.22em] text-neutral-400 uppercase mb-1">
                  Cross-Examine Evidence
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed mb-4">
                  Select two recovered files below to test for contradictory timestamps, forged records, or hidden 2026 ciphers. Solved deductions unlock deeper dialogue options and the secret Subject Zero ending.
                </p>

                <div className="flex flex-wrap gap-2 mb-4">
                  {CLUE_SPECS.filter((c) => clueSet.has(c.id)).length < 2 ? (
                    <span className="text-xs text-neutral-500">
                      Collect at least two pieces of evidence to begin cross-examination.
                    </span>
                  ) : (
                    CLUE_SPECS.filter((c) => clueSet.has(c.id)).map((clue) => {
                      const active = selectedA === clue.id || selectedB === clue.id;
                      return (
                        <button
                          key={clue.id}
                          type="button"
                          onClick={() => handleToggleClue(clue.id)}
                          className={`px-3 py-2 text-xs border transition-colors cursor-pointer ${
                            active
                              ? 'bg-white text-black border-white font-semibold'
                              : 'border-white/25 text-neutral-200 hover:border-white'
                          }`}
                        >
                          {clue.title}
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    disabled={!selectedA || !selectedB}
                    onClick={handleCrossExamine}
                    className={`min-h-[40px] px-6 text-xs uppercase tracking-[0.18em] border transition-colors ${
                      selectedA && selectedB
                        ? 'bg-white text-black border-white font-semibold cursor-pointer'
                        : 'border-white/15 text-neutral-600 cursor-not-allowed'
                    }`}
                  >
                    Compare Selected ({(selectedA ? 1 : 0) + (selectedB ? 1 : 0)}/2)
                  </button>
                  {synthFeedback && (
                    <span className="text-xs text-neutral-200 flex-1 leading-relaxed">
                      {synthFeedback}
                    </span>
                  )}
                </div>
              </div>

              {/* Five Conspiracy Layers */}
              <div>
                <div className="text-[10px] tracking-[0.22em] text-neutral-400 uppercase mb-3">
                  Five Layers of Conspiracy ({layersUnlocked}/5 Exposed)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {CONSPIRACY_LAYERS.map((layer) => {
                    const exposed =
                      (layer.keyDeductionId && dedSet.has(layer.keyDeductionId)) ||
                      layer.keyClueIds.every((id) => clueSet.has(id));
                    return (
                      <div
                        key={layer.id}
                        className={`p-4 border ${
                          exposed ? 'border-white/40 bg-black' : 'border-white/15 bg-neutral-950/60'
                        }`}
                      >
                        <div className="text-[10px] tracking-[0.18em] text-neutral-400 uppercase mb-1">
                          {layer.code} · {exposed ? 'EXPOSED' : 'SURFACE THEORY'}
                        </div>
                        <h4 className="font-display text-xl text-white mb-1">{layer.title}</h4>
                        <p className="text-xs text-neutral-300 leading-relaxed">
                          {exposed ? layer.hiddenTruth : layer.surfaceTheory}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Solved & Pending Deductions + Twists */}
              <div>
                <div className="text-[10px] tracking-[0.22em] text-neutral-400 uppercase mb-3">
                  Unlocked Contradictions & Revelations
                </div>
                <div className="divide-y divide-white/15 border border-white/15">
                  {SYNTHESIS_DEDUCTIONS.map((ded) => {
                    const solved = dedSet.has(ded.id);
                    return (
                      <div key={ded.id} className="p-4">
                        <div className="flex justify-between text-[10px] tracking-[0.18em] text-neutral-400 uppercase mb-1">
                          <span>
                            {ded.code} · Layer {ded.layer}
                          </span>
                          <span>{solved ? 'Solved' : 'Unsolved'}</span>
                        </div>
                        <h4 className={`font-display text-lg ${solved ? 'text-white' : 'text-neutral-500'}`}>
                          {solved ? ded.title : 'Sealed Contradiction'}
                        </h4>
                        {solved ? (
                          <div className="space-y-1.5 mt-1 text-xs">
                            <p className="text-neutral-300">{ded.contradiction}</p>
                            <p className="text-neutral-100">{ded.insight}</p>
                            <p className="text-neutral-400 italic">{ded.reinterpretation}</p>
                          </div>
                        ) : (
                          <p className="text-xs text-neutral-600 mt-0.5">
                            Cross-examine matching evidence files to expose this contradiction.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'campaign' && (
            <div className="space-y-7">
              {/* Act Selector */}
              <div className="flex flex-wrap gap-1.5">
                {([1, 2, 3, 4, 5] as const).map((act) => (
                  <button
                    key={act}
                    type="button"
                    onClick={() => setActiveActView(act)}
                    className={`min-h-[36px] px-4 text-xs tracking-[0.16em] uppercase border transition-colors cursor-pointer ${
                      activeActView === act
                        ? 'bg-white text-black border-white font-semibold'
                        : 'border-white/25 text-neutral-300 hover:border-white'
                    }`}
                  >
                    Act {act}
                  </button>
                ))}
              </div>

              <div>
                <div className="text-[10px] tracking-[0.2em] text-neutral-400 uppercase">
                  {ACT_TITLES[activeActView].subtitle}
                </div>
                <h3 className="font-display text-2xl text-white mt-0.5 mb-3">
                  {ACT_TITLES[activeActView].name}
                </h3>
                <div className="divide-y divide-white/15 border border-white/15">
                  {actMissions.map((m) => {
                    const done = isConditionMet(m.completedWhen, clueSet, dedSet, flagSet, visitedSet);
                    return (
                      <div key={m.id} className="p-3.5 flex items-start gap-3">
                        <span className="font-mono-tabular text-[11px] text-neutral-400 w-12 shrink-0 pt-0.5">
                          {done ? 'DONE' : m.code}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline justify-between gap-2">
                            <h4 className={`font-display text-lg ${done ? 'text-neutral-500 line-through' : 'text-white'}`}>
                              {m.title}
                            </h4>
                            <span className="text-[10px] tracking-[0.14em] text-neutral-500 uppercase shrink-0">
                              {DISTRICTS[m.district].name}
                            </span>
                          </div>
                          <p className="text-xs text-neutral-400 mt-0.5">{m.summary}</p>
                          {done && m.revelation && (
                            <p className="text-[11px] text-neutral-200 italic mt-1">
                              {m.revelation}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 16 Side Investigations */}
              <div>
                <div className="text-[10px] tracking-[0.22em] text-neutral-400 uppercase mb-2">
                  Side Investigations ({completedSideCount}/{SIDE_INVESTIGATIONS.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {SIDE_INVESTIGATIONS.map((s) => {
                    const done =
                      sideSet.has(s.id) ||
                      isConditionMet(s.completedWhen, clueSet, dedSet, flagSet, visitedSet);
                    return (
                      <div
                        key={s.id}
                        className={`p-3.5 border ${done ? 'border-white/35 bg-black' : 'border-white/15 bg-neutral-950/60'}`}
                      >
                        <div className="flex justify-between text-[10px] tracking-[0.14em] text-neutral-400 uppercase mb-1">
                          <span>{s.code} · {DISTRICTS[s.district].name}</span>
                          <span>{done ? 'Closed' : 'Open'}</span>
                        </div>
                        <h4 className="font-display text-lg text-white">{s.title}</h4>
                        <p className="text-xs text-neutral-400 mt-1">{s.premise}</p>
                        {done && (
                          <p className="text-[11px] text-neutral-200 italic mt-1.5 border-t border-white/10 pt-1.5">
                            {s.twist}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 8 Planted Revelations & Chronology */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div>
                  <div className="text-[10px] tracking-[0.22em] text-neutral-400 uppercase mb-2">
                    Major Revelations
                  </div>
                  <div className="divide-y divide-white/15 border border-white/15">
                    {PLOT_TWISTS.map((tw) => {
                      const unlocked =
                        (tw.unlockDeductionId && dedSet.has(tw.unlockDeductionId)) ||
                        (tw.unlockFlag && flagSet.has(tw.unlockFlag)) ||
                        (tw.unlockClueId && clueSet.has(tw.unlockClueId));
                      return (
                        <div key={tw.id} className="p-3 text-xs">
                          <div className="flex justify-between text-[10px] tracking-[0.14em] text-neutral-500 uppercase">
                            <span>Twist 0{tw.number} · Act {tw.act}</span>
                            <span>{unlocked ? 'Revealed' : 'Hidden'}</span>
                          </div>
                          <div className={`font-display text-base mt-0.5 ${unlocked ? 'text-white' : 'text-neutral-500'}`}>
                            {unlocked ? tw.title : 'Redacted Turning Point'}
                          </div>
                          {unlocked && (
                            <p className="text-neutral-300 mt-1 leading-relaxed">{tw.truth}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] tracking-[0.22em] text-neutral-400 uppercase mb-2">
                    Chronology (2026 – 2054)
                  </div>
                  <div className="divide-y divide-white/15 border border-white/15">
                    {CHRONOLOGY.map((entry) => {
                      const revealed = layersUnlocked >= entry.layer;
                      return (
                        <div key={entry.year} className="p-3 text-xs">
                          <div className="flex items-baseline gap-3">
                            <span className="font-mono-tabular text-white font-semibold w-10 shrink-0">
                              {entry.year}
                            </span>
                            <span className="font-display text-base text-white">{entry.title}</span>
                          </div>
                          <p className="text-neutral-400 mt-1 pl-13">
                            {revealed ? entry.classifiedTruth : entry.publicRecord}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'characters' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {CHARACTER_DOSSIERS.map((ch) => {
                const trust = characterTrust[ch.id] ?? 0;
                const trustLabel =
                  trust >= 2 ? 'Trusted Ally' : trust <= -1 ? 'Wary / Compromised' : 'Guarded';
                const deepUnlocked =
                  layersUnlocked >= 3 || (ch.id === 'voss' && dedSet.has('ded_subject_zero'));
                return (
                  <div key={ch.id} className="p-4 border border-white/25 bg-black space-y-2">
                    <div className="flex items-baseline justify-between text-[10px] tracking-[0.16em] text-neutral-400 uppercase">
                      <span>{DISTRICTS[ch.district].name}</span>
                      <span>{trustLabel}</span>
                    </div>
                    <h3 className="font-display text-2xl text-white">{ch.name}</h3>
                    <div className="text-[11px] text-neutral-400 uppercase tracking-[0.12em]">
                      {ch.publicRole}
                    </div>
                    <p className="text-xs text-neutral-200 leading-relaxed">{ch.bio}</p>
                    <div className="border-t border-white/15 pt-2 text-[11px] space-y-1">
                      <p className="text-neutral-400">
                        <span className="text-neutral-200 uppercase tracking-[0.1em] mr-1">Contradiction:</span>
                        {ch.contradiction}
                      </p>
                      {deepUnlocked && (
                        <>
                          <p className="text-neutral-200">
                            <span className="text-white uppercase tracking-[0.1em] mr-1">Hidden Role:</span>
                            {ch.hiddenIdentity}
                          </p>
                          <p className="text-neutral-400 italic">{ch.secret2026}</p>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'inventory' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 border border-white/25 bg-black">
                  <div className="text-[10px] tracking-[0.18em] text-neutral-400 uppercase">
                    Tactical · Weapon
                  </div>
                  <h3 className="font-display text-xl text-white mt-1">
                    9mm Suppressed Service Pistol
                  </h3>
                  <p className="text-xs text-neutral-300 font-mono-tabular mt-1">
                    Loaded: {ammo} · Reserve: {reserveAmmo}
                  </p>
                </div>
                <div className="p-4 border border-white/25 bg-black">
                  <div className="text-[10px] tracking-[0.18em] text-neutral-400 uppercase">
                    Medical · Supply
                  </div>
                  <h3 className="font-display text-xl text-white mt-1">
                    Emergency Med-Stim
                  </h3>
                  <p className="text-xs text-neutral-300 font-mono-tabular mt-1">
                    Quantity: {medstims} · Tap STIM on touch pad to inject
                  </p>
                </div>
              </div>

              <div>
                <div className="text-[10px] tracking-[0.22em] text-neutral-400 uppercase mb-3">
                  Recovered Keycards & Case Items
                </div>
                {inventoryIds.length === 0 ? (
                  <p className="text-xs text-neutral-500 border border-white/10 p-4">
                    No keycards or physical items collected yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {inventoryIds.map((id) => {
                      const item = ITEM_CATALOG[id];
                      if (!item) return null;
                      return (
                        <div key={id} className="p-4 border border-white/25 bg-black">
                          <div className="text-[10px] tracking-[0.16em] text-neutral-400 uppercase">
                            {item.category}
                          </div>
                          <h4 className="font-display text-lg text-white mt-0.5">{item.name}</h4>
                          <p className="text-xs text-neutral-400 leading-relaxed mt-1">
                            {item.description}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'map' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 aspect-[16/10] bg-black border border-white/25 relative">
                <svg viewBox="0 0 100 100" className="w-full h-full">
                  {DISTRICT_ORDER.map((id) =>
                    DISTRICTS[id].connections.map((targetId) => {
                      if (id > targetId) return null;
                      const a = DISTRICTS[id];
                      const b = DISTRICTS[targetId];
                      return (
                        <line
                          key={`${id}-${targetId}`}
                          x1={a.mapX}
                          y1={a.mapY}
                          x2={b.mapX}
                          y2={b.mapY}
                          stroke="rgba(255,255,255,0.28)"
                          strokeWidth="0.6"
                          strokeDasharray={visitedSet.has(id) && visitedSet.has(targetId) ? '' : '1.5 1.5'}
                        />
                      );
                    })
                  )}
                  {DISTRICT_ORDER.map((id) => {
                    const m = DISTRICTS[id];
                    const isCurrent = id === currentDistrict;
                    const isVisited = visitedSet.has(id);
                    return (
                      <g
                        key={id}
                        className={isVisited ? 'cursor-pointer' : 'opacity-45'}
                        onClick={() => isVisited && onFastTravel(id)}
                      >
                        <rect
                          x={m.mapX - 2.6}
                          y={m.mapY - 2.6}
                          width={5.2}
                          height={5.2}
                          fill={isCurrent ? '#ffffff' : isVisited ? '#111111' : '#000000'}
                          stroke="#ffffff"
                          strokeWidth={isCurrent ? 1.2 : 0.7}
                        />
                        <text
                          x={m.mapX}
                          y={m.mapY + 6.4}
                          textAnchor="middle"
                          fill={isCurrent ? '#ffffff' : '#b8b8b8'}
                          fontSize="2.7"
                          letterSpacing="0.2"
                        >
                          {m.name.toUpperCase()}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="space-y-3 text-xs">
                <div className="text-[10px] tracking-[0.2em] text-neutral-400 uppercase">
                  District Transit
                </div>
                <p className="text-neutral-400 leading-relaxed">
                  Select any visited sector on the schematic to return directly via transit. Unexplored sectors must be entered on foot.
                </p>
                <div className="space-y-1.5 pt-2">
                  {DISTRICT_ORDER.map((id) => {
                    const visited = visitedSet.has(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={!visited}
                        onClick={() => onFastTravel(id)}
                        className={`w-full min-h-[36px] px-3 border text-left flex items-center justify-between transition-colors ${
                          id === currentDistrict
                            ? 'bg-white text-black border-white font-semibold'
                            : visited
                              ? 'border-white/25 text-neutral-200 hover:bg-white hover:text-black cursor-pointer'
                              : 'border-white/10 text-neutral-600 cursor-not-allowed'
                        }`}
                      >
                        <span className="truncate">{DISTRICTS[id].name}</span>
                        <span className="text-[10px] uppercase tracking-[0.14em] shrink-0 ml-2">
                          {id === currentDistrict ? 'Here' : visited ? 'Travel' : 'Locked'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
