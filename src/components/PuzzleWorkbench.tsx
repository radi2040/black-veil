import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_PUZZLES,
  DifficultyMode,
  ENVIRONMENTAL_PUZZLES,
  getMaxHintsForDifficulty,
  MAJOR_INVESTIGATIONS,
  PuzzleCategory,
  PuzzleProgressState,
  PuzzleSpec,
  SECRET_INVESTIGATIONS,
  verifyPuzzleAnswer,
} from '../game/puzzleSystem';
import { DISTRICTS } from '../game/story';
import { DistrictId } from '../game/types';

interface PuzzleWorkbenchProps {
  currentDistrict: DistrictId;
  collectedClues: string[];
  progress: PuzzleProgressState;
  difficulty: DifficultyMode;
  hintsEnabled: boolean;
  onSolve: (puzzle: PuzzleSpec) => void;
  onRevealHint: (puzzleId: string, level: number) => void;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function shiftText(text: string, shift: number, reverseFirst: boolean): string {
  const src = reverseFirst ? text.split('').reverse().join('') : text;
  const s = ((shift % 26) + 26) % 26;
  return src
    .toUpperCase()
    .split('')
    .map((ch) => {
      const idx = ALPHABET.indexOf(ch);
      if (idx === -1) return ch;
      return ALPHABET[(idx - s + 26) % 26];
    })
    .join('');
}

function extractQuotedSpecimen(evidence: string): string {
  const m = evidence.match(/"([A-Z\s]+)"/);
  if (m?.[1]) return m[1].trim();
  const colon = evidence.match(/:\s*([A-Z]{3,10})\b/);
  return colon?.[1] ?? 'IRAQBZR';
}

const WaveformLab: React.FC<{
  targetHz: number;
  digits: string;
}> = ({ targetHz, digits }) => {
  const [freq, setFreq] = useState(420);
  const [playingTone, setPlayingTone] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  const delta = Math.abs(freq - targetHz);
  const lockStrength = Math.max(0, 1 - delta / 95);
  const locked = delta <= 18;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let phase = 0;
    const draw = () => {
      phase += 0.14;
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      // Grid lines
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= w; x += w / 8) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      // Spectrum peak indicator (upper band)
      const peakX = ((targetHz - 200) / 1200) * w;
      const tuneX = ((freq - 200) / 1200) * w;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(tuneX, 0);
      ctx.lineTo(tuneX, h);
      ctx.stroke();

      // Ambient rain static spectrum bars + narrow carrier spike
      for (let i = 0; i < 64; i++) {
        const bx = (i / 64) * w;
        const binDist = Math.abs(bx - peakX);
        const carrier = Math.max(0, 1 - binDist / 14) * 0.85;
        const noise = (0.08 + 0.12 * Math.sin(i * 1.9 + phase * 1.6)) * (1 - lockStrength * 0.55);
        const bh = Math.min(h * 0.82, (carrier + noise) * h * 0.72);
        ctx.fillStyle = binDist < 12 ? '#ffffff' : 'rgba(255,255,255,0.32)';
        ctx.fillRect(bx, h - bh, Math.max(2, w / 80), bh);
      }

      // Oscilloscope trace
      ctx.strokeStyle = locked ? '#ffffff' : 'rgba(255,255,255,0.72)';
      ctx.lineWidth = locked ? 2 : 1.3;
      ctx.beginPath();
      for (let x = 0; x < w; x += 2) {
        const t = x / w;
        const carrierWave = Math.sin(t * Math.PI * (freq / 45) + phase) * (0.28 + lockStrength * 0.45);
        const staticWave =
          (Math.sin(x * 0.63 + phase * 4.2) * Math.cos(x * 0.27 - phase * 2.1)) *
          (1 - lockStrength) *
          0.32;
        const y = h * 0.42 + (carrierWave + staticWave) * (h * 0.28);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [freq, targetHz, lockStrength, locked]);

  useEffect(() => {
    if (oscRef.current && audioCtxRef.current) {
      oscRef.current.frequency.setTargetAtTime(freq, audioCtxRef.current.currentTime, 0.04);
    }
    if (gainRef.current && audioCtxRef.current) {
      const targetVol = playingTone ? 0.03 + lockStrength * 0.05 : 0;
      gainRef.current.gain.setTargetAtTime(targetVol, audioCtxRef.current.currentTime, 0.04);
    }
  }, [freq, playingTone, lockStrength]);

  useEffect(() => {
    return () => {
      try {
        oscRef.current?.stop();
        audioCtxRef.current?.close();
      } catch {
        // ignore audio teardown errors
      }
    };
  }, []);

  const toggleTone = () => {
    if (!playingTone) {
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!audioCtxRef.current) {
          const ctx = new Ctx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.value = 0.001;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          audioCtxRef.current = ctx;
          oscRef.current = osc;
          gainRef.current = gain;
        } else if (audioCtxRef.current.state === 'suspended') {
          void audioCtxRef.current.resume();
        }
        setPlayingTone(true);
      } catch {
        setPlayingTone(false);
      }
    } else {
      setPlayingTone(false);
    }
  };

  return (
    <div className="border border-white/25 bg-black p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] tracking-[0.18em] uppercase text-neutral-400">
        <span>Spectrum &amp; Bandpass Analyzer</span>
        <span className="font-mono-tabular text-white">
          {freq} Hz · {locked ? 'CARRIER LOCKED' : `SIGNAL ${Math.round(lockStrength * 100)}%`}
        </span>
      </div>
      <canvas ref={canvasRef} width={560} height={150} className="w-full h-[140px] border border-white/20 bg-black" />
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="range"
          min={200}
          max={1400}
          step={5}
          value={freq}
          onChange={(e) => setFreq(parseInt(e.target.value, 10))}
          aria-label="Bandpass frequency"
          className="flex-1 min-w-[160px] accent-white"
        />
        <button
          type="button"
          onClick={toggleTone}
          className={`min-h-[38px] px-4 border text-[10px] tracking-[0.16em] uppercase cursor-pointer ${
            playingTone ? 'bg-white text-black border-white font-semibold' : 'border-white/30 text-white'
          }`}
        >
          {playingTone ? 'Mute Carrier' : 'Listen'}
        </button>
      </div>
      <div className="border-t border-white/15 pt-2 flex items-center justify-between text-xs">
        <span className="text-neutral-400">Decoded Header Pulse:</span>
        <span className="font-mono-tabular tracking-[0.26em] text-sm text-white">
          {locked
            ? digits
            : digits
                .split('')
                .map((_, i) => (lockStrength > 0.35 + i * 0.14 ? digits[i] : '#'))
                .join('')}
        </span>
      </div>
    </div>
  );
};

const FingerprintLab: React.FC<{
  matchingPoints: number[];
  onSuggestInput: (val: string) => void;
}> = ({ matchingPoints, onSuggestInput }) => {
  const [selected, setSelected] = useState<number[]>([]);
  const latentRef = useRef<HTMLCanvasElement>(null);
  const archiveRef = useRef<HTMLCanvasElement>(null);

  const nodes = [
    { id: 1, x: 32, y: 28 },
    { id: 2, x: 68, y: 34 },
    { id: 3, x: 26, y: 58 },
    { id: 4, x: 54, y: 50 },
    { id: 5, x: 74, y: 66 },
    { id: 6, x: 42, y: 78 },
  ];

  useEffect(() => {
    const drawPrint = (canvas: HTMLCanvasElement | null, noisy: boolean) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = noisy ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.72)';
      ctx.lineWidth = noisy ? 1.2 : 1.5;

      for (let r = 8; r < 96; r += 6) {
        ctx.beginPath();
        ctx.ellipse(w * 0.5, h * 0.56, r * 0.68, r * 0.96, 0, 0, Math.PI * 2);
        if (noisy && r % 12 === 0) {
          ctx.setLineDash([8, 4, 14, 3]);
        } else {
          ctx.setLineDash([]);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if (noisy) {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(0, 0, w, 18);
        ctx.fillRect(w * 0.72, h * 0.4, w * 0.28, 22);
      }
    };
    drawPrint(latentRef.current, true);
    drawPrint(archiveRef.current, false);
  }, []);

  const toggle = (id: number) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : prev.length >= 3 ? [...prev.slice(1), id] : [...prev, id]
    );
  };

  const matched =
    selected.length === matchingPoints.length && matchingPoints.every((m) => selected.includes(m));

  return (
    <div className="border border-white/25 bg-black p-4 space-y-3">
      <div className="text-[10px] tracking-[0.18em] uppercase text-neutral-400">
        Ridge Comparator — Tap the 3 Shared Minutiae Nodes ({selected.length}/3)
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[
          { label: 'Latent (Tank 03)', ref: latentRef, markMatch: true },
          { label: 'Archive Template (Redacted)', ref: archiveRef, markMatch: false },
        ].map((panel) => (
          <div key={panel.label} className="space-y-1">
            <div className="text-[9px] tracking-[0.16em] uppercase text-neutral-400">{panel.label}</div>
            <div className="relative aspect-[4/5] max-h-[210px] mx-auto border border-white/20 bg-black overflow-hidden">
              <canvas ref={panel.ref} width={180} height={220} className="w-full h-full" />
              {nodes.map((n) => {
                const isSel = selected.includes(n.id);
                const isTarget = matchingPoints.includes(n.id);
                return (
                  <button
                    key={`${panel.label}-${n.id}`}
                    type="button"
                    onClick={() => toggle(n.id)}
                    style={{ left: `${n.x}%`, top: `${n.y}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 border text-[10px] font-mono-tabular transition-colors cursor-pointer ${
                      isSel
                        ? 'bg-white text-black border-white font-bold'
                        : isTarget && panel.markMatch
                          ? 'bg-black/80 text-white border-white/90'
                          : 'bg-black/70 text-neutral-400 border-white/30'
                    }`}
                  >
                    {n.id}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="text-xs border-t border-white/15 pt-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-neutral-300">
          {matched
            ? 'MATCH CONFIRMED · Biometric ID: DR. KENJI SATO (Indices 1, 4, 6).'
            : 'Hint: shared bifurcation markers align visually on Tank 03 (bright frames).'}
        </span>
        {matched && (
          <button
            type="button"
            onClick={() => onSuggestInput('SATO')}
            className="min-h-[34px] px-3 bg-white text-black text-[10px] tracking-[0.16em] uppercase font-semibold cursor-pointer"
          >
            Fill &ldquo;SATO&rdquo;
          </button>
        )}
      </div>
    </div>
  );
};

export const PuzzleWorkbench: React.FC<PuzzleWorkbenchProps> = ({
  currentDistrict,
  collectedClues,
  progress,
  difficulty,
  hintsEnabled,
  onSolve,
  onRevealHint,
}) => {
  const [cat, setCat] = useState<PuzzleCategory>('major');
  const [sectorOnly, setSectorOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(MAJOR_INVESTIGATIONS[0].id);
  const [answerInput, setAnswerInput] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Cipher wheel state
  const [wheelShift, setWheelShift] = useState(0);
  const [wheelReverse, setWheelReverse] = useState(false);

  // Photo zoom state
  const [photoZoom, setPhotoZoom] = useState(1);
  const [activeHotspot, setActiveHotspot] = useState<string | null>(null);

  // Timeline order state
  const [timelineOrder, setTimelineOrder] = useState<string[]>([]);

  // Witness matrix selection
  const [pickedWitness, setPickedWitness] = useState<string | null>(null);

  // Coordinates selected beacons
  const [pickedBeacons, setPickedBeacons] = useState<string[]>([]);

  const solvedSet = useMemo(() => new Set(progress.solvedIds), [progress.solvedIds]);
  const clueSet = useMemo(() => new Set(collectedClues), [collectedClues]);

  const list = useMemo(() => {
    const base =
      cat === 'major'
        ? MAJOR_INVESTIGATIONS
        : cat === 'secret'
          ? SECRET_INVESTIGATIONS
          : ENVIRONMENTAL_PUZZLES;
    return sectorOnly ? base.filter((p) => p.district === currentDistrict) : base;
  }, [cat, sectorOnly, currentDistrict]);

  const activePuzzle =
    list.find((p) => p.id === selectedId) ?? list[0] ?? ALL_PUZZLES[0];

  // Reset per-puzzle interactive widgets when switching puzzle
  useEffect(() => {
    setAnswerInput('');
    setFeedback(null);
    setWheelShift(0);
    setWheelReverse(activePuzzle.mechanic === 'multistage');
    setPhotoZoom(1);
    setActiveHotspot(null);
    setPickedWitness(null);
    setPickedBeacons([]);
    setTimelineOrder(activePuzzle.timelineEvents?.map((e) => e.id) ?? []);
  }, [activePuzzle.id, activePuzzle.mechanic, activePuzzle.timelineEvents]);

  const isSolved = solvedSet.has(activePuzzle.id);
  const maxHints = getMaxHintsForDifficulty(difficulty, hintsEnabled);
  const revealedHints = progress.hintLevels[activePuzzle.id] ?? 0;
  const effectiveShownHints = Math.min(revealedHints, maxHints);

  const missingClues = activePuzzle.requiredClues.filter((c) => !clueSet.has(c));
  const missingPrereqs = (activePuzzle.requiredPuzzles ?? []).filter((pid) => !solvedSet.has(pid));

  const submit = (overrideValue?: string) => {
    const val = overrideValue ?? answerInput;
    if (!val.trim()) return;
    if (verifyPuzzleAnswer(activePuzzle, val)) {
      onSolve(activePuzzle);
      setFeedback({ ok: true, msg: `VERIFIED — ${activePuzzle.solutionExplanation}` });
    } else {
      setFeedback({ ok: false, msg: 'INCORRECT — Re-check the evidence parameters and try again.' });
    }
  };

  const moveTimeline = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= timelineOrder.length) return;
    const copy = [...timelineOrder];
    const tmp = copy[idx];
    copy[idx] = copy[nextIdx];
    copy[nextIdx] = tmp;
    setTimelineOrder(copy);
  };

  const specimen = extractQuotedSpecimen(activePuzzle.evidenceData);
  const decodedPreview = shiftText(specimen, wheelShift, wheelReverse);

  const totalSolved = ALL_PUZZLES.filter((p) => solvedSet.has(p.id)).length;
  const majorSolved = MAJOR_INVESTIGATIONS.filter((p) => solvedSet.has(p.id)).length;
  const secretSolved = SECRET_INVESTIGATIONS.filter((p) => solvedSet.has(p.id)).length;
  const envSolved = ENVIRONMENTAL_PUZZLES.filter((p) => solvedSet.has(p.id)).length;

  return (
    <div className="space-y-5">
      {/* Summary / Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {([
            ['major', `Major (${majorSolved}/10)`],
            ['secret', `Secret (${secretSolved}/5)`],
            ['environmental', `Field (${envSolved}/30)`],
          ] as [PuzzleCategory, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setCat(key);
                setSectorOnly(false);
              }}
              className={`min-h-[38px] px-3.5 text-[10px] tracking-[0.16em] uppercase border cursor-pointer ${
                cat === key
                  ? 'bg-white text-black border-white font-semibold'
                  : 'border-white/25 text-neutral-300 hover:border-white'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSectorOnly((v) => !v)}
            className={`min-h-[38px] px-3 text-[10px] tracking-[0.14em] uppercase border cursor-pointer ${
              sectorOnly
                ? 'bg-white text-black border-white font-semibold'
                : 'border-white/20 text-neutral-400 hover:text-white'
            }`}
          >
            Here Only
          </button>
        </div>
        <div className="text-[10px] tracking-[0.18em] uppercase text-neutral-400 font-mono-tabular">
          {totalSolved}/45 Solved · Mode: {difficulty.toUpperCase()}
          {maxHints === 0 ? ' · Hints Locked' : ''}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left List */}
        <div className="space-y-1.5 max-h-[56vh] overflow-y-auto noir-scroll pr-1">
          {list.length === 0 ? (
            <div className="p-4 border border-white/15 text-xs text-neutral-500">
              No {cat} puzzles in {DISTRICTS[currentDistrict].name}. Toggle &ldquo;Here Only&rdquo; off to view all sectors.
            </div>
          ) : (
            list.map((p) => {
              const solved = solvedSet.has(p.id);
              const active = p.id === activePuzzle.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full text-left p-3 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-black border-white'
                      : solved
                        ? 'border-white/35 bg-black text-neutral-300'
                        : 'border-white/15 bg-neutral-950 text-neutral-200 hover:border-white/45'
                  }`}
                >
                  <div className="flex justify-between text-[9px] tracking-[0.16em] uppercase opacity-75">
                    <span>
                      {p.code} · {DISTRICTS[p.district].name}
                    </span>
                    <span>{solved ? 'SOLVED' : `${p.estimatedMinutes}`}</span>
                  </div>
                  <div className="font-display text-lg leading-snug mt-0.5">{p.title}</div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Active Workbench */}
        <div className="lg:col-span-2 space-y-4">
          <div className="border border-white/30 bg-black p-5 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-[10px] tracking-[0.18em] uppercase text-neutral-400">
              <span>
                {activePuzzle.code} · {activePuzzle.mechanic.replace('_', ' ')} ·{' '}
                {DISTRICTS[activePuzzle.district].name}
              </span>
              <span>
                {'■'.repeat(activePuzzle.difficultyRating)}
                {'□'.repeat(5 - activePuzzle.difficultyRating)} ·{' '}
                {isSolved ? 'CASE CLOSED' : 'OPEN'}
              </span>
            </div>

            <h3 className="font-display text-3xl text-white leading-tight">
              {activePuzzle.title}
            </h3>
            <p className="text-xs text-neutral-200 leading-relaxed">{activePuzzle.briefing}</p>

            {(missingClues.length > 0 || missingPrereqs.length > 0) && !isSolved && (
              <div className="border border-white/20 bg-neutral-950 px-3 py-2 text-[11px] text-neutral-400">
                Field note: {missingClues.length > 0 ? `${missingClues.length} linked evidence file(s) not yet logged. ` : ''}
                {missingPrereqs.length > 0 ? `Solve ${missingPrereqs.length} prerequisite investigation(s) for full context.` : ''}
              </div>
            )}

            <pre className="whitespace-pre-wrap font-mono-tabular text-[11px] text-neutral-100 bg-neutral-950 border border-white/20 p-3 leading-relaxed">
              {activePuzzle.evidenceData}
            </pre>

            {/* Interactive Mechanic Suite */}
            {(activePuzzle.mechanic === 'cipher' || activePuzzle.mechanic === 'multistage') && (
              <div className="border border-white/25 bg-neutral-950 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] tracking-[0.16em] uppercase text-neutral-400">
                  <span>Interactive Caesar Shift Wheel</span>
                  <span className="font-mono-tabular text-white">
                    Shift −{wheelShift} {wheelReverse ? '· Reversed First' : ''}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={25}
                    value={wheelShift}
                    onChange={(e) => setWheelShift(parseInt(e.target.value, 10))}
                    aria-label="Cipher shift value"
                    className="flex-1 min-w-[160px] accent-white"
                  />
                  <button
                    type="button"
                    onClick={() => setWheelReverse((r) => !r)}
                    className={`min-h-[36px] px-3 border text-[10px] tracking-[0.14em] uppercase cursor-pointer ${
                      wheelReverse ? 'bg-white text-black border-white font-semibold' : 'border-white/30 text-neutral-300'
                    }`}
                  >
                    Reverse
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs font-mono-tabular border-t border-white/15 pt-2.5">
                  <div>
                    <div className="text-[9px] uppercase text-neutral-500">Specimen</div>
                    <div className="text-neutral-200 tracking-[0.22em]">{specimen}</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-neutral-500">Decoded Output</div>
                    <div className="text-white font-semibold tracking-[0.22em]">{decodedPreview}</div>
                  </div>
                </div>
              </div>
            )}

            {activePuzzle.mechanic === 'waveform' && activePuzzle.waveformTargetHz && activePuzzle.waveformDigits && (
              <WaveformLab
                targetHz={activePuzzle.waveformTargetHz}
                digits={activePuzzle.waveformDigits}
              />
            )}

            {activePuzzle.mechanic === 'photo_diff' && activePuzzle.photoHotspots && (
              <div className="border border-white/25 bg-black p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] tracking-[0.16em] uppercase text-neutral-400">
                  <span>Exhibit P-04 · Digital Overlay: 23:10</span>
                  <span className="font-mono-tabular text-white">Zoom {photoZoom.toFixed(1)}×</span>
                </div>
                <div className="relative w-full aspect-[16/9] max-h-[260px] border border-white/25 bg-neutral-950 overflow-hidden">
                  <div
                    className="w-full h-full relative transition-transform duration-150 origin-center"
                    style={{ transform: `scale(${photoZoom})` }}
                  >
                    <svg viewBox="0 0 100 56" className="w-full h-full">
                      <rect x="0" y="0" width="100" height="56" fill="#0d0d0d" />
                      {/* Corridor architecture */}
                      <polygon points="0,0 28,12 28,44 0,56" fill="#181818" stroke="#555" strokeWidth="0.4" />
                      <polygon points="100,0 72,12 72,44 100,56" fill="#151515" stroke="#555" strokeWidth="0.4" />
                      <rect x="28" y="12" width="44" height="32" fill="#222" stroke="#777" strokeWidth="0.5" />
                      {/* Door */}
                      <rect x="15" y="18" width="11" height="28" fill="#111" stroke="#aaa" strokeWidth="0.5" />
                      {/* Floor grating */}
                      <rect x="44" y="45" width="16" height="8" fill="#0a0a0a" stroke="#666" strokeWidth="0.4" />
                      <line x1="48" y1="45" x2="48" y2="53" stroke="#555" strokeWidth="0.3" />
                      <line x1="52" y1="45" x2="52" y2="53" stroke="#555" strokeWidth="0.3" />
                      <line x1="56" y1="45" x2="56" y2="53" stroke="#555" strokeWidth="0.3" />
                      {/* Analog wall clock showing 03:14 */}
                      <circle cx="74" cy="14" r="5.5" fill="#111" stroke="#f0f0f0" strokeWidth="0.6" />
                      <line x1="74" y1="14" x2="77.2" y2="14" stroke="#fff" strokeWidth="0.7" />
                      <line x1="74" y1="14" x2="75.8" y2="10.2" stroke="#fff" strokeWidth="0.5" />
                      <text x="4" y="53" fill="#fff" fontSize="2.8" fontFamily="monospace">
                        CAM-04B · 23:10:04
                      </text>
                    </svg>
                    {activePuzzle.photoHotspots.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setActiveHotspot(h.id)}
                        style={{ left: `${h.x}%`, top: `${h.y}%` }}
                        aria-label={h.label}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 border text-[10px] font-mono-tabular cursor-pointer ${
                          activeHotspot === h.id
                            ? 'bg-white text-black border-white font-bold'
                            : 'bg-black/65 text-white border-white/75'
                        }`}
                      >
                        +
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="range"
                  min={1}
                  max={2.4}
                  step={0.1}
                  value={photoZoom}
                  onChange={(e) => setPhotoZoom(parseFloat(e.target.value))}
                  aria-label="Zoom photograph"
                  className="w-full accent-white"
                />
                {activeHotspot && (
                  <div className="border-t border-white/15 pt-2 text-xs text-neutral-200">
                    {activePuzzle.photoHotspots.find((h) => h.id === activeHotspot)?.note}
                  </div>
                )}
              </div>
            )}

            {activePuzzle.mechanic === 'cctv_timeline' && activePuzzle.timelineEvents && (
              <div className="border border-white/25 bg-black p-4 space-y-2.5">
                <div className="text-[10px] tracking-[0.16em] uppercase text-neutral-400">
                  Order Earliest (1) → Latest (4)
                </div>
                {timelineOrder.map((evId, idx) => {
                  const ev = activePuzzle.timelineEvents!.find((e) => e.id === evId);
                  if (!ev) return null;
                  return (
                    <div
                      key={ev.id}
                      className="border border-white/20 bg-neutral-950 p-2.5 flex items-center gap-3"
                    >
                      <span className="font-mono-tabular text-xs text-white w-6 text-center">
                        {idx + 1}.
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-white">{ev.label}</div>
                        <div className="text-[10px] text-neutral-500">{ev.timeHint}</div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveTimeline(idx, -1)}
                          className="min-h-[34px] min-w-[34px] border border-white/30 text-white text-xs cursor-pointer"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => moveTimeline(idx, 1)}
                          className="min-h-[34px] min-w-[34px] border border-white/30 text-white text-xs cursor-pointer"
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => submit(timelineOrder.join(''))}
                  className="min-h-[40px] px-5 bg-white text-black text-[10px] tracking-[0.18em] uppercase font-semibold cursor-pointer"
                >
                  Verify Chronology ({timelineOrder.join(' → ')})
                </button>
              </div>
            )}

            {activePuzzle.mechanic === 'witness_matrix' && activePuzzle.witnessClaims && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {activePuzzle.witnessClaims.map((w) => {
                  const picked = pickedWitness === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        setPickedWitness(w.id);
                        setAnswerInput(w.speaker.split(' ').pop() ?? w.speaker);
                      }}
                      className={`text-left p-3 border transition-colors cursor-pointer ${
                        picked ? 'bg-white text-black border-white' : 'border-white/25 bg-neutral-950 text-neutral-200'
                      }`}
                    >
                      <div className="text-[10px] tracking-[0.14em] uppercase font-semibold mb-1">
                        {w.speaker}
                      </div>
                      <p className="text-[11px] leading-relaxed opacity-90">&ldquo;{w.statement}&rdquo;</p>
                      {picked && (
                        <div className="mt-2 pt-1.5 border-t border-black/20 text-[10px] font-semibold">
                          {w.isContradiction ? w.reason : 'Consistent with weather record.'}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {activePuzzle.mechanic === 'fingerprint' && activePuzzle.fingerprintPattern && (
              <FingerprintLab
                matchingPoints={activePuzzle.fingerprintPattern.matchingPoints}
                onSuggestInput={(v) => setAnswerInput(v)}
              />
            )}

            {activePuzzle.mechanic === 'coordinates' && activePuzzle.coordinateBeacons && (
              <div className="border border-white/25 bg-black p-4 space-y-2">
                <div className="text-[10px] tracking-[0.16em] uppercase text-neutral-400">
                  Triangulation Grid — Tap 3 Active Relay Beacons ({pickedBeacons.length}/3)
                </div>
                <div className="relative w-full aspect-[16/9] max-h-[240px] border border-white/20 bg-neutral-950">
                  <svg viewBox="0 0 100 100" className="w-full h-full">
                    {[20, 40, 60, 80].map((g) => (
                      <g key={g}>
                        <line x1={g} y1={0} x2={g} y2={100} stroke="rgba(255,255,255,0.08)" strokeWidth="0.4" />
                        <line x1={0} y1={g} x2={100} y2={g} stroke="rgba(255,255,255,0.08)" strokeWidth="0.4" />
                      </g>
                    ))}
                    {pickedBeacons.length >= 2 &&
                      pickedBeacons.map((id, i) => {
                        const a = activePuzzle.coordinateBeacons!.find((b) => b.id === id);
                        const b = activePuzzle.coordinateBeacons!.find(
                          (x) => x.id === pickedBeacons[(i + 1) % pickedBeacons.length]
                        );
                        if (!a || !b) return null;
                        return (
                          <line
                            key={`${id}-${b.id}`}
                            x1={a.x}
                            y1={a.y}
                            x2={b.x}
                            y2={b.y}
                            stroke="#ffffff"
                            strokeWidth="0.8"
                            strokeDasharray="2 1.5"
                          />
                        );
                      })}
                  </svg>
                  {activePuzzle.coordinateBeacons.map((b) => {
                    const sel = pickedBeacons.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() =>
                          setPickedBeacons((prev) =>
                            prev.includes(b.id) ? prev.filter((x) => x !== b.id) : [...prev, b.id]
                          )
                        }
                        style={{ left: `${b.x}%`, top: `${b.y}%` }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 border text-[9px] font-mono-tabular whitespace-nowrap cursor-pointer ${
                          sel ? 'bg-white text-black border-white font-semibold' : 'bg-black text-white border-white/50'
                        }`}
                      >
                        {b.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Question & Answer Verification */}
            <div className="border-t border-white/15 pt-3 space-y-2.5">
              <p className="text-xs text-white font-medium">{activePuzzle.promptQuestion}</p>
              {isSolved ? (
                <div className="border border-white/40 bg-neutral-950 p-3 text-xs text-neutral-100">
                  <span className="uppercase tracking-[0.16em] text-[10px] block mb-1 text-neutral-400">
                    Verified Solution
                  </span>
                  {activePuzzle.solutionExplanation}
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={answerInput}
                    onChange={(e) => setAnswerInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submit()}
                    placeholder={activePuzzle.inputFormat}
                    className="flex-1 min-h-[42px] px-3 bg-neutral-950 border border-white/35 text-white text-xs font-mono-tabular tracking-[0.14em] uppercase placeholder:text-neutral-600 focus:outline-none focus:border-white"
                  />
                  <button
                    type="button"
                    onClick={() => submit()}
                    className="min-h-[42px] px-6 bg-white text-black text-[11px] font-semibold tracking-[0.18em] uppercase cursor-pointer"
                  >
                    Submit
                  </button>
                </div>
              )}

              {feedback && (
                <div
                  className={`text-xs px-3 py-2 border ${
                    feedback.ok
                      ? 'border-white text-white bg-neutral-900'
                      : 'border-white/25 text-neutral-300 bg-neutral-950'
                  }`}
                >
                  {feedback.msg}
                </div>
              )}
            </div>

            {/* 3-Tier Progressive Hint Drawer */}
            {!isSolved && (
              <div className="border-t border-white/15 pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] tracking-[0.18em] uppercase text-neutral-400">
                    Progressive Hints ({effectiveShownHints}/{maxHints})
                  </span>
                  {maxHints === 0 ? (
                    <span className="text-[10px] uppercase tracking-[0.12em] text-neutral-500">
                      Disabled ({difficulty === 'expert' ? 'Expert Mode' : 'Settings'})
                    </span>
                  ) : effectiveShownHints < maxHints ? (
                    <button
                      type="button"
                      onClick={() => onRevealHint(activePuzzle.id, effectiveShownHints + 1)}
                      className="min-h-[34px] px-3 border border-white/30 text-[10px] tracking-[0.14em] uppercase text-white hover:bg-white hover:text-black cursor-pointer"
                    >
                      Reveal Tier {effectiveShownHints + 1} Hint
                    </button>
                  ) : null}
                </div>
                {effectiveShownHints > 0 && (
                  <div className="space-y-1.5">
                    {activePuzzle.hints.slice(0, effectiveShownHints).map((h, i) => (
                      <div key={i} className="text-[11px] text-neutral-300 border-l-2 border-white/40 pl-3 py-0.5">
                        <span className="text-neutral-500 font-mono-tabular mr-2">H{i + 1}:</span>
                        {h}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
