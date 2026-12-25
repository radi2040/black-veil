import React, { useEffect, useState } from 'react';
import { DialogueChoice, DialogueTree } from '../game/types';

interface DialoguePanelProps {
  tree: DialogueTree;
  collectedClues: Set<string>;
  inventoryIds: Set<string>;
  flags?: Set<string>;
  deductions?: Set<string>;
  onChoose: (choice: DialogueChoice) => void;
  onClose: () => void;
}

export const DialoguePanel: React.FC<DialoguePanelProps> = ({
  tree,
  collectedClues,
  inventoryIds,
  flags = new Set(),
  deductions = new Set(),
  onChoose,
  onClose,
}) => {
  const [nodeId, setNodeId] = useState(tree.startNodeId);

  useEffect(() => {
    setNodeId(tree.startNodeId);
  }, [tree]);

  const node = tree.nodes[nodeId];
  if (!node) return null;

  const availableChoices = node.choices.filter((ch) => {
    if (ch.requireClueId && !collectedClues.has(ch.requireClueId)) return false;
    if (ch.requireItemId && !inventoryIds.has(ch.requireItemId)) return false;
    if (ch.requireFlag && !flags.has(ch.requireFlag)) return false;
    if (ch.requireDeductionId && !deductions.has(ch.requireDeductionId)) return false;
    if (ch.requireMinClues && collectedClues.size < ch.requireMinClues) return false;
    return true;
  });

  const handleSelect = (choice: DialogueChoice) => {
    onChoose(choice);
    if (choice.triggerEnding) return;
    if (choice.nextNodeId && tree.nodes[choice.nextNodeId]) {
      setNodeId(choice.nextNodeId);
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-end pointer-events-auto bg-black/55">
      <div
        className="w-full max-h-[86dvh] overflow-y-auto noir-scroll bg-black/94 border-t border-white/35"
        style={{
          paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
          paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
          paddingTop: '1rem',
          paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        }}
      >
        <div className="max-w-3xl mx-auto">
          <div className="flex items-start justify-between gap-4 mb-1.5">
            <div className="min-w-0">
              <h3 className="font-display text-2xl sm:text-3xl text-white tracking-wide leading-tight truncate">
                {node.speaker}
              </h3>
              <p className="text-[10px] tracking-[0.2em] text-neutral-400 uppercase mt-0.5">
                {node.roleTitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-3 border border-white/30 text-[10px] tracking-[0.18em] text-neutral-300 active:bg-white active:text-black uppercase cursor-pointer shrink-0"
            >
              Leave
            </button>
          </div>

          <p className="text-sm sm:text-lg text-neutral-100 leading-relaxed my-3 border-b border-white/15 pb-3.5 font-display italic">
            “{node.text}”
          </p>

          <div className="flex flex-col gap-2">
            {availableChoices.map((choice, idx) => (
              <button
                key={choice.id}
                type="button"
                onClick={() => handleSelect(choice)}
                className="min-h-[44px] w-full text-left px-3.5 py-2 bg-transparent border border-white/25 text-neutral-100 active:bg-white active:text-black active:border-white transition-colors flex items-center gap-3 text-xs sm:text-sm cursor-pointer"
              >
                <span className="font-mono-tabular text-[11px] opacity-65 w-5 shrink-0">
                  0{idx + 1}
                </span>
                <span className="flex-1">{choice.label}</span>
                {choice.requireDeductionId && (
                  <span className="text-[9px] tracking-[0.14em] uppercase opacity-80 shrink-0">
                    Deduction
                  </span>
                )}
                {!choice.requireDeductionId && choice.requireClueId && (
                  <span className="text-[9px] tracking-[0.14em] uppercase opacity-75 shrink-0">
                    Evidence
                  </span>
                )}
                {!choice.requireDeductionId && !choice.requireClueId && choice.requireFlag && (
                  <span className="text-[9px] tracking-[0.14em] uppercase opacity-70 shrink-0">
                    Memory
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
