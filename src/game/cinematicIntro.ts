import * as THREE from 'three';
import { createMonochromeTextures, MonochromeTextureSet } from './textures';
import { buildCharacterRig, CharacterRig, updateCharacterPose } from './models';
import { IntroChapter } from './introScript';

interface AnimatedVehicle {
  group: THREE.Group;
  speed: number;
  dir: 1 | -1;
  laneX: number;
  limitZ: number;
}

interface AnimatedWalker {
  rig: CharacterRig;
  x: number;
  z: number;
  speed: number;
  dir: 1 | -1;
  phase: number;
  limitZ: number;
}

interface SurveillanceUnit {
  pivot: THREE.Group;
  targetOffset: number;
  phase: number;
}

export class CinematicIntroRenderer {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: MonochromeTextureSet;

  // Separate scene groups toggled cleanly with zero reload stalls
  private groups: Record<string, THREE.Group> = {};
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainMat: THREE.LineBasicMaterial;

  // Animated elements per scene
  private searchlights: THREE.Object3D[] = [];
  private drones: THREE.Object3D[] = [];
  private vehicles: AnimatedVehicle[] = [];
  private walkers: AnimatedWalker[] = [];
  private holoRings: THREE.Object3D[] = [];
  private scanPlane: THREE.Mesh | null = null;
  private camerasCctv: SurveillanceUnit[] = [];
  private labCores: THREE.Mesh[] = [];
  private vossRig: CharacterRig | null = null;
  private charterHolo: THREE.Group | null = null;
  private vaultDoorLeft: THREE.Mesh | null = null;
  private vaultDoorRight: THREE.Mesh | null = null;
  private droppedKey: THREE.Object3D | null = null;
  private emergencyBeacon: THREE.SpotLight | null = null;
  private labFlickerLights: THREE.PointLight[] = [];
  private detectiveRig: CharacterRig | null = null;
  private terminalCanvas: HTMLCanvasElement;
  private terminalCtx: CanvasRenderingContext2D;
  private terminalTex: THREE.CanvasTexture;
  private lastTerminalTick = -1;

  // Disposal trackers
  private disposables: { dispose: () => void }[] = [];

  private activeSceneId: IntroChapter['scene'] = 'city_aerial';
  private onResizeBound: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050505);
    this.scene.fog = new THREE.FogExp2(0x0c0c0c, 0.022);

    const aspect = w / h;
    const fov = aspect < 1.0 ? 64 : aspect > 2.15 ? 45 : 48;
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.15, 240);
    this.textures = createMonochromeTextures(Math.min(4, this.renderer.capabilities.getMaxAnisotropy()));

    // Animated detective terminal canvas
    this.terminalCanvas = document.createElement('canvas');
    this.terminalCanvas.width = 512;
    this.terminalCanvas.height = 320;
    const ctx = this.terminalCanvas.getContext('2d')!;
    this.terminalCtx = ctx;
    this.terminalTex = new THREE.CanvasTexture(this.terminalCanvas);
    this.terminalTex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(this.terminalTex);
    this.drawTerminal(0);

    // Shared atmospheric rain system
    const count = 420;
    this.rainPositions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 44;
      const y = Math.random() * 28;
      const z = (Math.random() - 0.5) * 44;
      this.rainPositions[i * 6] = x;
      this.rainPositions[i * 6 + 1] = y;
      this.rainPositions[i * 6 + 2] = z;
      this.rainPositions[i * 6 + 3] = x - 0.18;
      this.rainPositions[i * 6 + 4] = y - 1.35;
      this.rainPositions[i * 6 + 5] = z;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xeaeaea,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
    this.disposables.push(rainGeo, this.rainMat);

    // Build all 8 animated sets once (instant zero-black-screen scene cuts!)
    this.buildCityAerialSet();
    this.buildStreetArteriesSet();
    this.buildVantageSpireSet();
    this.buildSurveillanceSet();
    this.buildSecretLabSet();
    this.buildDetectiveDeskSet();

    this.setScene('city_aerial');

    this.onResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.onResizeBound);
  }

  private track<T extends { dispose: () => void }>(d: T): T {
    this.disposables.push(d);
    return d;
  }

  private mat(color: number, roughness = 0.7, metalness = 0.15, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshStandardMaterial {
    return this.track(
      new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity })
    );
  }

  private box(w: number, h: number, d: number, material: THREE.Material): THREE.Mesh {
    const g = this.track(new THREE.BoxGeometry(w, h, d));
    return new THREE.Mesh(g, material);
  }

  private makeGroup(id: string): THREE.Group {
    const g = new THREE.Group();
    g.visible = false;
    this.groups[id] = g;
    this.scene.add(g);
    return g;
  }

  private buildCityAerialSet(): void {
    const g = this.makeGroup('city_aerial');
    const towerDark = this.track(new THREE.MeshStandardMaterial({
      map: this.textures.towerFacadeMap,
      emissive: 0xffffff,
      emissiveMap: this.textures.towerFacadeEmissive,
      emissiveIntensity: 0.55,
      color: 0x3b3b3b,
      roughness: 0.55,
      metalness: 0.25,
    }));
    const towerLight = this.track(new THREE.MeshStandardMaterial({
      map: this.textures.towerFacadeMap,
      emissive: 0xffffff,
      emissiveMap: this.textures.towerFacadeEmissive,
      emissiveIntensity: 0.72,
      color: 0x8f8f8f,
      roughness: 0.42,
      metalness: 0.35,
    }));
    const groundMat = this.track(new THREE.MeshStandardMaterial({
      map: this.textures.wetAsphaltMap,
      roughnessMap: this.textures.wetAsphaltRough,
      color: 0x1e1e1e,
      roughness: 0.28,
      metalness: 0.5,
    }));

    const floor = this.box(220, 0.5, 220, groundMat);
    floor.position.set(0, -0.25, -40);
    g.add(floor);

    // Dense canyon of brutalist European monoliths
    const pseudo = (seed: number) => {
      const x = Math.sin(seed * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    };
    for (let i = 0; i < 48; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const col = Math.floor(i / 2);
      const z = 18 - col * 5.2 + (pseudo(i + 1) - 0.5) * 2.2;
      const x = side * (11 + pseudo(i + 9) * 22);
      const w = 6 + pseudo(i + 3) * 8;
      const d = 6 + pseudo(i + 5) * 8;
      const h = 24 + pseudo(i + 7) * 58;
      const mesh = this.box(w, h, d, i % 3 === 0 ? towerLight : towerDark);
      mesh.position.set(x, h * 0.5, z);
      g.add(mesh);

      if (i % 4 === 0) {
        const crown = this.box(w * 0.65, 6, d * 0.65, towerLight);
        crown.position.set(x, h + 3, z);
        g.add(crown);
      }
    }

    // Sweeping volumetric white searchlight cones
    const beamGeo = this.track(new THREE.ConeGeometry(7.5, 65, 20, 1, true));
    const beamMat = this.track(new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.085,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      pivot.position.set((i - 1) * 14, 0.5, -26 - i * 18);
      const cone = new THREE.Mesh(beamGeo, beamMat);
      cone.position.y = 32;
      pivot.add(cone);
      g.add(pivot);
      this.searchlights.push(pivot);
    }

    // Drifting high-altitude aerial light silhouettes
    const droneMat = this.mat(0xffffff, 0.2, 0.8, 0xffffff, 1.8);
    for (let i = 0; i < 8; i++) {
      const drone = this.box(0.8, 0.25, 2.2, droneMat);
      drone.position.set((i - 3.5) * 5.2, 16 + (i % 4) * 5.5, -i * 14);
      g.add(drone);
      this.drones.push(drone);
    }

    const amb = new THREE.AmbientLight(0xffffff, 0.35);
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(-28, 60, 20);
    const rim = new THREE.DirectionalLight(0xd0d0d0, 0.9);
    rim.position.set(30, 25, -60);
    g.add(amb, key, rim);
  }

  private buildStreetArteriesSet(): void {
    const g = this.makeGroup('street_arteries');
    const roadMat = this.track(new THREE.MeshStandardMaterial({
      map: this.textures.wetAsphaltMap,
      roughnessMap: this.textures.wetAsphaltRough,
      color: 0x262626,
      roughness: 0.2,
      metalness: 0.65,
    }));
    const sidewalkMat = this.mat(0x4a4a4a, 0.72, 0.12);
    const facadeMat = this.track(new THREE.MeshStandardMaterial({
      map: this.textures.towerFacadeMap,
      emissive: 0xffffff,
      emissiveMap: this.textures.towerFacadeEmissive,
      emissiveIntensity: 0.5,
      color: 0x5c5c5c,
      roughness: 0.58,
      metalness: 0.2,
    }));
    const lampMat = this.mat(0xffffff, 0.2, 0.1, 0xffffff, 2.6);

    const road = this.box(16, 0.3, 140, roadMat);
    road.position.set(0, -0.15, -20);
    g.add(road);

    for (const side of [-1, 1]) {
      const walk = this.box(8, 0.4, 140, sidewalkMat);
      walk.position.set(side * 12, 0.1, -20);
      g.add(walk);

      for (let i = 0; i < 12; i++) {
        const b = this.box(10, 32 + (i % 3) * 10, 10, facadeMat);
        b.position.set(side * 18, 16, 25 - i * 11.5);
        g.add(b);

        const pole = this.box(0.18, 6.2, 0.18, this.mat(0x202020, 0.4, 0.8));
        pole.position.set(side * 8.4, 3.1, 20 - i * 10);
        g.add(pole);

        const bulb = this.box(0.85, 0.18, 0.3, lampMat);
        bulb.position.set(side * 7.8, 6.1, 20 - i * 10);
        g.add(bulb);
      }
    }

    // Moving monochrome futuristic vehicles with glowing headlights/taillights
    const carBodyMat = this.mat(0x161616, 0.28, 0.72);
    const headlightMat = this.mat(0xffffff, 0.1, 0.1, 0xffffff, 3.2);
    const tailMat = this.mat(0xc8c8c8, 0.2, 0.1, 0xb8b8b8, 2.0);
    for (let i = 0; i < 6; i++) {
      const car = new THREE.Group();
      const body = this.box(1.9, 0.65, 4.4, carBodyMat);
      body.position.y = 0.55;
      const cabin = this.box(1.6, 0.45, 2.2, carBodyMat);
      cabin.position.set(0, 1.02, -0.1);
      const frontBar = this.box(1.65, 0.12, 0.12, headlightMat);
      frontBar.position.set(0, 0.56, 2.22);
      const rearBar = this.box(1.65, 0.12, 0.12, tailMat);
      rearBar.position.set(0, 0.6, -2.22);
      car.add(body, cabin, frontBar, rearBar);

      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneX = dir === 1 ? -3.4 : 3.4;
      car.rotation.y = dir === 1 ? 0 : Math.PI;
      car.position.set(laneX, 0, -40 + i * 14);
      g.add(car);
      this.vehicles.push({ group: car, speed: 9.5 + (i % 3) * 2.8, dir, laneX, limitZ: 55 });
    }

    // Animated pedestrians walking along both sidewalks
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const rig = buildCharacterRig(this.textures, {
        coatStyle: i % 3 === 0 ? 'trench' : 'civilian',
        hat: i % 2 === 0 ? 'fedora' : 'none',
      });
      const x = side * (9.8 + (i % 2) * 1.4);
      const z = -22 + i * 7.5;
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      rig.root.position.set(x, 0.3, z);
      rig.root.rotation.y = dir === 1 ? 0 : Math.PI;
      g.add(rig.root);
      this.walkers.push({ rig, x, z, speed: 1.4 + (i % 3) * 0.25, dir, phase: i * 1.3, limitZ: 28 });
    }

    g.add(new THREE.AmbientLight(0xffffff, 0.32));
    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(16, 28, 12);
    const back = new THREE.DirectionalLight(0xffffff, 1.2);
    back.position.set(-10, 12, -35);
    g.add(key, back);
  }

  private buildVantageSpireSet(): void {
    const g = this.makeGroup('vantage_spire');
    const spireMat = this.mat(0xd8d8d8, 0.22, 0.55);
    const darkRib = this.mat(0x141414, 0.35, 0.72);
    const wireWhite = this.track(new THREE.MeshBasicMaterial({
      color: 0xffffff,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
    }));

    // Monumental VANTAGE Cathedral Spire
    const core = this.box(10, 72, 10, spireMat);
    core.position.set(0, 36, -24);
    g.add(core);
    for (const sx of [-5.2, 5.2]) {
      const fin = this.box(1.1, 78, 11.4, darkRib);
      fin.position.set(sx, 39, -24);
      g.add(fin);
    }

    // Floating rotating corporate holographic rings
    for (let i = 0; i < 4; i++) {
      const ringGeo = this.track(new THREE.TorusGeometry(9 + i * 2.8, 0.08, 8, 48));
      const ring = new THREE.Mesh(ringGeo, wireWhite);
      ring.position.set(0, 22 + i * 9, -24);
      ring.rotation.x = Math.PI * 0.5 + (i % 2 === 0 ? 0.22 : -0.18);
      g.add(ring);
      this.holoRings.push(ring);
    }

    // Sweeping vertical holographic scan plane
    const scanGeo = this.track(new THREE.PlaneGeometry(34, 0.9));
    const scanMat = this.track(new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.scanPlane = new THREE.Mesh(scanGeo, scanMat);
    this.scanPlane.position.set(0, 20, -17.5);
    g.add(this.scanPlane);

    // Flanked glass skyscrapers
    for (const sx of [-24, 24]) {
      const wing = this.box(12, 56, 14, this.mat(0x282828, 0.4, 0.5));
      wing.position.set(sx, 28, -32);
      g.add(wing);
    }

    g.add(new THREE.AmbientLight(0xffffff, 0.42));
    const key = new THREE.DirectionalLight(0xffffff, 2.3);
    key.position.set(-20, 48, 22);
    const up = new THREE.PointLight(0xffffff, 3.0, 65, 1.5);
    up.position.set(0, 12, -10);
    g.add(key, up);
  }

  private buildSurveillanceSet(): void {
    const g = this.makeGroup('surveillance');
    const conc = this.track(new THREE.MeshStandardMaterial({
      map: this.textures.concreteMap,
      bumpMap: this.textures.concreteBump,
      bumpScale: 0.04,
      color: 0x4f4f4f,
      roughness: 0.85,
    }));
    const wet = this.track(new THREE.MeshStandardMaterial({
      map: this.textures.wetAsphaltMap,
      roughnessMap: this.textures.wetAsphaltRough,
      color: 0x222222,
      roughness: 0.22,
      metalness: 0.55,
    }));
    const floor = this.box(46, 0.4, 46, wet);
    floor.position.set(0, -0.2, -6);
    g.add(floor);

    const bridge = this.box(38, 1.6, 5, conc);
    bridge.position.set(0, 8.2, -6);
    g.add(bridge);
    for (const sx of [-12, 12]) {
      const pier = this.box(2.4, 9, 3, conc);
      pier.position.set(sx, 4.5, -6);
      g.add(pier);
    }

    // 3 articulated CCTV units with panning volumetric scan cones
    const camMat = this.mat(0x161616, 0.35, 0.8);
    const lensMat = this.mat(0xffffff, 0.1, 0.1, 0xffffff, 3.0);
    const coneGeo = this.track(new THREE.ConeGeometry(3.2, 12.5, 18, 1, true));
    const coneMat = this.track(new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));

    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      pivot.position.set((i - 1) * 7.2, 7.2, -3.2);
      const housing = this.box(0.55, 0.4, 1.2, camMat);
      housing.rotation.x = 0.65;
      const lens = this.box(0.32, 0.24, 0.1, lensMat);
      lens.position.set(0, -0.35, 0.48);
      lens.rotation.x = 0.65;
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(0, -4.4, 3.5);
      cone.rotation.x = -0.68;
      pivot.add(housing, lens, cone);
      g.add(pivot);
      this.camerasCctv.push({ pivot, targetOffset: (i - 1) * 2.1, phase: i * 1.9 });
    }

    g.add(new THREE.AmbientLight(0xffffff, 0.28));
    const spot = new THREE.DirectionalLight(0xffffff, 2.0);
    spot.position.set(-10, 18, 12);
    g.add(spot);
  }

  private buildSecretLabSet(): void {
    const g = this.makeGroup('secret_lab');
    const wallMat = this.mat(0x2d2d2d, 0.65, 0.2);
    const floorMat = this.mat(0x181818, 0.22, 0.55);
    const glassMat = this.track(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.16,
      roughness: 0.08,
      metalness: 0.4,
    }));
    const coreMat = this.mat(0xffffff, 0.15, 0.2, 0xffffff, 2.0);

    const floor = this.box(26, 0.3, 24, floorMat);
    floor.position.set(0, -0.15, 0);
    g.add(floor);

    const backWall = this.box(26, 9, 0.8, wallMat);
    backWall.position.set(0, 4.5, -10);
    g.add(backWall);
    const ceil = this.box(26, 0.5, 24, wallMat);
    ceil.position.set(0, 8.6, 0);
    g.add(ceil);

    // Overhead fluorescent strips
    for (const z of [-6, -1, 4]) {
      const strip = this.box(10, 0.12, 0.35, this.mat(0xffffff, 0.1, 0.1, 0xffffff, 2.4));
      strip.position.set(0, 8.2, z);
      g.add(strip);
      const pl = new THREE.PointLight(0xffffff, 2.2, 18, 1.8);
      pl.position.set(0, 7.6, z);
      g.add(pl);
      this.labFlickerLights.push(pl);
    }

    // Pulsing glass containment tanks
    const cylGeo = this.track(new THREE.CylinderGeometry(1.05, 1.05, 5.2, 18));
    const coreGeo = this.track(new THREE.CylinderGeometry(0.28, 0.28, 3.8, 12));
    for (const sx of [-6.8, -3.8, 3.8, 6.8]) {
      const tank = new THREE.Mesh(cylGeo, glassMat);
      tank.position.set(sx, 2.8, -6.2);
      const core = new THREE.Mesh(coreGeo, coreMat.clone());
      core.position.set(sx, 2.8, -6.2);
      const capB = this.box(2.4, 0.45, 2.4, wallMat);
      capB.position.set(sx, 0.22, -6.2);
      g.add(tank, core, capB);
      this.labCores.push(core);
    }

    // Heavy twin blast doors behind tanks (slide shut during 'vanished')
    const doorMat = this.mat(0x1f1f1f, 0.45, 0.72);
    this.vaultDoorLeft = this.box(3.4, 6.4, 0.6, doorMat);
    this.vaultDoorLeft.position.set(-4.2, 3.2, -9.2);
    this.vaultDoorRight = this.box(3.4, 6.4, 0.6, doorMat);
    this.vaultDoorRight.position.set(4.2, 3.2, -9.2);
    g.add(this.vaultDoorLeft, this.vaultDoorRight);

    // Central terminal desk
    const desk = this.box(3.8, 1.0, 1.6, this.mat(0x161616, 0.3, 0.6));
    desk.position.set(0, 0.5, -1.8);
    g.add(desk);

    // Floating rotating 2026 Charter hologram above terminal
    const holo = new THREE.Group();
    holo.position.set(0, 2.1, -1.8);
    const frameGeo = this.track(new THREE.OctahedronGeometry(0.75, 0));
    const frameMat = this.track(new THREE.MeshBasicMaterial({
      color: 0xffffff,
      wireframe: true,
      transparent: true,
      opacity: 0.78,
    }));
    holo.add(new THREE.Mesh(frameGeo, frameMat));
    const innerRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(1.1, 0.025, 8, 36)),
      frameMat
    );
    innerRing.rotation.x = Math.PI * 0.4;
    holo.add(innerRing);
    g.add(holo);
    this.charterHolo = holo;

    // Dr. Elias Voss character rig
    this.vossRig = buildCharacterRig(this.textures, { coatStyle: 'trench', hat: 'none' });
    this.vossRig.root.position.set(0, 0, -0.35);
    this.vossRig.root.rotation.y = Math.PI;
    g.add(this.vossRig.root);

    // Dropped spinning passkey prop for 'vanished'
    this.droppedKey = this.box(0.32, 0.05, 0.48, this.mat(0xffffff, 0.2, 0.9, 0xffffff, 1.4));
    this.droppedKey.position.set(0.85, 0.12, 0.2);
    this.droppedKey.visible = false;
    g.add(this.droppedKey);

    this.emergencyBeacon = new THREE.SpotLight(0xffffff, 0, 22, Math.PI * 0.25, 0.5, 1.2);
    this.emergencyBeacon.position.set(0, 7.5, -2.5);
    this.emergencyBeacon.target.position.set(0, 0, 0);
    g.add(this.emergencyBeacon, this.emergencyBeacon.target);

    g.add(new THREE.AmbientLight(0xffffff, 0.22));
  }

  private buildDetectiveDeskSet(): void {
    const g = this.makeGroup('detective_desk');
    const wall = this.mat(0x161616, 0.85, 0.05);
    const deskMat = this.mat(0x202020, 0.35, 0.38);

    const floor = this.box(16, 0.2, 16, this.mat(0x101010, 0.5, 0.25));
    floor.position.y = -0.1;
    const backWall = this.box(16, 8, 0.5, wall);
    backWall.position.set(0, 4, -4.5);
    g.add(floor, backWall);

    // Venetian blind rain window casting stark white noir slats
    for (let i = 0; i < 8; i++) {
      const slat = this.box(5.6, 0.12, 0.08, this.mat(0xf5f5f5, 0.2, 0.1, 0xffffff, 1.3));
      slat.position.set(-2.2, 2.2 + i * 0.38, -4.18);
      g.add(slat);
    }

    // Detective desk
    const desk = this.box(4.6, 0.18, 2.2, deskMat);
    desk.position.set(0, 1.0, 0);
    g.add(desk);
    for (const sx of [-2.0, 2.0]) {
      const leg = this.box(0.25, 1.0, 1.8, deskMat);
      leg.position.set(sx, 0.5, 0);
      g.add(leg);
    }

    // Glowing encrypted terminal monitor
    const stand = this.box(0.25, 0.45, 0.25, this.mat(0x0c0c0c, 0.3, 0.8));
    stand.position.set(0, 1.25, -0.35);
    const frame = this.box(2.35, 1.48, 0.14, this.mat(0x0a0a0a, 0.3, 0.8));
    frame.position.set(0, 2.0, -0.35);
    const screenGeo = this.track(new THREE.PlaneGeometry(2.14, 1.3));
    const screenMat = this.track(new THREE.MeshBasicMaterial({ map: this.terminalTex }));
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(0, 2.0, -0.27);
    g.add(stand, frame, screen);

    // Detective Marc Delacroix silhouette beside desk
    this.detectiveRig = buildCharacterRig(this.textures, {
      coatStyle: 'trench',
      hat: 'fedora',
      isProtagonist: true,
    });
    this.detectiveRig.root.position.set(2.1, 0, -0.6);
    this.detectiveRig.root.rotation.y = -Math.PI * 0.65;
    g.add(this.detectiveRig.root);

    // Desk lamp volumetric light
    const lampLight = new THREE.PointLight(0xffffff, 2.8, 12, 1.6);
    lampLight.position.set(0, 2.6, 0.9);
    const windowLight = new THREE.DirectionalLight(0xffffff, 1.4);
    windowLight.position.set(-6, 5, -4);
    g.add(lampLight, windowLight, new THREE.AmbientLight(0xffffff, 0.18));
  }

  private drawTerminal(progress: number): void {
    const ctx = this.terminalCtx;
    const w = this.terminalCanvas.width;
    const h = this.terminalCanvas.height;
    ctx.fillStyle = '#040404';
    ctx.fillRect(0, 0, w, h);

    // Subtle scanlines
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);

    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, w - 32, h - 32);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px "IBM Plex Mono", monospace';
    ctx.fillText('VANTAGE // DEAD LINE 04', 34, 54);

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(34, 68, w - 68, 1);

    const lines = [
      'INCOMING ENCRYPTED TRANSMISSION',
      'SENDER: UNKNOWN [CIPHER 2026-49]',
      'SUBJECT: DR. ELIAS VOSS — MISSING',
      'COORDINATES: PLACE VENDÔME · 02:14',
      '',
      '> THEY THOUGHT THE TRUTH',
      '> COULD BE ERASED.',
      '> THEY WERE WRONG.',
      '> BECAUSE SOMEONE REMEMBERED.',
    ];

    ctx.font = '15px "IBM Plex Mono", monospace';
    const maxChars = Math.floor(progress * 260);
    let used = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (used >= maxChars) break;
      const take = Math.min(line.length, maxChars - used);
      used += line.length;
      const isHighlight = i >= 5;
      ctx.fillStyle = isHighlight ? '#ffffff' : 'rgba(230,230,230,0.88)';
      ctx.fillText(line.slice(0, take), 34, 102 + i * 23);
    }

    if (Math.floor(performance.now() / 420) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(34, h - 42, 12, 16);
    }

    this.terminalTex.needsUpdate = true;
  }

  public setScene(sceneId: IntroChapter['scene']): void {
    this.activeSceneId = sceneId;
    for (const grp of Object.values(this.groups)) grp.visible = false;

    const mapGroup: Record<IntroChapter['scene'], string> = {
      city_aerial: 'city_aerial',
      street_arteries: 'street_arteries',
      vantage_spire: 'vantage_spire',
      surveillance: 'surveillance',
      secret_lab: 'secret_lab',
      discovery: 'secret_lab',
      vanished: 'secret_lab',
      detective_desk: 'detective_desk',
    };

    const g = this.groups[mapGroup[sceneId]];
    if (g) g.visible = true;

    const rainy =
      sceneId === 'city_aerial' ||
      sceneId === 'street_arteries' ||
      sceneId === 'vantage_spire' ||
      sceneId === 'surveillance' ||
      sceneId === 'detective_desk';
    this.rainLines.visible = rainy;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density =
        sceneId === 'city_aerial' ? 0.015 :
        sceneId === 'street_arteries' ? 0.022 :
        sceneId === 'vantage_spire' ? 0.012 :
        sceneId === 'detective_desk' ? 0.035 : 0.026;
    }

    if (this.vossRig) this.vossRig.root.visible = sceneId !== 'vanished';
    if (this.droppedKey) this.droppedKey.visible = sceneId === 'vanished';
    if (this.charterHolo) this.charterHolo.visible = sceneId !== 'vanished';
    if (this.emergencyBeacon) this.emergencyBeacon.intensity = sceneId === 'vanished' ? 4.2 : 0;
  }

  public render(sceneProgress: number, globalTime: number, dt: number): void {
    const p = Math.max(0, Math.min(1, sceneProgress));
    const ease = p * p * (3 - 2 * p);

    // Rain update
    if (this.rainLines.visible) {
      this.rainMat.opacity = this.activeSceneId === 'detective_desk' ? 0.25 : 0.42;
      const arr = this.rainPositions;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= 26 * dt;
        arr[i + 4] -= 26 * dt;
        if (arr[i + 1] < -2) {
          const y = 24 + Math.random() * 6;
          arr[i + 1] = y;
          arr[i + 4] = y - 1.35;
        }
      }
      (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    switch (this.activeSceneId) {
      case 'city_aerial': {
        this.camera.fov = 52;
        this.camera.position.set(
          Math.sin(p * 1.4) * 9,
          30 - ease * 11,
          28 - ease * 62
        );
        this.camera.lookAt(Math.sin(p * 0.9) * 3, 14, -40 - ease * 20);
        this.searchlights.forEach((s, i) => {
          s.rotation.z = Math.sin(globalTime * 0.5 + i * 2.1) * 0.48;
          s.rotation.x = Math.cos(globalTime * 0.35 + i) * 0.28;
        });
        this.drones.forEach((d, i) => {
          d.position.z += (i % 2 === 0 ? 1 : -1) * 6 * dt;
          if (d.position.z > 20) d.position.z = -90;
          if (d.position.z < -90) d.position.z = 20;
        });
        break;
      }

      case 'street_arteries': {
        this.camera.fov = 50;
        this.camera.position.set(Math.sin(globalTime * 0.6) * 0.8, 2.2 + ease * 0.6, 16 - ease * 36);
        this.camera.lookAt(0, 3.0, -35 - ease * 20);
        this.vehicles.forEach((v) => {
          v.group.position.z += v.speed * v.dir * dt;
          if (v.dir === 1 && v.group.position.z > v.limitZ) v.group.position.z = -55;
          if (v.dir === -1 && v.group.position.z < -55) v.group.position.z = v.limitZ;
        });
        this.walkers.forEach((w) => {
          w.z += w.speed * w.dir * dt;
          if (w.dir === 1 && w.z > w.limitZ) w.z = -28;
          if (w.dir === -1 && w.z < -28) w.z = w.limitZ;
          w.rig.root.position.set(w.x, 0.3, w.z);
          updateCharacterPose(w.rig, globalTime + w.phase, w.speed, false, false, false);
        });
        break;
      }

      case 'vantage_spire': {
        this.camera.fov = 54;
        const angle = -0.35 + ease * 0.72;
        this.camera.position.set(Math.sin(angle) * 24, 6 + ease * 24, -24 + Math.cos(angle) * 32);
        this.camera.lookAt(0, 26 + ease * 18, -24);
        this.holoRings.forEach((r, i) => {
          r.rotation.z += dt * (i % 2 === 0 ? 0.35 : -0.28);
          r.rotation.y += dt * 0.14;
        });
        if (this.scanPlane) {
          this.scanPlane.position.y = 10 + ((globalTime * 8) % 52);
        }
        break;
      }

      case 'surveillance': {
        this.camera.fov = 44;
        this.camera.position.set(-7 + ease * 14, 3.2, 8 - ease * 3.5);
        this.camera.lookAt(0, 6.0, -4.5);
        this.camerasCctv.forEach((u) => {
          u.pivot.rotation.y = Math.sin(globalTime * 0.75 + u.phase) * 0.55;
        });
        break;
      }

      case 'secret_lab': {
        this.camera.fov = 46;
        this.camera.position.set(Math.sin(p * 1.1) * 4.2, 2.8, 8.8 - ease * 5.8);
        this.camera.lookAt(0, 2.0, -2.5);
        this.updateLabAmbience(globalTime, false);
        if (this.vossRig) updateCharacterPose(this.vossRig, globalTime, 0, false, false, false);
        break;
      }

      case 'discovery': {
        this.camera.fov = 38;
        const a = -0.8 + ease * 1.65;
        this.camera.position.set(Math.sin(a) * 3.8, 2.25 - ease * 0.3, -1.6 + Math.cos(a) * 3.8);
        this.camera.lookAt(0, 1.9, -1.5);
        this.updateLabAmbience(globalTime, false);
        if (this.charterHolo) {
          this.charterHolo.rotation.y += dt * 1.25;
          this.charterHolo.position.y = 2.05 + Math.sin(globalTime * 2.2) * 0.1;
        }
        break;
      }

      case 'vanished': {
        this.camera.fov = 48;
        this.camera.position.set(Math.sin(p * 0.7) * 1.8, 2.2 + ease * 1.5, 2.2 + ease * 6.8);
        this.camera.lookAt(0, 1.5, -4.5);
        this.updateLabAmbience(globalTime, true);
        if (this.vaultDoorLeft && this.vaultDoorRight) {
          const close = Math.min(1, p * 1.3);
          this.vaultDoorLeft.position.x = -4.2 + close * 2.5;
          this.vaultDoorRight.position.x = 4.2 - close * 2.5;
        }
        if (this.droppedKey) {
          this.droppedKey.rotation.y += dt * 1.2;
        }
        if (this.emergencyBeacon) {
          this.emergencyBeacon.target.position.x = Math.sin(globalTime * 2.8) * 5;
          this.emergencyBeacon.intensity = 2.5 + Math.sin(globalTime * 6.0) * 1.6;
        }
        break;
      }

      case 'detective_desk': {
        this.camera.fov = 40;
        this.camera.position.set(-1.3 + ease * 1.3, 2.28 - ease * 0.24, 4.4 - ease * 2.45);
        this.camera.lookAt(0, 1.98, -0.35);
        if (this.detectiveRig) {
          updateCharacterPose(this.detectiveRig, globalTime * 0.6, 0, false, false, false);
        }
        if (globalTime - this.lastTerminalTick > 0.12) {
          this.lastTerminalTick = globalTime;
          this.drawTerminal(Math.min(1, p * 1.15));
        }
        break;
      }
    }

    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }

  private updateLabAmbience(globalTime: number, alarmed: boolean): void {
    this.labCores.forEach((c, i) => {
      const m = c.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = alarmed
        ? 0.4 + Math.abs(Math.sin(globalTime * 4.5 + i)) * 2.0
        : 1.4 + Math.sin(globalTime * 1.8 + i) * 0.45;
    });
    this.labFlickerLights.forEach((pl, i) => {
      const flick = Math.sin(globalTime * (11 + i * 3)) > 0.94 ? 0.5 : 1.0;
      pl.intensity = (alarmed ? 0.9 : 2.1) * flick;
    });
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1.0 ? 64 : aspect > 2.15 ? 45 : 48;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onResizeBound);
    this.textures.disposeAll();
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        // ignore
      }
    }
    this.renderer.dispose();
  }
}
