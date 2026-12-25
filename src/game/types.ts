import type { DifficultyMode, PuzzleProgressState } from './puzzleSystem';

export type DistrictId =
  | 'financial'
  | 'residential'
  | 'industrial'
  | 'metro'
  | 'corporate'
  | 'police'
  | 'abandoned'
  | 'underworld'
  | 'black_lab'
  | 'old_city'
  | 'government'
  | 'rooftops';

export type GameMode =
  | 'title'
  | 'playing'
  | 'dialogue'
  | 'dossier'
  | 'keypad'
  | 'paused'
  | 'ending'
  | 'dead';

export type NpcRole =
  | 'citizen'
  | 'police'
  | 'enemy'
  | 'informant'
  | 'executive'
  | 'captain'
  | 'witness'
  | 'broker'
  | 'mireille';

export type NpcState =
  | 'idle'
  | 'patrol'
  | 'converse'
  | 'suspicious'
  | 'pursue'
  | 'combat'
  | 'flee'
  | 'down';

export interface Vec2 {
  x: number;
  z: number;
}

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY?: number;
}

export interface DoorSpec {
  id: string;
  label: string;
  targetDistrict: DistrictId;
  targetSpawn: string;
  x: number;
  z: number;
  rotY: number;
  width?: number;
  height?: number;
  style?: 'arch' | 'double' | 'metro' | 'hatch' | 'elevator' | 'glass';
  requiredItemId?: string;
  keypadCode?: string;
  keypadHint?: string;
  lockedMessage?: string;
}

export interface SpawnPoint {
  x: number;
  z: number;
  yaw: number;
}

export interface ClueSpec {
  id: string;
  title: string;
  subtitle: string;
  district: DistrictId;
  summary: string;
  detail: string;
  grantsItemId?: string;
  x: number;
  z: number;
  height?: number;
  propType: 'datapad' | 'file' | 'reel' | 'badge' | 'vial' | 'keycard' | 'ticket' | 'terminal';
}

export interface PickupSpec {
  id: string;
  type: 'ammo' | 'medstim' | 'item';
  itemId?: string;
  label: string;
  x: number;
  z: number;
  amount?: number;
}

export interface NpcSpec {
  id: string;
  name: string;
  role: NpcRole;
  x: number;
  z: number;
  yaw: number;
  dialogueId?: string;
  patrolPoints?: Vec2[];
  converseWithId?: string;
  hostile?: boolean;
  hp?: number;
  coatStyle?: 'trench' | 'suit' | 'uniform' | 'heavy' | 'civilian' | 'dress';
  hat?: 'none' | 'fedora' | 'cap' | 'visor';
  canFlee?: boolean;
  crouchSensitive?: boolean;
  visionRange?: number;
  visionAngle?: number;
}

export interface DistrictMeta {
  id: DistrictId;
  name: string;
  sector: string;
  atmosphere: 'outdoor_rain' | 'interior_clean' | 'underground' | 'industrial_fog' | 'ruin';
  description: string;
  mapX: number;
  mapY: number;
  connections: DistrictId[];
  ambientType: 'city' | 'metro' | 'interior' | 'industrial';
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'Keycard' | 'Evidence' | 'Medical' | 'Tactical';
  description: string;
  quantity?: number;
}

export interface DialogueChoice {
  id: string;
  label: string;
  nextNodeId?: string;
  requireClueId?: string;
  requireItemId?: string;
  requireFlag?: string;
  requireDeductionId?: string;
  requireMinClues?: number;
  grantClueId?: string;
  grantItemId?: string;
  setFlag?: string;
  completeSideCaseId?: string;
  characterId?: string;
  characterTrustDelta?: number;
  concealClueId?: string;
  destroyClueId?: string;
  deltaIntegrity?: number;
  triggerEnding?: EndingId;
  triggerHostileNpcId?: string;
  hint?: string;
}

export interface DialogueNode {
  id: string;
  speaker: string;
  roleTitle: string;
  text: string;
  choices: DialogueChoice[];
}

export interface DialogueTree {
  id: string;
  startNodeId: string;
  nodes: Record<string, DialogueNode>;
}

export type EndingId =
  | 'truth'
  | 'order'
  | 'ghost'
  | 'ascension'
  | 'betrayal'
  | 'secret_veil';

export interface EndingSpec {
  id: EndingId;
  title: string;
  epigraph: string;
  paragraphs: string[];
  code: string;
}

export interface MissionObjective {
  id: string;
  title: string;
  locationHint: string;
  completed: boolean;
}

export interface SaveState {
  version: number;
  district: DistrictId;
  spawnKey: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  hp: number;
  maxHp: number;
  ammo: number;
  reserveAmmo: number;
  medstims: number;
  collectedClues: string[];
  unlockedDoors: string[];
  inventoryIds: string[];
  flags: string[];
  downedNpcIds: string[];
  collectedPickups: string[];
  integrity: number;
  shotsFired: number;
  takedowns: number;
  elapsedSeconds: number;
  deductions?: string[];
  destroyedClues?: string[];
  concealedClues?: string[];
  characterTrust?: Record<string, number>;
  completedSideCases?: string[];
  puzzleProgress?: PuzzleProgressState;
}

export interface MinimapEntity {
  x: number;
  z: number;
  kind: 'door' | 'clue' | 'npc' | 'enemy' | 'objective';
  label?: string;
}

export interface HudPrompt {
  key: string;
  label: string;
  sublabel?: string;
  kind: 'door' | 'clue' | 'npc' | 'pickup' | 'takedown' | 'locked';
}

export interface HudSnapshot {
  mode: GameMode;
  district: DistrictId;
  districtName: string;
  sector: string;
  hp: number;
  maxHp: number;
  ammo: number;
  magSize: number;
  reserveAmmo: number;
  medstims: number;
  crouching: boolean;
  running: boolean;
  alertLevel: 'clear' | 'caution' | 'alert';
  activePrompt: HudPrompt | null;
  toast: string | null;
  objective: MissionObjective | null;
  cluesCount: number;
  totalClues: number;
  integrity: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  minimapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  minimapEntities: MinimapEntity[];
  visitedDistricts: DistrictId[];
  transitioning: boolean;
  transitionTargetName: string;
  transitionTargetSector: string;
  weatherLabel: string;
  rainIntensity: number;
  sheltered: boolean;
}

export interface GameSettings {
  audioEnabled: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  mouseSensitivity: number;
  touchSensitivity: number;
  moveSensitivity: number;
  joystickMode: 'floating' | 'fixed';
  touchOpacity: number;
  quality: 'high' | 'medium' | 'performance';
  adaptiveQuality: boolean;
  targetFps: 30 | 60;
  subtitles: boolean;
  language: 'en' | 'fr';
  showTouchControls: 'auto' | 'on' | 'off';
  invertY: boolean;
  difficulty: DifficultyMode;
  hintsEnabled: boolean;
}

export type CharacterActionKind =
  | 'none'
  | 'interact'
  | 'investigate'
  | 'door'
  | 'pickup'
  | 'reload';

export type SaveSlotId = 'auto' | 'slot_1' | 'slot_2' | 'slot_3';

export interface SaveSlotSummary {
  slotId: SaveSlotId;
  label: string;
  exists: boolean;
  district?: DistrictId;
  districtName?: string;
  cluesCount?: number;
  elapsedSeconds?: number;
  updatedAt?: number;
  integrity?: number;
  corrupted?: boolean;
}

export interface TouchInputState {
  moveX: number;
  moveZ: number;
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
}
