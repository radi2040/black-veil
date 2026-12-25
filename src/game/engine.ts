import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AABB,
  DialogueChoice,
  DialogueTree,
  DistrictId,
  DoorSpec,
  EndingId,
  GameMode,
  GameSettings,
  HudPrompt,
  HudSnapshot,
  MinimapEntity,
  NpcSpec,
  NpcState,
  SaveState,
  TouchInputState,
} from './types';
import {
  CLUE_MAP,
  CLUE_SPECS,
  DIALOGUES,
  DISTRICTS,
  getActiveObjective,
  ITEM_CATALOG,
} from './story';
import { createMonochromeTextures, MonochromeTextureSet } from './textures';
import { NoirAudioEngine } from './audio';
import { MusicCue } from './soundtrack';
import { findSynthesisMatch, SynthesisDeduction } from './blackVeilBible';
import {
  AccusationTarget,
  BOARD_LINK_RULES,
  makeDefaultPuzzleProgress,
  normalizeLinkKey,
  PuzzleProgressState,
  PuzzleSpec,
} from './puzzleSystem';
import {
  buildCharacterRig,
  CharacterRig,
  disposeCharacterRig,
  triggerCharacterAction,
  updateCharacterPose,
} from './models';
import { buildDistrict, BuiltDistrict } from './worldBuilder';
import {
  evaluateWeatherCycle,
  findActiveRainSubZone,
  formatWeatherStatus,
  isPointUnderShelter,
} from './weather';

import {
  deleteSaveSlot,
  getLatestSaveSlot,
  hasAnySave,
  LEGACY_SAVE_KEY,
  listSaveSlots,
  readSaveSlot,
  writeSaveSlot,
} from './saveSystem';
import { SaveSlotId, SaveSlotSummary } from './types';

const SAVE_KEY = LEGACY_SAVE_KEY;
const SETTINGS_KEY = 'glass_city_noir_settings_v1';

// Pre-allocated math helpers (zero GC inside render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _colorDry = new THREE.Color();
const _colorRain = new THREE.Color();
const _dummy = new THREE.Object3D();

interface RuntimeNpc {
  spec: NpcSpec;
  rig: CharacterRig;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  state: NpcState;
  patrolIndex: number;
  suspicion: number;
  fireCooldown: number;
  stateTimer: number;
  speed: number;
  hostile: boolean;
}

interface TracerBeam {
  line: THREE.Line;
  life: number;
}

interface SteamParticle {
  sprite: THREE.Sprite;
  originX: number;
  originY: number;
  originZ: number;
  age: number;
  life: number;
  driftX: number;
  driftZ: number;
}

interface RainLayer {
  lines: THREE.LineSegments;
  positions: Float32Array;
  material: THREE.LineBasicMaterial;
  maxCount: number;
  radius: number;
  heightMin: number;
  heightSpan: number;
  streakLen: number;
  speedBase: number;
  baseOpacity: number;
}

interface RippleData {
  x: number;
  z: number;
  age: number;
  life: number;
  active: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onOpenDialogue: (tree: DialogueTree, npcId: string) => void;
  onOpenKeypad: (door: DoorSpec) => void;
  onTriggerEnding: (ending: EndingId, stats: { clues: number; totalClues: number; integrity: number; shots: number; takedowns: number; seconds: number }) => void;
  onModeChange: (mode: GameMode) => void;
}

export const DEFAULT_SETTINGS: GameSettings = {
  audioEnabled: true,
  masterVolume: 0.65,
  musicVolume: 0.72,
  sfxVolume: 0.85,
  mouseSensitivity: 1.0,
  touchSensitivity: 1.0,
  moveSensitivity: 1.0,
  joystickMode: 'floating',
  touchOpacity: 0.88,
  quality: 'medium',
  adaptiveQuality: true,
  targetFps: 30,
  subtitles: true,
  language: 'en',
  showTouchControls: 'on',
  invertY: false,
  difficulty: 'normal',
  hintsEnabled: true,
};

export function loadSavedSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const difficulty =
      parsed.difficulty === 'hard' || parsed.difficulty === 'expert' ? parsed.difficulty : 'normal';
    const moveSensitivity =
      typeof parsed.moveSensitivity === 'number' && Number.isFinite(parsed.moveSensitivity)
        ? Math.max(0.5, Math.min(1.8, parsed.moveSensitivity))
        : DEFAULT_SETTINGS.moveSensitivity;
    const joystickMode = parsed.joystickMode === 'fixed' ? 'fixed' : 'floating';
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      moveSensitivity,
      joystickMode,
      targetFps: parsed.targetFps === 60 ? 60 : 30,
      language: parsed.language === 'fr' ? 'fr' : 'en',
      difficulty,
      hintsEnabled: typeof parsed.hintsEnabled === 'boolean' ? parsed.hintsEnabled : true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function hasSavedGame(): boolean {
  return hasAnySave();
}

export { listSaveSlots };

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GlassCityEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: MonochromeTextureSet;
  private audio = new NoirAudioEngine();
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  // Game state
  private mode: GameMode = 'title';
  private settings: GameSettings;
  private currentDistrict: BuiltDistrict | null = null;
  private districtId: DistrictId = 'financial';
  private spawnKey = 'default';
  private visitedDistricts = new Set<DistrictId>(['financial']);
  private collectedClues = new Set<string>();
  private unlockedDoors = new Set<string>();
  private inventoryIds = new Set<string>();
  private flags = new Set<string>();
  private downedNpcIds = new Set<string>();
  private collectedPickups = new Set<string>();
  private deductions = new Set<string>();
  private destroyedClues = new Set<string>();
  private concealedClues = new Set<string>();
  private completedSideCases = new Set<string>();
  private characterTrust: Record<string, number> = {
    voss: 0,
    mara: 0,
    kane: 0,
    keller: 0,
    broker: 0,
    leo: 0,
  };
  private puzzleProgress: PuzzleProgressState = makeDefaultPuzzleProgress();

  // Player state
  private playerRig: CharacterRig;
  private playerX = 0;
  private playerZ = 11.5;
  private playerYaw = 0;
  private playerVelX = 0;
  private playerVelZ = 0;
  private playerSpeed = 0;
  private playerAccel = 0;
  private playerTurnRate = 0;
  private crouching = false;
  private running = false;
  private hp = 100;
  private maxHp = 100;
  private ammo = 8;
  private readonly magSize = 8;
  private reserveAmmo = 24;
  private medstims = 2;
  private integrity = 0;
  private shotsFired = 0;
  private takedowns = 0;
  private elapsedSeconds = 0;
  private aimTimer = 0;
  private shootCooldown = 0;
  private footstepAccum = 0;
  private combatCooldown = 0;

  // Camera (independent smooth 360° orbit with spring-arm collision)
  private camYaw = 0;
  private targetCamYaw = 0;
  private camPitch = 0.28;
  private targetCamPitch = 0.28;
  private camDist = 6.0;
  private camCurrentDist = 6.0;
  private cameraShake = 0;
  private isDraggingLook = false;
  private activeLookPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Muzzle flash
  private muzzleLight: THREE.PointLight;
  private muzzleTimer = 0;

  // NPCs, beams, localized weather
  private npcs: RuntimeNpc[] = [];
  private tracers: TracerBeam[] = [];
  private rainLayers: RainLayer[] = [];
  private rippleMesh: THREE.InstancedMesh | null = null;
  private rippleData: RippleData[] = [];
  private mistSprites: THREE.Sprite[] = [];
  private steamParticles: SteamParticle[] = [];
  private weatherIntensity = 0;
  private weatherWetness = 0;
  private weatherAudioLevel = 0;
  private weatherClock = 0;
  private weatherSheltered = false;
  private weatherLabel = 'Overcast';
  private activeMusicCue: MusicCue = 'menu';
  private musicHoldTimer = 0;
  private prevAlertRank = 0;

  // Input
  private keys = new Set<string>();
  private touch: TouchInputState = { moveX: 0, moveZ: 0, lookDeltaX: 0, lookDeltaY: 0, sprint: false };

  // UI feedback
  private activePrompt: HudPrompt | null = null;
  private promptAction: (() => void) | null = null;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private hudEmitAccum = 0;

  // Smooth district transition
  private transitioning = false;
  private transitionTargetName = '';
  private transitionTargetSector = '';
  private transitionTimer: number | null = null;

  // Android lifecycle & adaptive performance state
  private appSuspended = false;
  private contextLost = false;
  private lastRenderTimeMs = 0;
  private avgFrameMs = 16.7;
  private adaptiveDprScale = 1.0;
  private adaptiveCheckAccum = 0;
  private lodFrameCounter = 0;

  // Bound listeners
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onBlurBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private onVisibilityChangeBound: () => void;
  private onPageHideBound: () => void;
  private onUnlockAudioBound: () => void;
  private transitionRafId = 0;
  private pmremEnvTex: THREE.Texture | null = null;
  private loopRunning = false;
  private baseAspectFov = 56;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.settings = loadSavedSettings();
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.applyQualitySettings();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c0c0c);
    this.scene.fog = new THREE.FogExp2(0x121212, 0.02);

    // Zero-dependency studio reflection environment for wet asphalt & monochrome chrome
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnvTex;
    pmrem.dispose();

    const aspect = width / height;
    this.baseAspectFov = aspect < 1.0 ? 74 : aspect < 1.45 ? 64 : 56;
    this.camera = new THREE.PerspectiveCamera(this.baseAspectFov, aspect, 0.15, 220);
    this.textures = createMonochromeTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Protagonist: Inspector Marc Delacroix
    this.playerRig = buildCharacterRig(this.textures, {
      coatStyle: 'trench',
      hat: 'fedora',
      withPistol: true,
      isProtagonist: true,
    });
    this.scene.add(this.playerRig.root);

    this.muzzleLight = new THREE.PointLight(0xffffff, 0, 12, 2);
    this.scene.add(this.muzzleLight);

    this.createRainSystem();
    this.audio.setSettings(
      this.settings.audioEnabled,
      this.settings.masterVolume,
      this.settings.musicVolume,
      this.settings.sfxVolume
    );
    this.audio.setMusicCue('menu', 0);

    // Load initial title backdrop city district
    this.mountDistrict('financial', 'default', true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event bindings
    this.onResizeBound = () => this.handleResize();
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => {
      if (this.activeLookPointerId === null || e.pointerId === this.activeLookPointerId) {
        this.isDraggingLook = false;
        this.activeLookPointerId = null;
      }
    };
    this.onBlurBound = () => this.clearAllInput();
    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.audio.suspend();
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
      this.applyQualitySettings();
      this.renderer.setSize(
        Math.max(1, this.container.clientWidth),
        Math.max(1, this.container.clientHeight)
      );
      this.clock.getDelta();
      if (!this.appSuspended) this.audio.resume();
    };
    this.onVisibilityChangeBound = () => {
      if (document.hidden) this.pauseForBackground();
      else this.resumeFromBackground();
    };
    this.onPageHideBound = () => {
      this.pauseForBackground();
    };
    this.onUnlockAudioBound = () => this.audio.init();

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);
    window.addEventListener('pagehide', this.onPageHideBound);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointerdown', this.onUnlockAudioBound, { once: true });
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);
    canvas.addEventListener('webglcontextlost', this.onContextLostBound);
    canvas.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.emitHud();
    this.clock.start();
    this.lastRenderTimeMs = performance.now();
    this.loopRunning = true;
    this.tick();
  }

  private vibrate(ms: number): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch {
      // ignore devices blocking vibration
    }
  }

  private clearAllInput(): void {
    this.keys.clear();
    this.touch.moveX = 0;
    this.touch.moveZ = 0;
    this.touch.lookDeltaX = 0;
    this.touch.lookDeltaY = 0;
    this.touch.sprint = false;
    this.isDraggingLook = false;
    this.activeLookPointerId = null;
  }

  public pauseForBackground(): void {
    if (this.appSuspended || this.disposed) return;
    this.appSuspended = true;
    this.loopRunning = false;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.clearAllInput();
    if (this.mode === 'playing') {
      this.saveToSlot('auto', false);
    }
    this.audio.suspend();
  }

  public resumeFromBackground(): void {
    if (!this.appSuspended || this.disposed) return;
    this.appSuspended = false;
    this.clock.getDelta();
    this.lastRenderTimeMs = performance.now();
    if (!this.contextLost) {
      this.audio.resume();
    }
    if (!this.loopRunning) {
      this.loopRunning = true;
      this.tick();
    }
  }

  private applyQualitySettings(): void {
    const q = this.settings.quality;
    const baseDpr = q === 'high' ? 2 : q === 'medium' ? 1.5 : 1;
    const scaled = this.settings.adaptiveQuality ? baseDpr * this.adaptiveDprScale : baseDpr;
    const targetDpr = this.isSoftwareGl
      ? 1
      : Math.max(0.65, Math.min(window.devicePixelRatio || 1, scaled));
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && q !== 'performance';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  private createRainSystem(): void {
    // 3 distance-tiered monochrome rain layers (Android-friendly particle counts)
    const layerDefs = [
      { maxCount: 110, radius: 11, heightMin: 12, heightSpan: 6, streakLen: 0.95, speedBase: 25, baseOpacity: 0.56, shade: 0xf4f4f4 },
      { maxCount: 180, radius: 22, heightMin: 14, heightSpan: 7, streakLen: 0.82, speedBase: 20, baseOpacity: 0.36, shade: 0xcfcfcf },
      { maxCount: 110, radius: 34, heightMin: 15, heightSpan: 8, streakLen: 0.72, speedBase: 16, baseOpacity: 0.2, shade: 0x9c9c9c },
    ];

    for (const def of layerDefs) {
      const positions = new Float32Array(def.maxCount * 6);
      for (let i = 0; i < def.maxCount; i++) {
        const x = (Math.random() - 0.5) * def.radius * 2;
        const y = Math.random() * def.heightMin;
        const z = (Math.random() - 0.5) * def.radius * 2;
        positions[i * 6] = x;
        positions[i * 6 + 1] = y;
        positions[i * 6 + 2] = z;
        positions[i * 6 + 3] = x;
        positions[i * 6 + 4] = y - def.streakLen;
        positions[i * 6 + 5] = z;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const material = new THREE.LineBasicMaterial({
        color: def.shade,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const lines = new THREE.LineSegments(geo, material);
      lines.frustumCulled = false;
      lines.visible = false;
      this.scene.add(lines);
      this.rainLayers.push({
        lines,
        positions,
        material,
        maxCount: def.maxCount,
        radius: def.radius,
        heightMin: def.heightMin,
        heightSpan: def.heightSpan,
        streakLen: def.streakLen,
        speedBase: def.speedBase,
        baseOpacity: def.baseOpacity,
      });
    }

    // Ground water droplet splash ripples (single InstancedMesh draw call, zero Z-fighting)
    const maxRipples = 48;
    const ringGeo = new THREE.RingGeometry(0.06, 0.11, 14);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe6e6e6,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const mesh = new THREE.InstancedMesh(ringGeo, ringMat, maxRipples);
    mesh.frustumCulled = false;
    mesh.visible = false;
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < maxRipples; i++) {
      mesh.setMatrixAt(i, _dummy.matrix);
      this.rippleData.push({
        x: 0,
        z: 0,
        age: Math.random() * 0.7,
        life: 0.55 + Math.random() * 0.3,
        active: false,
      });
    }
    mesh.instanceMatrix.needsUpdate = true;
    this.rippleMesh = mesh;
    this.scene.add(mesh);

    // Subtle low-lying monochrome mist sprites drifting over rain-soaked streets
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.steamPuffMap,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(14, 5.5, 1);
      sprite.visible = false;
      this.scene.add(sprite);
      this.mistSprites.push(sprite);
    }
  }

  private clearSteam(): void {
    for (const sp of this.steamParticles) {
      this.scene.remove(sp.sprite);
      sp.sprite.material.dispose();
    }
    this.steamParticles = [];
  }

  private createSteamForDistrict(district: BuiltDistrict): void {
    this.clearSteam();
    for (const em of district.steamEmitters) {
      for (let i = 0; i < 4; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.textures.steamPuffMap,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(mat);
        sprite.position.set(em.x, em.y + Math.random() * 2.5, em.z);
        const sc = 1.6 + Math.random() * 1.4;
        sprite.scale.set(sc, sc, 1);
        this.scene.add(sprite);
        this.steamParticles.push({
          sprite,
          originX: em.x,
          originY: em.y,
          originZ: em.z,
          age: Math.random() * 3.5,
          life: 3.0 + Math.random() * 1.8,
          driftX: (Math.random() - 0.5) * 0.5,
          driftZ: (Math.random() - 0.5) * 0.5,
        });
      }
    }
  }

  private clearNpcs(): void {
    for (const n of this.npcs) {
      this.scene.remove(n.rig.root);
      disposeCharacterRig(n.rig);
    }
    this.npcs = [];
  }

  private clearPendingTransition(): void {
    if (this.transitionTimer !== null) {
      window.clearTimeout(this.transitionTimer);
      this.transitionTimer = null;
    }
    if (this.transitionRafId) {
      cancelAnimationFrame(this.transitionRafId);
      this.transitionRafId = 0;
    }
    this.transitioning = false;
  }

  private mountDistrict(id: DistrictId, spawnKey: string, instant = false): void {
    if (this.currentDistrict) {
      this.scene.remove(this.currentDistrict.group);
      this.currentDistrict.dispose();
      this.currentDistrict = null;
    }
    this.clearNpcs();
    for (const tr of this.tracers) {
      this.scene.remove(tr.line);
      tr.line.geometry.dispose();
      (tr.line.material as THREE.Material).dispose();
    }
    this.tracers = [];

    const built = buildDistrict(
      id,
      this.textures,
      this.collectedClues,
      this.collectedPickups,
      this.unlockedDoors,
      this.inventoryIds
    );
    this.currentDistrict = built;
    this.districtId = id;
    this.spawnKey = spawnKey;
    this.visitedDistricts.add(id);
    this.scene.add(built.group);

    // Safe guaranteed spawn placement (evaluate before weather/shelter checks)
    const sp = built.spawns[spawnKey] ?? built.spawns.default ?? Object.values(built.spawns)[0] ?? { x: 0, z: 0, yaw: 0 };
    this.playerX = sp.x;
    this.playerZ = sp.z;
    this.playerYaw = sp.yaw;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerSpeed = 0;
    this.playerAccel = 0;
    this.playerTurnRate = 0;
    this.camYaw = sp.yaw;
    this.targetCamYaw = sp.yaw;
    this.targetCamPitch = this.camPitch;
    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;

    // Atmosphere, horizon-matched fog & localized weather initialization (reuse color/fog objects)
    const profile = built.weatherProfile;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(built.bgColor);
    } else {
      this.scene.background = new THREE.Color(built.bgColor);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(built.fogColor);
      this.scene.fog.density = built.fogDensity;
    } else {
      this.scene.fog = new THREE.FogExp2(built.fogColor, built.fogDensity);
    }
    this.weatherClock = 0;
    this.weatherSheltered =
      !profile.allowRain || isPointUnderShelter(this.playerX, this.playerZ, built.shelters);

    if (!profile.allowRain) {
      // Strictly zero particles indoors and underground (no rain ever bleeds inside!)
      this.weatherIntensity = 0;
      this.weatherAudioLevel = 0;
      this.weatherWetness = profile.residualWetness;
      for (const layer of this.rainLayers) {
        layer.lines.visible = false;
        layer.material.opacity = 0;
      }
      if (this.rippleMesh) this.rippleMesh.visible = false;
      for (const m of this.mistSprites) m.visible = false;
      this.audio.setRainIntensity(0, true);
    } else if (instant) {
      // Initial boot/load starts at the district's natural weather state
      const initialCycle = evaluateWeatherCycle(profile.cycle, 0);
      const zone =
        built.rainSubZones.length > 0
          ? findActiveRainSubZone(this.playerX, this.playerZ, built.rainSubZones)
          : null;
      const zoneMult = built.rainSubZones.length > 0 ? (zone ? zone.intensityMult : 0) : 1;
      this.weatherIntensity = profile.baseIntensity * initialCycle * zoneMult;
      this.weatherWetness = THREE.MathUtils.lerp(profile.residualWetness, profile.wetnessTarget, this.weatherIntensity);
      this.weatherAudioLevel = this.weatherIntensity * profile.rainAudioGain * (zone ? zone.audioMult : 0.25);
      this.audio.setRainIntensity(this.weatherAudioLevel, this.weatherSheltered);
    } else {
      // Smooth door transition: let wetness blend cleanly without instant particle popping
      this.weatherWetness = THREE.MathUtils.lerp(
        this.weatherWetness,
        THREE.MathUtils.lerp(profile.residualWetness, profile.wetnessTarget, this.weatherIntensity),
        0.35
      );
    }

    if (profile.allowRain) {
      this.seedRainLayers(built);
    }

    this.weatherLabel = formatWeatherStatus(profile, this.weatherIntensity, this.weatherSheltered);
    this.createSteamForDistrict(built);
    this.audio.setAmbientMode(DISTRICTS[id].ambientType);
    this.audio.setDistrictSoundscape(id);

    // Spawn living NPCs
    for (const spec of built.npcSpecs) {
      const rig = buildCharacterRig(this.textures, {
        coatStyle: spec.coatStyle,
        hat: spec.hat,
        withPistol: spec.role === 'enemy' || spec.role === 'police',
        isFemale: spec.role === 'informant',
      });
      rig.root.position.set(spec.x, 0, spec.z);
      rig.root.rotation.y = spec.yaw;
      this.scene.add(rig.root);

      const downed = this.downedNpcIds.has(spec.id);
      const hostile =
        Boolean(spec.hostile) ||
        (this.flags.has('vance_alarmed') && spec.id === 'npc_spire_guard_1');

      this.npcs.push({
        spec,
        rig,
        x: spec.x,
        z: spec.z,
        yaw: spec.yaw,
        hp: spec.hp ?? 65,
        state: downed
          ? 'down'
          : spec.converseWithId
            ? 'converse'
            : spec.patrolPoints && spec.patrolPoints.length > 0
              ? 'patrol'
              : 'idle',
        patrolIndex: 0,
        suspicion: 0,
        fireCooldown: 1.0,
        stateTimer: 0,
        speed: 0,
        hostile,
      });
    }

    this.snapCamera();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.renderer.render(this.scene, this.camera);
  }

  private seedRainLayers(d: BuiltDistrict): void {
    const profile = d.weatherProfile;
    for (const layer of this.rainLayers) {
      const p = layer.positions;
      const slantX = profile.windSlantX * layer.streakLen * 1.4;
      const slantZ = profile.windSlantZ * layer.streakLen * 1.4;
      for (let i = 0; i < layer.maxCount; i++) {
        const idx = i * 6;
        const nx = this.playerX + (Math.random() - 0.5) * layer.radius * 2;
        const nz = this.playerZ + (Math.random() - 0.5) * layer.radius * 2;
        let valid = !isPointUnderShelter(nx, nz, d.shelters);
        if (valid && d.rainSubZones.length > 0) {
          valid = findActiveRainSubZone(nx, nz, d.rainSubZones) !== null;
        }
        if (!valid) {
          p[idx] = nx;
          p[idx + 1] = -2;
          p[idx + 2] = nz;
          p[idx + 3] = nx;
          p[idx + 4] = -2.2;
          p[idx + 5] = nz;
        } else {
          const ny = Math.random() * layer.heightMin;
          p[idx] = nx;
          p[idx + 1] = ny;
          p[idx + 2] = nz;
          p[idx + 3] = nx + slantX;
          p[idx + 4] = ny - layer.streakLen;
          p[idx + 5] = nz + slantZ;
        }
      }
      layer.lines.geometry.attributes.position.needsUpdate = true;
    }
    for (const r of this.rippleData) {
      r.active = false;
      r.age = Math.random() * 0.5;
    }
  }

  private transitionToDistrict(id: DistrictId, spawnKey: string): void {
    if (this.transitioning || this.disposed) return;
    if (!DISTRICTS[id]) return;
    this.vibrate(14);
    this.audio.playDoor();
    this.clearAllInput();
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerSpeed = 0;
    this.transitioning = true;
    this.transitionTargetName = DISTRICTS[id].name;
    this.transitionTargetSector = DISTRICTS[id].sector;
    this.emitHud();

    // Hold transition card while swapping, compiling shaders, and painting two warm frames (zero black flash)
    this.transitionTimer = window.setTimeout(() => {
      this.transitionTimer = null;
      if (this.disposed) return;
      try {
        this.mountDistrict(id, spawnKey, false);
        this.saveGame(false);
      } catch {
        this.transitioning = false;
        this.showToast('Unable to enter sector — retry.');
        this.emitHud();
        return;
      }
      this.transitionRafId = requestAnimationFrame(() => {
        if (this.disposed) return;
        this.renderer.render(this.scene, this.camera);
        this.transitionRafId = requestAnimationFrame(() => {
          this.transitionRafId = 0;
          if (this.disposed) return;
          this.renderer.render(this.scene, this.camera);
          this.transitionTimer = window.setTimeout(() => {
            this.transitionTimer = null;
            if (this.disposed) return;
            this.transitioning = false;
            this.clock.getDelta();
            this.showToast(`Entered ${DISTRICTS[id].name}`);
            this.emitHud();
          }, 140);
        });
      });
    }, 180);
  }

  private snapCamera(): void {
    const desiredDist = this.crouching ? this.camDist * 0.85 : this.camDist;
    const targetY = this.crouching ? 1.15 : 1.55;
    _camTarget.set(this.playerX, targetY, this.playerZ);
    const clearDist = this.computeCameraClearDist(this.playerX, targetY, this.playerZ, this.camYaw, this.camPitch, desiredDist);
    this.camCurrentDist = clearDist;
    const sx = Math.sin(this.camYaw) * Math.cos(this.camPitch) * clearDist;
    const sy = Math.sin(this.camPitch) * clearDist;
    const sz = Math.cos(this.camYaw) * Math.cos(this.camPitch) * clearDist;
    this.camera.position.set(this.playerX + sx, Math.max(0.55, targetY + sy), this.playerZ + sz);
    this.camera.lookAt(_camTarget);
  }

  public startNewGame(): void {
    this.audio.init();
    this.resetProgress();
    this.mode = 'playing';
    this.callbacks.onModeChange(this.mode);
    this.mountDistrict('financial', 'default', true);
    this.showToast('Inspect the monument in Place Vendôme.');
    this.saveGame(false);
    this.emitHud();
  }

  public continueGame(): void {
    this.audio.init();
    const ok = this.loadGame();
    if (!ok) {
      this.startNewGame();
      return;
    }
    this.mode = 'playing';
    this.callbacks.onModeChange(this.mode);
    this.showToast(`Resumed — ${DISTRICTS[this.districtId].name}`);
    this.emitHud();
  }

  public resetProgress(): void {
    this.clearPendingTransition();
    this.visitedDistricts = new Set(['financial']);
    this.collectedClues.clear();
    this.unlockedDoors.clear();
    this.inventoryIds.clear();
    this.flags.clear();
    this.downedNpcIds.clear();
    this.collectedPickups.clear();
    this.deductions.clear();
    this.destroyedClues.clear();
    this.concealedClues.clear();
    this.completedSideCases.clear();
    this.characterTrust = { voss: 0, mara: 0, kane: 0, keller: 0, broker: 0, leo: 0 };
    this.puzzleProgress = makeDefaultPuzzleProgress();
    this.hp = 100;
    this.maxHp = 100;
    this.ammo = this.magSize;
    this.reserveAmmo = 24;
    this.medstims = 2;
    this.integrity = 0;
    this.shotsFired = 0;
    this.takedowns = 0;
    this.elapsedSeconds = 0;
    this.crouching = false;
    this.running = false;
    this.aimTimer = 0;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerSpeed = 0;
    this.playerAccel = 0;
    this.playerTurnRate = 0;
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.clearAllInput();
    this.callbacks.onModeChange(mode);
    this.emitHud();
  }

  public fastTravel(id: DistrictId): void {
    if (!this.visitedDistricts.has(id) && id !== 'financial') {
      this.showToast('Explore that sector on foot first.');
      return;
    }
    this.setMode('playing');
    const targetSpawn = this.getDefaultSpawnFor(id);
    this.transitionToDistrict(id, targetSpawn);
  }

  private getDefaultSpawnFor(id: DistrictId): string {
    const built = this.currentDistrict;
    void built;
    const map: Record<DistrictId, string> = {
      financial: 'default',
      corporate: 'from_financial',
      police: 'from_financial',
      residential: 'from_financial',
      abandoned: 'from_residential',
      metro: 'from_financial',
      industrial: 'from_metro',
      underworld: 'from_industrial',
      black_lab: 'from_industrial',
      old_city: 'from_financial',
      government: 'from_financial',
      rooftops: 'from_residential',
    };
    return map[id];
  }

  public updateSettings(next: GameSettings): void {
    this.settings = next;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    this.audio.setSettings(
      next.audioEnabled,
      next.masterVolume,
      next.musicVolume,
      next.sfxVolume
    );
    this.applyQualitySettings();
    this.emitHud();
  }

  private isTouchControlsActive(): boolean {
    if (this.settings.showTouchControls === 'on') return true;
    if (this.settings.showTouchControls === 'off') return false;
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }

  public setTouchInput(state: Partial<TouchInputState>): void {
    if (state.moveX !== undefined) this.touch.moveX = THREE.MathUtils.clamp(state.moveX, -1, 1);
    if (state.moveZ !== undefined) this.touch.moveZ = THREE.MathUtils.clamp(state.moveZ, -1, 1);
    if (state.sprint !== undefined) this.touch.sprint = state.sprint;

    const sens = this.settings.touchSensitivity ?? 1.0;
    const minDim = Math.max(320, Math.min(this.container.clientWidth || 640, this.container.clientHeight || 360));
    const yawScale = (Math.PI * 1.12 / minDim) * sens;
    const pitchScale = (Math.PI * 0.62 / minDim) * sens;

    if (state.lookDeltaX) {
      this.targetCamYaw -= state.lookDeltaX * yawScale;
    }
    if (state.lookDeltaY) {
      const sign = this.settings.invertY ? -1 : 1;
      this.targetCamPitch = THREE.MathUtils.clamp(
        this.targetCamPitch + state.lookDeltaY * pitchScale * sign,
        -0.08,
        1.12
      );
    }
  }

  public toggleCrouch(): void {
    if (this.mode !== 'playing') return;
    this.crouching = !this.crouching;
    this.emitHud();
  }

  public useMedstim(): void {
    if (this.mode !== 'playing') return;
    if (this.medstims <= 0) {
      this.showToast('No Med-Stims remaining.');
      return;
    }
    if (this.hp >= this.maxHp) {
      this.showToast('Health is already full.');
      return;
    }
    this.medstims -= 1;
    this.hp = Math.min(this.maxHp, this.hp + 45);
    triggerCharacterAction(this.playerRig, 'interact', 0.45);
    this.audio.playBeep(520, 0.14);
    this.showToast('Med-Stim injected (+45 HP).');
    this.emitHud();
  }

  public reload(): void {
    if (this.mode !== 'playing') return;
    if (this.ammo >= this.magSize || this.reserveAmmo <= 0) return;
    const needed = this.magSize - this.ammo;
    const load = Math.min(needed, this.reserveAmmo);
    this.ammo += load;
    this.reserveAmmo -= load;
    triggerCharacterAction(this.playerRig, 'reload', 0.62);
    this.audio.playBeep(320, 0.08);
    this.showToast('Magazine reloaded.');
    this.emitHud();
  }

  public interact(): void {
    if (this.mode !== 'playing') return;
    this.audio.init();
    if (this.promptAction) {
      this.promptAction();
    }
  }

  public fireWeapon(): void {
    if (this.mode !== 'playing' || this.shootCooldown > 0) return;
    this.audio.init();
    if (this.ammo <= 0) {
      this.reload();
      return;
    }
    this.ammo -= 1;
    this.shotsFired += 1;
    this.shootCooldown = 0.34;
    this.aimTimer = 1.6;
    this.cameraShake = 0.14;
    this.vibrate(24);
    this.audio.playGunshot(true);

    // Direction from player toward camera forward on XZ plane, with subtle auto-aim assist inside cone for crisp feel
    const forwardX = -Math.sin(this.camYaw);
    const forwardZ = -Math.cos(this.camYaw);
    this.playerYaw = Math.atan2(forwardX, forwardZ);

    let targetNpc: RuntimeNpc | null = null;
    let bestScore = Infinity;
    for (const n of this.npcs) {
      if (n.state === 'down') continue;
      if (!n.hostile && n.spec.role !== 'enemy') continue;
      const dx = n.x - this.playerX;
      const dz = n.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 18) continue;
      const dot = (dx * forwardX + dz * forwardZ) / Math.max(0.001, dist);
      if (dot > 0.78 && dist < bestScore) {
        bestScore = dist;
        targetNpc = n;
      }
    }

    const start = new THREE.Vector3(this.playerX, this.crouching ? 1.1 : 1.38, this.playerZ);
    const end = targetNpc
      ? new THREE.Vector3(targetNpc.x, 1.25, targetNpc.z)
      : new THREE.Vector3(this.playerX + forwardX * 16, 1.3, this.playerZ + forwardZ * 16);

    this.spawnTracer(start, end);
    this.muzzleLight.position.copy(start);
    this.muzzleLight.intensity = 18;
    this.muzzleTimer = 0.06;

    // Alert nearby citizens to flee & enemies to investigate!
    for (const n of this.npcs) {
      if (n.state === 'down') continue;
      const d = Math.hypot(n.x - this.playerX, n.z - this.playerZ);
      if (d < 16) {
        if (n.spec.role === 'citizen' || n.spec.canFlee) {
          n.state = 'flee';
          n.stateTimer = 6;
        } else if (n.hostile) {
          n.state = 'pursue';
          n.suspicion = 1;
        }
      }
    }

    if (targetNpc) {
      targetNpc.hp -= 35;
      targetNpc.hostile = true;
      targetNpc.state = targetNpc.hp <= 0 ? 'down' : 'combat';
      if (targetNpc.hp <= 0) {
        this.downedNpcIds.add(targetNpc.spec.id);
        this.showToast(`${targetNpc.spec.name} neutralized.`);
        this.saveGame(false);
      } else {
        this.showToast(`Hit ${targetNpc.spec.name}`);
      }
    }
    this.emitHud();
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.12 });
  }

  public synthesizeClues(clueIdA: string, clueIdB: string): SynthesisDeduction | null {
    if (!this.collectedClues.has(clueIdA) || !this.collectedClues.has(clueIdB)) {
      this.audio.playBeep(200, 0.14);
      return null;
    }
    const match = findSynthesisMatch(clueIdA, clueIdB);
    if (!match) {
      this.audio.playBeep(190, 0.14);
      this.showToast('No direct contradiction found between those files.');
      return null;
    }
    if (!this.deductions.has(match.id)) {
      this.deductions.add(match.id);
      this.flags.add(match.unlocksFlag);
      this.audio.playMilestoneSwell();
      this.showToast(`Deduction Unlocked: ${match.title}`);
      this.saveGame(false);
      this.emitHud();
    }
    return match;
  }

  public getPuzzleProgress(): PuzzleProgressState {
    return {
      solvedIds: [...this.puzzleProgress.solvedIds],
      hintLevels: { ...this.puzzleProgress.hintLevels },
      boardLinks: [...this.puzzleProgress.boardLinks],
      verifiedLinks: [...this.puzzleProgress.verifiedLinks],
      playerNotes: this.puzzleProgress.playerNotes,
      accusations: [...this.puzzleProgress.accusations],
    };
  }

  public markPuzzleSolved(puzzle: PuzzleSpec): void {
    if (!this.puzzleProgress.solvedIds.includes(puzzle.id)) {
      this.puzzleProgress.solvedIds.push(puzzle.id);
      this.flags.add(puzzle.rewardFlag);
      if (puzzle.integrityDelta) {
        this.integrity += puzzle.integrityDelta;
      }
      if (puzzle.trustCharacterId && puzzle.trustDelta) {
        this.characterTrust[puzzle.trustCharacterId] =
          (this.characterTrust[puzzle.trustCharacterId] ?? 0) + puzzle.trustDelta;
      }
      this.audio.playClueChime();
      this.showToast(`Solved ${puzzle.code}: ${puzzle.title}`);
      this.saveGame(false);
      this.emitHud();
    }
  }

  public revealPuzzleHint(puzzleId: string, level: number): void {
    const prev = this.puzzleProgress.hintLevels[puzzleId] ?? 0;
    const clamped = Math.max(prev, Math.min(3, Math.floor(level)));
    if (clamped !== prev) {
      this.puzzleProgress.hintLevels[puzzleId] = clamped;
      this.saveGame(false);
    }
  }

  public toggleBoardLink(nodeA: string, nodeB: string): void {
    if (nodeA === nodeB) return;
    const key = normalizeLinkKey(nodeA, nodeB);
    const idx = this.puzzleProgress.boardLinks.indexOf(key);
    if (idx >= 0) {
      this.puzzleProgress.boardLinks.splice(idx, 1);
      const vIdx = this.puzzleProgress.verifiedLinks.indexOf(key);
      if (vIdx >= 0) this.puzzleProgress.verifiedLinks.splice(vIdx, 1);
    } else {
      this.puzzleProgress.boardLinks.push(key);
    }
    this.audio.playBeep(420, 0.05);
    this.saveGame(false);
  }

  public verifyBoardLinks(): { matchedCount: number; newlyVerified: number } {
    const ruleSet = new Set(BOARD_LINK_RULES.map((r) => normalizeLinkKey(r.a, r.b)));
    let matchedCount = 0;
    let newlyVerified = 0;
    for (const link of this.puzzleProgress.boardLinks) {
      if (ruleSet.has(link)) {
        matchedCount += 1;
        if (!this.puzzleProgress.verifiedLinks.includes(link)) {
          this.puzzleProgress.verifiedLinks.push(link);
          newlyVerified += 1;
        }
      }
    }
    if (newlyVerified > 0) {
      this.integrity += 1;
      this.audio.playMilestoneSwell();
      this.showToast(`${newlyVerified} conspiracy link${newlyVerified > 1 ? 's' : ''} confirmed.`);
    } else if (matchedCount > 0) {
      this.audio.playBeep(520, 0.09);
      this.showToast(`${matchedCount} confirmed connection${matchedCount > 1 ? 's' : ''}; keep probing.`);
    } else {
      this.audio.playBeep(190, 0.14);
      this.showToast('No confirmed matches among linked threads.');
    }
    this.saveGame(false);
    this.emitHud();
    return { matchedCount, newlyVerified };
  }

  public setPlayerNotes(notes: string): void {
    this.puzzleProgress.playerNotes = notes.slice(0, 8000);
    this.saveGame(false);
  }

  public accuseSuspect(target: AccusationTarget): boolean {
    if (this.puzzleProgress.accusations.includes(target.id)) return false;
    this.puzzleProgress.accusations.push(target.id);
    this.flags.add(target.flag);
    this.integrity += target.integrityDelta;
    for (const [charId, delta] of Object.entries(target.trustDeltas)) {
      this.characterTrust[charId] = (this.characterTrust[charId] ?? 0) + delta;
    }
    if (target.isTrueConspirator) {
      this.audio.playMilestoneSwell();
      this.showToast(`Formal accusation filed: ${target.name}.`);
    } else {
      this.audio.playBeep(170, 0.28);
      this.showToast(`Wrong accusation: ${target.name}. Trust damaged!`);
    }
    this.saveGame(false);
    this.emitHud();
    return true;
  }

  public applyDialogueChoice(choice: DialogueChoice): void {
    if (choice.deltaIntegrity) {
      this.integrity += choice.deltaIntegrity;
    }
    if (choice.setFlag) {
      this.flags.add(choice.setFlag);
    }
    if (choice.completeSideCaseId) {
      this.completedSideCases.add(choice.completeSideCaseId);
    }
    if (choice.characterId && choice.characterTrustDelta) {
      this.characterTrust[choice.characterId] =
        (this.characterTrust[choice.characterId] ?? 0) + choice.characterTrustDelta;
    }
    if (choice.concealClueId) {
      this.concealedClues.add(choice.concealClueId);
    }
    if (choice.destroyClueId) {
      this.destroyedClues.add(choice.destroyClueId);
      this.collectedClues.delete(choice.destroyClueId);
    }
    if (choice.grantClueId) {
      this.collectClue(choice.grantClueId);
    }
    if (choice.grantItemId && !this.inventoryIds.has(choice.grantItemId)) {
      this.inventoryIds.add(choice.grantItemId);
      const item = ITEM_CATALOG[choice.grantItemId];
      this.audio.playClueChime();
      this.showToast(`Acquired: ${item?.name ?? choice.grantItemId}`);
    }
    if (choice.triggerHostileNpcId) {
      const target = this.npcs.find((n) => n.spec.id === choice.triggerHostileNpcId);
      if (target) {
        target.hostile = true;
        target.state = 'pursue';
        target.suspicion = 1;
        this.showToast('Security alerted!');
      }
    }
    if (choice.triggerEnding) {
      this.flags.add('ending_reached');
      this.mode = 'ending';
      this.callbacks.onModeChange('ending');
      this.callbacks.onTriggerEnding(choice.triggerEnding, {
        clues: this.collectedClues.size,
        totalClues: CLUE_SPECS.length,
        integrity: this.integrity,
        shots: this.shotsFired,
        takedowns: this.takedowns,
        seconds: this.elapsedSeconds,
      });
      this.emitHud();
      return;
    }
    this.saveGame(false);
    this.emitHud();
  }

  public submitKeypadCode(doorId: string, entered: string): boolean {
    const door = this.currentDistrict?.doors.find((d) => d.id === doorId);
    if (!door) return false;
    if (door.keypadCode === entered) {
      this.unlockedDoors.add(door.id);
      this.audio.playClueChime();
      this.showToast(`${door.label} unlocked.`);
      this.setMode('playing');
      this.transitionToDistrict(door.targetDistrict, door.targetSpawn);
      return true;
    }
    this.audio.playBeep(180, 0.2);
    return false;
  }

  private collectClue(clueId: string): void {
    if (this.collectedClues.has(clueId)) return;
    const clue = CLUE_MAP[clueId];
    if (!clue) return;
    this.collectedClues.add(clueId);
    if (clue.grantsItemId) {
      this.inventoryIds.add(clue.grantsItemId);
    }
    const mesh = this.currentDistrict?.clueMeshes.get(clueId);
    if (mesh) {
      this.currentDistrict!.group.remove(mesh);
      this.currentDistrict!.clueMeshes.delete(clueId);
    }
    triggerCharacterAction(this.playerRig, 'investigate', 0.65);
    this.audio.playClueChime();
    this.showToast(`Evidence Logged: ${clue.title}`);
    this.saveGame(false);
    this.emitHud();
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 3.2;
  }

  public getCaseData() {
    return {
      collectedClues: Array.from(this.collectedClues),
      inventoryIds: Array.from(this.inventoryIds),
      visitedDistricts: Array.from(this.visitedDistricts),
      unlockedDoors: Array.from(this.unlockedDoors),
      flags: Array.from(this.flags),
      deductions: Array.from(this.deductions),
      destroyedClues: Array.from(this.destroyedClues),
      concealedClues: Array.from(this.concealedClues),
      completedSideCases: Array.from(this.completedSideCases),
      characterTrust: { ...this.characterTrust },
      medstims: this.medstims,
      ammo: this.ammo,
      reserveAmmo: this.reserveAmmo,
      integrity: this.integrity,
      district: this.districtId,
      puzzleProgress: this.getPuzzleProgress(),
    };
  }

  private buildSavePayload(): SaveState {
    return {
      version: 3,
      district: this.districtId,
      spawnKey: this.spawnKey,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      hp: this.hp,
      maxHp: this.maxHp,
      ammo: this.ammo,
      reserveAmmo: this.reserveAmmo,
      medstims: this.medstims,
      collectedClues: Array.from(this.collectedClues),
      unlockedDoors: Array.from(this.unlockedDoors),
      inventoryIds: Array.from(this.inventoryIds),
      flags: Array.from(this.flags),
      downedNpcIds: Array.from(this.downedNpcIds),
      collectedPickups: Array.from(this.collectedPickups),
      integrity: this.integrity,
      shotsFired: this.shotsFired,
      takedowns: this.takedowns,
      elapsedSeconds: this.elapsedSeconds,
      deductions: Array.from(this.deductions),
      destroyedClues: Array.from(this.destroyedClues),
      concealedClues: Array.from(this.concealedClues),
      characterTrust: { ...this.characterTrust },
      completedSideCases: Array.from(this.completedSideCases),
      puzzleProgress: this.getPuzzleProgress(),
    };
  }

  public listSaveSlots(): SaveSlotSummary[] {
    return listSaveSlots();
  }

  public saveToSlot(slotId: SaveSlotId, notify = true): boolean {
    const ok = writeSaveSlot(slotId, this.buildSavePayload());
    if (notify) {
      this.showToast(ok ? `Saved to ${slotId === 'auto' ? 'Auto Checkpoint' : slotId.replace('_', ' ').toUpperCase()}.` : 'Save failed — storage unavailable.');
    }
    return ok;
  }

  public deleteSlot(slotId: SaveSlotId): void {
    deleteSaveSlot(slotId);
    this.showToast('Save file removed.');
  }

  public loadFromSlot(slotId: SaveSlotId): boolean {
    const entry = readSaveSlot(slotId);
    if (!entry) return false;
    const s = entry.state;
    this.collectedClues = new Set(s.collectedClues || []);
    this.unlockedDoors = new Set(s.unlockedDoors || []);
    this.inventoryIds = new Set(s.inventoryIds || []);
    this.flags = new Set(s.flags || []);
    this.downedNpcIds = new Set(s.downedNpcIds || []);
    this.collectedPickups = new Set(s.collectedPickups || []);
    this.deductions = new Set(s.deductions || []);
    this.destroyedClues = new Set(s.destroyedClues || []);
    this.concealedClues = new Set(s.concealedClues || []);
    this.completedSideCases = new Set(s.completedSideCases || []);
    this.characterTrust = {
      voss: 0,
      mara: 0,
      kane: 0,
      keller: 0,
      broker: 0,
      leo: 0,
      ...(s.characterTrust || {}),
    };
    this.puzzleProgress = s.puzzleProgress
      ? {
          solvedIds: [...(s.puzzleProgress.solvedIds || [])],
          hintLevels: { ...(s.puzzleProgress.hintLevels || {}) },
          boardLinks: [...(s.puzzleProgress.boardLinks || [])],
          verifiedLinks: [...(s.puzzleProgress.verifiedLinks || [])],
          playerNotes: s.puzzleProgress.playerNotes || '',
          accusations: [...(s.puzzleProgress.accusations || [])],
        }
      : makeDefaultPuzzleProgress();
    this.hp = Math.max(25, s.hp ?? 100);
    this.maxHp = s.maxHp ?? 100;
    this.ammo = s.ammo ?? this.magSize;
    this.reserveAmmo = s.reserveAmmo ?? 24;
    this.medstims = s.medstims ?? 2;
    this.integrity = s.integrity ?? 0;
    this.shotsFired = s.shotsFired ?? 0;
    this.takedowns = s.takedowns ?? 0;
    this.elapsedSeconds = s.elapsedSeconds ?? 0;

    const distId: DistrictId = DISTRICTS[s.district] ? s.district : 'financial';
    this.mountDistrict(distId, s.spawnKey || 'default', true);
    if (typeof s.playerX === 'number' && typeof s.playerZ === 'number') {
      this.playerX = s.playerX;
      this.playerZ = s.playerZ;
      this.playerYaw = s.playerYaw ?? 0;
      this.camYaw = this.playerYaw;
      this.targetCamYaw = this.playerYaw;
      this.targetCamPitch = this.camPitch;
      this.resolveCollisions();
    }
    this.snapCamera();
    if (entry.recoveredFromBackup) {
      this.showToast('Recovered save from backup copy.');
    }
    return true;
  }

  public saveGame(notify = true): void {
    this.saveToSlot('auto', notify);
  }

  public loadGame(): boolean {
    const latest = getLatestSaveSlot() ?? 'auto';
    return this.loadFromSlot(latest);
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.baseAspectFov = aspect < 1.0 ? 74 : aspect < 1.45 ? 64 : aspect > 2.15 ? 54 : 56;
    this.camera.aspect = aspect;
    this.camera.fov = this.baseAspectFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyQualitySettings();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.repeat) return;
    this.keys.add(e.code);

    if (this.mode === 'title') {
      this.audio.init();
      if (e.code === 'Enter' || e.code === 'Space') {
        this.startNewGame();
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.mode === 'playing') this.setMode('paused');
      else if (this.mode === 'paused' || this.mode === 'dossier' || this.mode === 'keypad') this.setMode('playing');
      return;
    }

    if (this.mode === 'playing') {
      if (e.code === 'KeyC' || e.code === 'ControlLeft') this.toggleCrouch();
      if (e.code === 'KeyE' || e.code === 'Space') this.interact();
      if (e.code === 'KeyF') this.fireWeapon();
      if (e.code === 'KeyR') this.reload();
      if (e.code === 'KeyQ') this.useMedstim();
      if (e.code === 'Tab' || e.code === 'KeyI' || e.code === 'KeyM') {
        e.preventDefault();
        this.setMode('dossier');
      }
    } else if (this.mode === 'dossier') {
      if (e.code === 'Tab' || e.code === 'KeyI' || e.code === 'KeyM') {
        e.preventDefault();
        this.setMode('playing');
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handlePointerDown(e: PointerEvent): void {
    this.audio.init();
    if (this.mode !== 'playing') return;
    // Prevent touch joystick / stray lower-left taps from ever grabbing the camera
    if (e.pointerType === 'touch' && this.isTouchControlsActive()) return;
    if (this.activeLookPointerId !== null) return;
    this.activeLookPointerId = e.pointerId;
    this.isDraggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.isDraggingLook || this.mode !== 'playing') return;
    if (this.activeLookPointerId !== null && e.pointerId !== this.activeLookPointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.targetCamYaw -= dx * 0.0052 * this.settings.mouseSensitivity;
    const sign = this.settings.invertY ? -1 : 1;
    this.targetCamPitch = THREE.MathUtils.clamp(
      this.targetCamPitch + dy * 0.004 * sign * this.settings.mouseSensitivity,
      -0.08,
      1.12
    );
  }

  private normalizeAngleDelta(delta: number): number {
    let d = delta;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  private resolveCollisions(): void {
    const d = this.currentDistrict;
    if (!d) return;
    const r = 0.39;
    // 3-iteration depenetration guarantees smooth sliding at multi-wall corners and narrow doorways
    for (let iter = 0; iter < 3; iter++) {
      this.playerX = THREE.MathUtils.clamp(this.playerX, d.bounds.minX + r, d.bounds.maxX - r);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ, d.bounds.minZ + r, d.bounds.maxZ - r);
      for (const c of d.colliders) {
        this.pushOutAABB(c, r);
      }
    }
  }

  private pushOutAABB(c: AABB, r: number): void {
    const closestX = Math.max(c.minX, Math.min(this.playerX, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(this.playerZ, c.maxZ));
    const dx = this.playerX - closestX;
    const dz = this.playerZ - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < r * r) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = r - dist;
        this.playerX += (dx / dist) * push;
        this.playerZ += (dz / dist) * push;
      } else {
        // Inside box: push along shallowest axis
        const px1 = Math.abs(this.playerX - c.minX);
        const px2 = Math.abs(c.maxX - this.playerX);
        const pz1 = Math.abs(this.playerZ - c.minZ);
        const pz2 = Math.abs(c.maxZ - this.playerZ);
        const m = Math.min(px1, px2, pz1, pz2);
        if (m === px1) this.playerX = c.minX - r;
        else if (m === px2) this.playerX = c.maxX + r;
        else if (m === pz1) this.playerZ = c.minZ - r;
        else this.playerZ = c.maxZ + r;
      }
    }
  }

  private updatePlayer(dt: number, elapsed: number): void {
    // Combine analog floating joystick + digital keyboard input
    let moveRight = this.touch.moveX;
    let moveForward = -this.touch.moveZ;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    // True circular normalization so diagonals never exceed full speed and partial stick tilts stay smooth
    let inputMag = Math.hypot(moveRight, moveForward);
    if (inputMag > 1) {
      moveRight /= inputMag;
      moveForward /= inputMag;
      inputMag = 1;
    }

    const hasInput = inputMag > 0.02;
    const moveSens = Math.max(0.5, Math.min(1.8, this.settings.moveSensitivity ?? 1.0));
    const wantsSprint =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.touch.sprint;

    // Smooth analog walk/run curve scaled by player's movement sensitivity preference
    const analogScale = hasInput ? THREE.MathUtils.clamp(Math.pow(inputMag, 1.08) * (0.85 + 0.15 * moveSens), 0, 1.15) : 0;
    const walkMax = 4.25 * (0.82 + 0.18 * moveSens);
    const runMax = 6.95 * (0.88 + 0.12 * moveSens);
    const crouchMax = 2.45 * (0.85 + 0.15 * moveSens);

    this.running = hasInput && wantsSprint && !this.crouching && inputMag > 0.35;
    const targetSpeed = hasInput
      ? (this.crouching ? crouchMax : this.running ? runMax : walkMax) * Math.min(1, analogScale)
      : 0;

    // Camera-relative world movement direction (uses smoothed camYaw so camera never fights input)
    let targetVelX = 0;
    let targetVelZ = 0;
    let inputDirX = 0;
    let inputDirZ = 0;

    if (hasInput) {
      const dirX = moveRight / inputMag;
      const dirF = moveForward / inputMag;
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      inputDirX = -sinY * dirF + cosY * dirX;
      inputDirZ = -cosY * dirF - sinY * dirX;
      targetVelX = inputDirX * targetSpeed;
      targetVelZ = inputDirZ * targetSpeed;
    }

    // Momentum-preserving acceleration / snappy direction reversal / smooth deceleration stop
    const prevSpeed = this.playerSpeed;
    let dampRate = hasInput ? 16 : 14;
    if (hasInput && prevSpeed > 0.5) {
      const velDot = (this.playerVelX * inputDirX + this.playerVelZ * inputDirZ) / prevSpeed;
      if (velDot < 0) dampRate = 22; // crisp pivot stop when reversing 180°
    }

    this.playerVelX = THREE.MathUtils.damp(this.playerVelX, targetVelX, dampRate, dt);
    this.playerVelZ = THREE.MathUtils.damp(this.playerVelZ, targetVelZ, dampRate, dt);

    // Zero out micro-velocity drift at rest
    this.playerSpeed = Math.hypot(this.playerVelX, this.playerVelZ);
    if (!hasInput && this.playerSpeed < 0.04) {
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this.playerSpeed = 0;
    }
    this.playerAccel = (this.playerSpeed - prevSpeed) / Math.max(0.001, dt);

    // Apply substepped velocity so the character slides cleanly around corners and never tunnels
    if (this.playerSpeed > 0.001) {
      const totalMove = this.playerSpeed * dt;
      const steps = totalMove > 0.14 ? Math.min(4, Math.ceil(totalMove / 0.14)) : 1;
      const stepDt = dt / steps;
      const prevX = this.playerX;
      const prevZ = this.playerZ;
      for (let s = 0; s < steps; s++) {
        this.playerX += this.playerVelX * stepDt;
        this.playerZ += this.playerVelZ * stepDt;
        this.resolveCollisions();
      }
      // Dampen velocity along blocked normal when rubbing directly against a wall
      const movedX = (this.playerX - prevX) / Math.max(0.0001, dt);
      const movedZ = (this.playerZ - prevZ) / Math.max(0.0001, dt);
      const actualSpeed = Math.hypot(movedX, movedZ);
      if (actualSpeed < this.playerSpeed * 0.55) {
        this.playerSpeed = actualSpeed;
      }

      this.footstepAccum += actualSpeed * dt;
      const stepDist = this.crouching ? 1.45 : this.running ? 2.05 : 1.65;
      if (this.footstepAccum >= stepDist && this.currentDistrict && actualSpeed > 0.45) {
        this.footstepAccum = 0;
        this.audio.playFootstep(this.currentDistrict.surface, this.crouching);
      }
    }

    // Smooth frame-rate independent 360-degree character rotation facing intended direction
    const prevYaw = this.playerYaw;
    if (this.aimTimer > 0) {
      // Gently align body forward when aiming/shooting
      const aimYaw = Math.atan2(-Math.sin(this.camYaw), -Math.cos(this.camYaw));
      const delta = this.normalizeAngleDelta(aimYaw - this.playerYaw);
      this.playerYaw += delta * (1 - Math.exp(-16 * dt));
    } else if (hasInput) {
      const desiredYaw = Math.atan2(inputDirX, inputDirZ);
      const delta = this.normalizeAngleDelta(desiredYaw - this.playerYaw);
      // Faster initial turn when changing sharply, buttery finish approaching target angle
      const turnGain = Math.abs(delta) > 1.6 ? 15.5 : 12.5;
      this.playerYaw += delta * (1 - Math.exp(-turnGain * dt));
    }
    // Keep yaw wrapped cleanly in [-PI, PI] for floating-point precision
    this.playerYaw = this.normalizeAngleDelta(this.playerYaw);
    this.playerTurnRate = this.normalizeAngleDelta(this.playerYaw - prevYaw) / Math.max(0.001, dt);

    // Subtle head glance toward camera look direction when idling or walking
    const camForwardYaw = Math.atan2(-Math.sin(this.camYaw), -Math.cos(this.camYaw));
    const lookOffset = this.normalizeAngleDelta(camForwardYaw - this.playerYaw);

    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;
    updateCharacterPose(
      this.playerRig,
      elapsed,
      this.playerSpeed,
      this.crouching,
      this.aimTimer > 0,
      false,
      dt,
      this.playerTurnRate,
      this.playerAccel,
      lookOffset
    );

    if (this.aimTimer > 0) this.aimTimer -= dt;
    if (this.shootCooldown > 0) this.shootCooldown -= dt;

    // Gentle HP recovery outside combat
    if (this.combatCooldown > 0) this.combatCooldown -= dt;
    else if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 2.2);
  }

  private updateNpcs(dt: number, elapsed: number): void {
    const distObj = this.currentDistrict;
    if (!distObj) return;

    for (const n of this.npcs) {
      if (n.state === 'down') {
        updateCharacterPose(n.rig, elapsed, 0, false, false, true);
        if (n.rig.alertMarker) n.rig.alertMarker.visible = false;
        continue;
      }

      const dxP = this.playerX - n.x;
      const dzP = this.playerZ - n.z;
      const distP = Math.hypot(dxP, dzP);

      // Stealth vision detection for hostile NPCs
      if (n.hostile && n.state !== 'combat' && n.state !== 'pursue') {
        const range = (n.spec.visionRange ?? 10) * (this.crouching ? 0.56 : 1.0);
        if (distP < range) {
          const forwardX = Math.sin(n.yaw);
          const forwardZ = Math.cos(n.yaw);
          const dot = (dxP * forwardX + dzP * forwardZ) / Math.max(0.001, distP);
          if (dot > 0.35 || distP < (this.crouching ? 2.0 : 4.2)) {
            n.suspicion = Math.min(1, n.suspicion + dt * (this.crouching ? 0.8 : 1.8));
            n.state = n.suspicion >= 0.95 ? 'pursue' : 'suspicious';
          }
        } else {
          n.suspicion = Math.max(0, n.suspicion - dt * 0.35);
          if (n.suspicion <= 0 && n.state === 'suspicious') {
            n.state = n.spec.patrolPoints?.length ? 'patrol' : 'idle';
          }
        }
      }

      // Crouch-sensitive shy witness (Léo) flees if player charges upright
      if (n.spec.crouchSensitive && n.state !== 'flee' && distP < 4.5 && !this.crouching && this.playerSpeed > 3.5) {
        n.state = 'flee';
        n.stateTimer = 4.5;
        this.showToast('Léo startled! Crouch [C] to approach calmly.');
      }

      let targetSpeed = 0;
      if (n.state === 'patrol' && n.spec.patrolPoints && n.spec.patrolPoints.length > 0) {
        const wp = n.spec.patrolPoints[n.patrolIndex];
        const wx = wp.x - n.x;
        const wz = wp.z - n.z;
        const wd = Math.hypot(wx, wz);
        if (wd < 0.7) {
          n.patrolIndex = (n.patrolIndex + 1) % n.spec.patrolPoints.length;
        } else {
          targetSpeed = 1.6;
          n.x += (wx / wd) * targetSpeed * dt;
          n.z += (wz / wd) * targetSpeed * dt;
          n.yaw = Math.atan2(wx, wz);
        }
      } else if (n.state === 'converse') {
        n.rig.headPivot.rotation.y = Math.sin(elapsed * 1.4 + n.x) * 0.14;
        n.rig.leftArm.rotation.x = Math.sin(elapsed * 2.2 + n.z) * 0.18;
      } else if (n.state === 'suspicious') {
        n.yaw = Math.atan2(dxP, dzP);
      } else if (n.state === 'pursue') {
        if (distP > 14) {
          n.state = 'suspicious';
          n.suspicion = 0.6;
        } else if (distP > 6.0) {
          targetSpeed = 3.1;
          n.x += (dxP / distP) * targetSpeed * dt;
          n.z += (dzP / distP) * targetSpeed * dt;
          n.yaw = Math.atan2(dxP, dzP);
        } else {
          n.state = 'combat';
        }
      } else if (n.state === 'combat') {
        this.combatCooldown = 5.0;
        n.yaw = Math.atan2(dxP, dzP);
        if (distP > 9.5) n.state = 'pursue';
        n.fireCooldown -= dt;
        if (n.fireCooldown <= 0) {
          n.fireCooldown = 1.35 + Math.random() * 0.5;
          const start = new THREE.Vector3(n.x, 1.36, n.z);
          const end = new THREE.Vector3(this.playerX, this.crouching ? 0.95 : 1.35, this.playerZ);
          this.spawnTracer(start, end);
          this.audio.playGunshot(false, this.computeStereoPan(n.x, n.z));
          const hitChance = this.crouching ? 0.45 : 0.72;
          if (Math.random() < hitChance) {
            this.hp = Math.max(0, this.hp - 14);
            this.cameraShake = 0.22;
            if (this.hp <= 0) {
              this.setMode('dead');
            }
          }
        }
      } else if (n.state === 'flee') {
        n.stateTimer -= dt;
        if (distP < 12) {
          targetSpeed = 3.4;
          const fx = -dxP / Math.max(0.1, distP);
          const fz = -dzP / Math.max(0.1, distP);
          n.x = THREE.MathUtils.clamp(n.x + fx * targetSpeed * dt, distObj.bounds.minX + 1.2, distObj.bounds.maxX - 1.2);
          n.z = THREE.MathUtils.clamp(n.z + fz * targetSpeed * dt, distObj.bounds.minZ + 1.2, distObj.bounds.maxZ - 1.2);
          n.yaw = Math.atan2(fx, fz);
        }
        if (n.stateTimer <= 0) {
          n.state = n.spec.patrolPoints?.length ? 'patrol' : 'idle';
        }
      }

      n.speed = THREE.MathUtils.damp(n.speed, targetSpeed, 10, dt);
      n.rig.root.position.set(n.x, 0, n.z);
      n.rig.root.rotation.y = n.yaw;
      updateCharacterPose(n.rig, elapsed + n.x * 0.2, n.speed, false, n.state === 'combat' || n.state === 'pursue', false, dt);

      if (n.rig.alertMarker) {
        n.rig.alertMarker.visible = n.state === 'suspicious' || n.state === 'pursue' || n.state === 'combat';
        n.rig.alertMarker.rotation.y = elapsed * 3;
      }
    }
  }

  private evaluateInteractionPrompt(): void {
    const d = this.currentDistrict;
    if (!d) {
      this.activePrompt = null;
      this.promptAction = null;
      return;
    }

    let bestScore = Infinity;
    let prompt: HudPrompt | null = null;
    let action: (() => void) | null = null;
    const faceX = Math.sin(this.playerYaw);
    const faceZ = Math.cos(this.playerYaw);
    const scoreOf = (x: number, z: number, dist: number): number => {
      const dx = (x - this.playerX) / Math.max(0.01, dist);
      const dz = (z - this.playerZ) / Math.max(0.01, dist);
      const dot = dx * faceX + dz * faceZ;
      return dist - dot * 0.55;
    };
    const faceToward = (x: number, z: number) => {
      const dx = x - this.playerX;
      const dz = z - this.playerZ;
      if (Math.hypot(dx, dz) > 0.08) {
        this.playerYaw = Math.atan2(dx, dz);
      }
    };

    // 1. Stealth takedown behind unaware hostile NPC
    for (const n of this.npcs) {
      if (n.state === 'down' || !n.hostile || n.state === 'combat') continue;
      const dist = Math.hypot(n.x - this.playerX, n.z - this.playerZ);
      const sc = scoreOf(n.x, n.z, dist);
      if (dist < 2.3 && sc < bestScore) {
        bestScore = sc;
        prompt = { key: 'E', label: `Takedown ${n.spec.name}`, sublabel: 'Silent strike', kind: 'takedown' };
        action = () => {
          faceToward(n.x, n.z);
          triggerCharacterAction(this.playerRig, 'interact', 0.45);
          n.hp = 0;
          n.state = 'down';
          this.downedNpcIds.add(n.spec.id);
          this.takedowns += 1;
          this.audio.playTakedown();
          this.showToast(`Neutralized ${n.spec.name} silently.`);
          this.saveGame(false);
        };
      }
    }

    // 2. Clues
    for (const clue of d.clues) {
      if (this.collectedClues.has(clue.id)) continue;
      const dist = Math.hypot(clue.x - this.playerX, clue.z - this.playerZ);
      const sc = scoreOf(clue.x, clue.z, dist);
      if (dist < 2.9 && sc < bestScore) {
        bestScore = sc;
        prompt = { key: 'E', label: `Inspect ${clue.title}`, sublabel: 'Evidence', kind: 'clue' };
        action = () => {
          faceToward(clue.x, clue.z);
          this.collectClue(clue.id);
        };
      }
    }

    // 3. Pickups
    for (const pk of d.pickups) {
      if (this.collectedPickups.has(pk.id)) continue;
      const dist = Math.hypot(pk.x - this.playerX, pk.z - this.playerZ);
      const sc = scoreOf(pk.x, pk.z, dist);
      if (dist < 2.6 && sc < bestScore) {
        bestScore = sc;
        prompt = { key: 'E', label: `Take ${pk.label}`, kind: 'pickup' };
        action = () => {
          faceToward(pk.x, pk.z);
          triggerCharacterAction(this.playerRig, 'pickup', 0.5);
          this.collectedPickups.add(pk.id);
          if (pk.type === 'ammo') {
            this.reserveAmmo += pk.amount ?? 8;
            this.showToast(`+${pk.amount ?? 8} Suppressed Rounds`);
          } else if (pk.type === 'medstim') {
            this.medstims += pk.amount ?? 1;
            this.showToast(`+${pk.amount ?? 1} Med-Stim`);
          }
          const m = d.pickupMeshes.get(pk.id);
          if (m) {
            d.group.remove(m);
            d.pickupMeshes.delete(pk.id);
          }
          this.audio.playBeep(640, 0.08);
          this.saveGame(false);
        };
      }
    }

    // 4. Talkable NPCs
    for (const n of this.npcs) {
      if (n.state === 'down' || !n.spec.dialogueId) continue;
      const dist = Math.hypot(n.x - this.playerX, n.z - this.playerZ);
      const sc = scoreOf(n.x, n.z, dist);
      if (dist < 3.1 && sc < bestScore) {
        bestScore = sc;
        prompt = { key: 'E', label: `Speak to ${n.spec.name}`, sublabel: 'Interrogate', kind: 'npc' };
        action = () => {
          faceToward(n.x, n.z);
          triggerCharacterAction(this.playerRig, 'interact', 0.45);
          const tree = DIALOGUES[n.spec.dialogueId!];
          if (tree) {
            this.setMode('dialogue');
            this.callbacks.onOpenDialogue(tree, n.spec.id);
          }
        };
      }
    }

    // 5. Doors
    for (const door of d.doors) {
      const dist = Math.hypot(door.x - this.playerX, door.z - this.playerZ);
      const sc = scoreOf(door.x, door.z, dist);
      if (dist < 3.5 && sc < bestScore) {
        bestScore = sc;
        const hasItem = door.requiredItemId ? this.inventoryIds.has(door.requiredItemId) : false;
        const isUnlocked =
          this.unlockedDoors.has(door.id) ||
          (!door.requiredItemId && !door.keypadCode) ||
          hasItem;

        if (isUnlocked) {
          prompt = { key: 'E', label: `Enter ${door.label}`, sublabel: DISTRICTS[door.targetDistrict].sector, kind: 'door' };
          action = () => {
            faceToward(door.x, door.z);
            triggerCharacterAction(this.playerRig, 'door', 0.5);
            this.transitionToDistrict(door.targetDistrict, door.targetSpawn);
          };
        } else if (door.keypadCode) {
          prompt = { key: 'E', label: `Unlock ${door.label}`, sublabel: 'Security keypad', kind: 'locked' };
          action = () => {
            faceToward(door.x, door.z);
            triggerCharacterAction(this.playerRig, 'interact', 0.45);
            this.setMode('keypad');
            this.callbacks.onOpenKeypad(door);
          };
        } else {
          prompt = { key: 'E', label: door.label, sublabel: door.lockedMessage ?? 'Locked', kind: 'locked' };
          action = () => {
            faceToward(door.x, door.z);
            triggerCharacterAction(this.playerRig, 'door', 0.4);
            this.audio.playBeep(190, 0.14);
            this.showToast(door.lockedMessage ?? 'Access restricted.');
          };
        }
      }
    }

    this.activePrompt = prompt;
    this.promptAction = action;
  }

  private updateAtmosphere(dt: number, elapsed: number): void {
    const d = this.currentDistrict;
    if (!d) return;

    // Animated scene props (swinging lamp, floating monolith, pickups, clue reticles)
    for (const anim of d.animatedObjects) {
      if (anim.kind === 'swing') {
        anim.obj.rotation.z = Math.sin(elapsed * 1.15 + anim.phase) * 0.12;
      } else if (anim.kind === 'float') {
        anim.obj.position.y = anim.baseY + Math.sin(elapsed * 1.6 + anim.phase) * 0.18;
        anim.obj.rotation.y += dt * 0.55;
      }
    }
    d.clueMeshes.forEach((group) => {
      const reticle = group.children.find((ch) => ch.userData.isReticle);
      if (reticle) {
        reticle.rotation.y += dt * 1.8;
        reticle.rotation.x += dt * 0.8;
      }
    });

    // Localized district weather system (strictly dry indoors/underground & under shelters)
    this.updateWeather(dt, elapsed);

    // Steam/smoke puffs
    for (const sp of this.steamParticles) {
      sp.age += dt;
      if (sp.age >= sp.life) {
        sp.age = 0;
        sp.sprite.position.set(sp.originX, sp.originY, sp.originZ);
      }
      const progress = sp.age / sp.life;
      sp.sprite.position.x = sp.originX + sp.driftX * sp.age;
      sp.sprite.position.y = sp.originY + progress * 3.8;
      sp.sprite.position.z = sp.originZ + sp.driftZ * sp.age;
      const s = 1.4 + progress * 2.2;
      sp.sprite.scale.set(s, s, 1);
      sp.sprite.material.opacity = Math.sin(progress * Math.PI) * 0.2;
    }

    // Fade tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (tr.line.material as THREE.LineBasicMaterial).opacity = tr.life / 0.12;
      }
    }

    // Muzzle flash decay
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) this.muzzleLight.intensity = 0;
    }
  }

  private computeCameraClearDist(
    originX: number,
    originY: number,
    originZ: number,
    yaw: number,
    pitch: number,
    maxDist: number
  ): number {
    const d = this.currentDistrict;
    if (!d) return maxDist;

    const cosP = Math.cos(pitch);
    const dirX = Math.sin(yaw) * cosP;
    const dirY = Math.sin(pitch);
    const dirZ = Math.cos(yaw) * cosP;
    let bestT = maxDist;
    const pad = 0.45;

    // 1. District boundary planes
    const minX = d.bounds.minX + pad;
    const maxX = d.bounds.maxX - pad;
    const minZ = d.bounds.minZ + pad;
    const maxZ = d.bounds.maxZ - pad;
    if (dirX < -1e-4) bestT = Math.min(bestT, (minX - originX) / dirX);
    else if (dirX > 1e-4) bestT = Math.min(bestT, (maxX - originX) / dirX);
    if (dirZ < -1e-4) bestT = Math.min(bestT, (minZ - originZ) / dirZ);
    else if (dirZ > 1e-4) bestT = Math.min(bestT, (maxZ - originZ) / dirZ);

    // 2. Ground clearance (allow low noir angles without dipping underground)
    if (dirY < -1e-4) {
      bestT = Math.min(bestT, (0.55 - originY) / dirY);
    }

    // 3. Tall solid colliders (buildings, walls, pillars) using slab ray-vs-AABB intersection
    for (const c of d.colliders) {
      const boxH = c.maxY ?? 12;
      if (boxH < 1.35) continue;

      let tMin = 0;
      let tMax = bestT;

      // X slab
      const cMinX = c.minX - 0.25;
      const cMaxX = c.maxX + 0.25;
      if (Math.abs(dirX) < 1e-5) {
        if (originX < cMinX || originX > cMaxX) continue;
      } else {
        const inv = 1 / dirX;
        let t1 = (cMinX - originX) * inv;
        let t2 = (cMaxX - originX) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      // Y slab
      if (Math.abs(dirY) < 1e-5) {
        if (originY < 0 || originY > boxH + 0.25) continue;
      } else {
        const inv = 1 / dirY;
        let t1 = (0 - originY) * inv;
        let t2 = (boxH + 0.25 - originY) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      // Z slab
      const cMinZ = c.minZ - 0.25;
      const cMaxZ = c.maxZ + 0.25;
      if (Math.abs(dirZ) < 1e-5) {
        if (originZ < cMinZ || originZ > cMaxZ) continue;
      } else {
        const inv = 1 / dirZ;
        let t1 = (cMinZ - originZ) * inv;
        let t2 = (cMaxZ - originZ) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (tMin > 0.05 && tMin < bestT) {
        bestT = tMin;
      }
    }

    return Math.max(1.35, bestT);
  }

  private updateCamera(dt: number, elapsed: number): void {
    if (this.mode === 'title') {
      // Dramatic sweeping monochrome noir camera overlooking Place Vendôme monument
      const orbitAngle = elapsed * 0.12;
      const r = 17.5;
      _vecA.set(Math.sin(orbitAngle) * r, 6.2 + Math.sin(elapsed * 0.2) * 1.1, Math.cos(orbitAngle) * r - 2);
      _vecB.set(0, 3.6, -4.2);
      this.camera.position.lerp(_vecA, Math.min(1, dt * 3));
      this.camera.lookAt(_vecB);
      return;
    }

    // Smooth, crisp exponential damping for independent touch/mouse camera orbit
    const yawDelta = this.normalizeAngleDelta(this.targetCamYaw - this.camYaw);
    this.camYaw = this.normalizeAngleDelta(this.camYaw + yawDelta * (1 - Math.exp(-24 * dt)));
    this.camPitch = THREE.MathUtils.damp(this.camPitch, this.targetCamPitch, 24, dt);

    const base = this.baseAspectFov;
    const targetFov = this.running ? base + 5.5 : this.crouching ? base - 4 : base;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    const targetY = this.crouching ? 1.18 : 1.58;
    _camTarget.set(this.playerX, targetY, this.playerZ);

    const desiredDist = this.crouching ? 4.9 : this.running ? 6.45 : this.camDist;
    const clearDist = this.computeCameraClearDist(
      this.playerX,
      targetY,
      this.playerZ,
      this.camYaw,
      this.camPitch,
      desiredDist
    );

    // Pull in rapidly to avoid wall clipping; glide back out gently once clear
    const distRate = clearDist < this.camCurrentDist ? 22 : 7;
    this.camCurrentDist = THREE.MathUtils.damp(this.camCurrentDist, clearDist, distRate, dt);

    const cosP = Math.cos(this.camPitch);
    const sx = Math.sin(this.camYaw) * cosP * this.camCurrentDist;
    const sy = Math.sin(this.camPitch) * this.camCurrentDist;
    const sz = Math.cos(this.camYaw) * cosP * this.camCurrentDist;
    _camDesired.set(this.playerX + sx, Math.max(0.55, targetY + sy), this.playerZ + sz);

    if (this.cameraShake > 0) {
      _camDesired.x += (Math.random() - 0.5) * this.cameraShake;
      _camDesired.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 16, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 16, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 16, dt);
    this.camera.lookAt(_camTarget);
  }

  private emitHud(): void {
    const d = this.currentDistrict;
    if (!d) return;

    let alertLevel: 'clear' | 'caution' | 'alert' = 'clear';
    for (const n of this.npcs) {
      if (n.state === 'combat' || n.state === 'pursue') {
        alertLevel = 'alert';
        break;
      }
      if (n.state === 'suspicious') alertLevel = 'caution';
    }

    const entities: MinimapEntity[] = [];
    for (const door of d.doors) {
      entities.push({ x: door.x, z: door.z, kind: 'door', label: door.label });
    }
    for (const clue of d.clues) {
      if (!this.collectedClues.has(clue.id)) {
        entities.push({ x: clue.x, z: clue.z, kind: 'clue', label: clue.title });
      }
    }
    for (const n of this.npcs) {
      if (n.state === 'down') continue;
      entities.push({ x: n.x, z: n.z, kind: n.hostile ? 'enemy' : 'npc', label: n.spec.name });
    }

    const meta = DISTRICTS[this.districtId];
    this.callbacks.onHudUpdate({
      mode: this.mode,
      district: this.districtId,
      districtName: meta.name,
      sector: meta.sector,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      ammo: this.ammo,
      magSize: this.magSize,
      reserveAmmo: this.reserveAmmo,
      medstims: this.medstims,
      crouching: this.crouching,
      running: this.running,
      alertLevel,
      activePrompt: this.mode === 'playing' ? this.activePrompt : null,
      toast: this.toastMessage,
      objective: getActiveObjective(
        Array.from(this.collectedClues),
        Array.from(this.inventoryIds),
        Array.from(this.visitedDistricts),
        Array.from(this.unlockedDoors),
        Array.from(this.deductions)
      ),
      cluesCount: this.collectedClues.size,
      totalClues: CLUE_SPECS.length,
      integrity: this.integrity,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      minimapBounds: d.bounds,
      minimapEntities: entities,
      visitedDistricts: Array.from(this.visitedDistricts),
      transitioning: this.transitioning,
      transitionTargetName: this.transitionTargetName,
      transitionTargetSector: this.transitionTargetSector,
      weatherLabel: this.weatherLabel,
      rainIntensity: this.weatherIntensity,
      sheltered: this.weatherSheltered,
    });
  }

  private updateWeather(dt: number, elapsed: number): void {
    const d = this.currentDistrict;
    if (!d) return;

    const profile = d.weatherProfile;
    this.weatherClock += dt;

    // 1. Evaluate player shelter & localized rain sub-zone
    this.weatherSheltered =
      !profile.allowRain || isPointUnderShelter(this.playerX, this.playerZ, d.shelters);
    const activeZone =
      d.rainSubZones.length > 0
        ? findActiveRainSubZone(this.playerX, this.playerZ, d.rainSubZones)
        : null;

    let targetIntensity = 0;
    let zoneDensityMult = 1.0;
    let zoneAudioMult = 1.0;
    if (profile.allowRain) {
      const cycleFactor = evaluateWeatherCycle(profile.cycle, this.weatherClock);
      if (d.rainSubZones.length > 0) {
        if (activeZone) {
          targetIntensity = profile.baseIntensity * cycleFactor * activeZone.intensityMult;
          zoneDensityMult = activeZone.densityMult;
          zoneAudioMult = activeZone.audioMult;
        } else {
          // Outside designated street rain sub-zone: gentle edge dropoff only if nearby rain exists
          targetIntensity = 0;
          zoneAudioMult = 0.25;
        }
      } else {
        targetIntensity = profile.baseIntensity * cycleFactor;
      }
    }

    // 2. Smooth frame-rate independent transitions (zero popping!)
    const rate = 2.6 / Math.max(0.6, profile.transitionDuration);
    this.weatherIntensity = THREE.MathUtils.damp(this.weatherIntensity, targetIntensity, rate, dt);
    if (!profile.allowRain && this.weatherIntensity < 0.004) this.weatherIntensity = 0;

    const targetWet = profile.allowRain
      ? THREE.MathUtils.lerp(profile.residualWetness, profile.wetnessTarget, this.weatherIntensity)
      : profile.residualWetness;
    this.weatherWetness = THREE.MathUtils.damp(this.weatherWetness, targetWet, rate * 0.7, dt);

    this.weatherLabel = formatWeatherStatus(profile, this.weatherIntensity, this.weatherSheltered);

    // 3. Smooth localized audio (strictly zero indoors & underground; muffled under overhangs)
    const targetAudio = profile.allowRain
      ? this.weatherIntensity * profile.rainAudioGain * zoneAudioMult
      : 0;
    this.weatherAudioLevel = profile.allowRain
      ? THREE.MathUtils.damp(this.weatherAudioLevel, targetAudio, Math.max(1.2, rate * 1.1), dt)
      : 0;
    this.audio.setRainIntensity(this.weatherAudioLevel, this.weatherSheltered);

    // 4. Fog density, monochrome color & overcast lighting modulation
    if (this.scene.fog instanceof THREE.FogExp2) {
      const fogTarget = profile.fogBase + profile.fogRainBoost * this.weatherIntensity;
      this.scene.fog.density = THREE.MathUtils.damp(this.scene.fog.density, fogTarget, 2.5, dt);
      _colorDry.setHex(profile.fogColorDry);
      _colorRain.setHex(profile.fogColorRain);
      this.scene.fog.color.copy(_colorDry).lerp(_colorRain, this.weatherIntensity);
    }
    if (d.keyLight) {
      const lightFactor = 1 - profile.lightDimming * this.weatherIntensity;
      d.keyLight.intensity = d.keyLightBaseIntensity * lightFactor;
    }
    if (d.hemiLight) {
      const hemiFactor = 1 - profile.lightDimming * 0.45 * this.weatherIntensity;
      d.hemiLight.intensity = d.hemiLightBaseIntensity * hemiFactor;
    }

    // 5. Dynamic wet pavement gloss & reflections
    if (d.groundMaterial) {
      const baseRough = d.surface === 'metal' ? 0.54 : d.surface === 'tile' ? 0.34 : 0.9;
      const wetRough = d.surface === 'metal' ? 0.16 : d.surface === 'tile' ? 0.18 : 0.34;
      d.groundMaterial.roughness = THREE.MathUtils.lerp(baseRough, wetRough, this.weatherWetness);
      d.groundMaterial.metalness =
        d.surface === 'metal'
          ? THREE.MathUtils.lerp(0.65, 0.9, this.weatherWetness)
          : THREE.MathUtils.lerp(0.12, 0.42, this.weatherWetness);
      d.groundMaterial.envMapIntensity = THREE.MathUtils.lerp(0.85, 1.85, this.weatherWetness);
    }

    // 6. Multi-distance rain particle layers scaled by quality for mid-range Android devices
    const qualityScale =
      this.settings.quality === 'high' ? 1.0 : this.settings.quality === 'medium' ? 0.68 : 0.42;
    const renderRain = profile.allowRain && this.weatherIntensity > 0.015;

    for (const layer of this.rainLayers) {
      if (!renderRain) {
        layer.lines.visible = false;
        layer.material.opacity = 0;
        continue;
      }
      const density = profile.particleDensity * zoneDensityMult * qualityScale;
      const activeCount = Math.max(
        1,
        Math.min(layer.maxCount, Math.floor(layer.maxCount * density * (0.25 + 0.75 * this.weatherIntensity)))
      );
      layer.lines.visible = true;
      layer.lines.geometry.setDrawRange(0, activeCount * 2);
      layer.material.opacity = layer.baseOpacity * this.weatherIntensity;

      const p = layer.positions;
      const speed = layer.speedBase * (0.75 + 0.5 * this.weatherIntensity) * dt;
      const dx = profile.windSlantX * speed;
      const dz = profile.windSlantZ * speed;
      const slantX = profile.windSlantX * layer.streakLen * 1.4;
      const slantZ = profile.windSlantZ * layer.streakLen * 1.4;

      for (let i = 0; i < activeCount; i++) {
        const idx = i * 6;
        p[idx] += dx;
        p[idx + 1] -= speed;
        p[idx + 2] += dz;
        p[idx + 3] = p[idx] + slantX;
        p[idx + 4] = p[idx + 1] - layer.streakLen * (0.75 + 0.4 * this.weatherIntensity);
        p[idx + 5] = p[idx + 2] + slantZ;

        if (p[idx + 1] < 0) {
          let nx = this.playerX + (Math.random() - 0.5) * layer.radius * 2;
          let nz = this.playerZ + (Math.random() - 0.5) * layer.radius * 2;
          // Ensure rain streaks avoid spawning inside sheltered overhangs or outside designated sub-zones
          let valid = !isPointUnderShelter(nx, nz, d.shelters);
          if (valid && d.rainSubZones.length > 0) {
            valid = findActiveRainSubZone(nx, nz, d.rainSubZones) !== null;
          }
          if (!valid) {
            // Park offscreen until recycled cleanly
            p[idx] = nx;
            p[idx + 1] = -2;
            p[idx + 2] = nz;
            p[idx + 3] = nx;
            p[idx + 4] = -2.2;
            p[idx + 5] = nz;
          } else {
            p[idx] = nx;
            p[idx + 1] = layer.heightMin + Math.random() * layer.heightSpan;
            p[idx + 2] = nz;
            p[idx + 3] = nx + slantX;
            p[idx + 4] = p[idx + 1] - layer.streakLen;
            p[idx + 5] = nz + slantZ;
          }
        }
      }
      layer.lines.geometry.attributes.position.needsUpdate = true;
    }

    // 7. Ground water droplet ripples on exposed wet pavement/steel
    if (this.rippleMesh) {
      if (!renderRain || this.weatherIntensity < 0.08) {
        this.rippleMesh.visible = false;
      } else {
        this.rippleMesh.visible = true;
        const maxActive = Math.max(
          4,
          Math.floor(this.rippleData.length * qualityScale * profile.particleDensity * this.weatherIntensity)
        );
        for (let i = 0; i < this.rippleData.length; i++) {
          const r = this.rippleData[i];
          if (i >= maxActive) {
            _dummy.scale.set(0, 0, 0);
            _dummy.updateMatrix();
            this.rippleMesh.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          r.age += dt;
          if (!r.active || r.age >= r.life) {
            r.age = 0;
            r.life = 0.48 + Math.random() * 0.35;
            const rx = this.playerX + (Math.random() - 0.5) * 18;
            const rz = this.playerZ + (Math.random() - 0.5) * 18;
            const inBounds =
              rx > d.bounds.minX + 0.5 &&
              rx < d.bounds.maxX - 0.5 &&
              rz > d.bounds.minZ + 0.5 &&
              rz < d.bounds.maxZ - 0.5;
            const dry =
              !inBounds ||
              isPointUnderShelter(rx, rz, d.shelters) ||
              (d.rainSubZones.length > 0 && findActiveRainSubZone(rx, rz, d.rainSubZones) === null);
            r.active = !dry;
            r.x = rx;
            r.z = rz;
          }
          if (r.active) {
            const t = r.age / r.life;
            const sc = (0.35 + t * 2.15) * (0.7 + 0.5 * this.weatherIntensity);
            _dummy.position.set(r.x, 0.03, r.z);
            _dummy.scale.set(sc, sc * (1 - t * 0.4), sc);
            _dummy.updateMatrix();
            this.rippleMesh.setMatrixAt(i, _dummy.matrix);
          } else {
            _dummy.scale.set(0, 0, 0);
            _dummy.updateMatrix();
            this.rippleMesh.setMatrixAt(i, _dummy.matrix);
          }
        }
        (this.rippleMesh.material as THREE.MeshBasicMaterial).opacity =
          0.32 * this.weatherIntensity;
        this.rippleMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // 8. Low-lying atmospheric mist drifting during active rainfall
    for (let i = 0; i < this.mistSprites.length; i++) {
      const m = this.mistSprites[i];
      if (!renderRain || profile.mistOpacity <= 0.01) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      const angle = (i / this.mistSprites.length) * Math.PI * 2 + elapsed * 0.05;
      const dist = 9 + (i % 3) * 5;
      m.position.set(
        this.playerX + Math.cos(angle) * dist,
        1.8 + Math.sin(elapsed * 0.4 + i) * 0.35,
        this.playerZ + Math.sin(angle) * dist
      );
      m.material.opacity = profile.mistOpacity * this.weatherIntensity * 0.65;
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private computeStereoPan(worldX: number, worldZ: number): number {
    const dx = worldX - this.playerX;
    const dz = worldZ - this.playerZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) return 0;
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);
    const dot = (dx * rightX + dz * rightZ) / dist;
    return Math.max(-0.92, Math.min(0.92, dot));
  }

  private updateMusicState(dt: number): void {
    let desired: MusicCue = 'city';
    let maxSuspicion = 0;
    let hasCombat = false;
    let hasChase = false;
    let hasSuspicion = false;

    for (const n of this.npcs) {
      if (n.state === 'down') continue;
      if (n.state === 'combat') hasCombat = true;
      else if (n.state === 'pursue') hasChase = true;
      else if (n.state === 'suspicious') {
        hasSuspicion = true;
        if (n.suspicion > maxSuspicion) maxSuspicion = n.suspicion;
      }
    }

    const alertRank = hasCombat ? 3 : hasChase ? 2 : hasSuspicion ? 1 : 0;
    if (this.mode === 'playing' && alertRank > this.prevAlertRank) {
      if (alertRank >= 2 && this.prevAlertRank < 2) {
        this.audio.playDetectionSting(true);
      } else if (alertRank === 1 && this.prevAlertRank === 0) {
        this.audio.playDetectionSting(false);
      }
    }
    this.prevAlertRank = alertRank;

    if (this.mode === 'title') {
      desired = 'menu';
    } else if (this.mode === 'ending' || this.mode === 'dead') {
      desired = 'resolution';
    } else if (hasCombat) {
      desired = 'combat';
      this.musicHoldTimer = 4.5;
    } else if (hasChase) {
      desired = 'chase';
      this.musicHoldTimer = 3.5;
    } else if (hasSuspicion) {
      desired = 'tension';
      this.musicHoldTimer = 2.5;
    } else if (
      this.mode === 'dialogue' ||
      this.mode === 'dossier' ||
      this.mode === 'keypad'
    ) {
      desired = 'investigation';
    } else if (this.currentDistrict) {
      // Check if standing near an uncollected piece of evidence
      let nearClue = false;
      for (const c of this.currentDistrict.clues) {
        if (!this.collectedClues.has(c.id)) {
          if (Math.hypot(c.x - this.playerX, c.z - this.playerZ) < 6.5) {
            nearClue = true;
            break;
          }
        }
      }
      if (nearClue) {
        desired = 'investigation';
      } else if (this.weatherIntensity >= 0.25 && !this.weatherSheltered) {
        desired = 'rain';
      } else {
        desired = 'city';
      }
    }

    // Subtle hysteresis so combat/chase tracks never cut out immediately on a 1-second break
    const isDeescalatingFromAction =
      (this.activeMusicCue === 'combat' || this.activeMusicCue === 'chase' || this.activeMusicCue === 'tension') &&
      (desired === 'city' || desired === 'rain' || desired === 'investigation');

    if (this.musicHoldTimer > 0) {
      this.musicHoldTimer -= dt;
      if (isDeescalatingFromAction && this.mode === 'playing') {
        this.audio.setMusicCue(this.activeMusicCue, maxSuspicion);
        return;
      }
    }

    this.activeMusicCue = desired;
    this.audio.setMusicCue(desired, desired === 'tension' ? maxSuspicion : desired === 'combat' ? 1 : desired === 'chase' ? 0.75 : 0);
  }

  private tick = (): void => {
    if (this.disposed) {
      this.loopRunning = false;
      return;
    }

    // Halt rendering & scheduling completely while suspended/backgrounded or context-lost (saves Android battery & thermals)
    if (this.appSuspended || this.contextLost) {
      this.loopRunning = false;
      return;
    }

    const nowMs = performance.now();
    const minIntervalMs = this.settings.targetFps === 30 ? 31 : 0;
    if (!this.isSoftwareGl && minIntervalMs > 0 && nowMs - this.lastRenderTimeMs < minIntervalMs) {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }

    const frameDeltaMs = nowMs - this.lastRenderTimeMs;
    this.lastRenderTimeMs = nowMs;
    this.lodFrameCounter++;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.08);
    const elapsed = this.clock.elapsedTime;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }

    if (this.mode === 'playing' && !this.transitioning) {
      this.elapsedSeconds += dt;
      this.updatePlayer(dt, elapsed);
      // NPC LOD: update NPC AI/pose every frame when close/alert, skip odd frames when far in performance mode
      if (this.settings.quality !== 'performance' || this.lodFrameCounter % 2 === 0 || this.activeMusicCue === 'combat') {
        this.updateNpcs(this.settings.quality === 'performance' && this.activeMusicCue !== 'combat' ? dt * 2 : dt, elapsed);
      }
      this.evaluateInteractionPrompt();
    }

    this.updateAtmosphere(dt, elapsed);
    this.updateMusicState(dt);
    this.audio.tick(dt);
    this.updateCamera(dt, elapsed);

    this.renderer.render(this.scene, this.camera);

    // Adaptive resolution scaling keeps Android thermals & FPS steady
    if (!this.isSoftwareGl && this.settings.adaptiveQuality && frameDeltaMs > 0 && frameDeltaMs < 250) {
      this.avgFrameMs = this.avgFrameMs * 0.92 + frameDeltaMs * 0.08;
      this.adaptiveCheckAccum += dt;
      if (this.adaptiveCheckAccum >= 2.5) {
        this.adaptiveCheckAccum = 0;
        const budgetMs = this.settings.targetFps === 30 ? 40 : 21;
        if (this.avgFrameMs > budgetMs && this.adaptiveDprScale > 0.65) {
          this.adaptiveDprScale = Math.max(0.65, this.adaptiveDprScale - 0.1);
          this.applyQualitySettings();
        } else if (this.avgFrameMs < budgetMs * 0.62 && this.adaptiveDprScale < 1.0) {
          this.adaptiveDprScale = Math.min(1.0, this.adaptiveDprScale + 0.05);
          this.applyQualitySettings();
        }
      }
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    this.disposed = true;
    this.loopRunning = false;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.clearPendingTransition();

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    window.removeEventListener('pagehide', this.onPageHideBound);
    window.removeEventListener('pointerdown', this.onUnlockAudioBound);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
    canvas.removeEventListener('webglcontextlost', this.onContextLostBound);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.clearNpcs();
    disposeCharacterRig(this.playerRig);
    if (this.currentDistrict) this.currentDistrict.dispose();
    for (const tr of this.tracers) {
      this.scene.remove(tr.line);
      tr.line.geometry.dispose();
      (tr.line.material as THREE.Material).dispose();
    }
    this.tracers = [];
    for (const layer of this.rainLayers) {
      this.scene.remove(layer.lines);
      layer.lines.geometry.dispose();
      layer.material.dispose();
    }
    this.rainLayers = [];
    if (this.rippleMesh) {
      this.scene.remove(this.rippleMesh);
      this.rippleMesh.geometry.dispose();
      (this.rippleMesh.material as THREE.Material).dispose();
      this.rippleMesh = null;
    }
    for (const m of this.mistSprites) {
      this.scene.remove(m);
      m.material.dispose();
    }
    this.mistSprites = [];
    this.clearSteam();
    if (this.pmremEnvTex) {
      this.pmremEnvTex.dispose();
      this.pmremEnvTex = null;
      this.scene.environment = null;
    }
    this.textures.disposeAll();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
