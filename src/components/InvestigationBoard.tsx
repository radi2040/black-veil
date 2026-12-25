import React, { useMemo, useState } from 'react';
import {
  ACCUSATION_TARGETS,
  AccusationTarget,
  BOARD_LINK_RULES,
  BOARD_NODES,
  BoardNode,
  MAJOR_INVESTIGATIONS,
  normalizeLinkKey,
  PuzzleProgressState,
  SECRET_INVESTIGATIONS,
} from '../game/puzzleSystem';

interface InvestigationBoardProps {
  collectedClues: string[];
  progress: PuzzleProgressState;
  onToggleLink: (nodeA: string, nodeB: string) => void;
  onVerifyLinks: () => { matchedCount: number; newlyVerified: number };
  onNotesChange: (notes: string) => void;
  onAccuse: (target: AccusationTarget) => void;
}

type NodeFilter = 'all' | BoardNode['type'];

export const InvestigationBoard: React.FC<InvestigationBoardProps> = ({
  collectedClues,
  progress,
  onToggleLink,
  onVerifyLinks,
  onNotesChange,
  onAccuse,
}) => {
  const [filter, setFilter] = useState<NodeFilter>('all');
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState(progress.playerNotes);
  const [confirmAccuseId, setConfirmAccuseId] = useState<string | null>(null);
  const [boardMessage, setBoardMessage] = useState<string | null>(null);

  const visibleNodes = useMemo(
    () => (filter === 'all' ? BOARD_NODES : BOARD_NODES.filter((n) => n.type === filter)),
    [filter]
  );

  const nodeMap = useMemo(() => {
    const m = new Map<string, BoardNode>();
    for (const n of BOARD_NODES) m.set(n.id, n);
    return m;
  }, []);

  const verifiedSet = useMemo(() => new Set(progress.verifiedLinks), [progress.verifiedLinks]);
  const ruleMap = useMemo(() => {
    const m = new Map<string, { label: string; insight: string }>();
    for (const r of BOARD_LINK_RULES) {
      m.set(normalizeLinkKey(r.a, r.b), { label: r.label, insight: r.insight });
    }
    return m;
  }, []);

  const solvedMajorCount = progress.solvedIds.filter((id) =>
    MAJOR_INVESTIGATIONS.some((m) => m.id === id) ||
    SECRET_INVESTIGATIONS.some((s) => s.id === id)
  ).length;
  const totalEvidenceStrength =
    collectedClues.length + solvedMajorCount + progress.verifiedLinks.length;

  const handleNodeTap = (id: string) => {
    setBoardMessage(null);
    if (!activeNodeId) {
      setActiveNodeId(id);
      return;
    }
    if (activeNodeId === id) {
      setActiveNodeId(null);
      return;
    }
    onToggleLink(activeNodeId, id);
    setActiveNodeId(null);
  };

  const handleVerify = () => {
    const res = onVerifyLinks();
    if (res.newlyVerified > 0) {
      setBoardMessage(`CONFIRMED · ${res.newlyVerified} new conspiracy link${res.newlyVerified > 1 ? 's' : ''} verified.`);
    } else if (res.matchedCount > 0) {
      setBoardMessage(`${res.matchedCount} thread${res.matchedCount > 1 ? 's' : ''} already confirmed. Test new hypotheses.`);
    } else {
      setBoardMessage('NO MATCH · None of the active threads expose a verified link yet.');
    }
  };

  const activeNode = activeNodeId ? nodeMap.get(activeNodeId) ?? null : null;

  return (
    <div className="space-y-6">
      {/* Filter & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'person', 'org', 'location', 'document', 'event', 'evidence'] as NodeFilter[]).map(
            (key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[34px] px-3 text-[10px] tracking-[0.14em] uppercase border cursor-pointer ${
                  filter === key
                    ? 'bg-white text-black border-white font-semibold'
                    : 'border-white/25 text-neutral-400 hover:text-white'
                }`}
              >
                {key}
              </button>
            )
          )}
        </div>
        <button
          type="button"
          onClick={handleVerify}
          className="min-h-[38px] px-5 bg-white text-black text-[10px] font-semibold tracking-[0.18em] uppercase cursor-pointer"
        >
          Test Theory ({progress.verifiedLinks.length}/{BOARD_LINK_RULES.length})
        </button>
      </div>

      {/* Interactive Pinboard Canvas */}
      <div className="space-y-2">
        <div className="text-[10px] tracking-[0.16em] uppercase text-neutral-400 flex flex-wrap justify-between gap-2">
          <span>
            {activeNode
              ? `LINKING FROM: ${activeNode.label.toUpperCase()} — Tap a second pin to connect or sever.`
              : 'Tap any pin, then a second pin to draw a hypothesis thread. Connections are never auto-revealed.'}
          </span>
          <span className="font-mono-tabular text-neutral-300">
            Threads: {progress.boardLinks.length}
          </span>
        </div>

        <div className="relative w-full h-[380px] sm:h-[440px] bg-black border border-white/30 overflow-hidden">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
            {progress.boardLinks.map((key) => {
              const [aId, bId] = key.split('::');
              const a = nodeMap.get(aId);
              const b = nodeMap.get(bId);
              if (!a || !b) return null;
              const verified = verifiedSet.has(key);
              return (
                <line
                  key={key}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={verified ? '#ffffff' : 'rgba(255,255,255,0.48)'}
                  strokeWidth={verified ? '0.9' : '0.45'}
                  strokeDasharray={verified ? '' : '1.6 1.2'}
                />
              );
            })}
          </svg>

          {visibleNodes.map((n) => {
            const isSelected = activeNodeId === n.id;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => handleNodeTap(n.id)}
                style={{ left: `${n.x}%`, top: `${n.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 border text-left transition-colors max-w-[118px] cursor-pointer ${
                  isSelected
                    ? 'bg-white text-black border-white font-semibold z-20'
                    : 'bg-neutral-950/95 text-white border-white/45 hover:border-white z-10'
                }`}
              >
                <div className="text-[7px] uppercase tracking-[0.12em] opacity-65 leading-none">
                  {n.type}
                </div>
                <div className="text-[10px] leading-tight truncate mt-0.5">{n.label}</div>
              </button>
            );
          })}
        </div>

        {(boardMessage || activeNode) && (
          <div className="border border-white/25 bg-neutral-950 p-3 text-xs text-neutral-200">
            {boardMessage ?? `${activeNode?.label}: ${activeNode?.summary}`}
          </div>
        )}
      </div>

      {/* Confirmed Links Log + Field Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="space-y-2">
          <div className="text-[10px] tracking-[0.2em] uppercase text-neutral-400">
            Confirmed Conspiracy Links ({progress.verifiedLinks.length}/{BOARD_LINK_RULES.length})
          </div>
          {progress.verifiedLinks.length === 0 ? (
            <div className="border border-white/15 p-4 text-xs text-neutral-500">
              No theories confirmed yet. Connect related people, documents, locations, and events above, then press Test Theory.
            </div>
          ) : (
            <div className="divide-y divide-white/15 border border-white/20 max-h-[220px] overflow-y-auto noir-scroll">
              {progress.verifiedLinks.map((key) => {
                const rule = ruleMap.get(key);
                const [aId, bId] = key.split('::');
                return (
                  <div key={key} className="p-3 text-xs">
                    <div className="text-[10px] tracking-[0.14em] uppercase text-neutral-400">
                      {nodeMap.get(aId)?.label} ↔ {nodeMap.get(bId)?.label}
                    </div>
                    <div className="text-white font-semibold mt-0.5">{rule?.label}</div>
                    <p className="text-neutral-300 text-[11px] mt-0.5">{rule?.insight}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="text-[10px] tracking-[0.2em] uppercase text-neutral-400">
            Detective Case Notes (Saved Automatically)
          </div>
          <textarea
            value={notesDraft}
            onChange={(e) => {
              setNotesDraft(e.target.value);
              onNotesChange(e.target.value);
            }}
            rows={7}
            placeholder="Log alibi contradictions, cipher offsets, coordinates, and theories..."
            className="w-full p-3 bg-black border border-white/25 text-xs text-neutral-200 font-mono-tabular leading-relaxed focus:outline-none focus:border-white resize-none"
          />
        </div>
      </div>

      {/* Formal Accusation Tribunal */}
      <div className="border border-white/30 bg-black p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="text-[10px] tracking-[0.22em] uppercase text-neutral-400">
              Formal Accusation Tribunal
            </div>
            <p className="text-xs text-neutral-300 mt-0.5">
              Filing an accusation permanently shifts trust and case integrity. False accusations alienate allies.
            </p>
          </div>
          <span className="text-[10px] font-mono-tabular tracking-[0.14em] uppercase text-white">
            Case Weight: {totalEvidenceStrength}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ACCUSATION_TARGETS.map((target) => {
            const accused = progress.accusations.includes(target.id);
            const ready = totalEvidenceStrength >= target.requiredEvidenceCount;
            const confirming = confirmAccuseId === target.id;
            return (
              <div
                key={target.id}
                className={`p-3.5 border space-y-2 ${
                  accused ? 'border-white bg-neutral-950' : 'border-white/20 bg-black'
                }`}
              >
                <div className="flex justify-between gap-2 text-[10px] tracking-[0.14em] uppercase text-neutral-400">
                  <span>{target.role}</span>
                  <span>
                    {accused
                      ? 'FILED'
                      : `Requires ${target.requiredEvidenceCount} weight`}
                  </span>
                </div>
                <div className="font-display text-xl text-white">{target.name}</div>
                {accused ? (
                  <p className="text-[11px] text-neutral-200 leading-relaxed">
                    {target.consequenceOnAccuse}
                  </p>
                ) : confirming ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onAccuse(target);
                        setConfirmAccuseId(null);
                      }}
                      className="min-h-[36px] px-4 bg-white text-black text-[10px] font-semibold tracking-[0.16em] uppercase cursor-pointer"
                    >
                      Confirm Filing
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAccuseId(null)}
                      className="min-h-[36px] px-3 border border-white/30 text-neutral-300 text-[10px] tracking-[0.14em] uppercase cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => setConfirmAccuseId(target.id)}
                    className={`min-h-[36px] px-4 border text-[10px] tracking-[0.16em] uppercase ${
                      ready
                        ? 'border-white/40 text-white hover:bg-white hover:text-black cursor-pointer'
                        : 'border-white/10 text-neutral-600 cursor-not-allowed'
                    }`}
                  >
                    File Accusation
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
