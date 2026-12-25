import * as THREE from 'three';
import {
  AABB,
  ClueSpec,
  DistrictId,
  DoorSpec,
  NpcSpec,
  PickupSpec,
  SpawnPoint,
} from './types';
import { CLUE_SPECS, DISTRICTS } from './story';
import { getSignTexture, MonochromeTextureSet } from './textures';
import {
  DISTRICT_WEATHER_PROFILES,
  DistrictWeatherProfile,
  RainSubZone,
  ShelterBox,
} from './weather';
import {
  buildBench,
  buildBrutalistVehicle,
  buildClueProp,
  buildDoorPortal,
  buildMetroTrain,
  buildMonumentObelisk,
  buildStreetLamp,
  buildTerminalDesk,
} from './models';

export interface SteamEmitter {
  x: number;
  y: number;
  z: number;
}

export interface BuiltDistrict {
  id: DistrictId;
  group: THREE.Group;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  colliders: AABB[];
  doors: DoorSpec[];
  doorMeshes: Map<string, THREE.Group>;
  spawns: Record<string, SpawnPoint>;
  clues: ClueSpec[];
  clueMeshes: Map<string, THREE.Group>;
  pickups: PickupSpec[];
  pickupMeshes: Map<string, THREE.Object3D>;
  npcSpecs: NpcSpec[];
  steamEmitters: SteamEmitter[];
  hasRain: boolean;
  weatherProfile: DistrictWeatherProfile;
  shelters: ShelterBox[];
  rainSubZones: RainSubZone[];
  groundMaterial: THREE.MeshStandardMaterial | null;
  keyLight: THREE.DirectionalLight | null;
  keyLightBaseIntensity: number;
  hemiLight: THREE.HemisphereLight | null;
  hemiLightBaseIntensity: number;
  fogColor: number;
  fogDensity: number;
  bgColor: number;
  surface: 'stone' | 'metal' | 'tile';
  animatedObjects: { obj: THREE.Object3D; kind: 'swing' | 'pulse' | 'train' | 'float'; baseY: number; phase: number }[];
  dispose: () => void;
}

export function buildDistrict(
  id: DistrictId,
  textures: MonochromeTextureSet,
  collectedClues: Set<string>,
  collectedPickups: Set<string>,
  unlockedDoors: Set<string>,
  inventoryIds: Set<string>
): BuiltDistrict {
  const group = new THREE.Group();
  const colliders: AABB[] = [];
  const doors: DoorSpec[] = [];
  const doorMeshes = new Map<string, THREE.Group>();
  const spawns: Record<string, SpawnPoint> = {};
  const pickups: PickupSpec[] = [];
  const pickupMeshes = new Map<string, THREE.Object3D>();
  const npcSpecs: NpcSpec[] = [];
  const steamEmitters: SteamEmitter[] = [];
  const shelters: ShelterBox[] = [];
  const rainSubZones: RainSubZone[] = [];
  const animatedObjects: BuiltDistrict['animatedObjects'] = [];
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  let groundMaterial: THREE.MeshStandardMaterial | null = null;
  let keyLight: THREE.DirectionalLight | null = null;
  let keyLightBaseIntensity = 1.8;
  let hemiLight: THREE.HemisphereLight | null = null;
  let hemiLightBaseIntensity = 0.85;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Shared materials per district
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6e6e6e,
      map: textures.concreteMap,
      bumpMap: textures.concreteBump,
      bumpScale: 0.08,
      roughness: 0.82,
      metalness: 0.08,
    })
  );
  const darkConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262626,
      map: textures.concreteMap,
      roughness: 0.72,
      metalness: 0.14,
    })
  );
  const whiteConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8d8d8,
      map: textures.concreteMap,
      roughness: 0.55,
      metalness: 0.08,
    })
  );
  const towerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.towerFacadeMap,
      emissive: 0xffffff,
      emissiveMap: textures.towerFacadeEmissive,
      emissiveIntensity: 0.72,
      roughness: 0.35,
      metalness: 0.45,
    })
  );
  const wetGroundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x909090,
      map: textures.wetAsphaltMap,
      roughnessMap: textures.wetAsphaltRough,
      roughness: 0.55,
      metalness: 0.32,
    })
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x454545,
      map: textures.steelGrateMap,
      roughness: 0.42,
      metalness: 0.78,
    })
  );
  const marbleFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdcdcdc,
      map: textures.corporateFloorMap,
      roughnessMap: textures.corporateFloorRough,
      roughness: 0.25,
      metalness: 0.22,
    })
  );
  const metroWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd2d2d2,
      map: textures.metroTileMap,
      roughness: 0.45,
      metalness: 0.12,
    })
  );
  const glowStripMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));

  function addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    collide = true,
    castShadow = true,
    receiveShadow = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    group.add(m);
    if (collide) {
      colliders.push({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        maxY: y + h * 0.5,
      });
    }
    return m;
  }

  function addDoor(spec: DoorSpec): void {
    doors.push(spec);
    const isUnlocked =
      unlockedDoors.has(spec.id) ||
      (!spec.requiredItemId && !spec.keypadCode) ||
      (spec.requiredItemId ? inventoryIds.has(spec.requiredItemId) : false);
    const mesh = buildDoorPortal(textures, spec, !isUnlocked);
    group.add(mesh);
    doorMeshes.set(spec.id, mesh);
  }

  function addSign(title: string, subtitle: string, x: number, y: number, z: number, rotY: number, w = 5.2, h = 1.9, inverted = false): void {
    const tex = getSignTexture(textures, title, subtitle, inverted);
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(w, h)),
      trackMat(new THREE.MeshBasicMaterial({ map: tex }))
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    group.add(mesh);
  }

  function addFloor(w: number, d: number, mat: THREE.Material, y = 0): void {
    const geo = trackGeo(new THREE.PlaneGeometry(w, d));
    geo.rotateX(-Math.PI / 2);
    const f = new THREE.Mesh(geo, mat);
    f.position.y = y;
    f.receiveShadow = true;
    group.add(f);
  }

  function addCeilingLightStrip(x: number, y: number, z: number, w: number, d: number): void {
    const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.14, d)), glowStripMat);
    strip.position.set(x, y, z);
    group.add(strip);
  }

  function addPickup(p: PickupSpec): void {
    pickups.push(p);
    if (collectedPickups.has(p.id)) return;
    const g = new THREE.Group();
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: p.type === 'medstim' ? 0xffffff : 0xb8b8b8,
        emissive: 0xffffff,
        emissiveIntensity: p.type === 'medstim' ? 0.35 : 0.16,
        roughness: 0.3,
        metalness: 0.55,
      })
    );
    if (p.type === 'medstim') {
      const bar1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.12, 0.12)), mat);
      const bar2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.12, 0.36)), mat);
      g.add(bar1, bar2);
    } else {
      const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.2, 0.22)), mat);
      g.add(box);
    }
    g.position.set(p.x, 0.22, p.z);
    group.add(g);
    pickupMeshes.set(p.id, g);
    animatedObjects.push({ obj: g, kind: 'float', baseY: 0.22, phase: p.x * 0.7 });
  }

  function addSkylineRing(radiusX: number, radiusZ: number): void {
    const ringSpecs = [
      [-radiusX - 10, -radiusZ - 14, 18, 62, 16],
      [0, -radiusZ - 18, 22, 74, 16],
      [radiusX + 10, -radiusZ - 14, 18, 56, 16],
      [-radiusX - 14, -4, 16, 48, 18],
      [radiusX + 14, -4, 16, 52, 18],
      [-radiusX - 12, radiusZ + 12, 20, 44, 14],
      [0, radiusZ + 16, 26, 40, 14],
      [radiusX + 12, radiusZ + 12, 20, 46, 14],
    ];
    for (const [x, z, w, h, d] of ringSpecs) {
      addBox(w, h, d, x, h * 0.5, z, towerMat, false, false, false);
    }
  }

  function addLights(
    keyIntensity: number,
    keyPos: [number, number, number],
    hemiSky: number,
    hemiGround: number,
    hemiIntensity: number,
    accentPoints: [number, number, number, number, number][]
  ): void {
    const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, hemiIntensity);
    group.add(hemi);
    hemiLight = hemi;
    hemiLightBaseIntensity = hemiIntensity;

    const key = new THREE.DirectionalLight(0xffffff, keyIntensity);
    key.position.set(keyPos[0], keyPos[1], keyPos[2]);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 90;
    const sc = 26;
    key.shadow.camera.left = -sc;
    key.shadow.camera.right = sc;
    key.shadow.camera.top = sc;
    key.shadow.camera.bottom = -sc;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.03;
    group.add(key);
    keyLight = key;
    keyLightBaseIntensity = keyIntensity;

    const rim = new THREE.DirectionalLight(0xd8d8d8, 0.75);
    rim.position.set(-keyPos[0], keyPos[1] * 0.7, -keyPos[2]);
    group.add(rim);

    for (const [px, py, pz, intensity, dist] of accentPoints) {
      const pt = new THREE.PointLight(0xffffff, intensity, dist, 1.8);
      pt.position.set(px, py, pz);
      group.add(pt);
    }
  }

  let bounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
  let hasRain = false;
  let fogColor = 0x111111;
  let fogDensity = 0.022;
  let bgColor = 0x0b0b0b;
  let surface: 'stone' | 'metal' | 'tile' = 'stone';

  const weatherProfile = DISTRICT_WEATHER_PROFILES[id];
  if (id === 'financial') {
    bounds = { minX: -20, maxX: 20, minZ: -19, maxZ: 19 };
    hasRain = weatherProfile.allowRain;
    fogColor = weatherProfile.fogColorDry;
    fogDensity = weatherProfile.fogBase;
    bgColor = 0x0d0d0d;
    surface = 'stone';
    groundMaterial = wetGroundMat;

    addFloor(140, 140, wetGroundMat);
    addSkylineRing(26, 24);

    // Brutalist plaza curb ring & monumental obelisk
    const obelisk = buildMonumentObelisk(textures);
    obelisk.position.set(0, 0, -4.2);
    group.add(obelisk);
    colliders.push({ minX: -2.4, maxX: 2.4, minZ: -6.6, maxZ: -1.8, maxY: 6 });

    // Flanking architectural arcade colonnades
    for (const side of [-1, 1]) {
      addBox(2.4, 24, 38, side * 21.5, 12, 0, towerMat, true);
      for (let z = -14; z <= 14; z += 7) {
        addBox(1.1, 7.5, 1.1, side * 16.5, 3.75, z, concreteMat, true);
      }
      // Elevated skybridge / overhang (physically shelters colonnade below from rain)
      addBox(4.0, 1.2, 34, side * 18.2, 7.6, 0, darkConcreteMat, false);
      shelters.push({
        minX: side === -1 ? -21 : 16.0,
        maxX: side === -1 ? -16.0 : 21,
        minZ: -17.5,
        maxZ: 17.5,
        roofY: 7.2,
      });
    }
    addBox(46, 28, 3, 0, 14, -20.5, towerMat, true);
    addBox(46, 22, 3, 0, 11, 20.5, concreteMat, true);

    // Dramatic elevated walkway spanning across north end (sheltered strip below)
    addBox(36, 2.2, 4.2, 0, 10.5, -12, darkConcreteMat, false);
    shelters.push({ minX: -18, maxX: 18, minZ: -14.2, maxZ: -9.8, roofY: 9.6 });
    addSign('HELIOS-VANCE', 'SECTOR 01 · PLACE VENDÔME', 0, 10.6, -9.85, 0, 8.6, 1.8, true);

    // Designated downtown avenue intermittent rain pocket (flanking colonnades remain sheltered & dry)
    rainSubZones.push({
      id: 'fin_central_plaza',
      label: 'Downtown Avenue',
      minX: -16.0,
      maxX: 16.0,
      minZ: -9.8,
      maxZ: 18.0,
      intensityMult: 1.0,
      densityMult: 1.0,
      audioMult: 1.0,
    });

    // Streetlamps with volumetric monochrome light cones
    const lampCoords: [number, number, number][] = [
      [-9, -9, Math.PI * 0.25],
      [9, -9, -Math.PI * 0.25],
      [-9, 7, Math.PI * 0.75],
      [9, 7, -Math.PI * 0.75],
      [-14, 0, Math.PI * 0.5],
      [14, 0, -Math.PI * 0.5],
    ];
    for (const [lx, lz, rot] of lampCoords) {
      const lamp = buildStreetLamp(textures, 5.6, true);
      lamp.position.set(lx, 0, lz);
      lamp.rotation.y = rot;
      group.add(lamp);
    }

    // Parked brutalist noir sedans
    const car1 = buildBrutalistVehicle(textures);
    car1.position.set(-10.5, 0, 11.5);
    car1.rotation.y = Math.PI * 0.48;
    group.add(car1);
    colliders.push({ minX: -13.0, maxX: -8.0, minZ: 10.2, maxZ: 12.8, maxY: 1.5 });

    const car2 = buildBrutalistVehicle(textures);
    car2.position.set(11.0, 0, 12.2);
    car2.rotation.y = -Math.PI * 0.52;
    group.add(car2);
    colliders.push({ minX: 8.5, maxX: 13.5, minZ: 10.9, maxZ: 13.5, maxY: 1.5 });

    // Benches
    const b1 = buildBench();
    b1.position.set(-5.2, 0, -1.0);
    b1.rotation.y = Math.PI * 0.5;
    group.add(b1);

    steamEmitters.push({ x: -13, y: 0.2, z: -13 }, { x: 13, y: 0.2, z: 4 });

    // Doors linking to 5 districts!
    addDoor({ id: 'fin_to_corp', label: 'Vance Spire HQ', targetDistrict: 'corporate', targetSpawn: 'from_financial', x: 0, z: -18.5, rotY: 0, width: 3.8, height: 4.4, style: 'glass' });
    addDoor({ id: 'fin_to_metro', label: 'Metro Bastille-0', targetDistrict: 'metro', targetSpawn: 'from_financial', x: 0, z: 18.5, rotY: Math.PI, width: 3.4, style: 'metro' });
    addDoor({ id: 'fin_to_res', label: 'Passy-Nord', targetDistrict: 'residential', targetSpawn: 'from_financial', x: -19.5, z: 2.0, rotY: Math.PI * 0.5, style: 'arch' });
    addDoor({ id: 'fin_to_police', label: 'Precinct 04', targetDistrict: 'police', targetSpawn: 'from_financial', x: 19.5, z: -5.0, rotY: -Math.PI * 0.5, style: 'double' });
    addDoor({ id: 'fin_to_aband', label: 'Archive Alley', targetDistrict: 'abandoned', targetSpawn: 'from_financial', x: 19.5, z: 9.0, rotY: -Math.PI * 0.5, style: 'hatch' });
    addDoor({ id: 'fin_to_oldcity', label: 'Quartier Ancien', targetDistrict: 'old_city', targetSpawn: 'from_financial', x: -19.5, z: -8.0, rotY: Math.PI * 0.5, style: 'arch' });
    addDoor({ id: 'fin_to_gov', label: 'Palais du Conseil', targetDistrict: 'government', targetSpawn: 'from_financial', x: 10.0, z: -18.5, rotY: 0, style: 'double' });

    spawns.default = { x: 0, z: 11.5, yaw: 0 };
    spawns.from_corporate = { x: 0, z: -15.2, yaw: Math.PI };
    spawns.from_metro = { x: 0, z: 15.2, yaw: 0 };
    spawns.from_residential = { x: -16.2, z: 2.0, yaw: Math.PI * 0.5 };
    spawns.from_police = { x: 16.2, z: -5.0, yaw: -Math.PI * 0.5 };
    spawns.from_abandoned = { x: 16.2, z: 9.0, yaw: -Math.PI * 0.5 };
    spawns.from_oldcity = { x: -16.2, z: -8.0, yaw: Math.PI * 0.5 };
    spawns.from_government = { x: 10.0, z: -15.2, yaw: Math.PI };

    addPickup({ id: 'pk_fin_ammo', type: 'ammo', label: '9mm Suppressed Rounds', x: -12.5, z: -12.0, amount: 8 });
    addPickup({ id: 'pk_fin_med', type: 'medstim', label: 'Emergency Med-Stim', x: 11.5, z: -12.5, amount: 1 });

    // Living city NPCs
    npcSpecs.push(
      { id: 'npc_fin_commuter_1', name: 'Commuter', role: 'citizen', x: -6.5, z: 5, yaw: 0, coatStyle: 'trench', hat: 'fedora', patrolPoints: [{ x: -6.5, z: 10 }, { x: -6.5, z: -10 }, { x: 6.5, z: -10 }, { x: 6.5, z: 10 }] },
      { id: 'npc_fin_commuter_2', name: 'Executive', role: 'citizen', x: 7.2, z: -1.5, yaw: Math.PI, coatStyle: 'suit', patrolPoints: [{ x: 12, z: -1 }, { x: 12, z: -14 }, { x: -12, z: -14 }] },
      { id: 'npc_fin_talk_1', name: 'Courier', role: 'citizen', x: -11.5, z: -5.0, yaw: Math.PI * 0.5, converseWithId: 'npc_fin_talk_2', coatStyle: 'civilian' },
      { id: 'npc_fin_talk_2', name: 'Nadia Laurent', role: 'informant', x: -9.8, z: -5.0, yaw: -Math.PI * 0.5, converseWithId: 'npc_fin_talk_1', dialogueId: 'nadia_laurent', coatStyle: 'trench' },
      { id: 'npc_fin_police', name: 'Precinct Guard', role: 'police', x: 12.8, z: -3.5, yaw: -Math.PI * 0.5, coatStyle: 'uniform', hat: 'cap', patrolPoints: [{ x: 13.5, z: -8 }, { x: 13.5, z: 6 }] }
    );

    addLights(2.1, [20, 32, 18], 0xc8c8c8, 0x1a1a1a, 0.9, [
      [0, 6.5, -4.2, 24, 18],
      [-9, 5, -9, 14, 14],
      [9, 5, -9, 14, 14],
      [0, 5, 16, 16, 14],
    ]);
  } else if (id === 'corporate') {
    bounds = { minX: -16, maxX: 16, minZ: -15, maxZ: 15 };
    hasRain = false;
    fogColor = weatherProfile.fogColorDry;
    fogDensity = weatherProfile.fogBase;
    bgColor = 0x121212;
    surface = 'tile';
    groundMaterial = marbleFloorMat;

    addFloor(36, 34, marbleFloorMat);
    addBox(36, 1, 34, 0, 12.5, 0, whiteConcreteMat, false, false, false);
    addBox(36, 13, 1.5, 0, 6.5, -16, whiteConcreteMat, true);
    addBox(36, 13, 1.5, 0, 6.5, 16, darkConcreteMat, true);
    addBox(1.5, 13, 34, -17, 6.5, 0, whiteConcreteMat, true);
    addBox(1.5, 13, 34, 17, 6.5, 0, whiteConcreteMat, true);

    // Monumental interior atrium columns & stark ceiling skylight strips
    for (const x of [-10, 10]) {
      for (const z of [-8, 0, 8]) {
        addBox(1.6, 12, 1.6, x, 6, z, darkConcreteMat, true);
      }
      addCeilingLightStrip(x * 0.5, 11.9, 0, 0.65, 24);
    }
    addCeilingLightStrip(0, 11.9, -4, 4.5, 0.8);

    // Executive Director desk near north atrium wall
    const desk = buildTerminalDesk();
    desk.position.set(0, 0, -9.5);
    group.add(desk);
    colliders.push({ minX: -1.6, maxX: 1.6, minZ: -10.2, maxZ: -8.8, maxY: 1.2 });

    // Central floating geometric sculpture (Helios monolith)
    const sculp = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(1.55, 0)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9, roughness: 0.12 }))
    );
    sculp.position.set(0, 4.2, 1.0);
    sculp.castShadow = true;
    group.add(sculp);
    animatedObjects.push({ obj: sculp, kind: 'float', baseY: 4.2, phase: 0 });

    const plinth = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.4, 1.6, 0.9, 16)),
      darkConcreteMat
    );
    plinth.position.set(0, 0.45, 1.0);
    group.add(plinth);
    colliders.push({ minX: -1.5, maxX: 1.5, minZ: -0.5, maxZ: 2.5, maxY: 1.0 });

    addSign('HELIOS-VANCE', 'PROJECT MNEMOSYNE DIVISION', 0, 7.6, -15.1, 0, 9.2, 2.0, true);

    addDoor({ id: 'corp_to_fin', label: 'Place Vendôme', targetDistrict: 'financial', targetSpawn: 'from_corporate', x: 0, z: 14.8, rotY: Math.PI, width: 3.6, style: 'glass' });
    addDoor({
      id: 'corp_to_police',
      label: 'Inter-Agency Lift',
      targetDistrict: 'police',
      targetSpawn: 'from_corporate',
      x: 15.8,
      z: 3.0,
      rotY: -Math.PI * 0.5,
      style: 'elevator',
      requiredItemId: 'item_police_badge',
      lockedMessage: 'Requires Precinct 04 Clearance Badge.',
    });
    addDoor({
      id: 'corp_to_underworld',
      label: 'Freight Lift -04',
      targetDistrict: 'underworld',
      targetSpawn: 'from_corporate',
      x: -15.8,
      z: -6.0,
      rotY: Math.PI * 0.5,
      style: 'elevator',
      keypadCode: '714',
      keypadHint: 'Check Precinct 04 report or Spire terminal for the sub-basement code.',
    });

    addDoor({ id: 'corp_to_gov', label: 'Palais du Conseil', targetDistrict: 'government', targetSpawn: 'from_corporate', x: 14.8, z: -7.5, rotY: -Math.PI * 0.5, style: 'double' });
    addDoor({ id: 'corp_to_roof', label: 'Rooftop Catwalks', targetDistrict: 'rooftops', targetSpawn: 'from_corporate', x: -14.8, z: 6.5, rotY: Math.PI * 0.5, style: 'hatch' });

    spawns.from_financial = { x: 0, z: 11.8, yaw: 0 };
    spawns.from_police = { x: 12.6, z: 3.0, yaw: -Math.PI * 0.5 };
    spawns.from_underworld = { x: -12.6, z: -6.0, yaw: Math.PI * 0.5 };
    spawns.from_government = { x: 12.2, z: -7.5, yaw: -Math.PI * 0.5 };
    spawns.from_rooftops = { x: -12.2, z: 6.5, yaw: Math.PI * 0.5 };

    addPickup({ id: 'pk_corp_med', type: 'medstim', label: 'Spire Med-Stim', x: 12.5, z: -11.5, amount: 1 });
    addPickup({ id: 'pk_corp_ammo', type: 'ammo', label: 'Security Rounds', x: -12.5, z: 10.5, amount: 8 });

    npcSpecs.push(
      { id: 'npc_julian_vance', name: 'Victor Kane', role: 'executive', x: 2.3, z: -9.8, yaw: -0.35, dialogueId: 'julian_vance', coatStyle: 'suit' },
      { id: 'npc_spire_guard_1', name: 'Spire Operative', role: 'enemy', x: -6.5, z: -2.0, yaw: 0, hostile: false, hp: 70, coatStyle: 'heavy', hat: 'visor', visionRange: 10, patrolPoints: [{ x: -6.5, z: -10 }, { x: -6.5, z: 8 }] },
      { id: 'npc_spire_guard_2', name: 'Security Guard', role: 'police', x: 7.0, z: 8.0, yaw: Math.PI, coatStyle: 'uniform', hat: 'cap', patrolPoints: [{ x: 7, z: 8 }, { x: 7, z: -6 }] }
    );

    addLights(2.4, [6, 18, 8], 0xf0f0f0, 0x3a3a3a, 1.0, [
      [0, 5.5, -9.5, 22, 18],
      [0, 6.0, 1.0, 16, 16],
    ]);
  } else if (id === 'police') {
    bounds = { minX: -15, maxX: 15, minZ: -12, maxZ: 12 };
    hasRain = false;
    fogColor = weatherProfile.fogColorDry;
    fogDensity = weatherProfile.fogBase;
    bgColor = 0x101010;
    surface = 'tile';
    groundMaterial = wetGroundMat;

    addFloor(34, 28, wetGroundMat);
    addBox(34, 1, 28, 0, 8.5, 0, darkConcreteMat, false, false, false);
    addBox(34, 9, 1.5, 0, 4.5, -13, concreteMat, true);
    addBox(34, 9, 1.5, 0, 4.5, 13, concreteMat, true);
    addBox(1.5, 9, 28, -16, 4.5, 0, concreteMat, true);
    addBox(1.5, 9, 28, 16, 4.5, 0, concreteMat, true);

    // Desks & interrogation lamp zone
    const d1 = buildTerminalDesk();
    d1.position.set(6.2, 0, -5.5);
    group.add(d1);
    colliders.push({ minX: 4.6, maxX: 7.8, minZ: -6.2, maxZ: -4.8, maxY: 1.1 });

    const d2 = buildTerminalDesk();
    d2.position.set(-8.2, 0, -4.2);
    group.add(d2);
    colliders.push({ minX: -9.8, maxX: -6.6, minZ: -4.9, maxZ: -3.5, maxY: 1.1 });

    // Holding cell bars on far left
    for (let z = -10; z <= -4; z += 1.0) {
      addBox(0.12, 4.5, 0.12, -12.5, 2.25, z, steelMat, false);
    }
    addBox(0.25, 4.5, 7, -12.5, 2.25, -7, trackMat(new THREE.MeshBasicMaterial({ visible: false })), true, false, false);

    // Overhead stark light strips
    addCeilingLightStrip(-6, 7.9, 0, 4, 0.45);
    addCeilingLightStrip(6, 7.9, 0, 4, 0.45);
    addCeilingLightStrip(0, 7.9, -6, 3.5, 0.45);

    addSign('PRECINCT 04', 'CENTRAL BUREAU · CASE ARCHIVES', 0, 5.6, -12.1, 0, 8.2, 1.8);

    addDoor({ id: 'pol_to_fin', label: 'Place Vendôme', targetDistrict: 'financial', targetSpawn: 'from_police', x: 0, z: 11.8, rotY: Math.PI, style: 'double' });
    addDoor({
      id: 'pol_to_corp',
      label: 'Vance Spire Lift',
      targetDistrict: 'corporate',
      targetSpawn: 'from_police',
      x: 14.8,
      z: 0,
      rotY: -Math.PI * 0.5,
      style: 'elevator',
      requiredItemId: 'item_police_badge',
      lockedMessage: 'Take the clearance badge from Chief Keller or the redacted desk.',
    });

    addDoor({ id: 'pol_to_gov', label: 'Palais du Conseil', targetDistrict: 'government', targetSpawn: 'from_police', x: 14.8, z: -7.0, rotY: -Math.PI * 0.5, style: 'double' });

    spawns.from_financial = { x: 0, z: 9.0, yaw: 0 };
    spawns.from_corporate = { x: 11.8, z: 0, yaw: -Math.PI * 0.5 };
    spawns.from_government = { x: 11.8, z: -7.0, yaw: -Math.PI * 0.5 };

    addPickup({ id: 'pk_pol_ammo', type: 'ammo', label: 'Precinct Ammo Pack', x: -3.5, z: -9.5, amount: 8 });
    addPickup({ id: 'pk_pol_med', type: 'medstim', label: 'Triage Med-Stim', x: 11.2, z: -9.2, amount: 1 });

    npcSpecs.push(
      { id: 'npc_captain_moreau', name: 'Chief Henri Keller', role: 'captain', x: 3.4, z: -5.8, yaw: -0.25, dialogueId: 'captain_moreau', coatStyle: 'uniform', hat: 'cap' },
      { id: 'npc_pol_desk', name: 'Duty Officer', role: 'police', x: -4.0, z: 3.0, yaw: 0.4, coatStyle: 'uniform', hat: 'cap', patrolPoints: [{ x: -4, z: 3 }, { x: 3, z: 3 }] },
      { id: 'npc_pol_detainee', name: 'Tomasz Nowak', role: 'witness', x: -14.0, z: -7.0, yaw: Math.PI * 0.5, dialogueId: 'tomasz_nowak', coatStyle: 'civilian' }
    );

    addLights(1.8, [4, 10, 6], 0xd8d8d8, 0x222222, 0.85, [
      [6.2, 4.2, -5.5, 22, 14],
      [-8.2, 4.2, -4.2, 18, 12],
    ]);
  } else if (id === 'residential') {
    bounds = { minX: -17, maxX: 17, minZ: -15, maxZ: 15 };
    hasRain = weatherProfile.allowRain;
    fogColor = weatherProfile.fogColorDry;
    fogDensity = weatherProfile.fogBase;
    bgColor = 0x0b0b0b;
    surface = 'stone';
    groundMaterial = wetGroundMat;

    addFloor(100, 100, wetGroundMat);
    addSkylineRing(22, 20);

    // Brutalist tenement walls with balcony ledges
    addBox(38, 18, 2.5, 0, 9, -16.5, towerMat, true);
    addBox(38, 16, 2.5, 0, 8, 16.5, concreteMat, true);
    addBox(2.5, 18, 34, -18.5, 9, 0, towerMat, true);
    addBox(2.5, 18, 34, 18.5, 9, 0, towerMat, true);

    // Balcony overhangs (physically dry shelter beneath ledges) & courtyard planter block
    addBox(12, 0.5, 2.6, -8, 4.2, -14.2, darkConcreteMat, false);
    addBox(12, 0.5, 2.6, 8, 4.2, -14.2, darkConcreteMat, false);
    shelters.push({ minX: -14.2, maxX: -1.8, minZ: -16.0, maxZ: -12.7, roofY: 4.1 });
    shelters.push({ minX: 1.8, maxX: 14.2, minZ: -16.0, maxZ: -12.7, roofY: 4.1 });
    addBox(4.8, 0.9, 4.8, 0, 0.45, -1.5, concreteMat, true);
    const courtLamp = buildStreetLamp(textures, 5.2, true);
    courtLamp.position.set(0, 0.9, -1.5);
    group.add(courtLamp);

    const bench = buildBench();
    bench.position.set(-7.5, 0, -6.0);
    group.add(bench);
    colliders.push({ minX: -8.6, maxX: -6.4, minZ: -6.5, maxZ: -5.5, maxY: 0.9 });

    const sideLamp = buildStreetLamp(textures, 4.8, true);
    sideLamp.position.set(-9.5, 0, -8.5);
    group.add(sideLamp);

    addSign('PASSY-NORD', 'RESIDENTIAL BLOCK 03', 0, 7.2, -15.1, 0, 7.2, 1.7);

    addDoor({ id: 'res_to_fin', label: 'Place Vendôme', targetDistrict: 'financial', targetSpawn: 'from_residential', x: 16.8, z: 2.0, rotY: -Math.PI * 0.5, style: 'arch' });
    addDoor({ id: 'res_to_aband', label: 'Archive Hall', targetDistrict: 'abandoned', targetSpawn: 'from_residential', x: -16.8, z: -4.0, rotY: Math.PI * 0.5, style: 'hatch' });
    addDoor({ id: 'res_to_metro', label: 'Passy Metro', targetDistrict: 'metro', targetSpawn: 'from_residential', x: 0, z: 14.8, rotY: Math.PI, style: 'metro' });
    addDoor({ id: 'res_to_oldcity', label: 'Quartier Ancien', targetDistrict: 'old_city', targetSpawn: 'from_residential', x: -16.8, z: 7.0, rotY: Math.PI * 0.5, style: 'arch' });
    addDoor({ id: 'res_to_roof', label: 'Rooftop Catwalks', targetDistrict: 'rooftops', targetSpawn: 'from_residential', x: 16.8, z: -7.5, rotY: -Math.PI * 0.5, style: 'hatch' });

    spawns.from_financial = { x: 13.6, z: 2.0, yaw: -Math.PI * 0.5 };
    spawns.from_abandoned = { x: -13.6, z: -4.0, yaw: Math.PI * 0.5 };
    spawns.from_metro = { x: 0, z: 11.6, yaw: 0 };
    spawns.from_oldcity = { x: -13.6, z: 7.0, yaw: Math.PI * 0.5 };
    spawns.from_rooftops = { x: 13.6, z: -7.5, yaw: -Math.PI * 0.5 };

    addPickup({ id: 'pk_res_med', type: 'medstim', label: 'Resident Med-Stim', x: 10.5, z: -11.5, amount: 1 });

    npcSpecs.push(
      { id: 'npc_claire_duval', name: 'Mara Weiss', role: 'informant', x: -6.2, z: -10.5, yaw: 0.4, dialogueId: 'claire_duval', coatStyle: 'trench' },
      { id: 'npc_res_walk', name: 'Tenant', role: 'citizen', x: 6.5, z: 5.5, yaw: Math.PI, coatStyle: 'civilian', patrolPoints: [{ x: 6.5, z: 8 }, { x: 6.5, z: -9 }, { x: -4, z: -9 }] },
      { id: 'npc_res_talk_a', name: 'Night Watch', role: 'citizen', x: 9.0, z: -3.0, yaw: Math.PI * 0.5, converseWithId: 'npc_res_talk_b', coatStyle: 'trench' },
      { id: 'npc_res_talk_b', name: 'Neighbor', role: 'citizen', x: 10.6, z: -3.0, yaw: -Math.PI * 0.5, converseWithId: 'npc_res_talk_a', coatStyle: 'civilian' }
    );

    addLights(1.75, [-18, 28, 12], 0xb8b8b8, 0x161616, 0.85, [
      [0, 6.2, -1.5, 22, 16],
      [-7.5, 4.5, -6.5, 14, 12],
    ]);
  } else if (id === 'metro') {
    bounds = { minX: -18, maxX: 18, minZ: -9.5, maxZ: 9.5 };
    hasRain = false;
    fogColor = weatherProfile.fogColorDry;
    fogDensity = weatherProfile.fogBase;
    bgColor = 0x080808;
    surface = 'tile';
    groundMaterial = wetGroundMat;

    // Platform floor + lower track trench
    addFloor(40, 14, wetGroundMat, 0);
    addFloor(42, 8, steelMat, -1.1);
    // Track rails
    addBox(40, 0.12, 0.18, 0, -0.98, -7.2, glowStripMat, false);
    addBox(40, 0.12, 0.18, 0, -0.98, -9.0, glowStripMat, false);

    // Metro train parked across the far rail
    const train = buildMetroTrain();
    train.position.set(0, -1.0, -8.1);
    group.add(train);
    colliders.push({ minX: -19, maxX: 19, minZ: -10.0, maxZ: -6.2, maxY: 3.0 });

    // Vaulted walls & ceiling
    addBox(40, 8, 1.5, 0, 4, -10.8, metroWallMat, true);
    addBox(40, 8, 1.5, 0, 4, 10.6, metroWallMat, true);
    addBox(1.5, 8, 24, -19.5, 4, 0, metroWallMat, true);
    addBox(1.5, 8, 24, 19.5, 4, 0, metroWallMat, true);
    addBox(40, 1.2, 24, 0, 7.6, 0, darkConcreteMat, false, false, false);

    // Zebra-striped brutalist ceiling light rhythm
    for (let x = -14; x <= 14; x += 7) {
      addCeilingLightStrip(x, 6.9, 1.5, 0.9, 8.2);
      // Structural platform pillars
      addBox(1.2, 7.0, 1.2, x, 3.5, -3.2, concreteMat, true);
    }

    // Ticket booth pedestal
    const booth = buildTerminalDesk();
    booth.position.set(-10.5, 0, -1.5);
    group.add(booth);
    colliders.push({ minX: -12.0, maxX: -9.0, minZ: -2.2, maxZ: -0.8, maxY: 1.0 });

    addSign('BASTILLE-0', 'LINE 0 · CURFEW SERVICE', 0, 5.2, -9.95, 0, 8.4, 1.6);

    addDoor({ id: 'met_to_fin', label: 'Place Vendôme', targetDistrict: 'financial', targetSpawn: 'from_metro', x: 0, z: 9.4, rotY: Math.PI, style: 'metro' });
    addDoor({ id: 'met_to_res', label: 'Passy-Nord', targetDistrict: 'residential', targetSpawn: 'from_metro', x: -18.2, z: 3.5, rotY: Math.PI * 0.5, style: 'metro' });
    addDoor({ id: 'met_to_ind', label: 'Quai de l’Usine', targetDistrict: 'industrial', targetSpawn: 'from_metro', x: 18.2, z: 3.5, rotY: -Math.PI * 0.5, style: 'hatch' });
    addDoor({
      id: 'met_to_under',
      label: 'Maintenance -04',
      targetDistrict: 'underworld',
      targetSpawn: 'from_metro',
      x: 11.5,
      z: 9.4,
      rotY: Math.PI,
      style: 'hatch',
      requiredItemId: 'item_maintenance_key',
      keypadCode: '409',
      keypadHint: 'Use Mara Weiss’s iron key or industrial cargo code 409.',
    });

    addDoor({ id: 'met_to_oldcity', label: 'Quartier Ancien', targetDistrict: 'old_city', targetSpawn: 'from_metro', x: -11.5, z: 9.4, rotY: Math.PI, style: 'metro' });
    addDoor({ id: 'met_to_blacklab', label: 'Black Lab Annex', targetDistrict: 'black_lab', targetSpawn: 'from_metro', x: 18.2, z: -1.5, rotY: -Math.PI * 0.5, style: 'hatch' });

    spawns.from_financial = { x: 0, z: 6.4, yaw: 0 };
    spawns.from_residential = { x: -15.2, z: 3.5, yaw: Math.PI * 0.5 };
    spawns.from_industrial = { x: 15.2, z: 3.5, yaw: -Math.PI * 0.5 };
    spawns.from_underworld = { x: 11.5, z: 6.4, yaw: 0 };
    spawns.from_oldcity = { x: -11.5, z: 6.4, yaw: 0 };
    spawns.from_blacklab = { x: 15.2, z: -1.5, yaw: -Math.PI * 0.5 };

    steamEmitters.push({ x: -14, y: 0.1, z: -5.2 }, { x: 14, y: 0.1, z: -5.2 });
    addPickup({ id: 'pk_met_ammo', type: 'ammo', label: 'Transit Locker Ammo', x: -15.0, z: -0.5, amount: 8 });

    npcSpecs.push(
      { id: 'npc_met_police', name: 'Metro Patrol', role: 'police', x: 4.5, z: 2.0, yaw: Math.PI * 0.5, coatStyle: 'uniform', hat: 'cap', patrolPoints: [{ x: -6, z: 2.5 }, { x: 12, z: 2.5 }] },
      { id: 'npc_met_commuter', name: 'Late Passenger', role: 'citizen', x: -3.5, z: -0.5, yaw: Math.PI, coatStyle: 'trench', hat: 'fedora', patrolPoints: [{ x: -3.5, z: -0.5 }, { x: 3.5, z: -0.5 }] },
      { id: 'npc_met_courier', name: 'Emil Sorin', role: 'witness', x: 9.5, z: 0.5, yaw: -0.5, dialogueId: 'emil_sorin', coatStyle: 'civilian', canFlee: true }
    );

    addLights(1.5, [0, 12, 8], 0xc4c4c4, 0x151515, 0.8, [
      [-10.5, 4.5, -1.5, 16, 12],
      [0, 5.2, 2.0, 18, 16],
      [11.5, 4.2, 5.0, 14, 12],
    ]);
  } else if (id === 'industrial') {
    bounds = { minX: -18, maxX: 18, minZ: -15, maxZ: 15 };
    hasRain = weatherProfile.allowRain;
    fogColor = weatherProfile.fogColorRain;
    fogDensity = weatherProfile.fogBase + weatherProfile.fogRainBoost;
    bgColor = 0x0c0c0c;
    surface = 'metal';
    groundMaterial = steelMat;

    addFloor(90, 90, steelMat);
    addSkylineRing(24, 22);

    // Massive concrete silos & cargo crane gantry
    addBox(38, 14, 2, 0, 7, -16.5, concreteMat, true);
    addBox(38, 12, 2, 0, 6, 16.5, concreteMat, true);
    addBox(2, 14, 34, -19.5, 7, 0, concreteMat, true);
    addBox(2, 14, 34, 19.5, 7, 0, concreteMat, true);

    // Refinery cylinders
    const siloGeo = trackGeo(new THREE.CylinderGeometry(2.6, 2.6, 13, 18));
    for (const [sx, sz] of [[-12, -10], [11, -10]]) {
      const silo = new THREE.Mesh(siloGeo, darkConcreteMat);
      silo.position.set(sx, 6.5, sz);
      silo.castShadow = true;
      silo.receiveShadow = true;
      group.add(silo);
      colliders.push({ minX: sx - 2.7, maxX: sx + 2.7, minZ: sz - 2.7, maxZ: sz + 2.7, maxY: 13 });
    }

    // Shipping containers for tactical stealth cover!
    addBox(4.8, 2.8, 2.4, -3.5, 1.4, 2.5, darkConcreteMat, true);
    addBox(2.4, 2.8, 5.2, 5.5, 1.4, 1.5, concreteMat, true);
    addBox(4.2, 2.4, 2.2, 0, 1.2, -9.5, steelMat, true);

    // Overhead crane beam (provides narrow rain shelter strip directly underneath)
    addBox(36, 1.1, 1.6, 0, 9.2, -3.5, steelMat, false);
    shelters.push({ minX: -18, maxX: 18, minZ: -4.4, maxZ: -2.6, roofY: 8.7 });
    const l1 = buildStreetLamp(textures, 6.2, true);
    l1.position.set(-8, 0, 4);
    l1.rotation.y = Math.PI * 0.5;
    group.add(l1);
    const l2 = buildStreetLamp(textures, 6.2, true);
    l2.position.set(8, 0, -4);
    l2.rotation.y = -Math.PI * 0.5;
    group.add(l2);

    steamEmitters.push({ x: -10, y: 0.2, z: -5 }, { x: 8, y: 0.2, z: -8 }, { x: -4, y: 0.2, z: 9 });

    addSign('QUAI DE L’USINE', 'FREIGHT SECTOR 05', 0, 6.2, -15.3, 0, 8.2, 1.7);

    addDoor({ id: 'ind_to_metro', label: 'Metro Bastille-0', targetDistrict: 'metro', targetSpawn: 'from_industrial', x: -18.2, z: 6.0, rotY: Math.PI * 0.5, style: 'hatch' });
    addDoor({ id: 'ind_to_aband', label: 'Archive Loading', targetDistrict: 'abandoned', targetSpawn: 'from_industrial', x: 0, z: 14.8, rotY: Math.PI, style: 'double' });
    addDoor({
      id: 'ind_to_under',
      label: 'Cargo Hatch -04',
      targetDistrict: 'underworld',
      targetSpawn: 'from_industrial',
      x: 18.2,
      z: -2.0,
      rotY: -Math.PI * 0.5,
      style: 'hatch',
      keypadCode: '409',
      keypadHint: 'Shipping manifest in the north-west crane bay lists the hatch code.',
    });

    addDoor({ id: 'ind_to_blacklab', label: 'Black Lab Annex', targetDistrict: 'black_lab', targetSpawn: 'from_industrial', x: -18.2, z: -4.5, rotY: Math.PI * 0.5, style: 'hatch' });
    addDoor({ id: 'ind_to_roof', label: 'Rooftop Catwalks', targetDistrict: 'rooftops', targetSpawn: 'from_industrial', x: 10.0, z: 14.8, rotY: Math.PI, style: 'hatch' });

    spawns.from_metro = { x: -15.0, z: 6.0, yaw: Math.PI * 0.5 };
    spawns.from_abandoned = { x: 0, z: 11.6, yaw: 0 };
    spawns.from_underworld = { x: 15.0, z: -2.0, yaw: -Math.PI * 0.5 };
    spawns.from_blacklab = { x: -15.0, z: -4.5, yaw: Math.PI * 0.5 };
    spawns.from_rooftops = { x: 10.0, z: 11.6, yaw: 0 };

    addPickup({ id: 'pk_ind_ammo', type: 'ammo', label: 'Crate 9mm Ammo', x: -12.5, z: -1.0, amount: 12 });
    addPickup({ id: 'pk_ind_med', type: 'medstim', label: 'Industrial Med-Stim', x: 12.2, z: 10.5, amount: 1 });

    // Hostile Syndicate Enforcers with stealth takedown opportunities!
    npcSpecs.push(
      { id: 'npc_ind_enf_1', name: 'Syndicate Enforcer', role: 'enemy', x: -2.0, z: -3.5, yaw: Math.PI * 0.5, hostile: true, hp: 65, coatStyle: 'heavy', hat: 'visor', visionRange: 10.5, patrolPoints: [{ x: -8, z: -3.5 }, { x: 2, z: -3.5 }, { x: 2, z: 7.5 }] },
      { id: 'npc_ind_enf_2', name: 'Dock Cleaner', role: 'enemy', x: 10.5, z: 2.0, yaw: Math.PI, hostile: true, hp: 65, coatStyle: 'heavy', hat: 'visor', visionRange: 10, patrolPoints: [{ x: 11, z: -5 }, { x: 11, z: 8 }] }
    );

    addLights(1.7, [15, 22, 10], 0xb0b0b0, 0x151515, 0.85, [
      [-5.8, 4.5, -5.5, 20, 14],
      [15, 4.5, -2.0, 18, 12],
    ]);
  } else if (id === 'abandoned') {
    bounds = { minX: -15, maxX: 15, minZ: -13, maxZ: 13 };
    hasRain = false;
    fogColor = weatherProfile.fogColorDry;
    fogDensity = weatherProfile.fogBase;
    bgColor = 0x090909;
    surface = 'stone';
    groundMaterial = wetGroundMat;

    addFloor(34, 30, wetGroundMat);
    addBox(34, 10, 1.5, 0, 5, -14, concreteMat, true);
    addBox(34, 10, 1.5, 0, 5, 14, concreteMat, true);
    addBox(1.5, 10, 30, -16, 5, 0, concreteMat, true);
    addBox(1.5, 10, 30, 16, 5, 0, concreteMat, true);

    // Slatted brutalist broken skylight casting dramatic cinema noir stripes
    for (let x = -12; x <= 12; x += 4.5) {
      addBox(1.6, 0.8, 28, x, 9.6, 0, darkConcreteMat, false, true, false);
    }

    // Broken concrete archive stacks & upturned desks
    addBox(2.2, 4.2, 6.0, -5.5, 2.1, -3.5, darkConcreteMat, true);
    addBox(2.2, 3.6, 5.2, 1.5, 1.8, 2.5, concreteMat, true);
    addBox(1.4, 1.4, 1.8, -8.5, 0.7, 5.5, darkConcreteMat, true);

    // Volumetric silver skylight shaft cone falling onto the hidden reel lectern
    const shaft = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(4.2, 10.5, 18, 1, true)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.lightConeMap,
          transparent: true,
          opacity: 0.25,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    shaft.position.set(5.5, 4.8, -7.5);
    group.add(shaft);

    addSign('OLD ARCHIVE', 'MUNICIPAL ANNEX · CONDEMNED', 0, 5.8, -13.1, 0, 7.6, 1.6);

    addDoor({ id: 'ab_to_res', label: 'Passy-Nord', targetDistrict: 'residential', targetSpawn: 'from_abandoned', x: -14.8, z: -2.0, rotY: Math.PI * 0.5, style: 'hatch' });
    addDoor({ id: 'ab_to_fin', label: 'Place Vendôme', targetDistrict: 'financial', targetSpawn: 'from_abandoned', x: 0, z: 12.8, rotY: Math.PI, style: 'arch' });
    addDoor({ id: 'ab_to_ind', label: 'Quai de l’Usine', targetDistrict: 'industrial', targetSpawn: 'from_abandoned', x: 14.8, z: 4.0, rotY: -Math.PI * 0.5, style: 'double' });

    spawns.from_residential = { x: -11.8, z: -2.0, yaw: Math.PI * 0.5 };
    spawns.from_financial = { x: 0, z: 9.8, yaw: 0 };
    spawns.from_industrial = { x: 11.8, z: 4.0, yaw: -Math.PI * 0.5 };

    addPickup({ id: 'pk_ab_ammo', type: 'ammo', label: 'Hidden Clip', x: -11.5, z: 9.5, amount: 8 });
    addPickup({ id: 'pk_ab_med', type: 'medstim', label: 'First Aid Kit', x: 11.0, z: -9.5, amount: 1 });

    npcSpecs.push(
      { id: 'npc_leo_witness', name: 'Léo Marchand', role: 'witness', x: -10.5, z: -8.5, yaw: 0.7, dialogueId: 'leo_witness', coatStyle: 'civilian', canFlee: true, crouchSensitive: true },
      { id: 'npc_ab_cleaner', name: 'Cleaner Agent', role: 'enemy', x: 7.5, z: 1.0, yaw: -Math.PI * 0.5, hostile: true, hp: 60, coatStyle: 'heavy', hat: 'visor', visionRange: 9.5, patrolPoints: [{ x: 8, z: -5 }, { x: 8, z: 6 }, { x: -2, z: 6 }] }
    );

    addLights(1.85, [6, 18, -4], 0xa0a0a0, 0x101010, 0.7, [
      [5.5, 4.5, -7.5, 28, 16],
      [-10.5, 3.8, -8.5, 10, 10],
    ]);
  } else if (id === 'underworld') {
    // underworld — Sub-Zero Vault (The Cistern & Climax!)
    bounds = { minX: -16, maxX: 16, minZ: -15, maxZ: 15 };
    hasRain = false;
    fogColor = weatherProfile.fogColorDry;
    fogDensity = weatherProfile.fogBase;
    bgColor = 0x050505;
    surface = 'stone';
    groundMaterial = wetGroundMat;

    addFloor(36, 34, wetGroundMat);
    addBox(36, 1, 34, 0, 10.5, 0, darkConcreteMat, false, false, false);
    addBox(36, 11, 1.5, 0, 5.5, -16, concreteMat, true);
    addBox(36, 11, 1.5, 0, 5.5, 16, concreteMat, true);
    addBox(1.5, 11, 34, -17, 5.5, 0, concreteMat, true);
    addBox(1.5, 11, 34, 17, 5.5, 0, concreteMat, true);

    // Brutalist cistern colonnade & overhead iron pipes
    for (const x of [-9, 9]) {
      for (const z of [-8, 0, 8]) {
        addBox(1.7, 10.5, 1.7, x, 5.25, z, darkConcreteMat, true);
      }
      addBox(0.6, 0.6, 30, x * 0.6, 8.6, 0, steelMat, false);
    }

    // Swinging bare noir pendant lamp over Mireille's sanctuary
    const lampPivot = new THREE.Group();
    lampPivot.position.set(0, 10.0, -9.5);
    const cord = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 5.2, 6)), steelMat);
    cord.position.y = -2.6;
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 10, 10)), glowStripMat);
    bulb.position.y = -5.2;
    const cone = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(4.4, 5.4, 18, 1, true)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.lightConeMap,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    cone.position.y = -7.8;
    lampPivot.add(cord, bulb, cone);
    group.add(lampPivot);
    animatedObjects.push({ obj: lampPivot, kind: 'swing', baseY: 10.0, phase: 0 });

    // Vault sanctuary ring podium
    const podium = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(3.2, 3.6, 0.22, 24)),
      whiteConcreteMat
    );
    podium.position.set(0, 0.11, -9.5);
    podium.receiveShadow = true;
    group.add(podium);

    // Table for the Broker
    const bTable = buildTerminalDesk();
    bTable.position.set(-4.8, 0, 2.5);
    group.add(bTable);
    colliders.push({ minX: -6.3, maxX: -3.3, minZ: 1.8, maxZ: 3.2, maxY: 1.0 });

    steamEmitters.push({ x: -12, y: 0.2, z: -12 }, { x: 12, y: 0.2, z: -12 }, { x: 0, y: 0.2, z: -14.5 });

    addSign('SUB-ZERO', 'LEVEL -04 · MNEMOSYNE SANCTUARY', 0, 6.2, -15.1, 0, 8.8, 1.8);

    addDoor({ id: 'und_to_ind', label: 'Quai de l’Usine', targetDistrict: 'industrial', targetSpawn: 'from_underworld', x: 15.8, z: 4.0, rotY: -Math.PI * 0.5, style: 'hatch' });
    addDoor({ id: 'und_to_metro', label: 'Bastille Tunnel', targetDistrict: 'metro', targetSpawn: 'from_underworld', x: 0, z: 14.8, rotY: Math.PI, style: 'hatch' });
    addDoor({ id: 'und_to_corp', label: 'Vance Spire Lift', targetDistrict: 'corporate', targetSpawn: 'from_underworld', x: -15.8, z: -3.0, rotY: Math.PI * 0.5, style: 'elevator' });
    addDoor({ id: 'und_to_blacklab', label: 'Black Lab Annex', targetDistrict: 'black_lab', targetSpawn: 'from_underworld', x: -15.8, z: 7.5, rotY: Math.PI * 0.5, style: 'hatch' });

    spawns.from_industrial = { x: 12.6, z: 4.0, yaw: -Math.PI * 0.5 };
    spawns.from_metro = { x: 0, z: 11.6, yaw: 0 };
    spawns.from_corporate = { x: -12.6, z: -3.0, yaw: Math.PI * 0.5 };
    spawns.from_blacklab = { x: -12.6, z: 7.5, yaw: Math.PI * 0.5 };

    addPickup({ id: 'pk_und_med', type: 'medstim', label: 'Vault Med-Stim', x: 6.5, z: 9.0, amount: 1 });

    npcSpecs.push(
      { id: 'npc_mireille_vance', name: 'Dr. Elias Voss', role: 'mireille', x: 0, z: -9.5, yaw: 0, dialogueId: 'mireille_vance', coatStyle: 'trench' },
      { id: 'npc_the_broker', name: 'K. — The Informant', role: 'broker', x: -4.8, z: 0.9, yaw: 0.3, dialogueId: 'the_broker', coatStyle: 'trench', hat: 'fedora' },
      { id: 'npc_und_guard', name: 'Cistern Guard', role: 'enemy', x: 7.5, z: -3.5, yaw: -Math.PI * 0.5, hostile: false, hp: 70, coatStyle: 'heavy', hat: 'visor', visionRange: 9, patrolPoints: [{ x: 12, z: -5 }, { x: 12, z: 8 }] }
    );

    addLights(1.3, [0, 12, 6], 0x909090, 0x0a0a0a, 0.72, [
      [0, 4.8, -9.5, 34, 18],
      [-4.8, 3.8, 2.5, 14, 12],
      [0, 4.5, 12.5, 12, 12],
    ]);
  } else if (id === 'black_lab') {
    // Location 05: Underground Black Laboratory (strictly dry clinical research complex)
    bounds = { minX: -16, maxX: 16, minZ: -14, maxZ: 14 };
    hasRain = false;
    fogColor = weatherProfile.fogColorDry;
    fogDensity = weatherProfile.fogBase;
    bgColor = 0x0a0a0a;
    surface = 'tile';
    groundMaterial = marbleFloorMat;

    addFloor(36, 32, marbleFloorMat);
    addBox(36, 0.8, 32, 0, 7.6, 0, whiteConcreteMat, false, false, false);
    addBox(36, 8, 1.2, 0, 4, -14.8, whiteConcreteMat, true);
    addBox(36, 8, 1.2, 0, 4, 14.8, whiteConcreteMat, true);
    addBox(1.2, 8, 32, -16.8, 4, 0, concreteMat, true);
    addBox(1.2, 8, 32, 16.8, 4, 0, concreteMat, true);

    // Clinical containment bays & glass observation tanks
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd0d0d0, transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.65 })
    );
    for (const bx of [-8.5, 8.5]) {
      addBox(2.2, 0.6, 2.2, bx, 0.3, -6.5, steelMat, true);
      const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 0.95, 4.2, 16)), glassMat);
      tank.position.set(bx, 2.7, -6.5);
      group.add(tank);
      const core = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 3.8, 10)), glowStripMat);
      core.position.set(bx, 2.7, -6.5);
      group.add(core);
      colliders.push({ minX: bx - 1.2, maxX: bx + 1.2, minZ: -7.7, maxZ: -5.3, maxY: 4.8 });
    }

    // Dark server racks flanking central observation corridor
    for (const rz of [-1.5, 3.5]) {
      addBox(1.6, 4.2, 3.4, -11.5, 2.1, rz, darkConcreteMat, true);
      addBox(1.6, 4.2, 3.4, 11.5, 2.1, rz, darkConcreteMat, true);
    }

    // Central clinical terminal plinth (Subject 00 Chart)
    const labDesk = buildTerminalDesk();
    labDesk.position.set(0, 0, -6.2);
    group.add(labDesk);
    colliders.push({ minX: -1.6, maxX: 1.6, minZ: -6.9, maxZ: -5.5, maxY: 1.0 });

    // Overhead clinical fluorescent strips
    addCeilingLightStrip(-6, 7.1, -6, 4.5, 0.35);
    addCeilingLightStrip(6, 7.1, -6, 4.5, 0.35);
    addCeilingLightStrip(0, 7.1, 2, 6.0, 0.4);
    addCeilingLightStrip(0, 7.1, 9, 4.5, 0.35);

    addSign('BLACK LAB · -02', 'BIO-NEURAL ANNEX · CONTAINMENT', 0, 5.4, -14.0, 0, 8.8, 1.7);

    addDoor({ id: 'lab_to_ind', label: 'Quai de l’Usine', targetDistrict: 'industrial', targetSpawn: 'from_blacklab', x: 15.8, z: -3.5, rotY: -Math.PI * 0.5, style: 'hatch' });
    addDoor({ id: 'lab_to_metro', label: 'Metro Bastille-0', targetDistrict: 'metro', targetSpawn: 'from_blacklab', x: -15.8, z: 4.0, rotY: Math.PI * 0.5, style: 'hatch' });
    addDoor({ id: 'lab_to_und', label: 'Central AI Core', targetDistrict: 'underworld', targetSpawn: 'from_blacklab', x: 0, z: -13.8, rotY: 0, style: 'elevator' });

    spawns.from_industrial = { x: 12.6, z: -3.5, yaw: -Math.PI * 0.5 };
    spawns.from_metro = { x: -12.6, z: 4.0, yaw: Math.PI * 0.5 };
    spawns.from_underworld = { x: 0, z: -10.8, yaw: Math.PI };

    addPickup({ id: 'pk_lab_med', type: 'medstim', label: 'Clinical Med-Stim', x: -4.8, z: 9.5, amount: 1 });
    addPickup({ id: 'pk_lab_ammo', type: 'ammo', label: 'Lab Security Rounds', x: 5.5, z: 9.5, amount: 8 });

    npcSpecs.push(
      { id: 'npc_dr_sato', name: 'Dr. Kenji Sato', role: 'witness', x: -3.4, z: -6.2, yaw: 0.45, dialogueId: 'dr_sato', coatStyle: 'suit' },
      { id: 'npc_lab_guard', name: 'Lab Cleaner', role: 'enemy', x: 6.0, z: 2.5, yaw: Math.PI, hostile: true, hp: 70, coatStyle: 'heavy', hat: 'visor', visionRange: 10, patrolPoints: [{ x: 6, z: 2.5 }, { x: 6, z: 9.5 }, { x: -6, z: 9.5 }] }
    );

    addLights(1.75, [0, 12, 4], 0xe6e6e6, 0x202020, 0.85, [
      [0, 5.2, -6.2, 32, 16],
      [-8.5, 4.5, -6.5, 18, 12],
      [8.5, 4.5, -6.5, 18, 12],
    ]);
  } else if (id === 'old_city') {
    // Location 09: The Old City (historic stone arches under looming brutalist towers + localized rain)
    bounds = { minX: -16, maxX: 16, minZ: -15, maxZ: 15 };
    hasRain = true;
    fogColor = weatherProfile.fogColorDry;
    fogDensity = weatherProfile.fogBase;
    bgColor = 0x0b0b0b;
    surface = 'stone';
    groundMaterial = wetGroundMat;

    addFloor(38, 36, wetGroundMat);
    addBox(38, 18, 1.5, 0, 9, -16, concreteMat, true);
    addBox(38, 18, 1.5, 0, 9, 16, concreteMat, true);
    addBox(1.5, 22, 36, -17, 11, 0, towerMat, true);
    addBox(1.5, 22, 36, 17, 11, 0, towerMat, true);

    // Preserved historic European masonry facades flanking narrow alley
    for (const z of [-9, -1, 7]) {
      addBox(5.5, 11, 5.2, -10.5, 5.5, z, concreteMat, true);
      addBox(5.5, 13, 5.2, 10.5, 6.5, z, darkConcreteMat, true);
    }

    // Covered stone arcade along west wall (physically sheltered from intermittent rain)
    addBox(5.0, 1.1, 24, -5.8, 5.2, -2, darkConcreteMat, false);
    shelters.push({ minX: -8.6, maxX: -3.0, minZ: -14.0, maxZ: 10.0, roofY: 4.8 });

    // Designated open cobblestone rain pocket down center & east lane
    rainSubZones.push({
      id: 'old_city_lane',
      label: 'Cobblestone Lane',
      minX: -3.0,
      maxX: 14.0,
      minZ: -13.0,
      maxZ: 13.0,
      intensityMult: 1.0,
      densityMult: 1.0,
      audioMult: 1.0,
    });

    // Dramatic streetlamps with volumetric monochrome light cones
    const lamps: [number, number][] = [[-2.0, -9.0], [3.5, -2.0], [2.5, 7.5]];
    for (const [lx, lz] of lamps) {
      addBox(0.24, 5.6, 0.24, lx, 2.8, lz, steelMat, false);
      const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 8, 8)), glowStripMat);
      bulb.position.set(lx, 5.5, lz);
      group.add(bulb);
      const cone = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(3.2, 5.2, 14, 1, true)),
        trackMat(new THREE.MeshBasicMaterial({ map: textures.lightConeMap, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }))
      );
      cone.position.set(lx, 2.9, lz);
      group.add(cone);
    }

    addSign('QUARTIER ANCIEN', 'SECTOR 08 · OLD EUROPEAN QUARTER', 0, 7.2, -15.0, 0, 8.6, 1.7);

    addDoor({ id: 'old_to_fin', label: 'Place Vendôme', targetDistrict: 'financial', targetSpawn: 'from_oldcity', x: 15.8, z: -5.0, rotY: -Math.PI * 0.5, style: 'arch' });
    addDoor({ id: 'old_to_res', label: 'Passy-Nord', targetDistrict: 'residential', targetSpawn: 'from_oldcity', x: -15.8, z: 10.5, rotY: Math.PI * 0.5, style: 'arch' });
    addDoor({ id: 'old_to_metro', label: 'Metro Bastille-0', targetDistrict: 'metro', targetSpawn: 'from_oldcity', x: 0, z: 14.8, rotY: Math.PI, style: 'metro' });
    addDoor({ id: 'old_to_gov', label: 'Palais du Conseil', targetDistrict: 'government', targetSpawn: 'from_oldcity', x: 0, z: -14.8, rotY: 0, style: 'double' });

    spawns.from_financial = { x: 12.6, z: -5.0, yaw: -Math.PI * 0.5 };
    spawns.from_residential = { x: -12.6, z: 10.5, yaw: Math.PI * 0.5 };
    spawns.from_metro = { x: 0, z: 11.6, yaw: 0 };
    spawns.from_government = { x: 0, z: -11.6, yaw: Math.PI };

    addPickup({ id: 'pk_old_med', type: 'medstim', label: 'Alley Med-Stim', x: -5.2, z: -11.0, amount: 1 });

    npcSpecs.push(
      { id: 'npc_oldcity_watch', name: 'Henriette Valois', role: 'informant', x: -5.6, z: -2.0, yaw: Math.PI * 0.5, dialogueId: 'old_city_watch', coatStyle: 'trench' },
      { id: 'npc_oldcity_patrol', name: 'Street Patrol', role: 'police', x: 3.5, z: -6.0, yaw: 0, coatStyle: 'uniform', hat: 'cap', patrolPoints: [{ x: 3.5, z: -9 }, { x: 3.5, z: 9 }] }
    );

    addLights(1.5, [10, 18, 12], 0xd4d4d4, 0x1e1e1e, 0.72, [
      [-5.6, 4.5, -2.0, 20, 14],
      [3.5, 4.8, 0.0, 22, 14],
      [0, 5.2, -12.5, 16, 12],
    ]);
  } else if (id === 'government') {
    // Location 10: Government District (monumental parliament hall, strictly dry interior)
    bounds = { minX: -16, maxX: 16, minZ: -15, maxZ: 15 };
    hasRain = false;
    fogColor = weatherProfile.fogColorDry;
    fogDensity = weatherProfile.fogBase;
    bgColor = 0x121212;
    surface = 'tile';
    groundMaterial = marbleFloorMat;

    addFloor(36, 34, marbleFloorMat);
    addBox(36, 1.0, 34, 0, 11.5, 0, whiteConcreteMat, false, false, false);
    addBox(36, 12, 1.4, 0, 6, -15.8, whiteConcreteMat, true);
    addBox(36, 12, 1.4, 0, 6, 15.8, concreteMat, true);
    addBox(1.4, 12, 34, -16.8, 6, 0, whiteConcreteMat, true);
    addBox(1.4, 12, 34, 16.8, 6, 0, whiteConcreteMat, true);

    // Monumental fluted concrete columns along the hall
    for (const x of [-11.5, -7.5, 7.5, 11.5]) {
      for (const z of [-8, 0, 8]) {
        addBox(1.3, 11.5, 1.3, x, 5.75, z, concreteMat, true);
      }
    }

    // Parliament semicircular tribunal dais
    const dais = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(5.5, 6.2, 0.55, 24, 1, false, 0, Math.PI)),
      darkConcreteMat
    );
    dais.rotation.y = Math.PI;
    dais.position.set(0, 0.28, -9.5);
    dais.receiveShadow = true;
    group.add(dais);
    const podiumDesk = buildTerminalDesk();
    podiumDesk.position.set(0, 0.55, -7.8);
    group.add(podiumDesk);
    colliders.push({ minX: -1.6, maxX: 1.6, minZ: -8.6, maxZ: -7.0, maxY: 1.6 });

    // Overhead austere skylight light strips
    addCeilingLightStrip(0, 10.8, -7, 10, 0.6);
    addCeilingLightStrip(0, 10.8, 3, 7, 0.5);

    addSign('PALAIS DU CONSEIL', 'SECTOR 07 · MINISTRY OF CONTINUITY', 0, 7.4, -15.0, 0, 10.2, 1.9);

    addDoor({ id: 'gov_to_fin', label: 'Place Vendôme', targetDistrict: 'financial', targetSpawn: 'from_government', x: 0, z: 14.8, rotY: Math.PI, style: 'double' });
    addDoor({ id: 'gov_to_corp', label: 'Vance Spire Lift', targetDistrict: 'corporate', targetSpawn: 'from_government', x: -15.8, z: -4.0, rotY: Math.PI * 0.5, style: 'elevator' });
    addDoor({ id: 'gov_to_pol', label: 'Precinct 04', targetDistrict: 'police', targetSpawn: 'from_government', x: 15.8, z: -4.0, rotY: -Math.PI * 0.5, style: 'double' });
    addDoor({ id: 'gov_to_oldcity', label: 'Quartier Ancien', targetDistrict: 'old_city', targetSpawn: 'from_government', x: -15.8, z: 6.5, rotY: Math.PI * 0.5, style: 'arch' });

    spawns.from_financial = { x: 0, z: 11.6, yaw: 0 };
    spawns.from_corporate = { x: -12.6, z: -4.0, yaw: Math.PI * 0.5 };
    spawns.from_police = { x: 12.6, z: -4.0, yaw: -Math.PI * 0.5 };
    spawns.from_oldcity = { x: -12.6, z: 6.5, yaw: Math.PI * 0.5 };

    addPickup({ id: 'pk_gov_ammo', type: 'ammo', label: 'Guard Ammo Pack', x: 8.5, z: 11.5, amount: 8 });

    npcSpecs.push(
      { id: 'npc_senator_delorme', name: 'Minister Claire Delorme', role: 'informant', x: 3.4, z: -6.2, yaw: -0.35, dialogueId: 'senator_delorme', coatStyle: 'suit' },
      { id: 'npc_gov_guard', name: 'Ministry Guard', role: 'police', x: -4.5, z: 4.5, yaw: Math.PI * 0.5, coatStyle: 'uniform', hat: 'cap', patrolPoints: [{ x: -4.5, z: 4.5 }, { x: 4.5, z: 4.5 }] }
    );

    addLights(2.0, [0, 14, 6], 0xe8e8e8, 0x262626, 0.9, [
      [0, 6.2, -7.8, 36, 18],
      [0, 5.4, 8.5, 22, 14],
    ]);
  } else if (id === 'rooftops') {
    // Location 11: The Rooftop Network (skyline bridges, antennas, water tanks + localized storm bridge)
    bounds = { minX: -16, maxX: 16, minZ: -14, maxZ: 14 };
    hasRain = true;
    fogColor = weatherProfile.fogColorDry;
    fogDensity = weatherProfile.fogBase;
    bgColor = 0x101010;
    surface = 'metal';
    groundMaterial = steelMat;

    addFloor(36, 32, steelMat);
    // Low brutalist roof parapets so skyline looms dramatically beyond
    addBox(36, 1.3, 0.9, 0, 0.65, -14.5, darkConcreteMat, true);
    addBox(36, 1.3, 0.9, 0, 0.65, 14.5, darkConcreteMat, true);
    addBox(0.9, 1.3, 32, -16.5, 0.65, 0, darkConcreteMat, true);
    addBox(0.9, 1.3, 32, 16.5, 0.65, 0, darkConcreteMat, true);

    // Distant surrounding brutalist skyscraper silhouettes dropping into abyss
    const skyline: [number, number, number, number, number][] = [
      [-28, -12, 12, 62, 12],
      [28, -16, 14, 70, 14],
      [-26, 18, 12, 54, 12],
      [26, 16, 14, 58, 12],
      [0, -32, 24, 78, 12],
    ];
    for (const [sx, sz, w, h, d] of skyline) {
      addBox(w, h, d, sx, -h * 0.5 + 14, sz, towerMat, false, false, false);
    }

    // Water tank & microwave relay antenna in center
    const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.4, 2.4, 4.4, 14)), darkConcreteMat);
    tank.position.set(-7.5, 3.8, -6.5);
    group.add(tank);
    addBox(0.8, 2.0, 0.8, -7.5, 1.0, -6.5, steelMat, true);
    addBox(0.5, 14, 0.5, 0, 7, -4.5, steelMat, true);
    const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 10, 10)), glowStripMat);
    beacon.position.set(0, 14.2, -4.5);
    group.add(beacon);

    // Sheltered rooftop maintenance kiosk on south edge (dry interior pocket!)
    addBox(12, 0.5, 6.2, 0, 3.8, 10.2, darkConcreteMat, false);
    addBox(0.5, 3.8, 5.8, -5.8, 1.9, 10.2, concreteMat, true);
    addBox(0.5, 3.8, 5.8, 5.8, 1.9, 10.2, concreteMat, true);
    shelters.push({ minX: -6.2, maxX: 6.2, minZ: 7.0, maxZ: 13.6, roofY: 3.6 });

    // Designated exposed skyline bridge squall zone
    rainSubZones.push({
      id: 'rooftop_bridge',
      label: 'Exposed Skyline Deck',
      minX: -14.0,
      maxX: 14.0,
      minZ: -12.0,
      maxZ: 7.0,
      intensityMult: 1.0,
      densityMult: 1.0,
      audioMult: 1.0,
    });

    steamEmitters.push({ x: 8.5, y: 0.4, z: -8.0 }, { x: -10.5, y: 0.4, z: 3.0 });

    addSign('ELEVATION +42', 'ROOFTOP CATWALKS · RELAY SECTOR', 0, 4.4, 7.1, Math.PI, 8.2, 1.4);

    addDoor({ id: 'roof_to_res', label: 'Passy-Nord', targetDistrict: 'residential', targetSpawn: 'from_rooftops', x: -15.6, z: 8.5, rotY: Math.PI * 0.5, style: 'hatch' });
    addDoor({ id: 'roof_to_corp', label: 'Vance Spire Roof', targetDistrict: 'corporate', targetSpawn: 'from_rooftops', x: 0, z: -13.6, rotY: 0, style: 'hatch' });
    addDoor({ id: 'roof_to_ind', label: 'Quai de l’Usine', targetDistrict: 'industrial', targetSpawn: 'from_rooftops', x: 15.6, z: 8.5, rotY: -Math.PI * 0.5, style: 'hatch' });

    spawns.from_residential = { x: -12.2, z: 8.5, yaw: Math.PI * 0.5 };
    spawns.from_corporate = { x: 0, z: -10.4, yaw: Math.PI };
    spawns.from_industrial = { x: 12.2, z: 8.5, yaw: -Math.PI * 0.5 };

    addPickup({ id: 'pk_roof_ammo', type: 'ammo', label: 'Roof Overwatch Rounds', x: 8.0, z: -8.5, amount: 8 });
    addPickup({ id: 'pk_roof_med', type: 'medstim', label: 'Relay Med-Stim', x: 0, z: 10.2, amount: 1 });

    npcSpecs.push(
      { id: 'npc_roof_op', name: 'Rooftop Operative', role: 'enemy', x: 7.5, z: -1.5, yaw: Math.PI, hostile: true, hp: 65, coatStyle: 'heavy', hat: 'visor', visionRange: 11, patrolPoints: [{ x: 7.5, z: -7 }, { x: 7.5, z: 5 }, { x: -4, z: 5 }] }
    );

    addLights(1.7, [12, 22, 10], 0xd8d8d8, 0x202020, 0.78, [
      [0, 6.0, -4.5, 30, 16],
      [0, 3.2, 10.2, 16, 10],
    ]);
  }

  // Place clues belonging to this district
  const clues = CLUE_SPECS.filter((c) => c.district === id);
  const clueMeshes = new Map<string, THREE.Group>();
  for (const clue of clues) {
    if (collectedClues.has(clue.id)) continue;
    const cm = buildClueProp(clue);
    group.add(cm);
    clueMeshes.set(clue.id, cm);
  }

  // Subtle boundary indicator hint for diagnostics
  void DISTRICTS[id];

  return {
    id,
    group,
    bounds,
    colliders,
    doors,
    doorMeshes,
    spawns,
    clues,
    clueMeshes,
    pickups,
    pickupMeshes,
    npcSpecs,
    steamEmitters,
    hasRain,
    weatherProfile,
    shelters,
    rainSubZones,
    groundMaterial,
    keyLight,
    keyLightBaseIntensity,
    hemiLight,
    hemiLightBaseIntensity,
    fogColor,
    fogDensity,
    bgColor,
    surface,
    animatedObjects,
    dispose: () => {
      for (const d of disposables) d.dispose();
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (m.geometry) geos.add(m.geometry);
          if (Array.isArray(m.material)) {
            for (const mat of m.material) mats.add(mat);
          } else if (m.material) {
            mats.add(m.material);
          }
        } else if ((obj as THREE.LineSegments).isLineSegments || (obj as THREE.Line).isLine) {
          const ln = obj as THREE.Line;
          if (ln.geometry) geos.add(ln.geometry);
          if (ln.material instanceof THREE.Material) mats.add(ln.material);
        }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
