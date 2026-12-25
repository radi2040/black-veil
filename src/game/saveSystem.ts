import { DISTRICTS } from './story';
import { makeDefaultPuzzleProgress, PuzzleProgressState } from './puzzleSystem';
import { DistrictId, SaveSlotId, SaveSlotSummary, SaveState } from './types';

export const LEGACY_SAVE_KEY = 'glass_city_noir_save_v1';
const SLOT_PREFIX = 'black_veil_save_slot_';

export const SAVE_SLOT_IDS: SaveSlotId[] = ['auto', 'slot_1', 'slot_2', 'slot_3'];

export const SAVE_SLOT_LABELS: Record<SaveSlotId, string> = {
  auto: 'Auto Checkpoint',
  slot_1: 'Case File 01',
  slot_2: 'Case File 02',
  slot_3: 'Case File 03',
};

interface WrappedSave {
  checksum: string;
  updatedAt: number;
  payload: SaveState;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function slotKey(slotId: SaveSlotId): string {
  return slotId === 'auto' ? LEGACY_SAVE_KEY : `${SLOT_PREFIX}${slotId}`;
}

function backupKey(slotId: SaveSlotId): string {
  return `${slotKey(slotId)}_bak`;
}

function isValidDistrict(id: unknown): id is DistrictId {
  return typeof id === 'string' && Boolean(DISTRICTS[id as DistrictId]);
}

function sanitizeSaveState(raw: unknown): SaveState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<SaveState>;
  if (!isValidDistrict(s.district)) return null;

  const num = (v: unknown, fallback: number, min = -1e6, max = 1e6): number => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
    return Math.min(max, Math.max(min, v));
  };
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

  const trust: Record<string, number> = {};
  if (s.characterTrust && typeof s.characterTrust === 'object') {
    for (const [k, v] of Object.entries(s.characterTrust)) {
      if (typeof v === 'number' && Number.isFinite(v)) trust[k] = v;
    }
  }

  const rawPuzzle = s.puzzleProgress;
  const puzzleProgress: PuzzleProgressState = makeDefaultPuzzleProgress();
  if (rawPuzzle && typeof rawPuzzle === 'object') {
    puzzleProgress.solvedIds = strArr(rawPuzzle.solvedIds);
    puzzleProgress.boardLinks = strArr(rawPuzzle.boardLinks);
    puzzleProgress.verifiedLinks = strArr(rawPuzzle.verifiedLinks);
    puzzleProgress.accusations = strArr(rawPuzzle.accusations);
    puzzleProgress.playerNotes =
      typeof rawPuzzle.playerNotes === 'string'
        ? rawPuzzle.playerNotes.slice(0, 8000)
        : '';
    if (rawPuzzle.hintLevels && typeof rawPuzzle.hintLevels === 'object') {
      for (const [k, v] of Object.entries(rawPuzzle.hintLevels)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          puzzleProgress.hintLevels[k] = Math.max(0, Math.min(3, Math.floor(v)));
        }
      }
    }
  }

  return {
    version: 3,
    district: s.district,
    spawnKey: typeof s.spawnKey === 'string' ? s.spawnKey : 'default',
    playerX: num(s.playerX, 0, -200, 200),
    playerZ: num(s.playerZ, 0, -200, 200),
    playerYaw: num(s.playerYaw, 0, -100, 100),
    hp: num(s.hp, 100, 1, 200),
    maxHp: num(s.maxHp, 100, 50, 200),
    ammo: num(s.ammo, 8, 0, 64),
    reserveAmmo: num(s.reserveAmmo, 24, 0, 500),
    medstims: num(s.medstims, 2, 0, 50),
    collectedClues: strArr(s.collectedClues),
    unlockedDoors: strArr(s.unlockedDoors),
    inventoryIds: strArr(s.inventoryIds),
    flags: strArr(s.flags),
    downedNpcIds: strArr(s.downedNpcIds),
    collectedPickups: strArr(s.collectedPickups),
    integrity: num(s.integrity, 0, -500, 500),
    shotsFired: num(s.shotsFired, 0, 0, 1e6),
    takedowns: num(s.takedowns, 0, 0, 1e5),
    elapsedSeconds: num(s.elapsedSeconds, 0, 0, 1e8),
    deductions: strArr(s.deductions),
    destroyedClues: strArr(s.destroyedClues),
    concealedClues: strArr(s.concealedClues),
    characterTrust: trust,
    completedSideCases: strArr(s.completedSideCases),
    puzzleProgress,
  };
}

function parseEntry(raw: string | null): { state: SaveState; updatedAt: number } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WrappedSave> & Partial<SaveState>;
    // Wrapped v3 envelope with checksum verification
    if (parsed && typeof parsed.checksum === 'string' && parsed.payload) {
      const payloadJson = JSON.stringify(parsed.payload);
      if (fnv1aHex(payloadJson) !== parsed.checksum) {
        return null;
      }
      const clean = sanitizeSaveState(parsed.payload);
      if (!clean) return null;
      return {
        state: clean,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
    // Legacy unwrapped save migration (v1/v2)
    const legacy = sanitizeSaveState(parsed);
    if (!legacy) return null;
    return { state: legacy, updatedAt: Date.now() };
  } catch {
    return null;
  }
}

export function writeSaveSlot(slotId: SaveSlotId, payload: SaveState): boolean {
  try {
    const primaryKey = slotKey(slotId);
    const prevRaw = localStorage.getItem(primaryKey);
    // Preserve previous valid save in backup slot before replacing
    if (prevRaw && parseEntry(prevRaw)) {
      try {
        localStorage.setItem(backupKey(slotId), prevRaw);
      } catch {
        // ignore quota pressure on backup slot
      }
    }

    const sanitized = sanitizeSaveState(payload);
    if (!sanitized) return false;
    const payloadJson = JSON.stringify(sanitized);
    const envelope: WrappedSave = {
      checksum: fnv1aHex(payloadJson),
      updatedAt: Date.now(),
      payload: sanitized,
    };
    const serialized = JSON.stringify(envelope);
    localStorage.setItem(primaryKey, serialized);
    // Immediate read-back verify to guard against silent truncation
    const verified = localStorage.getItem(primaryKey);
    return verified === serialized;
  } catch {
    return false;
  }
}

export function readSaveSlot(slotId: SaveSlotId): { state: SaveState; updatedAt: number; recoveredFromBackup: boolean } | null {
  try {
    const primary = parseEntry(localStorage.getItem(slotKey(slotId)));
    if (primary) {
      return { ...primary, recoveredFromBackup: false };
    }
    // Automatic corruption recovery from backup copy
    const backup = parseEntry(localStorage.getItem(backupKey(slotId)));
    if (backup) {
      return { ...backup, recoveredFromBackup: true };
    }
    return null;
  } catch {
    return null;
  }
}

export function deleteSaveSlot(slotId: SaveSlotId): void {
  try {
    localStorage.removeItem(slotKey(slotId));
    localStorage.removeItem(backupKey(slotId));
  } catch {
    // ignore storage errors
  }
}

export function hasAnySave(): boolean {
  return SAVE_SLOT_IDS.some((id) => Boolean(readSaveSlot(id)));
}

export function getLatestSaveSlot(): SaveSlotId | null {
  let bestSlot: SaveSlotId | null = null;
  let bestTime = -1;
  for (const id of SAVE_SLOT_IDS) {
    const entry = readSaveSlot(id);
    if (entry && entry.updatedAt >= bestTime) {
      bestTime = entry.updatedAt;
      bestSlot = id;
    }
  }
  return bestSlot;
}

export function listSaveSlots(): SaveSlotSummary[] {
  return SAVE_SLOT_IDS.map((slotId) => {
    const rawPrimary = (() => {
      try {
        return localStorage.getItem(slotKey(slotId));
      } catch {
        return null;
      }
    })();
    const entry = readSaveSlot(slotId);
    if (!entry) {
      return {
        slotId,
        label: SAVE_SLOT_LABELS[slotId],
        exists: false,
        corrupted: Boolean(rawPrimary),
      };
    }
    return {
      slotId,
      label: SAVE_SLOT_LABELS[slotId],
      exists: true,
      district: entry.state.district,
      districtName: DISTRICTS[entry.state.district]?.name ?? entry.state.district,
      cluesCount: entry.state.collectedClues.length,
      elapsedSeconds: entry.state.elapsedSeconds,
      updatedAt: entry.updatedAt,
      integrity: entry.state.integrity,
      corrupted: false,
    };
  });
}
