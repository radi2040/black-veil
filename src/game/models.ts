import * as THREE from 'three';
import { CharacterActionKind, ClueSpec, DoorSpec } from './types';
import { getSignTexture, MonochromeTextureSet } from './textures';

export interface CharacterAnimState {
  stridePhase: number;
  moveBlend: number;
  walkRunBlend: number;
  crouchBlend: number;
  aimBlend: number;
  turnLean: number;
  accelLean: number;
  stopSettle: number;
  headYaw: number;
  prevSpeed: number;
  actionKind: CharacterActionKind;
  actionTimer: number;
  actionDuration: number;
  downedBlend: number;
}

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  coatSkirt: THREE.Mesh;
  pistol: THREE.Group | null;
  alertMarker: THREE.Mesh | null;
  contactShadow: THREE.Mesh;
  matDark: THREE.MeshStandardMaterial;
  matLight: THREE.MeshStandardMaterial;
  anim: CharacterAnimState;
}

export interface CharacterStyleOptions {
  coatStyle?: 'trench' | 'suit' | 'uniform' | 'heavy' | 'civilian' | 'dress';
  hat?: 'none' | 'fedora' | 'cap' | 'visor';
  withPistol?: boolean;
  isProtagonist?: boolean;
  isFemale?: boolean;
}

export function buildCharacterRig(
  textures: MonochromeTextureSet,
  opts: CharacterStyleOptions = {}
): CharacterRig {
  const root = new THREE.Group();
  const style = opts.coatStyle ?? 'trench';

  const coatColor = opts.isProtagonist
    ? 0x161616
    : style === 'uniform'
      ? 0x222222
      : style === 'suit'
        ? 0xd8d8d8
        : style === 'heavy'
          ? 0x111111
          : style === 'dress'
            ? 0xf0f0f0
            : 0x3b3b3b;

  const trimColor = opts.isProtagonist
    ? 0xf2f2f2
    : style === 'suit'
      ? 0x151515
      : style === 'uniform'
        ? 0xe0e0e0
        : 0xc4c4c4;

  const skinColor = 0xeaeaea;

  const matDark = new THREE.MeshStandardMaterial({
    color: coatColor,
    roughness: style === 'heavy' ? 0.45 : 0.72,
    metalness: style === 'heavy' ? 0.35 : 0.08,
  });
  const matLight = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.35,
    metalness: 0.25,
  });
  const matSkin = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.65,
    metalness: 0.02,
  });
  const matBoot = new THREE.MeshStandardMaterial({
    color: 0x0a0a0a,
    roughness: 0.28,
    metalness: 0.45,
  });

  // Soft grounded contact shadow
  const shadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.12, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.12, 0.78, 0);

  const thighGeo = new THREE.CylinderGeometry(0.085, 0.068, 0.7, 8);
  const bootGeo = new THREE.BoxGeometry(0.13, 0.11, 0.24);
  for (const leg of [leftLeg, rightLeg]) {
    const thigh = new THREE.Mesh(thighGeo, matBoot);
    thigh.position.y = -0.35;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(bootGeo, matBoot);
    boot.position.set(0, -0.72, 0.04);
    boot.castShadow = true;
    leg.add(thigh, boot);
  }
  bodyPivot.add(leftLeg, rightLeg);

  // Coat lower skirt / silhouette flair
  const skirtGeo = new THREE.CylinderGeometry(
    0.2,
    style === 'trench' || style === 'dress' ? 0.34 : 0.22,
    style === 'trench' || style === 'dress' ? 0.62 : 0.28,
    10
  );
  const coatSkirt = new THREE.Mesh(skirtGeo, matDark);
  coatSkirt.position.y = style === 'trench' || style === 'dress' ? 0.54 : 0.72;
  coatSkirt.castShadow = true;
  coatSkirt.receiveShadow = true;
  bodyPivot.add(coatSkirt);

  // Torso
  const torsoGeo = new THREE.CylinderGeometry(
    style === 'heavy' ? 0.28 : 0.23,
    0.19,
    0.58,
    10
  );
  const torso = new THREE.Mesh(torsoGeo, matDark);
  torso.position.y = 1.1;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Stark white collar / lapels / belt for noir silhouette contrast
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.26), matLight);
  collar.position.set(0, 1.35, 0.04);
  bodyPivot.add(collar);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.3), matLight);
  belt.position.set(0, 0.85, 0);
  bodyPivot.add(belt);

  if (opts.isProtagonist) {
    // Crisp high-contrast shoulder trim & tie
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.04), matLight);
    tie.position.set(0, 1.17, 0.2);
    bodyPivot.add(tie);
  }

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.44, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), matSkin);
  head.scale.set(0.92, 1.1, 0.96);
  head.position.y = 0.14;
  head.castShadow = true;
  headPivot.add(head);

  // Subtle dark sunglasses / visor / hair silhouette
  if (opts.hat === 'fedora') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.025, 16), matBoot);
    brim.position.y = 0.24;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.13, 12), matBoot);
    crown.position.y = 0.31;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.145, 0.028, 12), matLight);
    band.position.y = 0.27;
    headPivot.add(brim, crown, band);
  } else if (opts.hat === 'cap') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.155, 0.1, 12), matDark);
    cap.position.y = 0.25;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.14), matBoot);
    visor.position.set(0, 0.22, 0.14);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), matLight);
    badge.position.set(0, 0.26, 0.155);
    headPivot.add(cap, visor, badge);
  } else if (opts.hat === 'visor') {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), matBoot);
    helmet.position.y = 0.16;
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.045, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    strip.position.set(0, 0.15, 0.13);
    headPivot.add(helmet, strip);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.152, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      opts.isFemale ? matLight : matBoot
    );
    hair.position.y = 0.16;
    headPivot.add(hair);
  }
  bodyPivot.add(headPivot);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.29, 1.32, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.29, 1.32, 0);

  const armGeo = new THREE.CylinderGeometry(0.062, 0.052, 0.58, 8);
  const handGeo = new THREE.SphereGeometry(0.048, 8, 8);
  for (const arm of [leftArm, rightArm]) {
    const sleeve = new THREE.Mesh(armGeo, matDark);
    sleeve.position.y = -0.27;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(handGeo, matSkin);
    hand.position.y = -0.58;
    arm.add(sleeve, hand);
  }
  bodyPivot.add(leftArm, rightArm);

  // Optional suppressed pistol prop on right hand
  let pistol: THREE.Group | null = null;
  if (opts.withPistol) {
    pistol = new THREE.Group();
    const gunBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.09, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x0f0f0f, roughness: 0.25, metalness: 0.85 })
    );
    gunBody.position.set(0, 0.02, 0.1);
    const suppressor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x606060, roughness: 0.3, metalness: 0.9 })
    );
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.035, 0.29);
    const sight = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.02, 0.04),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    sight.position.set(0, 0.07, 0.14);
    pistol.add(gunBody, suppressor, sight);
    pistol.position.set(0, -0.58, 0.05);
    pistol.rotation.x = Math.PI / 2;
    pistol.visible = !opts.isProtagonist;
    rightArm.add(pistol);
  }

  // Minimalist monochrome alert chevron above hostile NPC heads
  let alertMarker: THREE.Mesh | null = null;
  if (!opts.isProtagonist) {
    const markerGeo = new THREE.ConeGeometry(0.11, 0.26, 4);
    markerGeo.rotateX(Math.PI);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    alertMarker = new THREE.Mesh(markerGeo, markerMat);
    alertMarker.position.set(0, 2.22, 0);
    alertMarker.visible = false;
    root.add(alertMarker);
  }

  return {
    root,
    bodyPivot,
    headPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    coatSkirt,
    pistol,
    alertMarker,
    contactShadow,
    matDark,
    matLight,
    anim: {
      stridePhase: 0,
      moveBlend: 0,
      walkRunBlend: 0,
      crouchBlend: 0,
      aimBlend: 0,
      turnLean: 0,
      accelLean: 0,
      stopSettle: 0,
      headYaw: 0,
      prevSpeed: 0,
      actionKind: 'none',
      actionTimer: 0,
      actionDuration: 0.45,
      downedBlend: 0,
    },
  };
}

export function disposeCharacterRig(rig: CharacterRig): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  rig.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      if (m.geometry) geos.add(m.geometry);
      if (Array.isArray(m.material)) {
        for (const mat of m.material) mats.add(mat);
      } else if (m.material) {
        mats.add(m.material);
      }
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

export function triggerCharacterAction(
  rig: CharacterRig,
  kind: CharacterActionKind,
  duration = 0.55
): void {
  rig.anim.actionKind = kind;
  rig.anim.actionDuration = Math.max(0.2, duration);
  rig.anim.actionTimer = rig.anim.actionDuration;
}

export function updateCharacterPose(
  rig: CharacterRig,
  time: number,
  speed: number,
  crouch: boolean,
  aiming: boolean,
  downed: boolean,
  dt = 1 / 60,
  turnRate = 0,
  accel = 0,
  lookYawOffset = 0
): void {
  const a = rig.anim;
  const safeDt = Math.max(0.001, Math.min(0.08, dt));

  if (downed) {
    a.downedBlend = THREE.MathUtils.damp(a.downedBlend, 1, 10, safeDt);
    rig.bodyPivot.rotation.x = -Math.PI / 2 * a.downedBlend;
    rig.bodyPivot.rotation.y = 0;
    rig.bodyPivot.rotation.z = 0;
    rig.bodyPivot.position.y = 0.18 * a.downedBlend;
    if (rig.pistol) rig.pistol.visible = false;
    return;
  }
  a.downedBlend = 0;

  // Detect stopping deceleration for crisp foot-plant settle animation
  const speedDrop = a.prevSpeed - speed;
  if (speedDrop > 1.8 && speed < 1.2) {
    a.stopSettle = Math.min(1, a.stopSettle + 0.65);
  }
  a.prevSpeed = speed;
  a.stopSettle = THREE.MathUtils.damp(a.stopSettle, 0, 7, safeDt);

  // Smoothly blend locomotion, posture, aim, banking, and accel lean
  const targetMove = THREE.MathUtils.clamp(speed / 3.4, 0, 1);
  const targetWalkRun = THREE.MathUtils.clamp((speed - 3.9) / 2.2, 0, 1);
  a.moveBlend = THREE.MathUtils.damp(a.moveBlend, targetMove, 11, safeDt);
  a.walkRunBlend = THREE.MathUtils.damp(a.walkRunBlend, targetWalkRun, 8, safeDt);
  a.crouchBlend = THREE.MathUtils.damp(a.crouchBlend, crouch ? 1 : 0, 10, safeDt);
  a.aimBlend = THREE.MathUtils.damp(a.aimBlend, aiming ? 1 : 0, 13, safeDt);

  // Banking & torso twist during 360-degree turns (works both moving and turning in place)
  const targetTurnLean = THREE.MathUtils.clamp(-turnRate * 0.042, -0.22, 0.22) * (0.35 + 0.65 * a.moveBlend);
  a.turnLean = THREE.MathUtils.damp(a.turnLean, targetTurnLean, 10, safeDt);

  // Forward lean when accelerating/sprinting; subtle backward brace when braking
  const sprintLean = a.walkRunBlend * 0.14;
  const accelPitch = THREE.MathUtils.clamp(accel * 0.012, -0.1, 0.11);
  a.accelLean = THREE.MathUtils.damp(a.accelLean, sprintLean + accelPitch, 9, safeDt);

  // Continuous stride phase integral — eliminates leg teleporting across walk <-> run <-> stop
  const strideHz = THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(7.2, 9.2, a.moveBlend),
    13.2,
    a.walkRunBlend
  ) * (1 - a.crouchBlend * 0.24);
  if (a.moveBlend > 0.02 || Math.abs(turnRate) > 0.9) {
    const turnDrive = a.moveBlend > 0.08 ? a.moveBlend : Math.min(0.42, Math.abs(turnRate) * 0.09);
    a.stridePhase += safeDt * strideHz * turnDrive;
  }

  // Smooth stride swing wave (scaled smoothly by moveBlend + subtle turn foot-shuffle)
  const turnShuffle = (1 - a.moveBlend) * Math.min(0.28, Math.abs(turnRate) * 0.08);
  const swingAmp =
    (THREE.MathUtils.lerp(0.48, 0.78, a.walkRunBlend) * a.moveBlend + turnShuffle) *
    (1 - a.crouchBlend * 0.34);

  const wave = Math.sin(a.stridePhase);
  const liftWave = Math.abs(Math.cos(a.stridePhase));
  const breathe = Math.sin(time * 2.05);

  // Base locomotion poses
  let leftLegX = wave * swingAmp;
  let rightLegX = -wave * swingAmp;
  let leftArmX = -wave * swingAmp * THREE.MathUtils.lerp(0.72, 0.96, a.walkRunBlend) + breathe * 0.03 * (1 - a.moveBlend);
  let rightArmX = wave * swingAmp * THREE.MathUtils.lerp(0.72, 0.96, a.walkRunBlend) - breathe * 0.03 * (1 - a.moveBlend);
  let leftArmZ = -0.06 - a.walkRunBlend * 0.05;
  let rightArmZ = 0.06 + a.walkRunBlend * 0.05;
  let bodyY = -a.crouchBlend * 0.26;
  let bodyX = a.crouchBlend * 0.24 + a.accelLean - a.stopSettle * 0.08;
  let bodyYRot = -wave * 0.075 * a.moveBlend + a.turnLean * 0.55;
  let bodyZRot = a.turnLean * 0.72;

  // Dynamic bobbing (smooth transition from breathing to walk bounce to run stride)
  const idleBob = breathe * 0.012 * (1 - a.moveBlend);
  const walkBob = liftWave * THREE.MathUtils.lerp(0.042, 0.072, a.walkRunBlend) * a.moveBlend * (1 - a.crouchBlend * 0.45);
  bodyY += idleBob + walkBob - a.stopSettle * 0.035;

  // Aim override blends cleanly over locomotion
  if (a.aimBlend > 0.01) {
    rightArmX = THREE.MathUtils.lerp(rightArmX, -1.48, a.aimBlend);
    rightArmZ = THREE.MathUtils.lerp(rightArmZ, -0.04, a.aimBlend);
    leftArmX = THREE.MathUtils.lerp(leftArmX, -0.35, a.aimBlend * 0.45);
  }

  // Head look & natural idle scan
  const idleScan = Math.sin(time * 0.65) * 0.08 * (1 - a.moveBlend);
  const desiredHeadYaw = THREE.MathUtils.clamp(lookYawOffset, -0.75, 0.75) * (0.4 + 0.6 * (1 - a.aimBlend)) + idleScan;
  a.headYaw = THREE.MathUtils.damp(a.headYaw, desiredHeadYaw, 8, safeDt);
  let headX = a.crouchBlend * -0.14 - a.accelLean * 0.35;
  let headY = a.headYaw + THREE.MathUtils.clamp(-turnRate * 0.05, -0.25, 0.25);

  // Expressive one-shot actions (interact, investigate, door opening, pickup, reload)
  if (a.actionTimer > 0 && a.actionKind !== 'none') {
    a.actionTimer = Math.max(0, a.actionTimer - safeDt);
    const t = 1 - a.actionTimer / a.actionDuration;
    const envelope = Math.sin(t * Math.PI);

    if (a.actionKind === 'door') {
      rightArmX = THREE.MathUtils.lerp(rightArmX, -1.25, envelope);
      rightArmZ = THREE.MathUtils.lerp(rightArmZ, -0.12, envelope);
      bodyX += envelope * 0.1;
      bodyYRot += envelope * -0.16;
    } else if (a.actionKind === 'investigate') {
      bodyY -= envelope * 0.22;
      bodyX += envelope * 0.26;
      rightArmX = THREE.MathUtils.lerp(rightArmX, -0.95, envelope);
      leftArmX = THREE.MathUtils.lerp(leftArmX, -0.55, envelope);
      headX += envelope * 0.32;
      headY += Math.sin(t * Math.PI * 2) * 0.28 * envelope;
    } else if (a.actionKind === 'pickup') {
      bodyY -= envelope * 0.42;
      bodyX += envelope * 0.48;
      rightArmX = THREE.MathUtils.lerp(rightArmX, -0.9, envelope);
      headX += envelope * 0.38;
    } else if (a.actionKind === 'interact') {
      rightArmX = THREE.MathUtils.lerp(rightArmX, -1.05, envelope);
      rightArmZ = THREE.MathUtils.lerp(rightArmZ, -0.18, envelope);
      bodyYRot += envelope * -0.12;
    } else if (a.actionKind === 'reload') {
      rightArmX = THREE.MathUtils.lerp(rightArmX, -1.12, envelope);
      rightArmZ = THREE.MathUtils.lerp(rightArmZ, -0.35, envelope);
      leftArmX = THREE.MathUtils.lerp(leftArmX, -1.05, envelope);
      leftArmZ = THREE.MathUtils.lerp(leftArmZ, 0.35, envelope);
      headX += envelope * 0.22;
    }

    if (a.actionTimer <= 0) {
      a.actionKind = 'none';
    }
  }

  // Apply smoothly blended transforms
  rig.bodyPivot.position.y = bodyY;
  rig.bodyPivot.rotation.x = bodyX;
  rig.bodyPivot.rotation.y = bodyYRot;
  rig.bodyPivot.rotation.z = bodyZRot;

  rig.leftLeg.rotation.x = leftLegX;
  rig.rightLeg.rotation.x = rightLegX;
  rig.leftArm.rotation.x = leftArmX;
  rig.leftArm.rotation.z = leftArmZ;
  rig.rightArm.rotation.x = rightArmX;
  rig.rightArm.rotation.z = rightArmZ;

  rig.headPivot.rotation.x = headX;
  rig.headPivot.rotation.y = headY;

  // Responsive trench coat billow trailing behind speed & turn
  const skirtFlareZ = 1 + (Math.abs(wave) * 0.14 * a.moveBlend) + a.walkRunBlend * 0.18;
  const skirtFlareX = 1 + (Math.abs(wave) * 0.06 * a.moveBlend) + Math.abs(a.turnLean) * 0.32;
  rig.coatSkirt.scale.set(skirtFlareX, 1, skirtFlareZ);
  rig.coatSkirt.rotation.x = a.walkRunBlend * 0.14 + Math.max(0, accel * 0.01);
  rig.coatSkirt.rotation.z = a.turnLean * 0.45;

  if (rig.pistol) {
    rig.pistol.visible = aiming || a.aimBlend > 0.15 || a.actionKind === 'reload' || rig.pistol.userData.alwaysVisible === true;
  }
}

export function buildStreetLamp(
  textures: MonochromeTextureSet,
  height = 5.4,
  withCone = true
): THREE.Group {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.35, metalness: 0.8 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.65, 8), poleMat);
  base.position.y = 0.325;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, height - 0.6, 8), poleMat);
  shaft.position.y = height * 0.5;
  shaft.castShadow = true;

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 1.4), poleMat);
  arm.position.set(0, height - 0.12, 0.62);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.52), poleMat);
  head.position.set(0, height - 0.18, 1.2);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.42), glowMat);
  bulb.position.set(0, height - 0.25, 1.2);

  group.add(base, shaft, arm, head, bulb);

  if (withCone) {
    const coneGeo = new THREE.ConeGeometry(2.35, height - 0.3, 18, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      map: textures.lightConeMap,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(0, (height - 0.3) * 0.5 - 0.15, 1.2);
    group.add(cone);
  }

  return group;
}

export function buildBrutalistVehicle(textures: MonochromeTextureSet): THREE.Group {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x101010,
    roughness: 0.2,
    metalness: 0.85,
    clearcoat: 0.9,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xd9d9d9,
    roughness: 0.1,
    metalness: 0.95,
  });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // Ground shadow
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 5.8),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.025;
  car.add(sh);

  // Lower chassis
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.62, 4.6), bodyMat);
  hull.position.y = 0.6;
  hull.castShadow = true;
  hull.receiveShadow = true;

  // Sleek European noir cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.54, 2.35), glassMat);
  cabin.position.set(0, 1.12, -0.2);
  cabin.castShadow = true;

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, 2.1), bodyMat);
  roof.position.set(0, 1.4, -0.22);

  // Stark horizontal light bars
  const headlight = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.08), lightMat);
  headlight.position.set(0, 0.62, 2.31);
  const taillight = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.06, 0.08), new THREE.MeshBasicMaterial({ color: 0xcccccc }));
  taillight.position.set(0, 0.66, -2.31);

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x090909, roughness: 0.7 });
  const wheelPos = [
    [-0.95, 0.36, 1.38],
    [0.95, 0.36, 1.38],
    [-0.95, 0.36, -1.38],
    [0.95, 0.36, -1.38],
  ];
  for (const [x, y, z] of wheelPos) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(x, y, z);
    car.add(w);
  }

  car.add(hull, cabin, roof, headlight, taillight);
  return car;
}

export function buildDoorPortal(
  textures: MonochromeTextureSet,
  spec: DoorSpec,
  locked: boolean
): THREE.Group {
  const g = new THREE.Group();
  const w = spec.width ?? 2.8;
  const h = spec.height ?? 3.6;

  const frameMat = new THREE.MeshStandardMaterial({
    color: spec.style === 'glass' ? 0xd8d8d8 : 0x1a1a1a,
    roughness: 0.32,
    metalness: 0.72,
  });
  const panelMat = new THREE.MeshStandardMaterial({
    color: locked ? 0x0a0a0a : 0x262626,
    roughness: 0.4,
    metalness: 0.55,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: locked ? 0x666666 : 0xffffff,
  });

  // Architrave pillars & lintel
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.38, h, 0.55), frameMat);
  left.position.set(-w * 0.5 - 0.16, h * 0.5, 0);
  left.castShadow = true;
  const right = new THREE.Mesh(new THREE.BoxGeometry(0.38, h, 0.55), frameMat);
  right.position.set(w * 0.5 + 0.16, h * 0.5, 0);
  right.castShadow = true;
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.76, 0.46, 0.72), frameMat);
  top.position.set(0, h + 0.22, 0);
  top.castShadow = true;

  // Inner doorway slab / glowing exit seam
  const doorSlab = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), panelMat);
  doorSlab.position.set(0, h * 0.5, -0.05);

  const seamGlow = new THREE.Mesh(new THREE.BoxGeometry(0.08, h - 0.4, 0.24), glowMat);
  seamGlow.position.set(0, h * 0.5, -0.02);

  // Subtle floor threshold light strip so every door reads clearly from across the street
  const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.03, 0.45), glowMat);
  strip.position.set(0, 0.02, 0.35);

  // Crisp architectural destination sign above door
  const signTex = getSignTexture(
    textures,
    spec.label,
    locked ? (spec.keypadCode ? 'KEYPAD LOCKED' : 'ACCESS RESTRICTED') : 'ENTER'
  );
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(2.6, w + 0.2), 0.92),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  sign.position.set(0, h + 0.92, 0.38);

  g.add(left, right, top, doorSlab, seamGlow, strip, sign);
  g.position.set(spec.x, 0, spec.z);
  g.rotation.y = spec.rotY;
  return g;
}

export function buildClueProp(spec: ClueSpec): THREE.Group {
  const g = new THREE.Group();
  const baseY = spec.height ?? 0.2;

  // Minimalist pedestal if high
  if (baseY > 0.35) {
    const ped = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, baseY, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5, metalness: 0.4 })
    );
    ped.position.y = baseY * 0.5;
    ped.castShadow = true;
    ped.receiveShadow = true;
    g.add(ped);
  }

  const itemMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.38,
    roughness: 0.25,
    metalness: 0.4,
  });

  let obj: THREE.Object3D;
  if (spec.propType === 'reel') {
    obj = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 18), itemMat);
  } else if (spec.propType === 'vial') {
    obj = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 12), itemMat);
  } else if (spec.propType === 'terminal') {
    const grp = new THREE.Group();
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 0.52, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xf4f4f4 })
    );
    screen.position.y = 0.28;
    screen.rotation.x = -0.2;
    grp.add(screen);
    obj = grp;
  } else {
    obj = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.28), itemMat);
  }
  obj.position.y = baseY + 0.14;
  g.add(obj);

  // Subtle rotating wireframe inspection diamond so clues read clearly in monochrome noir
  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.85 })
  );
  diamond.position.y = baseY + 0.68;
  diamond.userData.isReticle = true;
  g.add(diamond);

  g.position.set(spec.x, 0, spec.z);
  return g;
}

export function buildTerminalDesk(): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.35, metalness: 0.5 });
  const topMat = new THREE.MeshStandardMaterial({ color: 0xd0d0d0, roughness: 0.22, metalness: 0.25 });

  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.85, 1.1), darkMat);
  desk.position.y = 0.425;
  desk.castShadow = true;
  desk.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.08, 1.24), topMat);
  top.position.y = 0.87;
  g.add(desk, top);
  return g;
}

export function buildMetroTrain(): THREE.Group {
  const train = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.28, metalness: 0.78 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.35, metalness: 0.3 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xf4f4f4 });

  for (let carIdx = -1; carIdx <= 1; carIdx++) {
    const car = new THREE.Group();
    car.position.x = carIdx * 10.6;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(10.0, 2.75, 2.6), bodyMat);
    shell.position.y = 1.65;
    shell.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(10.05, 0.3, 2.64), stripeMat);
    stripe.position.y = 1.05;
    car.add(shell, stripe);

    for (let w = -3; w <= 3; w++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.82, 2.66), winMat);
      win.position.set(w * 1.28, 2.02, 0);
      car.add(win);
    }
    train.add(car);
  }
  return train;
}

export function buildMonumentObelisk(textures: MonochromeTextureSet): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xdadada,
    map: textures.concreteMap,
    roughness: 0.45,
    metalness: 0.15,
  });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.4, metalness: 0.3 });

  const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.55, 4.6), baseMat);
  plinth1.position.y = 0.275;
  plinth1.receiveShadow = true;
  plinth1.castShadow = true;
  const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.6), stoneMat);
  plinth2.position.y = 1.25;
  plinth2.castShadow = true;
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.88, 10.5, 4), stoneMat);
  spire.rotation.y = Math.PI / 4;
  spire.position.y = 7.15;
  spire.castShadow = true;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.0, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 12.9;

  g.add(plinth1, plinth2, spire, cap);
  return g;
}

export function buildBench(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.6, metalness: 0.3 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.56), mat);
  seat.position.y = 0.46;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.42, 0.08), mat);
  back.position.set(0, 0.72, -0.24);
  const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.48), mat);
  leg1.position.set(-0.82, 0.23, 0);
  const leg2 = leg1.clone();
  leg2.position.x = 0.82;
  g.add(seat, back, leg1, leg2);
  return g;
}
